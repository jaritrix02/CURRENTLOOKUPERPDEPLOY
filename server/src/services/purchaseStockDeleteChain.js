const EPSILON = 0.0001;

const buildHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const sumQty = (rows = []) => rows.reduce((sum, row) => sum + number(row.quantity), 0);

const sourceMovementFilter = (productId) => ({
  productId,
  movementType: 'IN'
});

const downstreamMovementFilter = (productId) => ({
  productId,
  movementType: { in: ['OUT', 'TRANSFER'] }
});

const findFallbackPurchaseBill = async (tx, product) => {
  if (product.purchaseBillId) {
    return tx.purchaseBill.findUnique({
      where: { id: product.purchaseBillId },
      select: { id: true, billNo: true, invoiceNo: true, qty: true, status: true }
    });
  }

  if (!product.batchNo) return null;

  const bills = await tx.purchaseBill.findMany({
    where: {
      itemId: product.itemId,
      batchNo: product.batchNo,
      status: { not: 'REJECTED' }
    },
    select: { id: true, billNo: true, invoiceNo: true, qty: true, status: true }
  });

  return bills.length === 1 ? bills[0] : null;
};

const assertProductCanBeDeleted = async (tx, productId) => {
  const product = await tx.product.findUnique({
    where: { id: productId },
    include: {
      item: { select: { itemName: true, itemCode: true } },
      purchaseBill: { select: { id: true, billNo: true, invoiceNo: true, qty: true, status: true } },
      itemOpenings: { select: { id: true, openingNo: true, quantity: true } },
      stockMovements: { select: { id: true, movementType: true, quantity: true, remark: true } }
    }
  });
  if (!product) throw buildHttpError('Stock batch record nahi mila.', 404);

  const downstreamMovements = product.stockMovements.filter(movement => (
    movement.movementType === 'OUT' || movement.movementType === 'TRANSFER'
  ));
  if (downstreamMovements.length) {
    throw buildHttpError(
      `Stock delete blocked. ${product.item?.itemName || product.barcode} ka material issue/transfer me use ho chuka hai. Pehle linked usage delete/reverse karein.`,
      409
    );
  }

  const sourceQtyFromMovement = sumQty(product.stockMovements.filter(movement => movement.movementType === 'IN'));
  const sourceQtyFromOpening = sumQty(product.itemOpenings);
  const sourceQtyFromBill = number(product.purchaseBill?.qty);
  const sourceQty = Math.max(sourceQtyFromMovement, sourceQtyFromOpening, sourceQtyFromBill);

  if (sourceQty > 0 && number(product.quantity) + EPSILON < sourceQty) {
    throw buildHttpError(
      `Stock delete blocked. ${product.item?.itemName || product.barcode} ka stock partially use ho chuka hai. Source qty ${sourceQty}, balance ${number(product.quantity)} hai.`,
      409
    );
  }

  const purchaseBill = product.purchaseBill || await findFallbackPurchaseBill(tx, product);
  return { product, purchaseBill };
};

const deleteProductWithPurchaseChain = async (tx, productId) => {
  const { product, purchaseBill } = await assertProductCanBeDeleted(tx, productId);
  const sourceMovementIds = product.stockMovements
    .filter(movement => movement.movementType === 'IN')
    .map(movement => movement.id);

  if (sourceMovementIds.length) {
    await tx.stockMovement.deleteMany({ where: { id: { in: sourceMovementIds } } });
  } else {
    await tx.stockMovement.deleteMany({ where: sourceMovementFilter(product.id) });
  }

  if (product.itemOpenings.length) {
    await tx.itemOpening.deleteMany({ where: { productId: product.id } });
  }

  await tx.product.delete({ where: { id: product.id } });

  if (purchaseBill?.id) {
    const remainingLinkedStock = await tx.product.count({ where: { purchaseBillId: purchaseBill.id } });
    const movementReferences = [purchaseBill.billNo, purchaseBill.invoiceNo].filter(Boolean);
    const remainingBillMovements = movementReferences.length
      ? await tx.stockMovement.count({
          where: { OR: movementReferences.map(text => ({ remark: { contains: text } })) }
        })
      : 0;

    if (remainingLinkedStock === 0 && remainingBillMovements === 0) {
      await tx.purchaseBill.delete({ where: { id: purchaseBill.id } });
    }
  }

  return { product, purchaseBill };
};

const deleteProductsWithPurchaseChain = async (prisma, ids) => {
  let deleted = 0;
  await prisma.$transaction(async (tx) => {
    for (const id of ids) {
      await deleteProductWithPurchaseChain(tx, id);
      deleted += 1;
    }
  }, { timeout: 120000 });
  return deleted;
};

module.exports = {
  buildHttpError,
  downstreamMovementFilter,
  deleteProductWithPurchaseChain,
  deleteProductsWithPurchaseChain
};
