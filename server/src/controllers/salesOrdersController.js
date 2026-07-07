const { prisma } = require('../db');

const ACTIVE_STATUSES = ['OPEN', 'CONFIRMED', 'PARTIAL_SCHEDULED', 'SCHEDULED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'PARTIAL_DISPATCHED', 'ON_HOLD'];

const normalizeText = (value) => {
  const trimmed = String(value ?? '').trim();
  return trimmed || null;
};

const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeDate = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric > 20000 && numeric < 80000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    return new Date(excelEpoch + numeric * 24 * 60 * 60 * 1000);
  }
  const dayFirst = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dayFirst) {
    const [, day, month, yearPart] = dayFirst;
    const year = yearPart.length === 2 ? `20${yearPart}` : yearPart;
    const parsedDayFirst = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    return Number.isNaN(parsedDayFirst.getTime()) ? null : parsedDayFirst;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const parseRemarksMeta = (remarks) => {
  if (!remarks) return {};
  try {
    const parsed = JSON.parse(remarks);
    return parsed && typeof parsed === 'object' ? parsed : { note: String(remarks) };
  } catch {
    return { note: String(remarks) };
  }
};

const buildSalesOrderMeta = (body, existingRemarks) => {
  const base = {
    __salesOrderMeta: true,
    customerPoNo: normalizeText(body.customerPoNo || body.cpoNo || body.CPO_NO) || '',
    schedule: { productionStartDate: '', dispatchDate: '', scheduleNote: '' },
    packing: { packingType: 'CARTON', cartons: '', piecesPerCarton: '', packingQty: '', netWeight: '', grossWeight: '', dimensions: '', packingRemark: '', customFields: [] },
    label: { labelQty: '', labelCopies: '1', labelSize: '100 x 75 mm', labelRemark: '', customFields: [] },
    logistics: { shipTo: '', transporter: '', vehicleNo: '', ewayBillNo: '' },
    approvalNote: '',
    note: ''
  };
  const existing = parseRemarksMeta(existingRemarks || body.remarks);
  const meta = {
    ...base,
    ...existing,
    schedule: { ...base.schedule, ...(existing.schedule || {}) },
    packing: { ...base.packing, ...(existing.packing || {}) },
    label: { ...base.label, ...(existing.label || {}) },
    logistics: { ...base.logistics, ...(existing.logistics || {}) }
  };

  const productionDetail = normalizeText(body.productionDetail || body.productDetail || body.prodDetail || body.PROD_DETAIL);
  const grossWeight = normalizeNumber(body.grossWeight || body.grWt || body.GR_WT, 0);
  const unitWeight = normalizeNumber(body.unitWeight || body.utWt || body.UT_WT, 0);
  const customerPoDate = normalizeDate(body.customerPoDate || body.cpoDate || body.CPO_DATE);
  const sourceBase = meta.source || {};
  const keepText = (next, fallback = '') => normalizeText(next) || fallback || null;
  const keepNumber = (next, fallback = 0) => {
    const hasValue = next !== undefined && next !== null && String(next).trim() !== '';
    return hasValue ? normalizeNumber(next, fallback) : normalizeNumber(fallback, 0);
  };

  meta.customerPoNo = normalizeText(body.customerPoNo || body.cpoNo || body.CPO_NO) || meta.customerPoNo || '';
  meta.source = {
    ...sourceBase,
    soPkey: keepText(body.soPkey || body.externalOrderNo || body.SO_PKEY, sourceBase.soPkey),
    accountCode: keepText(body.acCode || body.AC_CODE, sourceBase.accountCode),
    city: keepText(body.city || body.acCity || body.AC_CITY, sourceBase.city),
    state: keepText(body.state || body.acState || body.AC_STATE, sourceBase.state),
    productCode: keepText(body.prodCode || body.PROD_CODE, sourceBase.productCode),
    productName: keepText(body.prodName || body.PROD_NAME, sourceBase.productName),
    materialDepartment: keepText(body.materialDepartment || body.mtDpt || body.MT_DPT, sourceBase.materialDepartment),
    status: keepText(body.status || body.STATUS, sourceBase.status),
    salesUnit: keepText(body.salesUnit || body.sunit || body.SUNIT, sourceBase.salesUnit),
    rnod: keepText(body.rnod || body.RNOD, sourceBase.rnod),
    customerPoDate: customerPoDate ? customerPoDate.toISOString().slice(0, 10) : keepText(body.customerPoDate || body.cpoDate || body.CPO_DATE, sourceBase.customerPoDate),
    zoneName: keepText(body.zoneName || body.ZONE_NAME, sourceBase.zoneName),
    dispatchedQty: keepNumber(body.dispatchedQty || body.dQty || body.DQNTY, sourceBase.dispatchedQty),
    salesExecutiveCode: keepText(body.salesExecutiveCode || body.seCode || body.SE_CODE, sourceBase.salesExecutiveCode),
    salesExecutiveName: keepText(body.salesExecutiveName || body.seName || body.SE_NAME, sourceBase.salesExecutiveName),
    discountRate: keepNumber(body.discountRate || body.disRate || body.DIS_RATE, sourceBase.discountRate),
    amount1: keepNumber(body.amount1 || body.amt1 || body.AMT1, sourceBase.amount1),
    amount2: keepNumber(body.amount2 || body.amt2 || body.AMT2, sourceBase.amount2),
    amount3: keepNumber(body.amount3 || body.amt3 || body.AMT3, sourceBase.amount3),
    unitWeight: keepNumber(body.unitWeight || body.utWt || body.UT_WT, sourceBase.unitWeight),
    grossWeight: keepNumber(body.grossWeight || body.grWt || body.GR_WT, sourceBase.grossWeight),
    productionDetail: keepText(productionDetail, sourceBase.productionDetail)
  };

  if (productionDetail) {
    const exists = (meta.label.customFields || []).some(field => String(field.label || '').toUpperCase() === 'SPECIFICATION');
    if (!exists) meta.label.customFields = [...(meta.label.customFields || []), { label: 'SPECIFICATION', value: productionDetail, type: 'BIG_TEXT' }];
    meta.note = meta.note || productionDetail;
  }
  if (grossWeight > 0) {
    meta.packing.grossWeight = meta.packing.grossWeight || String(grossWeight);
  }
  return meta;
};

const syncSalesOrderItemMeta = (remarks, payload, item) => {
  const meta = parseRemarksMeta(remarks);
  const source = meta.source || {};
  const productCode = normalizeText(payload.productItemCode || item?.itemCode || source.productCode);
  const productName = normalizeText(payload.productName || item?.itemName || source.productName);
  const productionDetail = normalizeText(source.productionDetail || item?.description);

  meta.__salesOrderMeta = true;
  meta.source = {
    ...source,
    productCode,
    productName,
    productionDetail
  };
  if (productionDetail) {
    meta.note = meta.note || productionDetail;
    const existingFields = Array.isArray(meta.label?.customFields) ? meta.label.customFields : [];
    const hasSpecification = existingFields.some(field => String(field.label || '').toUpperCase() === 'SPECIFICATION');
    meta.label = {
      ...(meta.label || {}),
      customFields: hasSpecification ? existingFields : [...existingFields, { label: 'SPECIFICATION', value: productionDetail, type: 'BIG_TEXT' }]
    };
  }
  return JSON.stringify(meta);
};

const buildCustomerCode = (name) => {
  const prefix = String(name || 'CUSTOMER')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'CUST';
  return `CUST-${prefix}-${Date.now().toString(36).toUpperCase()}`;
};

const buildCustomerMasterData = (body, payload, customerCode) => ({
  customerCode,
  companyName: payload.customerName,
  contactPerson: normalizeText(body.contactPerson) || payload.customerName,
  phone: normalizeText(body.phone) || normalizeText(body.mobile) || 'NA',
  email: normalizeText(body.email) || 'NA',
  address: normalizeText(body.address || body.customerAddress || body.acAddress || body.AC_ADDRESS || body.ADDRESS) || 'NA',
  gstNumber: normalizeText(body.gstNumber || body.gstNo || body.customerGst || body.customerGstNo || body.GST_NO || body.GSTIN),
  city: normalizeText(body.city || body.acCity || body.AC_CITY),
  state: normalizeText(body.state || body.acState || body.AC_STATE),
  country: normalizeText(body.country || body.acCountry || body.AC_COUNTRY),
  pinCode: normalizeText(body.pinCode || body.pincode || body.PIN_CODE),
});

const mergeCustomerMasterData = (body, payload) => {
  const data = buildCustomerMasterData(body, payload, payload.customerCode || buildCustomerCode(payload.customerName));
  delete data.customerCode;
  return data;
};

const buildPayload = (body) => {
  const quantity = normalizeNumber(body.quantity ?? body.QNTY, 0);
  const unitPrice = normalizeNumber(body.unitPrice ?? body.rate ?? body.RATE, 0);
  const totalAmount = normalizeNumber(body.totalAmount, quantity * unitPrice);
  const productWeightKg = normalizeNumber(body.productWeightKg || body.unitWeight || body.utWt || body.UT_WT, 0);
  const remarksMeta = buildSalesOrderMeta(body, body.remarks);

  return {
    customerName: String(body.customerName ?? body.companyName ?? body.acName ?? body.AC_NAME ?? '').trim(),
    customerCode: normalizeText(body.customerCode || body.clientCode || body.acCode || body.AC_CODE),
    productName: String(body.productName ?? body.itemName ?? body.prodName ?? body.PROD_NAME ?? '').trim(),
    productItemId: normalizeText(body.productItemId || body.productId || body.itemId),
    productItemCode: normalizeText(body.productItemCode || body.itemCode || body.prodCode || body.PROD_CODE),
    productWeightKg,
    totalWeightKg: normalizeNumber(body.totalWeightKg, productWeightKg * quantity),
    quantity,
    unitPrice,
    totalAmount,
    orderDate: normalizeDate(body.orderDate || body.soDate || body.SO_DATE) || new Date(),
    dueDate: normalizeDate(body.dueDate || body.deliveryDate),
    status: String(body.status || 'OPEN').toUpperCase(),
    priority: String(body.priority || 'MEDIUM').toUpperCase(),
    channel: normalizeText(body.channel)?.toUpperCase() || 'DIRECT',
    assignedTo: normalizeText(body.assignedTo || body.salesExecutiveName || body.seName || body.SE_NAME),
    remarks: JSON.stringify(remarksMeta),
  };
};

const validatePayload = (payload) => {
  if (!payload.customerName) return 'Customer name is required';
  if (!payload.productName) return 'Product name is required';
  if (payload.quantity <= 0) return 'Quantity must be greater than zero';
  if (payload.unitPrice < 0) return 'Unit price cannot be negative';
  if (!payload.orderDate) return 'Order date is required';
  return null;
};

const buildUnitCode = (value) => {
  const normalized = String(value || 'PCS')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
  return normalized || 'PCS';
};

const resolveSalesUnitId = async (body = {}) => {
  const unitText = normalizeText(body.salesUnit || body.sunit || body.SUNIT || body.unitCode || body.unit || body.uom) || 'PCS';
  const unit = await prisma.unitOfMeasurement.findFirst({
    where: {
      OR: [
        { unitCode: { equals: unitText, mode: 'insensitive' } },
        { unitName: { equals: unitText, mode: 'insensitive' } }
      ]
    },
    select: { id: true }
  });
  if (unit) return unit.id;

  const unitCode = buildUnitCode(unitText);
  const existingByCode = await prisma.unitOfMeasurement.findFirst({
    where: { unitCode: { equals: unitCode, mode: 'insensitive' } },
    select: { id: true }
  });
  if (existingByCode) return existingByCode.id;

  const created = await prisma.unitOfMeasurement.create({
    data: {
      unitCode,
      unitName: String(unitText).trim().toUpperCase(),
      description: 'Auto-created from sales order import',
      decimalPlaces: ['KG', 'LTR', 'MTR'].includes(unitCode) ? 2 : 0,
      isBaseUnit: true,
      conversionFactor: 1
    },
    select: { id: true }
  });
  return created.id;
};

const resolveSalesGstId = async (body = {}) => {
  const hsnCode = normalizeText(body.hsnCode || body.itemHsnCode || body.gstCode || body.HSN_CODE || body.HSN);
  const hsnName = normalizeText(body.hsnName || body.itemHsnName || body.gstName || body.HSN_NAME);
  if (!hsnCode && !hsnName) return null;

  const existing = hsnName
    ? await prisma.gSTRate.findFirst({ where: { hsnName: { equals: hsnName, mode: 'insensitive' } }, orderBy: { createdAt: 'desc' }, select: { id: true } })
    : await prisma.gSTRate.findFirst({ where: { hsnCode: { equals: hsnCode, mode: 'insensitive' } }, orderBy: { createdAt: 'desc' }, select: { id: true } });
  if (existing) return existing.id;

  const rate = normalizeNumber(body.igstRate || body.gstRate || body.taxRate || body.TAX_RATE, 18);
  const created = await prisma.gSTRate.create({
    data: {
      type: 'IGST',
      rateName: hsnName || hsnCode,
      rate,
      hsnCode,
      hsnName,
      sgstRate: normalizeNumber(body.sgstRate, rate / 2),
      cgstRate: normalizeNumber(body.cgstRate, rate / 2),
      igstRate: rate,
      status: 'Active'
    },
    select: { id: true }
  });
  return created.id;
};

const buildFinishedItemData = async (body, payload, existing = {}) => {
  const quantity = normalizeNumber(payload.quantity, 0);
  const grossWeight = normalizeNumber(body.grossWeight || body.grWt || body.GR_WT, 0);
  const productWeightKg = normalizeNumber(body.productWeightKg || body.unitWeight || body.utWt || body.UT_WT, quantity > 0 && grossWeight > 0 ? grossWeight / quantity : existing.costingWeightKg || 0);
  return {
    itemCode: payload.productItemCode || existing.itemCode,
    itemName: payload.productName || existing.itemName,
    itemType: 'FINISHED',
    unitId: await resolveSalesUnitId(body),
    gstId: await resolveSalesGstId(body) || existing.gstId || null,
    description: normalizeText(body.description || body.productDetail || body.prodDetail || body.PROD_DETAIL) || existing.description || null,
    minStockLevel: normalizeNumber(body.minStockLevel || body.minimumStock || body.MIN_STOCK, existing.minStockLevel || 0),
    maxStockLevel: normalizeNumber(body.maxStockLevel || body.maximumStock || body.MAX_STOCK, existing.maxStockLevel || 0),
    batchNumberEnabled: true,
    defaultBatchNo: normalizeText(body.defaultBatchNo || body.batchNo || body.BATCH_NO) || existing.defaultBatchNo || null,
    imageUrl: existing.imageUrl || null,
    costingDepartmentType: existing.costingDepartmentType || null,
    costingMaterialName: normalizeText(body.costingMaterialName || body.materialName) || existing.costingMaterialName || payload.productName,
    costingDensity: normalizeNumber(body.costingDensity, existing.costingDensity || 0),
    costingWeightKg: productWeightKg,
    costingUpdatedAt: productWeightKg ? new Date() : existing.costingUpdatedAt
  };
};

const upsertFinishedGoodItem = async (body, payload) => {
  if (!payload.productName) return null;
  const itemCode = payload.productItemCode;
  let item = itemCode
    ? await prisma.item.findFirst({ where: { itemCode: { equals: itemCode, mode: 'insensitive' } } })
    : null;

  if (!item) {
    item = await prisma.item.findFirst({
      where: {
        itemName: { equals: payload.productName, mode: 'insensitive' },
        itemType: 'FINISHED'
      }
    });
  }

  if (item) {
    const data = await buildFinishedItemData(body, payload, item);
    const updated = await prisma.item.update({
      where: { id: item.id },
      data: {
        itemName: data.itemName,
        itemType: 'FINISHED',
        unitId: data.unitId,
        gstId: data.gstId,
        description: data.description,
        minStockLevel: data.minStockLevel,
        maxStockLevel: data.maxStockLevel,
        batchNumberEnabled: data.batchNumberEnabled,
        defaultBatchNo: data.defaultBatchNo,
        costingMaterialName: data.costingMaterialName,
        costingDensity: data.costingDensity,
        costingWeightKg: data.costingWeightKg,
        costingUpdatedAt: data.costingUpdatedAt
      },
      select: { id: true, itemCode: true, itemName: true, description: true, costingWeightKg: true }
    });
    return updated;
  }

  const code = itemCode || `FG-${Date.now().toString(36).toUpperCase()}`;
  const data = await buildFinishedItemData(body, { ...payload, productItemCode: code }, {});
  const created = await prisma.item.create({
    data,
    select: { id: true, itemCode: true, itemName: true, description: true, costingWeightKg: true }
  });
  return created;
};

const enrichProductLink = async (body, payload) => {
  const productItemId = normalizeText(body.productItemId || body.productId || body.itemId || payload.productItemId);
  let item = null;

  if (productItemId) {
    item = await prisma.item.findUnique({
      where: { id: productItemId },
      select: { id: true, itemCode: true, itemName: true, description: true, costingWeightKg: true }
    });
  }

  if (!item && payload.productItemCode) {
    item = await prisma.item.findFirst({
      where: { itemCode: { equals: payload.productItemCode, mode: 'insensitive' } },
      select: { id: true, itemCode: true, itemName: true, description: true, costingWeightKg: true }
    });
  }

  if (!item && payload.productName) {
    item = await prisma.item.findFirst({
      where: {
        itemName: { equals: payload.productName, mode: 'insensitive' },
        itemType: 'FINISHED'
      },
      select: { id: true, itemCode: true, itemName: true, description: true, costingWeightKg: true }
    });
  }

  if (!item) {
    item = await upsertFinishedGoodItem(body, payload);
  } else {
    item = await upsertFinishedGoodItem(body, { ...payload, productItemId: item.id, productItemCode: item.itemCode, productName: item.itemName }) || item;
  }

  const productWeightKg = normalizeNumber(
    body.productWeightKg,
    normalizeNumber(item?.costingWeightKg, payload.productWeightKg || 0)
  );

  const enrichedPayload = {
    ...payload,
    productItemId: item?.id || payload.productItemId || null,
    productItemCode: item?.itemCode || payload.productItemCode || null,
    productName: payload.productName || item?.itemName || '',
    productWeightKg,
    totalWeightKg: productWeightKg * normalizeNumber(payload.quantity, 0)
  };
  return {
    ...enrichedPayload,
    remarks: syncSalesOrderItemMeta(enrichedPayload.remarks, enrichedPayload, item)
  };
};

const resolveCustomerLink = async (body, payload) => {
  const incomingCustomerId = normalizeText(body.customerId);
  if (incomingCustomerId) {
    const existingById = await prisma.customer.findUnique({
      where: { id: incomingCustomerId },
      select: { id: true }
    });
    if (existingById) return existingById.id;
  }

  const customerCode = payload.customerCode || buildCustomerCode(payload.customerName);
  const existingByCode = await prisma.customer.findUnique({
    where: { customerCode },
    select: { id: true }
  });
  if (existingByCode) {
    await prisma.customer.update({
      where: { id: existingByCode.id },
      data: mergeCustomerMasterData(body, payload)
    });
    return existingByCode.id;
  }

  const existingByName = await prisma.customer.findFirst({
    where: { companyName: { equals: payload.customerName, mode: 'insensitive' } },
    select: { id: true }
  });
  if (existingByName) {
    await prisma.customer.update({
      where: { id: existingByName.id },
      data: mergeCustomerMasterData(body, payload)
    });
    return existingByName.id;
  }

  const customer = await prisma.customer.create({
    data: buildCustomerMasterData(body, payload, customerCode)
  });
  return customer.id;
};

const generateOrderNo = async () => {
  const lastOrder = await prisma.salesOrder.findFirst({
    where: { orderNo: { startsWith: 'SO' } },
    orderBy: { createdAt: 'desc' },
    select: { orderNo: true }
  });

  const lastNumber = lastOrder?.orderNo ? Number(lastOrder.orderNo.replace(/\D/g, '')) : 0;
  return `SO${String(lastNumber + 1).padStart(5, '0')}`;
};

const emitUpdate = (req, payload) => {
  req.app.get('io')?.emit('sales:updated', payload);
};

const getSalesOrders = async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim().toUpperCase();
    const and = [];

    if (search) {
      and.push({
        OR: [
          { orderNo: { contains: search, mode: 'insensitive' } },
          { customerName: { contains: search, mode: 'insensitive' } },
          { productName: { contains: search, mode: 'insensitive' } },
          { assignedTo: { contains: search, mode: 'insensitive' } }
        ]
      });
    }

    if (status && status !== 'ALL') {
      and.push({ status });
    }

    const orders = await prisma.salesOrder.findMany({
      where: and.length ? { AND: and } : {},
      include: { customer: true },
      orderBy: [{ createdAt: 'desc' }]
    });

    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createSalesOrder = async (req, res) => {
  try {
    let payload = buildPayload(req.body);
    payload = await enrichProductLink(req.body, payload);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const customerId = await resolveCustomerLink(req.body, payload);
    const orderNo = await generateOrderNo();
    const order = await prisma.salesOrder.create({
      data: {
        ...payload,
        customerId,
        orderNo
      }
    });

    emitUpdate(req, { type: 'created', orderNo: order.orderNo });
    res.status(201).json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const importSalesOrders = async (req, res) => {
  try {
    const rows = Array.isArray(req.body) ? req.body : Array.isArray(req.body.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ success: false, message: 'Import rows nahi mile' });

    const created = [];
    const errors = [];
    for (let index = 0; index < rows.length; index += 1) {
      try {
        let payload = buildPayload(rows[index]);
        payload = await enrichProductLink(rows[index], payload);
        const validationError = validatePayload(payload);
        if (validationError) throw new Error(validationError);
        const customerId = await resolveCustomerLink(rows[index], payload);
        const orderNo = await generateOrderNo();
        const order = await prisma.salesOrder.create({ data: { ...payload, customerId, orderNo } });
        created.push(order);
      } catch (error) {
        errors.push({ row: index + 2, message: error.message });
      }
    }

    if (errors.length) {
      const payload = {
        success: created.length > 0,
        message: `${created.length} imported, ${errors.length} failed`,
        data: created,
        count: created.length,
        errors
      };
      if (created.length > 0) {
        emitUpdate(req, { type: 'imported', count: created.length, errors: errors.length });
        return res.status(207).json(payload);
      }
      return res.status(400).json(payload);
    }

    emitUpdate(req, { type: 'imported', count: created.length });
    res.status(201).json({ success: true, data: created, count: created.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateSalesOrder = async (req, res) => {
  try {
    let payload = buildPayload(req.body);
    payload = await enrichProductLink(req.body, payload);
    const validationError = validatePayload(payload);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const existing = await prisma.salesOrder.findUnique({
      where: { id: req.params.id },
      select: { orderDate: true }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Sales order not found' });

    const order = await prisma.salesOrder.update({
      where: { id: req.params.id },
      data: {
        ...payload,
        customerId: await resolveCustomerLink(req.body, payload),
        orderDate: payload.orderDate || existing.orderDate
      }
    });

    emitUpdate(req, { type: 'updated', orderNo: order.orderNo });
    res.json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteSalesOrder = async (req, res) => {
  try {
    const order = await prisma.salesOrder.delete({
      where: { id: req.params.id }
    });

    emitUpdate(req, { type: 'deleted', orderNo: order.orderNo });
    res.json({ success: true, message: 'Sales order deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getSalesDashboard = async (req, res) => {
  try {
    const orders = await prisma.salesOrder.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyBookings = monthNames.map((month) => ({ month, orders: 0, value: 0 }));
    const statusMap = new Map([
      ['OPEN', 0],
      ['CONFIRMED', 0],
      ['IN_PRODUCTION', 0],
      ['READY_TO_DISPATCH', 0],
      ['DISPATCHED', 0],
      ['CLOSED', 0],
      ['ON_HOLD', 0]
    ]);
    const customerMap = new Map();

    let bookedValue = 0;
    let currentMonthValue = 0;
    let openOrders = 0;
    let readyToDispatch = 0;
    let overdueOrders = 0;
    let fulfilledOrders = 0;

    orders.forEach((order) => {
      const status = order.status || 'OPEN';
      const amount = Number(order.totalAmount || 0);
      const orderDate = new Date(order.orderDate);
      const dueDate = order.dueDate ? new Date(order.dueDate) : null;

      bookedValue += amount;
      statusMap.set(status, (statusMap.get(status) || 0) + 1);
      customerMap.set(order.customerName, (customerMap.get(order.customerName) || 0) + amount);

      if (orderDate.getFullYear() === now.getFullYear()) {
        monthlyBookings[orderDate.getMonth()].orders += 1;
        monthlyBookings[orderDate.getMonth()].value += amount;
      }

      if (orderDate >= startOfMonth) {
        currentMonthValue += amount;
      }

      if (ACTIVE_STATUSES.includes(status)) {
        openOrders += 1;
      }

      if (status === 'READY_TO_DISPATCH') {
        readyToDispatch += 1;
      }

      if (dueDate && dueDate < today && ACTIVE_STATUSES.includes(status)) {
        overdueOrders += 1;
      }

      if (status === 'DISPATCHED' || status === 'CLOSED') {
        fulfilledOrders += 1;
      }
    });

    const statusMix = Array.from(statusMap.entries())
      .filter(([, value]) => value > 0)
      .map(([name, value]) => ({ name: name.replace(/_/g, ' '), value }));

    const topCustomers = Array.from(customerMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value]) => ({ name, value }));

    const upcomingDispatches = orders
      .filter((order) => order.dueDate && ACTIVE_STATUSES.includes(order.status || 'OPEN'))
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 5);

    res.json({
      success: true,
      data: {
        overview: {
          totalOrders: orders.length,
          openOrders,
          readyToDispatch,
          overdueOrders,
          bookedValue,
          currentMonthValue,
          averageOrderValue: orders.length ? bookedValue / orders.length : 0,
          fulfillmentRate: orders.length ? Math.round((fulfilledOrders / orders.length) * 100) : 0
        },
        charts: {
          monthlyBookings,
          statusMix,
          topCustomers
        },
        lists: {
          upcomingDispatches,
          recentOrders: orders.slice(0, 6)
        }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getSalesOrders,
  createSalesOrder,
  updateSalesOrder,
  deleteSalesOrder,
  importSalesOrders,
  getSalesDashboard
};
