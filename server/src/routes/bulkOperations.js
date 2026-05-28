const express = require('express');
const { prisma } = require('../db');
const { protect } = require('../middleware/auth');
const { resolvePermission } = require('../services/moduleCatalog');
const { deleteProductsWithPurchaseChain } = require('../services/purchaseStockDeleteChain');

const router = express.Router();
router.use(protect);

const normalizeEndpoint = (value = '') => {
  const raw = String(value || '').trim().replace(/^\/api\/?/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  return `/${raw}`;
};

const cleanIds = (ids = []) => [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id || '').trim()).filter(Boolean))];

const chunk = (items, size = 1000) => {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
};

const toIdWhere = (ids, all, extraWhere = {}) => {
  if (ids.length) return { ...extraWhere, id: { in: ids } };
  if (all) return extraWhere;
  throw new Error('No records selected');
};

const resolveModuleName = (moduleName, filters = {}) => (
  typeof moduleName === 'function' ? moduleName(filters) : moduleName
);

const assertCanDeleteMany = (req, config, filters = {}) => {
  if (req.user.role === 'ADMIN') return;
  if (config.adminOnly) {
    const error = new Error('Admin access only');
    error.statusCode = 403;
    throw error;
  }

  const modules = Array.isArray(config.moduleName)
    ? config.moduleName
    : [resolveModuleName(config.moduleName, filters)];
  const allowed = modules.some(moduleName => resolvePermission(req.user.permissions, moduleName)?.canDeleteMulti);
  if (!allowed) {
    const error = new Error(`No deleteMulti permission for ${modules.filter(Boolean).join(' or ') || 'this page'}`);
    error.statusCode = 403;
    throw error;
  }
};

const itemWhere = (filters = {}) => {
  const type = filters.itemType || filters.type;
  return type ? { itemType: type === 'FINISHED_GOOD' ? 'FINISHED' : type } : {};
};

const indentWhere = (filters = {}) => (
  filters.type ? { indentType: filters.type } : {}
);

const qcWhere = (filters = {}) => (
  filters.stage ? { stage: filters.stage === 'RAW_MATERIAL_TEST' ? 'RAW_MATERIAL' : filters.stage } : {}
);

const itemOpeningWhere = (filters = {}) => (
  filters.category ? { category: filters.category } : {}
);

const collectIds = async (model, where) => {
  const rows = await prisma[model].findMany({ where, select: { id: true } });
  return rows.map(row => row.id);
};

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const qty3 = (value) => Number(number(value).toFixed(3));

const recalculateGrnQcTotals = async (tx, grnId) => {
  if (!grnId) return;
  const inspections = await tx.incomingInspection.findMany({
    where: { grnId },
    select: { status: true, acceptedQty: true, rejectedQty: true }
  });
  const acceptedQty = qty3(inspections
    .filter(inspection => inspection.status === 'APPROVED')
    .reduce((sum, inspection) => sum + number(inspection.acceptedQty), 0));
  const rejectedQty = qty3(inspections
    .filter(inspection => inspection.status !== 'PENDING')
    .reduce((sum, inspection) => sum + number(inspection.rejectedQty), 0));
  await tx.gRN.update({ where: { id: grnId }, data: { acceptedQty, rejectedQty } });
};

const recalculatePurchaseOrderStatus = async (tx, poId) => {
  if (!poId) return;
  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: {
      items: true,
      grns: {
        where: { status: 'APPROVED' },
        include: { incomingInspections: true }
      }
    }
  });
  if (!po || !['APPROVED', 'COMPLETED'].includes(po.status)) return;
  const acceptedByItem = new Map();
  po.grns.forEach(grn => {
    (grn.incomingInspections || []).forEach(inspection => {
      if (inspection.status !== 'APPROVED' || !inspection.itemId) return;
      acceptedByItem.set(inspection.itemId, (acceptedByItem.get(inspection.itemId) || 0) + number(inspection.acceptedQty));
    });
  });
  const fullyAccepted = po.items.length > 0 && po.items.every(item => (
    (acceptedByItem.get(item.itemId) || 0) + 0.0001 >= number(item.qty)
  ));
  const nextStatus = fullyAccepted ? 'COMPLETED' : 'APPROVED';
  if (po.status !== nextStatus) await tx.purchaseOrder.update({ where: { id: poId }, data: { status: nextStatus } });
};

const deleteGatePasses = async (where) => {
  const ids = await collectIds('gatePass', where);
  if (!ids.length) return 0;

  const linkedGatePasses = await prisma.gatePass.findMany({
    where: { id: { in: ids }, grns: { some: { status: { not: 'REJECTED' } } } },
    select: {
      gatePassNo: true,
      grns: { where: { status: { not: 'REJECTED' } }, select: { grnNo: true } }
    }
  });

  if (linkedGatePasses.length) {
    const linkedText = linkedGatePasses.slice(0, 5).map(gate => {
      const grns = (gate.grns || []).map(grn => `GRN ${grn.grnNo || ''}`.trim()).join(', ');
      return `${gate.gatePassNo}${grns ? ` (${grns})` : ''}`;
    }).join(', ');
    const extra = linkedGatePasses.length > 5 ? ` aur ${linkedGatePasses.length - 5} more` : '';
    throw hierarchyBlocked(`Gate Pass delete blocked. Pehle linked GRN delete/reject karein: ${linkedText}${extra}.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const gatePassIds of chunk(ids)) {
      await tx.gatePass.deleteMany({ where: { id: { in: gatePassIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteGrns = async (where) => {
  const ids = await collectIds('gRN', where);
  if (!ids.length) return 0;

  const linkedGrns = await prisma.gRN.findMany({
    where: {
      id: { in: ids },
      OR: [
        { purchaseReturns: { some: {} } },
        { incomingInspections: { some: {} } },
        { qcReports: { some: {} } },
        { purchaseBills: { some: {} } }
      ]
    },
    select: {
      grnNo: true,
      status: true,
      purchaseReturns: { select: { returnNo: true } },
      incomingInspections: { select: { inspectionNo: true } },
      qcReports: { select: { qcNo: true } },
      purchaseBills: { select: { billNo: true } }
    }
  });

  if (linkedGrns.length) {
    const linkedText = linkedGrns.slice(0, 5).map(grn => {
      const stages = [
        ...(grn.purchaseReturns || []).map(item => `Return ${item.returnNo || ''}`.trim()),
        ...(grn.incomingInspections || []).map(item => `Inspection ${item.inspectionNo || ''}`.trim()),
        ...(grn.qcReports || []).map(item => `QC ${item.qcNo || ''}`.trim()),
        ...(grn.purchaseBills || []).map(item => `Bill ${item.billNo || ''}`.trim())
      ].filter(Boolean);
      return `${grn.grnNo}${stages.length ? ` (${stages.join(', ')})` : ''}`;
    }).join(', ');
    const extra = linkedGrns.length > 5 ? ` aur ${linkedGrns.length - 5} more` : '';
    throw hierarchyBlocked(`GRN delete blocked. Pehle linked child records/reversal complete karein: ${linkedText}${extra}.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const grnIds of chunk(ids)) {
      await tx.gRN.deleteMany({ where: { id: { in: grnIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const linkedPurchaseBillsForInspection = (inspection) => (
  (inspection?.grn?.purchaseBills || []).filter(bill => (
    bill.status !== 'REJECTED'
    && (!inspection.itemId || !bill.itemId || bill.itemId === inspection.itemId)
  ))
);

const deleteIncomingInspections = async (where) => {
  const ids = await collectIds('incomingInspection', where);
  if (!ids.length) return 0;

  const linkedInspections = await prisma.incomingInspection.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      inspectionNo: true,
      itemId: true,
      grn: {
        select: {
          id: true,
          poId: true,
          purchaseBills: { select: { billNo: true, itemId: true, status: true } }
        }
      }
    }
  });

  const blocked = linkedInspections
    .map(inspection => ({ inspection, bills: linkedPurchaseBillsForInspection(inspection) }))
    .filter(item => item.bills.length);

  if (blocked.length) {
    const linkedText = blocked.slice(0, 5).map(({ inspection, bills }) => {
      const billsText = bills.map(bill => `Bill ${bill.billNo || ''}`.trim()).join(', ');
      return `${inspection.inspectionNo}${billsText ? ` (${billsText})` : ''}`;
    }).join(', ');
    const extra = blocked.length > 5 ? ` aur ${blocked.length - 5} more` : '';
    throw hierarchyBlocked(`Incoming Inspection delete blocked. Pehle linked Purchase Bill reversal/delete karein: ${linkedText}${extra}.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const inspectionIds of chunk(ids)) {
      await tx.incomingInspection.deleteMany({ where: { id: { in: inspectionIds } } });
    }
    const affectedGrnIds = [...new Set(linkedInspections.map(inspection => inspection.grn?.id).filter(Boolean))];
    const affectedPoIds = [...new Set(linkedInspections.map(inspection => inspection.grn?.poId).filter(Boolean))];
    for (const grnId of affectedGrnIds) await recalculateGrnQcTotals(tx, grnId);
    for (const poId of affectedPoIds) await recalculatePurchaseOrderStatus(tx, poId);
  }, { timeout: 120000 });

  return ids.length;
};

const deletePurchaseBills = async (where) => {
  const ids = await collectIds('purchaseBill', where);
  if (!ids.length) return 0;

  const bills = await prisma.purchaseBill.findMany({
    where: { id: { in: ids } },
    select: { id: true, billNo: true, invoiceNo: true, status: true, stockProducts: { select: { barcode: true } } }
  });

  const stockLinkedBills = bills.filter(bill => (bill.stockProducts || []).length);
  if (stockLinkedBills.length) {
    const linkedText = stockLinkedBills.slice(0, 5).map(bill => `${bill.billNo || bill.invoiceNo || bill.id}`).join(', ');
    const extra = stockLinkedBills.length > 5 ? ` aur ${stockLinkedBills.length - 5} more` : '';
    throw hierarchyBlocked(`Purchase Bill delete blocked. Pehle linked stock batch delete karein: ${linkedText}${extra}.`);
  }

  const references = bills.flatMap(bill => [bill.billNo, bill.invoiceNo].filter(Boolean));
  if (references.length) {
    const linkedMovements = await prisma.stockMovement.findMany({
      where: {
        OR: references.map(text => ({ remark: { contains: text } }))
      },
      select: { remark: true }
    });
    if (linkedMovements.length) {
      throw hierarchyBlocked(`Purchase Bill delete blocked. Selected bill se ${linkedMovements.length} stock movement linked hai. Pehle reversal process karein.`);
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const billIds of chunk(ids)) {
      await tx.purchaseBill.deleteMany({ where: { id: { in: billIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteProducts = async (where) => {
  const ids = await collectIds('product', where);
  if (!ids.length) return 0;
  return deleteProductsWithPurchaseChain(prisma, ids);
};

const deletePurchaseOrders = async (where) => {
  const ids = await collectIds('purchaseOrder', where);
  if (!ids.length) return 0;

  const linkedPurchaseOrders = await prisma.purchaseOrder.findMany({
    where: {
      id: { in: ids },
      OR: [
        { gatePasses: { some: {} } },
        { grns: { some: {} } },
        { purchaseBills: { some: {} } }
      ]
    },
    select: {
      poNo: true,
      gatePasses: { select: { gatePassNo: true } },
      grns: { select: { grnNo: true } },
      purchaseBills: { select: { billNo: true } }
    }
  });

  if (linkedPurchaseOrders.length) {
    const linkedText = linkedPurchaseOrders.slice(0, 5).map(po => {
      const stages = [
        ...(po.gatePasses || []).map(item => `Gate Pass ${item.gatePassNo || ''}`.trim()),
        ...(po.grns || []).map(item => `GRN ${item.grnNo || ''}`.trim()),
        ...(po.purchaseBills || []).map(item => `Bill ${item.billNo || ''}`.trim())
      ].filter(Boolean);
      return `${po.poNo}${stages.length ? ` (${stages.join(', ')})` : ''}`;
    }).join(', ');
    const extra = linkedPurchaseOrders.length > 5 ? ` aur ${linkedPurchaseOrders.length - 5} more` : '';
    throw hierarchyBlocked(`Purchase Order delete blocked. Pehle linked child records delete karein: ${linkedText}${extra}.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const poIds of chunk(ids)) {
      await tx.purchaseOrder.deleteMany({ where: { id: { in: poIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteIndents = async (where) => {
  const ids = await collectIds('indent', where);
  if (!ids.length) return 0;

  const lockedStatusIndents = await prisma.indent.findMany({
    where: {
      id: { in: ids },
      status: { not: 'PENDING' }
    },
    select: { indentNo: true, status: true }
  });

  if (lockedStatusIndents.length) {
    const lockedText = lockedStatusIndents
      .slice(0, 5)
      .map(indent => `${indent.indentNo} (${indent.status})`)
      .join(', ');
    const extra = lockedStatusIndents.length > 5 ? ` aur ${lockedStatusIndents.length - 5} more` : '';
    throw hierarchyBlocked(`Indent delete blocked. Sirf Pending indent delete ho sakta hai. Pehle approval reopen karein: ${lockedText}${extra}.`);
  }

  const linkedIndents = await prisma.indent.findMany({
    where: {
      id: { in: ids },
      OR: [
        { purchaseOrders: { some: {} } },
        { materialIssues: { some: {} } }
      ]
    },
    select: {
      indentNo: true,
      purchaseOrders: { select: { poNo: true } },
      materialIssues: { select: { issueNo: true } }
    }
  });

  if (linkedIndents.length) {
    const linkedText = linkedIndents
      .slice(0, 5)
      .map(indent => {
        const stages = [
          ...(indent.purchaseOrders || []).map(po => `PO ${po.poNo || ''}`.trim()),
          ...(indent.materialIssues || []).map(issue => `Issue ${issue.issueNo || ''}`.trim())
        ].filter(Boolean);
        return `${indent.indentNo}${stages.length ? ` (${stages.join(', ')})` : ''}`;
      })
      .join(', ');
    const extra = linkedIndents.length > 5 ? ` aur ${linkedIndents.length - 5} more` : '';
    throw hierarchyBlocked(`Indent delete blocked. Pehle linked records delete karein: ${linkedText}${extra}.`);
  }

  await prisma.$transaction(async (tx) => {
    for (const indentIds of chunk(ids)) {
      await tx.indent.deleteMany({ where: { id: { in: indentIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteWorkOrders = async (where) => {
  const ids = await collectIds('workOrder', where);
  if (!ids.length) return 0;

  await prisma.$transaction(async (tx) => {
    for (const woIds of chunk(ids)) {
      const issues = await tx.materialIssue.findMany({ where: { woId: { in: woIds } }, select: { id: true } });
      const issueIds = issues.map(issue => issue.id);
      if (issueIds.length) {
        await tx.materialIssueItem.deleteMany({ where: { materialIssueId: { in: issueIds } } });
        await tx.materialIssue.deleteMany({ where: { id: { in: issueIds } } });
      }
      await tx.qCReport.deleteMany({ where: { woId: { in: woIds } } });
      await tx.workOrder.deleteMany({ where: { id: { in: woIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteMaterialIssues = async (where) => {
  const ids = await collectIds('materialIssue', where);
  if (!ids.length) return 0;

  await prisma.$transaction(async (tx) => {
    for (const issueIds of chunk(ids)) {
      await tx.materialIssueItem.deleteMany({ where: { materialIssueId: { in: issueIds } } });
      await tx.materialIssue.deleteMany({ where: { id: { in: issueIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const deleteCities = async (where) => (await prisma.city.deleteMany({ where })).count;

const hierarchyBlocked = (message) => {
  const error = new Error(message);
  error.statusCode = 409;
  error.code = 'DELETE_BLOCKED';
  return error;
};

const unitDeleteBlockedMessage = (itemCount) => (
  `Unit delete blocked. Selected unit(s) ${itemCount} item record(s) me use ho rahi hain. Pehle Item Master me linked item ka unit change karein ya item delete karein, phir unit delete karein.`
);

const formatDeleteFailure = (error, endpoint = '') => {
  const rawMessage = String(error?.message || '');
  const rawDetails = `${rawMessage} ${error?.code || ''} ${error?.meta?.field_name || ''}`;

  if (error?.statusCode) {
    return { status: error.statusCode, message: rawMessage || 'Delete failed' };
  }

  const isForeignKeyBlock = error?.code === 'P2003'
    || rawDetails.includes('foreign key constraint')
    || rawDetails.includes('violates RESTRICT')
    || rawDetails.includes('violates foreign key constraint');

  if (isForeignKeyBlock) {
    if (endpoint === '/units' || rawDetails.includes('items_unitId_fkey') || rawDetails.includes('"units"')) {
      return {
        status: 409,
        message: 'Unit delete blocked. Ye unit Item Master me use ho rahi hai. Pehle linked item ka unit change karein ya item delete karein, phir unit delete karein.'
      };
    }

    return {
      status: 409,
      message: 'Delete blocked. Ye record kisi dusre record me use ho raha hai. Pehle linked records ko remove/update karein, phir delete karein.'
    };
  }

  return { status: 500, message: rawMessage || 'Bulk delete failed' };
};

const deleteStates = async (where) => {
  const ids = await collectIds('state', where);
  if (!ids.length) return 0;

  const cityCount = await prisma.city.count({ where: { stateId: { in: ids } } });
  if (cityCount > 0) {
    throw hierarchyBlocked(`State delete blocked. Pehle linked ${cityCount} city record(s) delete karein.`);
  }

  return (await prisma.state.deleteMany({ where: { id: { in: ids } } })).count;
};

const deleteCountries = async (where) => {
  const ids = await collectIds('country', where);
  if (!ids.length) return 0;

  const stateCount = await prisma.state.count({ where: { countryId: { in: ids } } });
  if (stateCount > 0) {
    throw hierarchyBlocked(`Country delete blocked. Pehle linked ${stateCount} state record(s) delete karein.`);
  }

  return (await prisma.country.deleteMany({ where: { id: { in: ids } } })).count;
};

const deleteUnits = async (where) => {
  const ids = await collectIds('unitOfMeasurement', where);
  if (!ids.length) return 0;

  const itemCount = await prisma.item.count({ where: { unitId: { in: ids } } });
  if (itemCount > 0) {
    throw hierarchyBlocked(unitDeleteBlockedMessage(itemCount));
  }

  return (await prisma.unitOfMeasurement.deleteMany({ where: { id: { in: ids } } })).count;
};

const deleteItemOpenings = async (where) => {
  const ids = await collectIds('itemOpening', where);
  if (!ids.length) return 0;

  await prisma.$transaction(async (tx) => {
    for (const openingIds of chunk(ids, 250)) {
      const openings = await tx.itemOpening.findMany({
        where: { id: { in: openingIds } },
        include: { product: true }
      });

      for (const opening of openings) {
        if (opening.productId) {
          const product = await tx.product.findUnique({ where: { id: opening.productId } });
          if (product && Number(product.quantity || 0) < Number(opening.quantity || 0)) {
            throw hierarchyBlocked(`Opening ${opening.openingNo} delete blocked. Product batch me sirf ${product.quantity || 0} stock bacha hai.`);
          }

          if (product) {
            await tx.product.update({
              where: { id: opening.productId },
              data: { quantity: { decrement: opening.quantity } }
            });
          }

          await tx.stockMovement.deleteMany({
            where: {
              productId: opening.productId,
              remark: { contains: opening.openingNo }
            }
          });
        }
      }

      await tx.itemOpening.deleteMany({ where: { id: { in: openingIds } } });
    }
  }, { timeout: 120000 });

  return ids.length;
};

const modelConfig = (moduleName, model, extra = {}) => ({
  moduleName,
  count: (where) => prisma[model].count({ where }),
  delete: async (where) => (await prisma[model].deleteMany({ where })).count,
  ...extra
});

const CONFIG = {
  '/locations/cities': modelConfig('masters_cities', 'city', { delete: deleteCities }),
  '/locations/states': modelConfig('masters_states', 'state', { delete: deleteStates }),
  '/locations/countries': modelConfig('masters_countries', 'country', { delete: deleteCountries }),
  '/tasks': modelConfig('admin_tasks', 'task'),
  '/ci/checklists': modelConfig('ci_checklists', 'checklistMaster'),
  '/ci/kaizens': modelConfig('ci_kaizens', 'kaizen'),
  '/ci/pokayokes': modelConfig('ci_pokayokes', 'pokaYoke'),
  '/costing': modelConfig('sales_costing', 'costingJob'),
  '/departments': modelConfig('hr_departments', 'department'),
  '/designations': modelConfig('hr_designations', 'designation'),
  '/employee-categories': modelConfig('hr_categories', 'employeeCategory'),
  '/movements': modelConfig('inventory_movements', 'stockMovement'),
  '/products': modelConfig('inventory_products', 'product', { delete: deleteProducts }),
  '/item-openings': modelConfig('inventory_item_opening', 'itemOpening', { buildFilterWhere: itemOpeningWhere, delete: deleteItemOpenings }),
  '/stores': modelConfig('inventory_stores', 'store'),
  '/machines': modelConfig('maintenance_machines', 'machine'),
  '/breakdowns': modelConfig('maintenance_breakdowns', 'breakdownReport'),
  '/qc-parameters': modelConfig('qc_parameters', 'qCParameter'),
  '/sales-orders': modelConfig('sales_orders', 'salesOrder'),
  '/purchase-bills': modelConfig('purchase_bills', 'purchaseBill', { delete: deletePurchaseBills }),
  '/purchase-returns': modelConfig('purchase_returns', 'purchaseReturn'),
  '/incoming-inspection': modelConfig('qc_raw_material', 'incomingInspection', { delete: deleteIncomingInspections }),
  '/items': modelConfig((filters = {}) => {
    const type = filters.itemType || filters.type;
    if (type === 'RAW_MATERIAL') return 'masters_raw_materials';
    if (type === 'SEMI_FINISHED') return 'masters_semi_finished';
    if (type === 'FINISHED' || type === 'FINISHED_GOOD') return 'masters_finished_goods';
    if (type === 'CONSUMABLE') return 'masters_consumables';
    if (type === 'FIXED_ASSET') return 'masters_fixed_assets';
    if (type === 'TOOLS_FIXTURES') return 'masters_tools_fixtures';
    if (type === 'MEASUREMENT_INSTRUMENT') return 'masters_measurement_instruments';
    if (type === 'SERVICE_ITEM') return 'masters_service_items';
    if (type === 'PACKING_MATERIAL') return 'masters_packing_materials';
    if (type === 'REPAIR_MAINTENANCE') return 'masters_repair_maintenance';
    if (type === 'CNC_TOOLING') return 'masters_cnc_tooling';
    if (type === 'VMC_TOOLING') return 'masters_vmc_tooling';
    if (type === 'TOOLING') return 'masters_tooling';
    if (type === 'WASTAGE_SCRAP') return 'masters_wastage_scrap';
    return 'masters_items';
  }, 'item', { buildFilterWhere: itemWhere }),
  '/gst': modelConfig('masters_gst', 'gSTRate'),
  '/terms': modelConfig('masters_terms', 'termsAndConditions'),
  '/units': modelConfig('masters_units', 'unitOfMeasurement', { delete: deleteUnits }),
  '/vendors': modelConfig(['masters_vendors', 'partners_vendors'], 'vendor'),
  '/indents': {
    moduleName: (filters) => filters.type === 'PRODUCTION' ? 'manufacturing_work_orders' : 'purchase_indent',
    buildFilterWhere: indentWhere,
    count: (where) => prisma.indent.count({ where }),
    delete: deleteIndents
  },
  '/purchase-orders': {
    moduleName: 'purchase_orders',
    count: (where) => prisma.purchaseOrder.count({ where }),
    delete: deletePurchaseOrders
  },
  '/gate-pass': {
    moduleName: ['purchase_gate_pass', 'gate_inward'],
    count: (where) => prisma.gatePass.count({ where }),
    delete: deleteGatePasses
  },
  '/grn': {
    moduleName: 'purchase_grn',
    count: (where) => prisma.gRN.count({ where }),
    delete: deleteGrns
  },
  '/manufacturing': {
    moduleName: 'manufacturing_work_orders',
    count: (where) => prisma.workOrder.count({ where }),
    delete: deleteWorkOrders
  },
  '/manufacturing/issue': {
    moduleName: 'manufacturing_material_issue',
    count: (where) => prisma.materialIssue.count({ where }),
    delete: deleteMaterialIssues
  },
  '/qc/reports': {
    moduleName: (filters) => {
      const stage = filters.stage === 'RAW_MATERIAL_TEST' ? 'RAW_MATERIAL' : filters.stage;
      if (stage === 'RAW_MATERIAL') return 'qc_raw_material';
      if (stage === 'SEMI_FINISHED') return 'qc_semi_finished';
      if (stage === 'PROCESS') return 'qc_process';
      if (stage === 'FINAL') return 'qc_final';
      return 'qc_process';
    },
    buildFilterWhere: qcWhere,
    count: (where) => prisma.qCReport.count({ where }),
    delete: async (where) => (await prisma.qCReport.deleteMany({ where })).count
  }
};

router.post('/delete', async (req, res) => {
  let endpoint = '';
  try {
    endpoint = normalizeEndpoint(req.body.endpoint);
    const config = CONFIG[endpoint];
    if (!config) return res.status(404).json({ success: false, message: 'Bulk delete is not configured for this page' });

    const ids = cleanIds(req.body.ids);
    const all = Boolean(req.body.all);
    const dryRun = Boolean(req.body.dryRun);
    const filters = req.body.filters && typeof req.body.filters === 'object' ? req.body.filters : {};
    assertCanDeleteMany(req, config, filters);

    const filterWhere = config.buildFilterWhere ? config.buildFilterWhere(filters) : {};
    const where = toIdWhere(ids, all || dryRun, filterWhere);
    const count = await config.count(where);
    if (dryRun) return res.json({ success: true, count });
    if (!count) return res.json({ success: true, deleted: 0 });

    const deleted = await config.delete(where);
    return res.json({ success: true, deleted });
  } catch (error) {
    const failure = formatDeleteFailure(error, endpoint);
    return res.status(failure.status).json({ success: false, message: failure.message, error: failure.message });
  }
});

module.exports = router;
