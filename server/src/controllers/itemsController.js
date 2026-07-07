const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ─── HELPERS ───────────────────────────────────────────────────────────────────

const normalizeBoolean = (value, fallback = true) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const n = value.trim().toLowerCase();
    if (['yes', 'true', '1', 'y'].includes(n)) return true;
    if (['no', 'false', '0', 'n'].includes(n)) return false;
  }
  return fallback;
};

const allowedItemTypes = new Set([
  'RAW_MATERIAL', 'SEMI_FINISHED', 'FINISHED', 'CONSUMABLE',
  'FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'SERVICE_ITEM',
  'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'CNC_TOOLING', 'VMC_TOOLING',
  'TOOLING', 'WASTAGE_SCRAP'
]);

const itemTypeAliases = {
  FINISHED_GOOD: 'FINISHED', FINISHED_GOODS: 'FINISHED',
  RAW: 'RAW_MATERIAL', RAW_MATERIALS: 'RAW_MATERIAL',
  SEMI_FINISHED_GOOD: 'SEMI_FINISHED', SEMI_FINISHED_GOODS: 'SEMI_FINISHED',
  FIXED_ASSETS: 'FIXED_ASSET', TOOL_FIXTURE: 'TOOLS_FIXTURES',
  TOOL_FIXTURES: 'TOOLS_FIXTURES', MEASUREMENT_INSTRUMENTS: 'MEASUREMENT_INSTRUMENT',
  SERVICE_ITEMS: 'SERVICE_ITEM', PACKING_MATERIALS: 'PACKING_MATERIAL',
  REPAIR_AND_MAINTENANCE: 'REPAIR_MAINTENANCE',
  REPAIR_MAINTENANCE_ITEMS: 'REPAIR_MAINTENANCE', CNC_TOOL: 'CNC_TOOLING',
  VMC_TOOL: 'VMC_TOOLING', WASTAGE: 'WASTAGE_SCRAP', SCRAP: 'WASTAGE_SCRAP'
};

const normalizeItemType = (value) => {
  const n = String(value || '').trim().toUpperCase()
    .replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return itemTypeAliases[n] || n;
};

const pickFirst = (...values) => values.find(v => v !== undefined && v !== null && String(v).trim() !== '');

const toNumber = (value, fallback = 0) => {
  const p = Number(String(value ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(p) ? p : fallback;
};

const resolveUnitId = async (body = {}, existing = {}) => {
  if (body.unitId) return body.unitId;
  const text = pickFirst(body.unitCode, body.unit, body.uom, body.unitName);
  if (!text) return existing.unitId;
  const unit = await prisma.unitOfMeasurement.findFirst({
    where: { OR: [{ unitCode: { equals: String(text).trim(), mode: 'insensitive' } }, { unitName: { equals: String(text).trim(), mode: 'insensitive' } }] }
  });
  return unit?.id || existing.unitId;
};

const resolveGstId = async (body = {}, existing = {}) => {
  if (Object.prototype.hasOwnProperty.call(body, 'gstId')) return body.gstId || existing.gstId || null;
  const hsnCode = pickFirst(body.hsnCode, body.itemHsnCode, body.gstCode);
  const hsnName = pickFirst(body.hsnName, body.itemHsnName, body.gstName);
  const rateValue = pickFirst(body.igstRate, body.gstRate, body.rate);
  if (hsnCode || hsnName) {
    const nhsnCode = hsnCode ? String(hsnCode).trim() : '';
    const nhsnName = hsnName ? String(hsnName).trim() : '';
    const existingGst = nhsnName
      ? await prisma.gSTRate.findFirst({ where: { hsnName: { equals: nhsnName, mode: 'insensitive' } }, orderBy: { createdAt: 'desc' } })
      : await prisma.gSTRate.findFirst({ where: { hsnCode: { equals: nhsnCode, mode: 'insensitive' } }, orderBy: { createdAt: 'desc' } });
    if (existingGst) return existingGst.id;
    const igstRate = toNumber(rateValue, 18);
    const created = await prisma.gSTRate.create({
      data: {
        type: 'IGST', rateName: String(nhsnName || nhsnCode).trim(), rate: igstRate,
        hsnCode: nhsnCode || null, hsnName: nhsnName || null,
        sgstRate: igstRate / 2, cgstRate: igstRate / 2, igstRate,
        status: String(body.status || 'Active').trim() || 'Active'
      }
    });
    return created.id;
  }
  if (existing.gstId) return existing.gstId;
  const dg = await prisma.gSTRate.findFirst({ where: { OR: [{ igstRate: 18 }, { rate: 18 }, { status: { equals: 'Active', mode: 'insensitive' } }] }, orderBy: { createdAt: 'desc' } });
  return dg?.id || null;
};

const buildItemPayload = async (body = {}, existing = {}) => {
  const itemType = normalizeItemType(body.itemType || existing.itemType);
  const unitId = await resolveUnitId(body, existing);
  const gstId = await resolveGstId(body, existing);
  return {
    itemCode: pickFirst(body.itemCode, body.code, body.sku, existing.itemCode),
    itemName: pickFirst(body.itemName, body.name, existing.itemName),
    itemType,
    unitId,
    gstId,
    description: pickFirst(body.description, existing.description) || null,
    shortName: pickFirst(body.shortName, existing.shortName) || null,
    category: pickFirst(body.category, existing.category) || null,
    partyName: body.partyName !== undefined ? body.partyName : (existing.partyName || null),
    warehouse: pickFirst(body.warehouse, existing.warehouse) || null,
    storeId: pickFirst(body.storeId, existing.storeId) || null,
    rack: pickFirst(body.rack, existing.rack) || null,
    bin: pickFirst(body.bin, existing.bin) || null,
    location: pickFirst(body.location, existing.location) || null,
    backImageUrl: pickFirst(body.backImageUrl, existing.backImageUrl) || null,
    reorderLevel: toNumber(body.reorderLevel ?? existing.reorderLevel, existing.reorderLevel || 0),
    status: pickFirst(body.status, existing.status) || 'ACTIVE',
    minStockLevel: toNumber(body.minStockLevel ?? body.minimumStock, existing.minStockLevel || 0),
    maxStockLevel: toNumber(body.maxStockLevel ?? body.maximumStock, existing.maxStockLevel || 0),
    batchNumberEnabled: normalizeBoolean(body.batchType ?? body.batchNumberEnabled ?? body.batchRequired, existing.batchNumberEnabled ?? true),
    defaultBatchNo: pickFirst(body.defaultBatchNo, body.batchNo, body.batchNumber, existing.defaultBatchNo) || null,
    imageUrl: pickFirst(body.imageUrl, body.image, existing.imageUrl) || null,
    costingDepartmentType: pickFirst(body.costingDepartmentType, existing.costingDepartmentType) || null,
    costingMaterialName: pickFirst(body.costingMaterialName, existing.costingMaterialName) || null,
    costingDensity: body.costingDensity !== undefined ? toNumber(body.costingDensity, existing.costingDensity || 0) : existing.costingDensity,
    costingWeightKg: body.costingWeightKg !== undefined ? toNumber(body.costingWeightKg, existing.costingWeightKg || 0) : (existing.costingWeightKg || 0),
    costingUpdatedAt: body.costingUpdatedAt ? new Date(body.costingUpdatedAt) : existing.costingUpdatedAt
  };
};

const generateItemCode = async (itemType) => {
  const prefixMap = {
    RAW_MATERIAL: 'RM', SEMI_FINISHED: 'SF', FINISHED: 'FG', CONSUMABLE: 'CO',
    FIXED_ASSET: 'FA', TOOLS_FIXTURES: 'TF', MEASUREMENT_INSTRUMENT: 'MI',
    SERVICE_ITEM: 'SV', PACKING_MATERIAL: 'PM', REPAIR_MAINTENANCE: 'RMN',
    CNC_TOOLING: 'CNC', VMC_TOOLING: 'VMC', TOOLING: 'TL', WASTAGE_SCRAP: 'WS'
  };
  const prefix = prefixMap[itemType];
  if (!prefix) return null;
  const last = await prisma.item.findFirst({ where: { itemCode: { startsWith: prefix } }, orderBy: { createdAt: 'desc' } });
  if (!last) return `${prefix}-001`;
  const m = String(last.itemCode || '').match(/(\d+)$/);
  const num = m ? Number(m[1]) + 1 : 1;
  return `${prefix}-${String(num).padStart(3, '0')}`;
};

const buildWhereClause = (query) => {
  const where = {};
  const { type, search, itemType, status, category, warehouse, minStock, maxStock,
    createdFrom, createdTo, updatedFrom, updatedTo, code, name, barcode, location,
    hasImage, lowStock, outOfStock, ids, start, end } = query;

  if (type) {
    const types = String(type).split(',').map(t => t.trim()).filter(Boolean);
    if (types.length === 1) where.itemType = types[0];
    else if (types.length > 1) where.itemType = { in: types };
  }
  if (itemType) {
    const types = String(itemType).split(',').map(t => t.trim()).filter(Boolean);
    if (types.length === 1) where.itemType = types[0];
    else if (types.length > 1) where.itemType = { in: types };
  }
  if (search) {
    const s = String(search).trim();
    where.OR = [
      { itemCode: { contains: s, mode: 'insensitive' } },
      { itemName: { contains: s, mode: 'insensitive' } },
      { description: { contains: s, mode: 'insensitive' } },
      { defaultBatchNo: { contains: s, mode: 'insensitive' } }
    ];
  }
  if (code) where.itemCode = { contains: String(code).trim(), mode: 'insensitive' };
  if (name) where.itemName = { contains: String(name).trim(), mode: 'insensitive' };
  if (barcode) where.defaultBatchNo = { contains: String(barcode).trim(), mode: 'insensitive' };
  if (location) where.description = { contains: String(location).trim(), mode: 'insensitive' };
  if (category) where.category = { contains: String(category).trim(), mode: 'insensitive' };
  if (warehouse) where.warehouse = { contains: String(warehouse).trim(), mode: 'insensitive' };
  if (minStock) where.minStockLevel = { gte: Number(minStock) };
  if (maxStock) where.maxStockLevel = { lte: Number(maxStock) };
  if (hasImage === 'true') where.imageUrl = { not: null };
  if (hasImage === 'false') where.imageUrl = null;
  if (lowStock === 'true') where.minStockLevel = { gt: 0 };
  if (outOfStock === 'true') where.minStockLevel = { gte: 99999 };
  if (createdFrom || createdTo) {
    where.createdAt = {};
    if (createdFrom) where.createdAt.gte = new Date(createdFrom);
    if (createdTo) where.createdAt.lte = new Date(createdTo);
  }
  if (updatedFrom || updatedTo) {
    where.updatedAt = {};
    if (updatedFrom) where.updatedAt.gte = new Date(updatedFrom);
    if (updatedTo) where.updatedAt.lte = new Date(updatedTo);
  }
  if (ids) where.id = { in: String(ids).split(',').filter(Boolean) };
  return where;
};

// ─── GET /api/items ───────────────────────────────────────────────────────────

const getItems = async (req, res) => {
  try {
    const { page, limit, sortField, sortOrder } = req.query;
    const where = buildWhereClause(req.query);
    const orderBy = sortField ? { [sortField]: sortOrder === 'asc' ? 'asc' : 'desc' } : { createdAt: 'desc' };
    const pageNum = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(1000, Math.max(1, Number(limit) || 100));

    const [items, total] = await Promise.all([
      prisma.item.findMany({
        where,
        include: { unit: true, gst: true },
        orderBy,
        skip: (pageNum - 1) * pageSize,
        take: pageSize
      }),
      prisma.item.count({ where })
    ]);
    res.json({
      success: true,
      data: items,
      pagination: {
        page: pageNum, limit: pageSize, total, pages: Math.ceil(total / pageSize)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getItemById = async (req, res) => {
  try {
    const item = await prisma.item.findUnique({
      where: { id: req.params.id },
      include: { unit: true, gst: true }
    });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items ──────────────────────────────────────────────────────────

const createItem = async (req, res) => {
  try {
    const itemType = normalizeItemType(req.body.itemType);
    if (!allowedItemTypes.has(itemType)) return res.status(400).json({ success: false, message: 'Valid item type is required' });

    let code = pickFirst(req.body.itemCode, req.body.code, req.body.sku);
    if (!code) code = await generateItemCode(itemType);
    if (!code) return res.status(400).json({ success: false, message: 'Item code required for this item type' });

    const exists = await prisma.item.findUnique({ where: { itemCode: code } });
    if (exists) return res.status(400).json({ success: false, message: 'Item code already exists' });

    const payload = await buildItemPayload({ ...req.body, itemType, itemCode: code });
    if (!payload.itemName) return res.status(400).json({ success: false, message: 'Item name is required' });
    if (!payload.unitId) return res.status(400).json({ success: false, message: 'Valid unit is required' });

    const item = await prisma.item.create({ data: payload, include: { unit: true, gst: true } });
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── PUT /api/items/:id ────────────────────────────────────────────────────────

const updateItem = async (req, res) => {
  try {
    const existing = await prisma.item.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Item not found' });
    if (req.body.itemCode && req.body.itemCode !== existing.itemCode) {
      const dup = await prisma.item.findUnique({ where: { itemCode: req.body.itemCode } });
      if (dup) return res.status(400).json({ success: false, message: 'Item code already exists' });
    }
    const payload = await buildItemPayload(req.body, existing);
    if (!allowedItemTypes.has(payload.itemType)) return res.status(400).json({ success: false, message: 'Valid item type is required' });
    if (!payload.itemName) return res.status(400).json({ success: false, message: 'Item name is required' });
    if (!payload.unitId) return res.status(400).json({ success: false, message: 'Valid unit is required' });

    const item = await prisma.item.update({ where: { id: req.params.id }, data: payload, include: { unit: true, gst: true } });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── DELETE /api/items/:id ─────────────────────────────────────────────────────

const deleteItem = async (req, res) => {
  try {
    await prisma.item.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items/bulk-delete ───────────────────────────────────────────────

const bulkDelete = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'ids array is required' });
    }
    await prisma.item.deleteMany({ where: { id: { in: ids } } });
    res.json({ success: true, message: `${ids.length} items deleted`, deletedCount: ids.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items/bulk-update ───────────────────────────────────────────────

const bulkUpdate = async (req, res) => {
  try {
    const { ids, updates } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'ids array is required' });
    }
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ success: false, message: 'updates object is required' });
    }
    const payload = {};
    if (updates.itemType) payload.itemType = normalizeItemType(updates.itemType);
    if (updates.gstId !== undefined) payload.gstId = updates.gstId || null;
    if (updates.minStockLevel !== undefined) payload.minStockLevel = toNumber(updates.minStockLevel);
    if (updates.maxStockLevel !== undefined) payload.maxStockLevel = toNumber(updates.maxStockLevel);
    if (updates.batchNumberEnabled !== undefined) payload.batchNumberEnabled = normalizeBoolean(updates.batchNumberEnabled);
    if (updates.unitId) payload.unitId = updates.unitId;

    await prisma.item.updateMany({ where: { id: { in: ids } }, data: payload });
    res.json({ success: true, message: `${ids.length} items updated` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items/duplicate/:id ─────────────────────────────────────────────

const duplicateItem = async (req, res) => {
  try {
    const source = await prisma.item.findUnique({ where: { id: req.params.id } });
    if (!source) return res.status(404).json({ success: false, message: 'Source item not found' });

    const itemType = source.itemType;
    let code = await generateItemCode(itemType);
    if (!code) code = `${source.itemCode}-COPY`;
    code = await ensureUniqueCode(code);

    const payload = {
      itemCode: code,
      itemName: `${source.itemName} (COPY)`,
      itemType: source.itemType,
      unitId: source.unitId,
      gstId: source.gstId,
      description: source.description,
      minStockLevel: source.minStockLevel,
      maxStockLevel: source.maxStockLevel,
      batchNumberEnabled: source.batchNumberEnabled,
      defaultBatchNo: null,
      imageUrl: source.imageUrl,
      costingDepartmentType: source.costingDepartmentType,
      costingMaterialName: source.costingMaterialName,
      costingDensity: source.costingDensity,
      costingWeightKg: source.costingWeightKg
    };

    const item = await prisma.item.create({ data: payload, include: { unit: true, gst: true } });
    res.status(201).json({ success: true, data: item, message: 'Item duplicated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const ensureUniqueCode = async (code) => {
  let c = code;
  let i = 1;
  while (await prisma.item.findUnique({ where: { itemCode: c } })) {
    c = `${code}_${i++}`;
  }
  return c;
};

// ─── GET /api/items/stats ──────────────────────────────────────────────────────

const getStats = async (req, res) => {
  try {
    const allItems = await prisma.item.findMany({ select: { id: true, itemType: true, imageUrl: true, minStockLevel: true, maxStockLevel: true, unitId: true, createdAt: true, updatedAt: true } });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const typeCounts = { RAW_MATERIAL: 0, SEMI_FINISHED: 0, FINISHED: 0, OTHERS: 0 };
    allItems.forEach(i => {
      if (typeCounts[i.itemType] !== undefined) typeCounts[i.itemType]++;
      else typeCounts.OTHERS++;
    });

    const total = allItems.length;
    const rawMaterials = typeCounts.RAW_MATERIAL;
    const semiFinished = typeCounts.SEMI_FINISHED;
    const finished = typeCounts.FINISHED;
    const others = typeCounts.OTHERS;
    const active = total;
    const withImage = allItems.filter(i => i.imageUrl).length;
    const lowStock = allItems.filter(i => i.minStockLevel > 0).length;
    const createdToday = allItems.filter(i => i.createdAt >= today && i.createdAt < tomorrow).length;
    const updatedToday = allItems.filter(i => i.updatedAt >= today && i.updatedAt < tomorrow).length;

    res.json({
      success: true,
      data: {
        totalItems: total,
        rawMaterials, semiFinished, finished, others,
        activeItems: active,
        inactiveItems: 0,
        lowStock,
        outOfStock: 0,
        createdToday,
        updatedToday,
        withImage,
        averageCost: 0,
        inventoryValue: 0,
        active
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items/search ────────────────────────────────────────────────────

const searchItems = async (req, res) => {
  try {
    const { q, field } = req.body;
    if (!q) return res.json({ success: true, data: [] });
    const s = String(q).trim();
    let where = {
      OR: [
        { itemCode: { contains: s, mode: 'insensitive' } },
        { itemName: { contains: s, mode: 'insensitive' } }
      ]
    };
    if (field === 'barcode') {
      where = { defaultBatchNo: { contains: s, mode: 'insensitive' } };
    }
    const items = await prisma.item.findMany({
      where,
      include: { unit: true, gst: true },
      take: 50,
      orderBy: { itemName: 'asc' }
    });
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── POST /api/items/import ────────────────────────────────────────────────────

const importItems = async (req, res) => {
  try {
    const { items: importData, dryRun } = req.body;
    if (!importData || !Array.isArray(importData) || importData.length === 0) {
      return res.status(400).json({ success: false, message: 'items array is required' });
    }

    const results = { success: [], errors: [], skipped: [] };
    for (let i = 0; i < importData.length; i++) {
      const row = importData[i];
      const rowNum = i + 2; // +2 for header row + 0-index
      try {
        if (!row.itemName) { results.errors.push({ row: rowNum, message: 'Item name is required' }); continue; }
        if (!row.itemType) { results.errors.push({ row: rowNum, message: 'Item type is required' }); continue; }

        const itemType = normalizeItemType(row.itemType);
        if (!allowedItemTypes.has(itemType)) { results.errors.push({ row: rowNum, message: `Invalid item type: ${row.itemType}` }); continue; }

        let code = pickFirst(row.itemCode, row.code);
        if (!code) code = await generateItemCode(itemType);
        if (!code) { results.errors.push({ row: rowNum, message: 'Could not generate item code' }); continue; }

        const exists = await prisma.item.findUnique({ where: { itemCode: code } });
        if (exists) { results.skipped.push({ row: rowNum, message: `Item code ${code} already exists, skipped`, itemCode: code }); continue; }

        if (dryRun) { results.success.push({ row: rowNum, itemCode: code, itemName: row.itemName }); continue; }

        const payload = await buildItemPayload({ ...row, itemCode: code, itemType });
        if (!payload.unitId) { results.errors.push({ row: rowNum, message: 'Valid unit is required' }); continue; }

        const item = await prisma.item.create({ data: payload, include: { unit: true, gst: true } });
        results.success.push({ row: rowNum, itemCode: item.itemCode, itemName: item.itemName, id: item.id });
      } catch (err) {
        results.errors.push({ row: rowNum, message: err.message });
      }
    }

    res.json({
      success: true,
      data: results,
      summary: { total: importData.length, imported: results.success.length, errors: results.errors.length, skipped: results.skipped.length }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── GET /api/items/export ─────────────────────────────────────────────────────

const exportItems = async (req, res) => {
  try {
    const { format = 'json' } = req.query;
    const where = buildWhereClause(req.query);
    const items = await prisma.item.findMany({
      where,
      include: { unit: true, gst: true },
      orderBy: { createdAt: 'desc' }
    });

    const exportData = items.map(item => ({
      itemCode: item.itemCode,
      itemName: item.itemName,
      itemType: item.itemType,
      description: item.description,
      unitCode: item.unit?.unitCode || '',
      hsnCode: item.gst?.hsnCode || '',
      igstRate: item.gst?.igstRate || item.gst?.rate || 0,
      minStockLevel: item.minStockLevel,
      maxStockLevel: item.maxStockLevel,
      batchNumberEnabled: item.batchNumberEnabled ? 'Yes' : 'No',
      defaultBatchNo: item.defaultBatchNo || '',
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    }));

    switch (format) {
      case 'csv': {
        const headers = ['ItemCode', 'ItemName', 'ItemType', 'Description', 'UnitCode', 'HSNCode', 'IGSTRate', 'MinStock', 'MaxStock', 'BatchEnabled', 'DefaultBatchNo', 'CreatedAt', 'UpdatedAt'];
        let csv = headers.join(',') + '\n';
        exportData.forEach(row => {
          csv += headers.map(h => {
            let v = row[h] ?? '';
            v = String(v).replace(/"/g, '""');
            return `"${v}"`;
          }).join(',') + '\n';
        });
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=items_export.csv');
        return res.send(csv);
      }
      case 'json':
      default:
        res.json({ success: true, data: exportData, count: exportData.length });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── GET /api/items/print ──────────────────────────────────────────────────────

const getPrintData = async (req, res) => {
  try {
    const { ids } = req.query;
    const where = ids ? { id: { in: String(ids).split(',').filter(Boolean) } } : {};
    const items = await prisma.item.findMany({
      where,
      include: { unit: true, gst: true },
      orderBy: { itemCode: 'asc' }
    });
    res.json({ success: true, data: items, count: items.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getItems, getItemById, createItem, updateItem, deleteItem, bulkDelete, bulkUpdate, duplicateItem, getStats, searchItems, importItems, exportItems, getPrintData };
