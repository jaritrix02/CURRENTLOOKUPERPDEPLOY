const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { generateUniqueCode } = require('../utils/codeGenerator');
const VALID_INDENT_TYPES = new Set(['OPEN_INDENT', 'AGAINST_ORDER', 'PRODUCTION']);
const VALID_REQUEST_MODES = new Set(['PURCHASE_PROCESS', 'INTERNAL_REQUESTED', 'BOTH_LEVEL']);

const ITEM_TYPE_LABELS = {
  RAW_MATERIAL: 'Raw Material',
  SEMI_FINISHED: 'Semi Finished',
  FINISHED: 'Finished Goods',
  CONSUMABLE: 'Consumable',
  FIXED_ASSET: 'Fixed Asset',
  TOOLS_FIXTURES: 'Tools & Fixtures',
  MEASUREMENT_INSTRUMENT: 'Measurement Instrument',
  SERVICE_ITEM: 'Service Item',
  PACKING_MATERIAL: 'Packing Material',
  REPAIR_MAINTENANCE: 'Repair & Maintenance',
  CNC_TOOLING: 'CNC Tooling',
  VMC_TOOLING: 'VMC Tooling',
  TOOLING: 'Tooling',
  WASTAGE_SCRAP: 'Wastage & Scrap'
};

const normalizeRequestMode = (value) => {
  const normalized = String(value || 'BOTH_LEVEL').trim().toUpperCase();
  return VALID_REQUEST_MODES.has(normalized) ? normalized : 'BOTH_LEVEL';
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const QUANTITY_DECIMALS = 3;
const QUANTITY_FACTOR = 10 ** QUANTITY_DECIMALS;

const roundQuantity = (value) => Math.round(number(value) * QUANTITY_FACTOR) / QUANTITY_FACTOR;

const hasValidQuantityScale = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return false;
  const decimal = raw.split('.')[1] || '';
  return decimal.length <= QUANTITY_DECIMALS;
};

const combineRemarks = (...remarks) => {
  const parts = remarks
    .flatMap(remark => String(remark || '').split('|'))
    .map(remark => remark.trim())
    .filter(Boolean);
  return [...new Set(parts)].join(' | ') || null;
};

const getProcurementQty = (indentItem, requestMode = 'BOTH_LEVEL') => {
  const requested = number(indentItem.requestQty) - number(indentItem.shortQty) - number(indentItem.closedQty);
  if (requestMode === 'INTERNAL_REQUESTED') return 0;
  if (requestMode === 'BOTH_LEVEL') return Math.max(0, requested - number(indentItem.stockInHand));
  return Math.max(0, requested);
};

const generateIndentNo = async () => {
  return generateUniqueCode({
    prisma,
    model: 'indent',
    field: 'indentNo',
    prefix: 'IND',
    length: 6
  });
};

const buildHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const attachIndentApprovalUsers = async (indents = []) => {
  const approvedByIds = [...new Set(indents.map(indent => indent.approvedById).filter(Boolean))];
  if (!approvedByIds.length) return indents.map(indent => ({ ...indent, approvedBy: null }));

  const users = await prisma.user.findMany({
    where: { id: { in: approvedByIds } },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      employee: { select: { employeeCode: true, department: true, designation: true } }
    }
  });
  const userById = new Map(users.map(user => [user.id, user]));
  return indents.map(indent => ({
    ...indent,
    approvedBy: indent.approvedById ? userById.get(indent.approvedById) || null : null
  }));
};

const createProcurementRegistryFromIndent = async (tx, indentId, vendorId) => {
  const indent = await tx.indent.findUnique({
    where: { id: indentId },
    include: {
      items: true,
      purchaseOrders: { select: { id: true, poNo: true, status: true } }
    }
  });
  if (!indent) throw buildHttpError('Material Acquisition record not found', 404);

  const existingPo = indent.purchaseOrders.find(po => po.status !== 'REJECTED') || indent.purchaseOrders[0];
  if (existingPo) return existingPo;

  const requestMode = normalizeRequestMode(indent.requestMode);
  if (requestMode === 'INTERNAL_REQUESTED') return null;

  const poItems = indent.items
    .map(item => {
      const qty = getProcurementQty(item, requestMode);
      const rate = number(item.lastPrice);
      return { itemId: item.itemId, qty, rate, amount: qty * rate };
    })
    .filter(item => item.itemId && item.qty > 0);

  if (!poItems.length) return null;

  if (!vendorId) {
    throw buildHttpError('Procurement partner required. Shortage purchase ke liye vendor select karein. Agar stock se issue karna hai to Internal Requested mode use karein.');
  }

  const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
  if (!vendor) throw buildHttpError('Selected procurement partner not found', 404);

  const poNo = await generateUniqueCode({
    prisma: tx,
    model: 'purchaseOrder',
    field: 'poNo',
    prefix: 'PO',
    length: 6
  });
  const totalAmount = poItems.reduce((sum, item) => sum + item.amount, 0);

  return tx.purchaseOrder.create({
    data: {
      poNo,
      indentId,
      vendorId,
      totalAmount,
      items: {
        create: poItems
      }
    },
    select: { id: true, poNo: true, status: true }
  });
};

// GET /api/indents
const getIndents = async (req, res) => {
  try {
    const { type, status, search } = req.query;
    const where = {};
    if (type)   where.indentType = type;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { indentNo: { contains: search, mode: 'insensitive' } },
        { requestedBy: { name: { contains: search, mode: 'insensitive' } } }
      ]
    }

    const indents = await prisma.indent.findMany({
      where,
      include: {
        requestedBy: { select: { name: true, employeeCode: true, department: true } },
        items: { include: { item: { include: { unit: true } } } },
        purchaseOrders: { select: { poNo: true, status: true } },
        materialIssues: { select: { issueNo: true, status: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    const itemIds = [...new Set(indents.flatMap(indent => (indent.items || []).map(item => item.itemId)).filter(Boolean))];
    const latestBills = itemIds.length ? await prisma.purchaseBill.findMany({
      where: { itemId: { in: itemIds } },
      include: { vendor: { select: { id: true, vendorCode: true, companyName: true } } },
      orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }]
    }) : [];
    const latestBillByItem = new Map();
    latestBills.forEach(bill => {
      if (!latestBillByItem.has(bill.itemId)) latestBillByItem.set(bill.itemId, bill);
    });
    const data = await attachIndentApprovalUsers(indents.map(indent => ({
      ...indent,
      items: (indent.items || []).map(line => {
        const latestBill = latestBillByItem.get(line.itemId);
        return {
          ...line,
          lastVendor: line.lastVendor || latestBill?.vendor?.companyName || null,
          lastVendorCode: latestBill?.vendor?.vendorCode || '',
          lastPurchaseDate: line.lastPurchaseDate || latestBill?.invoiceDate || latestBill?.createdAt || null,
          lastPrice: line.lastPrice ?? (latestBill ? number(latestBill.rate) : null),
          lastQty: latestBill ? number(latestBill.qty) : 0,
          lastBillNo: latestBill?.billNo || latestBill?.invoiceNo || ''
        };
      })
    })));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getIndentById = async (req, res) => {
  try {
    const indent = await prisma.indent.findUnique({
      where: { id: req.params.id },
      include: {
        requestedBy: { select: { id: true, name: true, employeeCode: true, department: true } },
        items: { include: { item: { include: { unit: true } } } },
        purchaseOrders: { select: { poNo: true, status: true } },
        materialIssues: { select: { issueNo: true, status: true } }
      }
    });
    if (!indent) throw buildHttpError('Material Acquisition record not found', 404);
    const [data] = await attachIndentApprovalUsers([indent]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const getSalesOrderReferences = async (req, res) => {
  try {
    const orders = await prisma.salesOrder.findMany({
      where: {
        status: { in: ['OPEN', 'CONFIRMED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'ON_HOLD'] }
      },
      select: {
        id: true,
        orderNo: true,
        customerName: true,
        productName: true,
        quantity: true,
        status: true,
        dueDate: true
      },
      orderBy: [{ createdAt: 'desc' }]
    });
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getMaterialOptions = async (req, res) => {
  try {
    const requestedType = String(req.query.type || '').trim().toUpperCase();
    const where = requestedType ? { itemType: requestedType } : {};

    const items = await prisma.item.findMany({
      where,
      include: { unit: true, gst: true },
      orderBy: [{ itemType: 'asc' }, { itemName: 'asc' }]
    });
    const itemIds = items.map(item => item.id);

    const [stockRows, products, purchaseBills] = await Promise.all([
      itemIds.length ? prisma.product.groupBy({
        by: ['itemId'],
        where: { itemId: { in: itemIds } },
        _sum: { quantity: true }
      }) : [],
      itemIds.length ? prisma.product.findMany({
        where: { itemId: { in: itemIds }, quantity: { gt: 0 } },
        select: {
          itemId: true,
          quantity: true,
          rate: true,
          batchNo: true,
          createdAt: true,
          store: { select: { id: true, storeCode: true, storeName: true, storeType: true, floorLocation: true } }
        },
        orderBy: { createdAt: 'desc' }
      }) : [],
      itemIds.length ? prisma.purchaseBill.findMany({
        where: { itemId: { in: itemIds } },
        include: { vendor: { select: { id: true, vendorCode: true, companyName: true } } },
        orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }]
      }) : []
    ]);

    const stockByItem = new Map(stockRows.map(row => [row.itemId, number(row._sum.quantity)]));
    const storesByItem = new Map();
    products.forEach(product => {
      if (!storesByItem.has(product.itemId)) storesByItem.set(product.itemId, new Map());
      const storeMap = storesByItem.get(product.itemId);
      const key = product.store?.id || 'unassigned';
      const existing = storeMap.get(key) || {
        id: product.store?.id || null,
        storeCode: product.store?.storeCode || '',
        storeName: product.store?.storeName || 'Unassigned Store',
        storeType: product.store?.storeType || '',
        floorLocation: product.store?.floorLocation || '',
        quantity: 0
      };
      existing.quantity += number(product.quantity);
      storeMap.set(key, existing);
    });

    const latestBillByItem = new Map();
    purchaseBills.forEach(bill => {
      if (!latestBillByItem.has(bill.itemId)) latestBillByItem.set(bill.itemId, bill);
    });

    const data = items.map(item => {
      const latestBill = latestBillByItem.get(item.id);
      const stores = Array.from((storesByItem.get(item.id) || new Map()).values())
        .map(store => ({ ...store, quantity: Math.round(store.quantity * 1000) / 1000 }))
        .sort((left, right) => right.quantity - left.quantity);

      return {
        id: item.id,
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.itemName,
        itemType: item.itemType,
        itemTypeLabel: ITEM_TYPE_LABELS[item.itemType] || String(item.itemType || '').replace(/_/g, ' '),
        unit: item.unit,
        unitCode: item.unit?.unitCode || item.unit?.unitName || 'UNITS',
        gst: item.gst,
        minStockLevel: number(item.minStockLevel),
        maxStockLevel: number(item.maxStockLevel),
        currentStock: number(stockByItem.get(item.id)),
        stores,
        lastVendor: latestBill?.vendor?.companyName || '',
        lastVendorCode: latestBill?.vendor?.vendorCode || '',
        lastPurchaseDate: latestBill?.invoiceDate || latestBill?.createdAt || null,
        lastPrice: latestBill ? number(latestBill.rate) : 0,
        lastQty: latestBill ? number(latestBill.qty) : 0,
        lastBillNo: latestBill?.billNo || latestBill?.invoiceNo || ''
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Material options load nahi ho paaye.' });
  }
};

const normalizeIndentItems = async (rawItems = []) => {
  const cleanItems = (Array.isArray(rawItems) ? rawItems : [])
    .map(item => ({
      itemId: String(item.itemId || '').trim(),
      requestQtyRaw: item.requestQty,
      requestQty: roundQuantity(item.requestQty),
      remark: item.remark ? String(item.remark).trim() : null
    }))
    .filter(item => item.itemId);

  if (!cleanItems.length) throw buildHttpError('Material Indent ke liye kam se kam ek valid item select karein.');
  if (cleanItems.some(item => !Number.isFinite(item.requestQty) || item.requestQty <= 0)) {
    throw buildHttpError('Material Indent item quantity zero se greater honi chahiye.');
  }
  if (cleanItems.some(item => !hasValidQuantityScale(item.requestQtyRaw))) {
    throw buildHttpError('Demand quantity maximum 3 decimal places tak allowed hai.');
  }

  const mergedItemsById = new Map();
  cleanItems.forEach(item => {
    const existing = mergedItemsById.get(item.itemId);
    if (!existing) {
      mergedItemsById.set(item.itemId, { ...item });
      return;
    }
    existing.requestQty = roundQuantity(existing.requestQty + item.requestQty);
    existing.remark = combineRemarks(existing.remark, item.remark);
  });
  const mergedItems = [...mergedItemsById.values()];
  const itemIds = mergedItems.map(item => item.itemId);
  const [validItems, stockRows, latestBills] = await Promise.all([
    prisma.item.findMany({ where: { id: { in: itemIds } }, select: { id: true } }),
    prisma.product.groupBy({
      by: ['itemId'],
      where: { itemId: { in: itemIds } },
      _sum: { quantity: true }
    }),
    prisma.purchaseBill.findMany({
      where: { itemId: { in: itemIds } },
      include: { vendor: { select: { companyName: true } } },
      orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }]
    })
  ]);

  const validItemIds = new Set(validItems.map(item => item.id));
  const missingItem = mergedItems.find(item => !validItemIds.has(item.itemId));
  if (missingItem) throw buildHttpError('Selected material Item Master me available nahi hai.');

  const stockByItem = new Map(stockRows.map(row => [row.itemId, Number(row._sum.quantity || 0)]));
  const latestBillByItem = new Map();
  latestBills.forEach(bill => {
    if (!latestBillByItem.has(bill.itemId)) latestBillByItem.set(bill.itemId, bill);
  });
  return mergedItems.map(item => ({
    itemId: item.itemId,
    stockInHand: stockByItem.get(item.itemId) || 0,
    requestQty: item.requestQty,
    lastVendor: latestBillByItem.get(item.itemId)?.vendor?.companyName || null,
    lastPurchaseDate: latestBillByItem.get(item.itemId)?.invoiceDate || latestBillByItem.get(item.itemId)?.createdAt || null,
    lastPrice: latestBillByItem.has(item.itemId) ? number(latestBillByItem.get(item.itemId).rate) : null,
    remark: item.remark
  }));
};

const resolveSalesOrderReference = async (indentType, orderId) => {
  if (indentType !== 'AGAINST_ORDER') return orderId || null;
  const reference = String(orderId || '').trim();
  if (!reference) throw buildHttpError('Against Sales Order indent ke liye Sales Order Reference select karein.');

  const order = await prisma.salesOrder.findFirst({
    where: {
      OR: [
        { id: reference },
        { orderNo: reference }
      ]
    },
    select: { id: true, orderNo: true, productName: true, quantity: true }
  });
  if (!order) throw buildHttpError('Selected Sales Order active ledger me nahi mila.');
  return order.id;
};

const resolveProductionWorkOrderReference = async (orderId, sourceReferenceId) => {
  const reference = String(orderId || sourceReferenceId || '').trim();
  if (!reference) throw buildHttpError('Job Route Card / Work Order reference select karein.');

  const workOrder = await prisma.workOrder.findFirst({
    where: {
      OR: [
        { id: reference },
        { woNo: reference }
      ]
    },
    select: { id: true }
  });
  if (!workOrder) throw buildHttpError('Selected Job Route Card / Work Order master me nahi mila.');
  return workOrder.id;
};

// POST /api/indents
const createIndent = async (req, res) => {
  try {
    const { indentType, requestMode, requestedById, orderId, dueDate, remarks, items, sourceReferenceType, sourceReferenceId } = req.body;
    const requesterId = req.user?.employee?.id || requestedById;
    if (!requesterId) throw buildHttpError('Requester portfolio current login se map nahi hai. Employee profile link karein.');

    const indentNo = await generateIndentNo();
    const normalizedIndentType = String(indentType || 'OPEN_INDENT').toUpperCase();
    if (!VALID_INDENT_TYPES.has(normalizedIndentType)) throw buildHttpError('Material Indent type valid nahi hai.');
    const normalizedRequestMode = normalizeRequestMode(requestMode);
    const linkedOrderId = normalizedIndentType === 'PRODUCTION'
      ? await resolveProductionWorkOrderReference(orderId, sourceReferenceId)
      : await resolveSalesOrderReference(normalizedIndentType, orderId);
    const normalizedItems = await normalizeIndentItems(items);
    const inferredSourceType = normalizedIndentType === 'AGAINST_ORDER'
      ? 'SALES_ORDER'
      : normalizedIndentType === 'PRODUCTION'
        ? 'JOB_ROUTE_CARD'
        : null;

    const indent = await prisma.indent.create({
      data: {
        indentNo,
        indentType: normalizedIndentType,
        requestMode: normalizedRequestMode,
        sourceReferenceType: sourceReferenceType || inferredSourceType,
        sourceReferenceId: sourceReferenceId || linkedOrderId || null,
        requestedById: requesterId,
        orderId: linkedOrderId,
        dueDate: dueDate ? new Date(dueDate) : null,
        remarks,
        items: {
          create: normalizedItems
        }
      },
      include: { items: { include: { item: true } }, requestedBy: true }
    });

    // Emit socket event
    req.app.get('io')?.emit('indent:created', { indentNo, indentType, requestedBy: indent.requestedBy.name });

    res.status(201).json({ success: true, data: indent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const updateIndent = async (req, res) => {
  try {
    const { indentType, requestMode, requestedById, orderId, dueDate, remarks, items, sourceReferenceType, sourceReferenceId } = req.body;
    const requesterId = req.user?.employee?.id || requestedById;
    if (!requesterId) throw buildHttpError('Requester portfolio current login se map nahi hai. Employee profile link karein.');

    const normalizedIndentType = String(indentType || 'OPEN_INDENT').toUpperCase();
    if (!VALID_INDENT_TYPES.has(normalizedIndentType)) throw buildHttpError('Material Indent type valid nahi hai.');
    const normalizedRequestMode = normalizeRequestMode(requestMode);
    const linkedOrderId = normalizedIndentType === 'PRODUCTION'
      ? await resolveProductionWorkOrderReference(orderId, sourceReferenceId)
      : await resolveSalesOrderReference(normalizedIndentType, orderId);
    const normalizedItems = await normalizeIndentItems(items);
    const inferredSourceType = normalizedIndentType === 'AGAINST_ORDER'
      ? 'SALES_ORDER'
      : normalizedIndentType === 'PRODUCTION'
        ? 'JOB_ROUTE_CARD'
        : null;

    const indent = await prisma.$transaction(async (tx) => {
      const existing = await tx.indent.findUnique({
        where: { id: req.params.id },
        include: {
          purchaseOrders: { select: { poNo: true } },
          materialIssues: { select: { issueNo: true } }
        }
      });
      if (!existing) throw buildHttpError('Material Acquisition record not found', 404);
      if (existing.status !== 'PENDING') {
        throw buildHttpError('Approved/Rejected indent edit nahi ho sakta. Pehle approval reopen karein.', 409);
      }

      const linkedStages = [
        ...(existing.purchaseOrders || []).map(po => `Purchase Order ${po.poNo || ''}`.trim()),
        ...(existing.materialIssues || []).map(issue => `Stock Issue ${issue.issueNo || ''}`.trim())
      ].filter(Boolean);
      if (linkedStages.length) {
        throw buildHttpError(`Is indent se linked record maujood hai (${linkedStages.join(', ')}). Linked record banne ke baad indent edit nahi ho sakta.`, 409);
      }

      await tx.indentItem.deleteMany({ where: { indentId: req.params.id } });
      return tx.indent.update({
        where: { id: req.params.id },
        data: {
          indentType: normalizedIndentType,
          requestMode: normalizedRequestMode,
          sourceReferenceType: sourceReferenceType || inferredSourceType,
          sourceReferenceId: sourceReferenceId || linkedOrderId || null,
          requestedById: existing.requestedById || requesterId,
          orderId: linkedOrderId,
          dueDate: dueDate ? new Date(dueDate) : null,
          remarks,
          items: {
            create: normalizedItems
          }
        },
        include: { items: { include: { item: true } }, requestedBy: true }
      });
    });

    req.app.get('io')?.emit('indent:updated', { indentNo: indent.indentNo, requestedBy: indent.requestedBy.name });
    res.json({ success: true, data: indent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// PUT /api/indents/:id/approve  — HOD approves/rejects
const approveIndent = async (req, res) => {
  try {
    const { status, approvalRemark } = req.body;
    const normalizedStatus = String(status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(normalizedStatus)) {
      throw buildHttpError('Approval decision valid nahi hai.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.indent.findUnique({
        where: { id: req.params.id },
        select: { status: true }
      });
      if (!existing) throw buildHttpError('Material Acquisition record not found', 404);
      if (existing.status !== 'PENDING') {
        throw buildHttpError('Ye indent already approved/rejected hai. Pehle approval reopen karein.', 409);
      }

      const indent = await tx.indent.update({
        where: { id: req.params.id },
        data: {
          status: normalizedStatus,
          approvalRemark,
          approvedById: req.user.id,
          approvalDate: new Date()
        }
      });

      return { indent };
    });
    req.app.get('io')?.emit('indent:approved', {
      indentNo: result.indent.indentNo,
      status: normalizedStatus,
      approvedBy: req.user.name
    });
    res.json({ success: true, data: result.indent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

const reopenIndentApproval = async (req, res) => {
  try {
    const indent = await prisma.$transaction(async (tx) => {
      const existing = await tx.indent.findUnique({
        where: { id: req.params.id },
        include: {
          purchaseOrders: { select: { poNo: true } },
          materialIssues: { select: { issueNo: true } }
        }
      });
      if (!existing) throw buildHttpError('Material Acquisition record not found', 404);
      if (existing.status === 'PENDING') throw buildHttpError('Ye indent already Pending state me hai.');

      const linkedStages = [
        ...(existing.purchaseOrders || []).map(po => `Purchase Order ${po.poNo || ''}`.trim()),
        ...(existing.materialIssues || []).map(issue => `Stock Issue ${issue.issueNo || ''}`.trim())
      ].filter(Boolean);
      if (linkedStages.length) {
        throw buildHttpError(`Is approved indent se linked record maujood hai (${linkedStages.join(', ')}). Approval reopen nahi ho sakta.`, 409);
      }

      return tx.indent.update({
        where: { id: req.params.id },
        data: {
          status: 'PENDING',
          approvedById: null,
          approvalDate: null,
          approvalRemark: null
        }
      });
    });
    req.app.get('io')?.emit('indent:approval-reopened', { indentNo: indent.indentNo, reopenedBy: req.user.name });
    res.json({ success: true, data: indent });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

// PUT /api/indents/:id/short  — Indent Shorting
const shortIndent = async (req, res) => {
  try {
    const { itemId, shortQty } = req.body;
    const item = await prisma.indentItem.updateMany({
      where: { indentId: req.params.id, itemId },
      data: { shortQty }
    });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/indents/:id/close
const closeIndent = async (req, res) => {
  try {
    const indent = await prisma.indent.update({
      where: { id: req.params.id },
      data: { isClosed: true }
    });
    res.json({ success: true, data: indent });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteIndent = async (req, res) => {
  try {
    await prisma.$transaction(async (tx) => {
      const indent = await tx.indent.findUnique({
        where: { id: req.params.id },
        select: {
          indentNo: true,
          status: true,
          purchaseOrders: {
            select: {
              poNo: true,
              status: true,
              gatePasses: { select: { gatePassNo: true } },
              grns: { select: { grnNo: true } },
              purchaseBills: { select: { billNo: true } }
            }
          },
          materialIssues: { select: { issueNo: true, status: true } }
        }
      });
      if (!indent) throw buildHttpError('Material Acquisition record not found', 404);
      if (indent.status !== 'PENDING') {
        throw buildHttpError('Approved/Rejected indent delete nahi ho sakta. Pehle approval reopen karein.', 409);
      }

      const linkedStages = [
        ...(indent.purchaseOrders || [])
          .flatMap(stage => [
            `Purchase Order ${stage.poNo || ''}`.trim(),
            ...(stage.gatePasses || []).map(gate => `Gate Pass ${gate.gatePassNo || ''}`.trim()),
            ...(stage.grns || []).map(grn => `GRN ${grn.grnNo || ''}`.trim()),
            ...(stage.purchaseBills || []).map(bill => `Purchase Bill ${bill.billNo || ''}`.trim())
          ]),
        ...(indent.materialIssues || [])
          .map(stage => `Stock Issue ${stage.issueNo || ''}`.trim())
      ].filter(Boolean);

      if (linkedStages.length) {
        throw buildHttpError(
          `Is indent se linked record maujood hai (${linkedStages.join(', ')}). Pehle linked records delete karein, phir indent delete hoga.`,
          409
        );
      }

      await tx.indent.delete({ where: { id: req.params.id } });
    });
    res.json({ success: true, message: 'Deleted' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
};

module.exports = { getIndents, getIndentById, getSalesOrderReferences, getMaterialOptions, createIndent, updateIndent, approveIndent, reopenIndentApproval, shortIndent, closeIndent, deleteIndent };
