const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect } = require('../middleware/auth');
const { generateUniqueCode } = require('../utils/codeGenerator');
const prisma = new PrismaClient();

router.use(protect);

const cleanId = (value) => {
  const id = String(value || '').trim();
  return id || null;
};

const cleanText = (value) => String(value ?? '').trim();
const pickFirst = (...values) => values.find(value => cleanText(value) !== '');

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const openQtyForIndentItem = (item) => Math.max(
  0,
  number(item.requestQty) - number(item.shortQty) - number(item.closedQty)
);

const getCreator = (req) => req.user?.id || req.user?.name || 'SYSTEM';

const getMovementUserEmployee = async (tx, req, fallbackEmployeeId) => {
  if (req.user?.employee?.id) return req.user.employee;
  if (req.user?.id) {
    const employee = await tx.employee.findFirst({ where: { userId: req.user.id } });
    if (employee) return employee;
  }
  if (fallbackEmployeeId) {
    const employee = await tx.employee.findUnique({ where: { id: fallbackEmployeeId } });
    if (employee) return employee;
  }
  fail('Material issue ke liye issuing employee current user se map nahi hai.', 409);
};

const findFloorStore = async (tx, requestedStoreId, workOrder) => {
  if (requestedStoreId) {
    const store = await tx.store.findUnique({ where: { id: requestedStoreId } });
    if (store) return store;
  }
  if (workOrder?.floorStoreId) {
    const store = await tx.store.findUnique({ where: { id: workOrder.floorStoreId } });
    if (store) return store;
  }
  return tx.store.findFirst({
    where: {
      isActive: true,
      OR: [
        { storeType: 'FLOOR' },
        { storeName: { contains: 'FLOOR', mode: 'insensitive' } }
      ]
    },
    orderBy: { createdAt: 'asc' }
  });
};

const buildFriendlyError = (error) => {
  if (error.statusCode) return { status: error.statusCode, message: error.message };
  if (error.code === 'P2003') {
    return { status: 400, message: 'Selected item or store record is invalid. Please refresh and select again.' };
  }
  if (error.code === 'P2025') {
    return { status: 404, message: 'Selected stock batch was not found. Please refresh and try again.' };
  }
  return { status: 500, message: error.message || 'Inventory transaction failed.' };
};

const fail = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

const ensurePositiveQuantity = (value) => {
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity <= 0) fail('Transaction quantity must be greater than zero.');
  return quantity;
};

const findStoreByReference = async (tx, ...values) => {
  const value = pickFirst(...values);
  if (!value) return null;
  const text = cleanText(value);
  return tx.store.findFirst({
    where: {
      OR: [
        { id: text },
        { storeCode: { equals: text, mode: 'insensitive' } },
        { storeName: { equals: text, mode: 'insensitive' } }
      ]
    }
  });
};

const findProductByReference = async (tx, body = {}) => {
  const productId = cleanId(body.productId);
  if (productId) return tx.product.findUnique({ where: { id: productId }, include: { item: true, store: true } });

  const barcode = pickFirst(body.productBarcode, body.barcode, body.batchBarcode);
  if (barcode) {
    const product = await tx.product.findUnique({
      where: { barcode: cleanText(barcode) },
      include: { item: true, store: true }
    });
    if (product) return product;
  }

  const itemKey = pickFirst(body.itemCode, body.sku, body.code);
  const batchNo = pickFirst(body.batchNo, body.batchNumber, body.batchReference, body.defaultBatchNo);
  const store = await findStoreByReference(
    tx,
    body.storeId,
    body.storeCode,
    body.warehouseCode,
    body.storeName,
    body.warehouseName,
    body.fromStoreId,
    body.fromStoreCode,
    body.sourceStoreCode,
    body.fromStoreName,
    body.sourceWarehouse,
    body.toStoreId,
    body.toStoreCode,
    body.destinationStoreCode,
    body.toStoreName,
    body.destinationWarehouse
  );

  if (!itemKey && !batchNo) return null;
  return tx.product.findFirst({
    where: {
      ...(batchNo ? { batchNo: { equals: cleanText(batchNo), mode: 'insensitive' } } : {}),
      ...(store?.id ? { storeId: store.id } : {}),
      ...(itemKey ? { item: { itemCode: { equals: cleanText(itemKey), mode: 'insensitive' } } } : {})
    },
    include: { item: true, store: true },
    orderBy: { createdAt: 'desc' }
  });
};

const findOrCreateTargetProduct = async (tx, sourceProduct, toStoreId) => {
  let targetProduct = await tx.product.findFirst({
    where: {
      itemId: sourceProduct.itemId,
      storeId: toStoreId,
      batchNo: sourceProduct.batchNo || null
    }
  });

  if (targetProduct) return targetProduct;

  const barcode = await generateUniqueCode({
    prisma: tx,
    model: 'product',
    field: 'barcode',
    prefix: 'NX',
    length: 10
  });

  return tx.product.create({
    data: {
      itemId: sourceProduct.itemId,
      storeId: toStoreId,
      barcode,
      batchNo: sourceProduct.batchNo,
      mfgDate: sourceProduct.mfgDate,
      expDate: sourceProduct.expDate,
      quantity: 0,
      rate: sourceProduct.rate || 0,
      size: sourceProduct.size,
      remark: sourceProduct.remark
    }
  });
};

router.get('/indent-requests', async (req, res) => {
  try {
    const indentType = String(req.query.type || req.query.indentType || '').trim().toUpperCase();
    const indents = await prisma.indent.findMany({
      where: {
        status: 'APPROVED',
        isClosed: false,
        ...(indentType ? { indentType } : {}),
        requestMode: { in: ['INTERNAL_REQUESTED', 'BOTH_LEVEL'] }
      },
      include: {
        requestedBy: { select: { name: true, employeeCode: true, department: true } },
        items: { include: { item: { include: { unit: true, products: { select: { quantity: true } } } } } },
        purchaseOrders: { select: { poNo: true, status: true } },
        materialIssues: { select: { issueNo: true, status: true } }
      },
      orderBy: { approvalDate: 'desc' }
    });

    const data = indents
      .flatMap(indent => (indent.items || []).map(line => {
        const requestQty = openQtyForIndentItem(line);
        const stockInHand = number(line.item?.products?.reduce((sum, product) => sum + number(product.quantity), 0));
        const issueQty = Math.min(requestQty, stockInHand);
        const shortageQty = Math.max(0, requestQty - stockInHand);
        return {
          id: `${indent.id}-${line.id}`,
          indentId: indent.id,
          indentItemId: line.id,
          indentNo: indent.indentNo,
          indentType: indent.indentType,
          orderId: indent.orderId,
          sourceReferenceId: indent.sourceReferenceId,
          sourceReferenceType: indent.sourceReferenceType,
          requestMode: indent.requestMode,
          requestedBy: indent.requestedBy,
          itemId: line.itemId,
          item: line.item,
          requestQty,
          stockInHand,
          issueQty,
          shortageQty,
          lastVendor: line.lastVendor || '',
          lastPurchaseDate: line.lastPurchaseDate || null,
          lastPrice: number(line.lastPrice),
          unitCode: line.item?.unit?.unitCode || line.item?.unit?.unitName || 'UNITS',
          status: issueQty > 0 ? 'READY_TO_ISSUE' : 'PURCHASE_REQUIRED',
          purchaseOrders: indent.purchaseOrders,
          materialIssues: indent.materialIssues
        };
      }))
      .filter(row => row.requestQty > 0 && (row.issueQty > 0 || row.shortageQty > 0));

    res.json({ success: true, data });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const movementType = String(req.query.type || req.query.movementType || '').trim().toUpperCase();
    const where = ['IN', 'OUT', 'TRANSFER'].includes(movementType) ? { movementType } : {};
    const data = await prisma.stockMovement.findMany({
      where,
      include: { product: true, item: { include: { unit: true } }, fromStore: true, toStore: true },
      orderBy: { date: 'desc' }
    });
    res.json({ success: true, data });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const itemId = cleanId(req.body.itemId);
    const movementType = String(req.body.movementType || '').trim().toUpperCase();
    const bulkIssueItems = Array.isArray(req.body.items) ? req.body.items : [];
    const quantity = bulkIssueItems.length ? 0 : ensurePositiveQuantity(req.body.quantity);

    if (!['IN', 'OUT', 'TRANSFER'].includes(movementType)) fail('Please select a valid movement type.');

    const data = await prisma.$transaction(async (tx) => {
      const linkedIndentId = cleanId(req.body.indentId || req.body.productionDemandId);
      if (movementType === 'OUT' && linkedIndentId && bulkIssueItems.length) {
        const indent = await tx.indent.findUnique({
          where: { id: linkedIndentId },
          include: {
            requestedBy: true,
            items: true
          }
        });
        if (!indent) fail('Selected Production Demand nahi mili. Refresh karke dobara select karein.', 404);
        if (indent.indentType !== 'PRODUCTION') fail('Stock OUT se sirf Production Demand issue ho sakti hai.');
        if (indent.status !== 'APPROVED' || indent.isClosed) fail('Production Demand pehle Material Indent Approval se approve honi chahiye.');
        if (!indent.orderId) fail('Production Demand kisi Work Order se linked nahi hai.');

        const workOrder = await tx.workOrder.findUnique({
          where: { id: indent.orderId },
          select: { id: true, labStatus: true, status: true, floorStoreId: true }
        });
        if (!workOrder) fail('Linked Work Order nahi mila.', 404);
        if (workOrder.labStatus !== 'APPROVED') fail('Lab formula approval ke baad hi material floor ko issue hoga.');

        const toStore = await findStoreByReference(tx, req.body.toStoreId, req.body.toStoreCode, req.body.destinationStoreCode, req.body.toStoreName, req.body.destinationWarehouse);
        const destinationStore = await findFloorStore(tx, cleanId(req.body.toStoreId) || toStore?.id || null, workOrder);
        if (!destinationStore) fail('Production/Floor store nahi mila. Pehle Floor store create/select karein.', 409);

        const issueLines = [];
        for (const rawLine of bulkIssueItems) {
          const indentItemId = cleanId(rawLine.indentItemId || rawLine.productionDemandItemId);
          const lineQty = ensurePositiveQuantity(rawLine.quantity || rawLine.issueQty);
          const indentLine = indent.items.find(line => line.id === indentItemId);
          if (!indentLine) fail('Selected Production Demand line nahi mili. Refresh karke dobara select karein.', 404);
          const openQty = openQtyForIndentItem(indentLine);
          if (lineQty > openQty) fail(`Demand balance se zyada issue nahi ho sakta. Balance: ${openQty}`);

          const selectedProduct = await findProductByReference(tx, {
            productId: rawLine.productId,
            itemCode: rawLine.itemCode,
            batchNo: rawLine.batchNo,
            fromStoreId: rawLine.fromStoreId
          });
          if (!selectedProduct) fail('Selected stock batch was not found. Please refresh and try again.', 404);
          const fromStore = await findStoreByReference(tx, rawLine.fromStoreId, rawLine.fromStoreCode, rawLine.fromStoreName);
          const fromStoreId = cleanId(rawLine.fromStoreId) || fromStore?.id || null;
          if (!fromStoreId) fail('Har material ke liye source store select karein.');
          if (selectedProduct.itemId !== indentLine.itemId) fail('Selected batch Production Demand item se match nahi ho raha.');
          if (selectedProduct.storeId !== fromStoreId) fail('Selected stock batch source warehouse se match nahi ho raha.');
          if (Number(selectedProduct.quantity || 0) < lineQty) fail(`Only ${selectedProduct.quantity || 0} stock available for ${selectedProduct.item?.itemName || 'selected batch'}.`);

          issueLines.push({ indentLine, selectedProduct, fromStoreId, quantity: lineQty, openQty });
        }

        if (!issueLines.length) fail('Issue ke liye kam se kam ek demand line select karein.');

        const employee = await getMovementUserEmployee(tx, req, indent.requestedById);
        const issueNo = await generateUniqueCode({
          prisma: tx,
          model: 'materialIssue',
          field: 'issueNo',
          prefix: 'ISS',
          separator: '-',
          length: 6
        });

        const createdIssue = await tx.materialIssue.create({
          data: {
            issueNo,
            woId: workOrder.id,
            indentId: indent.id,
            toStoreId: destinationStore.id,
            issuedById: employee.id,
            status: 'APPROVED',
            items: {
              create: issueLines.map(line => ({
                itemId: line.indentLine.itemId,
                fromStoreId: line.fromStoreId,
                issueQty: line.quantity
              }))
            }
          }
        });

        const createdMovements = [];
        for (const line of issueLines) {
          await tx.product.update({
            where: { id: line.selectedProduct.id },
            data: { quantity: { decrement: line.quantity } }
          });

          const targetProduct = await findOrCreateTargetProduct(tx, line.selectedProduct, destinationStore.id);
          await tx.product.update({
            where: { id: targetProduct.id },
            data: { quantity: { increment: line.quantity } }
          });

          await tx.indentItem.update({
            where: { id: line.indentLine.id },
            data: { closedQty: { increment: line.quantity } }
          });

          const movement = await tx.stockMovement.create({
            data: {
              productId: targetProduct.id,
              itemId: line.indentLine.itemId,
              fromStoreId: line.fromStoreId,
              toStoreId: destinationStore.id,
              movementType: 'TRANSFER',
              quantity: line.quantity,
              remark: String(req.body.remark || '').trim() || `Material Issue ${createdIssue.issueNo} against ${indent.indentNo}`,
              createdBy: getCreator(req)
            },
            include: { product: true, item: true, fromStore: true, toStore: true }
          });
          createdMovements.push(movement);
        }

        const nextLines = await tx.indentItem.findMany({ where: { indentId: indent.id } });
        const issuedByLine = new Map(issueLines.map(line => [line.indentLine.id, line.quantity]));
        const isFullyIssued = nextLines.every(line => Math.max(0, openQtyForIndentItem(line) - number(issuedByLine.get(line.id))) <= 0);
        if (isFullyIssued) {
          await tx.indent.update({
            where: { id: indent.id },
            data: {
              isClosed: true,
              approvalRemark: 'Closed automatically after full Stock OUT issue.'
            }
          });
        }

        await tx.workOrder.update({
          where: { id: workOrder.id },
          data: { floorStoreId: destinationStore.id, status: 'APPROVED' }
        });

        return createdMovements[0];
      }

      const selectedProduct = await findProductByReference(tx, req.body);
      if (!selectedProduct) fail('Selected stock batch was not found. Please refresh and try again.', 404);

      const fromStore = await findStoreByReference(tx, req.body.fromStoreId, req.body.fromStoreCode, req.body.sourceStoreCode, req.body.fromStoreName, req.body.sourceWarehouse, req.body.storeCode);
      const toStore = await findStoreByReference(tx, req.body.toStoreId, req.body.toStoreCode, req.body.destinationStoreCode, req.body.toStoreName, req.body.destinationWarehouse, req.body.storeCode);
      const fromStoreId = cleanId(req.body.fromStoreId) || fromStore?.id || null;
      const toStoreId = cleanId(req.body.toStoreId) || toStore?.id || null;

      if (movementType === 'IN' && !toStoreId) fail('Destination warehouse is required for stock IN.');
      if (movementType === 'OUT' && !fromStoreId) fail('Source warehouse is required for stock OUT.');
      if (movementType === 'TRANSFER' && (!fromStoreId || !toStoreId)) fail('Source and destination warehouses are required for transfer.');
      if (movementType === 'TRANSFER' && fromStoreId === toStoreId) fail('Source and destination warehouses cannot be same.');

      const resolvedItemId = itemId || selectedProduct.itemId;
      let movementProductId = selectedProduct.id;

      const linkedIndentItemId = cleanId(req.body.indentItemId || req.body.productionDemandItemId);
      if (movementType === 'OUT' && linkedIndentItemId) {
        const indentLine = await tx.indentItem.findUnique({
          where: { id: linkedIndentItemId },
          include: {
            indent: {
              include: {
                requestedBy: true,
                items: true
              }
            },
            item: true
          }
        });
        if (!indentLine || (linkedIndentId && indentLine.indentId !== linkedIndentId)) fail('Selected Production Demand line nahi mili. Refresh karke dobara select karein.', 404);
        const indent = indentLine.indent;
        if (indent.indentType !== 'PRODUCTION') fail('Stock OUT se sirf Production Demand issue ho sakti hai.');
        if (indent.status !== 'APPROVED' || indent.isClosed) fail('Production Demand pehle Material Indent Approval se approve honi chahiye.');
        if (!indent.orderId) fail('Production Demand kisi Work Order se linked nahi hai.');
        if (indentLine.itemId !== resolvedItemId || selectedProduct.itemId !== indentLine.itemId) fail('Selected batch Production Demand item se match nahi ho raha.');

        const openQty = openQtyForIndentItem(indentLine);
        if (quantity > openQty) fail(`Demand balance se zyada issue nahi ho sakta. Balance: ${openQty}`);
        if (selectedProduct.storeId !== fromStoreId) fail('Selected stock batch does not belong to the source warehouse.');
        if (Number(selectedProduct.quantity || 0) < quantity) fail(`Only ${selectedProduct.quantity || 0} stock available for this batch.`);

        const workOrder = await tx.workOrder.findUnique({
          where: { id: indent.orderId },
          select: { id: true, labStatus: true, status: true, floorStoreId: true }
        });
        if (!workOrder) fail('Linked Work Order nahi mila.', 404);
        if (workOrder.labStatus !== 'APPROVED') fail('Lab formula approval ke baad hi material floor ko issue hoga.');

        const destinationStore = await findFloorStore(tx, toStoreId, workOrder);
        if (!destinationStore) fail('Production/Floor store nahi mila. Pehle Floor store create/select karein.', 409);
        const employee = await getMovementUserEmployee(tx, req, indent.requestedById);
        const issueNo = await generateUniqueCode({
          prisma: tx,
          model: 'materialIssue',
          field: 'issueNo',
          prefix: 'ISS',
          separator: '-',
          length: 6
        });

        const createdIssue = await tx.materialIssue.create({
          data: {
            issueNo,
            woId: workOrder.id,
            indentId: indent.id,
            toStoreId: destinationStore.id,
            issuedById: employee.id,
            status: 'APPROVED',
            items: {
              create: [{
                itemId: indentLine.itemId,
                fromStoreId,
                issueQty: quantity
              }]
            }
          }
        });

        await tx.product.update({
          where: { id: selectedProduct.id },
          data: { quantity: { decrement: quantity } }
        });

        const targetProduct = await findOrCreateTargetProduct(tx, selectedProduct, destinationStore.id);
        await tx.product.update({
          where: { id: targetProduct.id },
          data: { quantity: { increment: quantity } }
        });

        await tx.indentItem.update({
          where: { id: indentLine.id },
          data: { closedQty: { increment: quantity } }
        });

        const nextLines = await tx.indentItem.findMany({ where: { indentId: indent.id } });
        const isFullyIssued = nextLines.every(line => (
          line.id === indentLine.id
            ? Math.max(0, openQtyForIndentItem(line) - quantity) <= 0
            : openQtyForIndentItem(line) <= 0
        ));
        if (isFullyIssued) {
          await tx.indent.update({
            where: { id: indent.id },
            data: {
              isClosed: true,
              approvalRemark: 'Closed automatically after full Stock OUT issue.'
            }
          });
        }

        await tx.workOrder.update({
          where: { id: workOrder.id },
          data: { floorStoreId: destinationStore.id, status: 'APPROVED' }
        });

        return tx.stockMovement.create({
          data: {
            productId: targetProduct.id,
            itemId: resolvedItemId,
            fromStoreId,
            toStoreId: destinationStore.id,
            movementType: 'TRANSFER',
            quantity,
            remark: String(req.body.remark || '').trim() || `Material Issue ${createdIssue.issueNo} against ${indent.indentNo}`,
            createdBy: getCreator(req)
          },
          include: { product: true, item: true, fromStore: true, toStore: true }
        });
      }

      if (movementType === 'IN') {
        const targetProduct = selectedProduct.storeId === toStoreId
          ? selectedProduct
          : await findOrCreateTargetProduct(tx, selectedProduct, toStoreId);

        await tx.product.update({
          where: { id: targetProduct.id },
          data: { quantity: { increment: quantity } }
        });
        movementProductId = targetProduct.id;
      }

      if (movementType === 'OUT') {
        if (selectedProduct.storeId !== fromStoreId) fail('Selected stock batch does not belong to the source warehouse.');
        if (Number(selectedProduct.quantity || 0) < quantity) fail(`Only ${selectedProduct.quantity || 0} stock available for this batch.`);

        await tx.product.update({
          where: { id: selectedProduct.id },
          data: { quantity: { decrement: quantity } }
        });
      }

      if (movementType === 'TRANSFER') {
        if (selectedProduct.storeId !== fromStoreId) fail('Selected stock batch does not belong to the source warehouse.');
        if (Number(selectedProduct.quantity || 0) < quantity) fail(`Only ${selectedProduct.quantity || 0} stock available for this batch.`);

        const targetProduct = await findOrCreateTargetProduct(tx, selectedProduct, toStoreId);

        await tx.product.update({
          where: { id: selectedProduct.id },
          data: { quantity: { decrement: quantity } }
        });
        await tx.product.update({
          where: { id: targetProduct.id },
          data: { quantity: { increment: quantity } }
        });
      }

      return tx.stockMovement.create({
        data: {
          productId: movementProductId,
          itemId: resolvedItemId,
          fromStoreId: movementType === 'IN' ? null : fromStoreId,
          toStoreId: movementType === 'OUT' ? null : toStoreId,
          movementType,
          quantity,
          remark: String(req.body.remark || '').trim() || null,
          createdBy: getCreator(req)
        },
        include: { product: true, item: true, fromStore: true, toStore: true }
      });
    });

    req.app.get('io')?.emit('inventory:movement', { movementType, productId: data.productId, quantity });
    res.status(201).json({ success: true, data });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.stockMovement.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    const friendly = buildFriendlyError(error);
    res.status(friendly.status).json({ success: false, message: friendly.message });
  }
});

module.exports = router;
