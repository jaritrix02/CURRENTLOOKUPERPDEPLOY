const { prisma } = require('../db');
const { generateUniqueCode } = require('../utils/codeGenerator');

const DEFAULT_ROUTE_PROCESSES = [
    { processName: 'KNEADER MIX', qcRequired: false },
    { processName: 'ROLLING', qcRequired: false },
    { processName: 'PACKING', qcRequired: false },
    { processName: 'QC PARAMETER CHECK', qcRequired: true }
];

const buildRouteProcesses = (processes, plannedQty) => {
    const source = Array.isArray(processes) && processes.length ? processes : DEFAULT_ROUTE_PROCESSES;
    return source
        .map((process, index) => {
            const processName = String(process.processName || process.name || '').trim().toUpperCase();
            return {
                processName,
                sequence: Number(process.sequence || index + 1),
                plannedQty: Number(process.plannedQty || plannedQty || 0),
                qcRequired: Boolean(process.qcRequired) || processName.includes('QC')
            };
        })
        .filter(process => process.processName);
};

const ensureEmployeeForUser = async (tx, user) => {
    const client = tx || prisma;
    let employee = await client.employee.findFirst({
        where: { OR: [{ id: user.id }, { userId: user.id }] }
    });

    if (employee) return employee;

    const code = await generateUniqueCode({
        prisma: client,
        model: 'employee',
        field: 'employeeCode',
        prefix: 'EMP',
        separator: '-',
        length: 6
    });

    return client.employee.create({
        data: {
            employeeCode: code,
            name: user.name || 'Admin',
            email: user.email,
            userId: user.id,
            department: 'GENERAL',
            designation: user.role || 'ADMIN',
            salary: 0,
            phone: '0000000000',
            joiningDate: new Date(),
            isActive: true
        }
    });
};

const getItemStockMap = async (client, itemIds = [], storeId = null) => {
    const cleanIds = [...new Set(itemIds.filter(Boolean))];
    if (!cleanIds.length) return new Map();

    const rows = await client.product.groupBy({
        by: ['itemId'],
        where: {
            itemId: { in: cleanIds },
            quantity: { gt: 0 },
            ...(storeId ? { storeId } : {})
        },
        _sum: { quantity: true }
    });

    return new Map(rows.map(row => [row.itemId, Number(row._sum.quantity || 0)]));
};

const buildBomSnapshot = (bom) => ({
    id: bom?.id || null,
    bomCode: bom?.bomCode || null,
    productName: bom?.productName || null,
    version: bom?.version || null,
    items: (bom?.items || []).map(line => ({
        itemId: line.itemId,
        itemCode: line.item?.itemCode || null,
        itemName: line.item?.itemName || null,
        qty: Number(line.qty || 0),
        unit: line.unit || line.item?.unit?.unitCode || null
    }))
});

const normalizeBomLines = (items = []) => (Array.isArray(items) ? items : [])
    .map(line => ({
        itemId: String(line.itemId || line.item?.id || '').trim(),
        qty: Number(line.qty || 0),
        level: Number(line.level || 1),
        unit: String(line.unit || line.item?.unit?.unitCode || '').trim().toUpperCase()
    }))
    .filter(line => line.itemId);

const bomLineSignature = (items = []) => normalizeBomLines(items)
    .map(line => `${line.itemId}:${Number(line.qty || 0)}:${line.unit || ''}:${Number(line.level || 1)}`)
    .sort()
    .join('|');

const validateBomLines = async (client, items = []) => {
    const cleanItems = normalizeBomLines(items);
    if (!cleanItems.length) throw new Error('Formula me kam se kam ek raw/semi-finished material line required hai.');

    const uniqueIds = [...new Set(cleanItems.map(line => line.itemId))];
    if (uniqueIds.length !== cleanItems.length) {
        throw new Error('Same raw material formula me duplicate add nahi hoga. Quantity ek hi line me update karein.');
    }

    const itemMasters = await client.item.findMany({
        where: { id: { in: uniqueIds } },
        include: { unit: true }
    });
    const itemMap = new Map(itemMasters.map(item => [item.id, item]));

    return cleanItems.map(line => {
        const master = itemMap.get(line.itemId);
        if (!master) throw new Error('Selected raw material item master me nahi mila.');
        if (!['RAW_MATERIAL', 'SEMI_FINISHED'].includes(master.itemType)) {
            throw new Error('Formula me sirf Raw Material ya Semi Finished item add hoga.');
        }
        if (!Number.isFinite(line.qty) || line.qty <= 0) {
            throw new Error('Formula raw material quantity zero se greater honi chahiye.');
        }
        return {
            itemId: line.itemId,
            qty: line.qty,
            level: Number.isFinite(line.level) && line.level > 0 ? line.level : 1,
            unit: line.unit || master.unit?.unitCode || 'NOS'
        };
    });
};

const createLabRevisionBom = async (client, baseBom, items, revisionNo) => {
    const bomCode = await generateUniqueCode({
        prisma: client,
        model: 'bOM',
        field: 'bomCode',
        prefix: 'LAB-BOM',
        separator: '-',
        length: 6
    });
    return client.bOM.create({
        data: {
            bomCode,
            productName: baseBom.productName,
            version: `REV-${revisionNo}`,
            items: { create: items }
        },
        include: { items: { include: { item: { include: { unit: true } } } } }
    });
};

const createNotifications = async (client, userIds = [], payload = {}) => {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    if (!uniqueIds.length) return;

    await client.notification.createMany({
        data: uniqueIds.map(userId => ({
            userId,
            title: payload.title || 'Manufacturing update',
            message: payload.message || 'A production record requires attention.',
            type: payload.type || 'MANUFACTURING',
            link: payload.link || '/manufacturing/work-orders'
        }))
    });
};

const findLabHodUsers = async (client) => {
    const labUsers = await client.user.findMany({
        where: {
            isActive: true,
            OR: [
                { role: 'QC' },
                {
                    role: 'HOD',
                    employee: {
                        is: {
                            OR: [
                                { department: { contains: 'LAB', mode: 'insensitive' } },
                                { department: { contains: 'QUALITY', mode: 'insensitive' } },
                                { department: { contains: 'QC', mode: 'insensitive' } }
                            ]
                        }
                    }
                }
            ]
        },
        select: { id: true }
    });

    if (labUsers.length) return labUsers.map(user => user.id);

    const admins = await client.user.findMany({
        where: { isActive: true, role: 'ADMIN' },
        select: { id: true }
    });
    return admins.map(user => user.id);
};

const notifyLabHod = async (client, workOrder, requester, bom) => {
    const labUserIds = await findLabHodUsers(client);
    await createNotifications(client, labUserIds, {
        title: 'Formula approval required',
        message: `${requester?.department || 'Production'} HOD ne ${workOrder.woNo} ke liye ${bom?.productName || 'formula'} request kiya hai. Lab formula confirm/change kare.`,
        type: 'MANUFACTURING',
        link: '/manufacturing/work-orders'
    });
};

const notifyRequester = async (client, workOrder, payload = {}) => {
    if (!workOrder.requestedById) return;
    const requester = await client.employee.findUnique({
        where: { id: workOrder.requestedById },
        select: { userId: true }
    });
    if (!requester?.userId) return;
    await createNotifications(client, [requester.userId], {
        title: payload.title,
        message: payload.message,
        type: 'MANUFACTURING',
        link: '/manufacturing/work-orders'
    });
};

const ensureProductionDemand = async (client, workOrderId, requestedById, remark = 'Lab approved formula demand') => {
    const workOrder = await client.workOrder.findUnique({
        where: { id: workOrderId },
        include: { bom: { include: { items: true } } }
    });
    if (!workOrder) throw new Error('Work Order not found');
    if (!workOrder.bom?.items?.length) throw new Error('Selected formula me raw material lines available nahi hain.');

    const requesterId = requestedById || workOrder.requestedById;
    if (!requesterId) throw new Error('Work Order requester missing hai.');

    const itemIds = workOrder.bom.items.map(item => item.itemId);
    const stockByItem = await getItemStockMap(client, itemIds);
    const indentItems = workOrder.bom.items.map(item => ({
        itemId: item.itemId,
        stockInHand: stockByItem.get(item.itemId) || 0,
        requestQty: Number(item.qty || 0) * Number(workOrder.plannedQty || 0),
        remark
    }));

    const existingOpenDemand = await client.indent.findFirst({
        where: { indentType: 'PRODUCTION', orderId: workOrder.id, isClosed: false },
        select: { id: true }
    });

    if (existingOpenDemand) {
        await client.indentItem.deleteMany({ where: { indentId: existingOpenDemand.id } });
        return client.indent.update({
            where: { id: existingOpenDemand.id },
            data: {
                requestedById: requesterId,
                status: 'PENDING',
                approvalRemark: null,
                approvedById: null,
                approvalDate: null,
                requestMode: 'BOTH_LEVEL',
                sourceReferenceType: 'JOB_ROUTE_CARD',
                sourceReferenceId: workOrder.id,
                items: { create: indentItems }
            },
            include: { items: { include: { item: true } }, requestedBy: true }
        });
    }

    const indentNo = await generateUniqueCode({
        prisma: client,
        model: 'indent',
        field: 'indentNo',
        prefix: 'IND-PRD',
        separator: '-',
        length: 6
    });

    return client.indent.create({
        data: {
            indentNo,
            indentType: 'PRODUCTION',
            requestMode: 'BOTH_LEVEL',
            sourceReferenceType: 'JOB_ROUTE_CARD',
            sourceReferenceId: workOrder.id,
            requestedById: requesterId,
            orderId: workOrder.id,
            status: 'PENDING',
            approvalRemark: null,
            items: { create: indentItems }
        },
        include: { items: { include: { item: true } }, requestedBy: true }
    });
};

exports.getWorkOrders = async (req, res) => {
    try {
        const workOrders = await prisma.workOrder.findMany({
            include: { 
                bom: { include: { items: { include: { item: true } } } }, 
                issues: {
                    include: {
                        items: { select: { id: true, itemId: true, issueQty: true } }
                    }
                },
                processes: { orderBy: { sequence: 'asc' } },
                dailyOutputs: { orderBy: { date: 'desc' } },
                qcReports: {
                    where: { stage: 'PROCESS' },
                    select: { id: true, processId: true, status: true, passOrFail: true, createdAt: true },
                    orderBy: { createdAt: 'desc' }
                },
                formulaReviews: { orderBy: { createdAt: 'desc' } }
            },
            orderBy: { createdAt: 'desc' }
        });
        const workOrderIds = workOrders.map(order => order.id);
        const demands = workOrderIds.length ? await prisma.indent.findMany({
            where: { indentType: 'PRODUCTION', orderId: { in: workOrderIds } },
            include: {
                requestedBy: { select: { id: true, name: true, employeeCode: true, department: true } },
                items: { include: { item: { include: { unit: true } } } }
            },
            orderBy: [{ isClosed: 'asc' }, { createdAt: 'desc' }]
        }) : [];
        const demandByWorkOrder = new Map();
        demands.forEach(demand => {
            if (!demandByWorkOrder.has(demand.orderId)) demandByWorkOrder.set(demand.orderId, demand);
        });
        const employeeIds = [...new Set(workOrders.flatMap(order => [order.requestedById, order.labApprovedById]).filter(Boolean))];
        const employees = employeeIds.length ? await prisma.employee.findMany({
            where: { id: { in: employeeIds } },
            select: { id: true, name: true, employeeCode: true, department: true, designation: true }
        }) : [];
        const employeeById = new Map(employees.map(employee => [employee.id, employee]));
        const data = await Promise.all(workOrders.map(async (order) => {
            const floorStock = order.floorStoreId && order.labStatus === 'APPROVED'
                ? await floorStockForBom(prisma, order)
                : { lines: [], maxQty: 0 };
            return {
                ...order,
                requestedBy: employeeById.get(order.requestedById) || null,
                labApprovedBy: employeeById.get(order.labApprovedById) || null,
                productionDemand: demandByWorkOrder.get(order.id) || null,
                routeReadiness: {
                    floorStoreId: order.floorStoreId || null,
                    maxProductionQty: floorStock.maxQty,
                    materialLines: floorStock.lines
                }
            };
        }));
        res.json({ success: true, data });
    } catch (error) { 
        console.error('WorkOrder Fetch Error:', error);
        res.status(500).json({ success: false, message: error.message }); 
    }
};

exports.createWorkOrder = async (req, res) => {
    try {
        const { bomId, plannedQty, startDate, processes, requestedById } = req.body;
        const parsedQty = parseFloat(plannedQty);
        if (!bomId) return res.status(400).json({ success: false, message: 'Formula/BOM select karein.' });
        if (!Number.isFinite(parsedQty) || parsedQty <= 0) return res.status(400).json({ success: false, message: 'Planned quantity zero se greater honi chahiye.' });

        const bom = await prisma.bOM.findUnique({
            where: { id: bomId },
            include: { items: true }
        });
        if (!bom) return res.status(404).json({ success: false, message: 'Selected formula/BOM nahi mila.' });

        let employee = null;
        if (requestedById) {
            employee = await prisma.employee.findUnique({ where: { id: requestedById } });
            if (!employee) return res.status(400).json({ success: false, message: 'Selected requesting employee master me nahi mila.' });
        } else {
            employee = await ensureEmployeeForUser(null, req.user);
        }
        const woNo = await generateUniqueCode({
            prisma,
            model: 'workOrder',
            field: 'woNo',
            prefix: `WO-${new Date().getFullYear()}`,
            separator: '-',
            length: 6
        });

        const data = await prisma.workOrder.create({
            data: {
                woNo,
                bomId,
                plannedQty: parsedQty,
                startDate: new Date(startDate),
                status: 'PENDING',
                labStatus: 'PENDING',
                requestedById: employee?.id || null,
                requestDepartment: employee?.department || null,
                processes: {
                    create: buildRouteProcesses(processes, parsedQty)
                }
            },
            include: { bom: true, processes: true }
        });

        try {
            await notifyLabHod(prisma, data, employee, bom);
        } catch (notifyError) {
            console.warn('Lab HOD notification failed:', notifyError.message);
        }

        req.app.get('io')?.emit('workorder:updated', { woNo, type: 'CREATED' });
        res.status(201).json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.reviewWorkOrderFormula = async (req, res) => {
    try {
        const { status, bomId, labRemark, reviewedById, formulaItems } = req.body;
        const normalizedStatus = String(status || '').toUpperCase();
        if (!['APPROVED', 'REJECTED'].includes(normalizedStatus)) {
            return res.status(400).json({ success: false, message: 'Lab status APPROVED ya REJECTED hona chahiye.' });
        }

        const result = await prisma.$transaction(async (tx) => {
            const existing = await tx.workOrder.findUnique({
                where: { id: req.params.id },
                include: {
                    bom: { include: { items: { include: { item: { include: { unit: true } } } } } },
                    issues: { include: { items: true } }
                }
            });
            if (!existing) throw new Error('Work Order not found');
            if (existing.labStatus === 'APPROVED') {
                throw new Error('Formula ek baar approve hone ke baad edit nahi hoga. New revision ke liye naya Work Order request banayein.');
            }

            const requestedBomId = bomId || existing.bomId;
            const revisionBefore = Number(existing.formulaRevision || 1);
            const alreadyIssued = existing.issues.some(issue => issue.status === 'APPROVED' || (issue.items || []).length > 0);
            let reviewer = null;
            if (reviewedById) {
                reviewer = await tx.employee.findUnique({
                    where: { id: reviewedById },
                    select: { id: true, name: true, employeeCode: true, department: true }
                });
                if (!reviewer) throw new Error('Lab reviewer employee master me nahi mila.');
            }

            const selectedBom = await tx.bOM.findUnique({
                where: { id: requestedBomId },
                include: { items: { include: { item: { include: { unit: true } } } } }
            });
            if (!selectedBom) throw new Error('Selected formula/BOM nahi mila.');

            let finalBom = selectedBom;
            let finalBomId = selectedBom.id;
            let finalBomItems = selectedBom.items;
            const hasInlineFormula = Array.isArray(formulaItems) && formulaItems.length;
            const sourceLines = normalizedStatus === 'APPROVED'
                ? (hasInlineFormula ? await validateBomLines(tx, formulaItems) : normalizeBomLines(selectedBom.items))
                : normalizeBomLines(selectedBom.items);
            const previousSignature = bomLineSignature(existing.bom.items);
            const nextSignature = bomLineSignature(sourceLines);
            const formulaChanged = normalizedStatus === 'APPROVED' && (requestedBomId !== existing.bomId || previousSignature !== nextSignature);
            const revisionAfter = formulaChanged ? revisionBefore + 1 : revisionBefore;

            if (formulaChanged && alreadyIssued) {
                throw new Error('Material issue ke baad formula change nahi ho sakta. Pehle issue reversal/adjustment karein.');
            }

            if (normalizedStatus === 'APPROVED' && !sourceLines.length) {
                throw new Error('Selected formula me raw material lines nahi hain.');
            }

            if (normalizedStatus === 'APPROVED' && formulaChanged) {
                finalBom = await createLabRevisionBom(tx, selectedBom, sourceLines, revisionAfter);
                finalBomId = finalBom.id;
                finalBomItems = finalBom.items;
            }

            const updated = await tx.workOrder.update({
                where: { id: existing.id },
                data: {
                    bomId: finalBomId,
                    formulaRevision: revisionAfter,
                    labStatus: normalizedStatus,
                    status: normalizedStatus,
                    labApprovedById: reviewer?.id || null,
                    labApprovedAt: new Date(),
                    labRemark: labRemark || (formulaChanged ? `Formula changed from ${existing.bom?.bomCode || existing.bomId}` : 'Formula confirmed by Lab HOD')
                },
                include: { bom: { include: { items: { include: { item: { include: { unit: true } } } } } }, processes: true }
            });

            await tx.workOrderFormulaReview.create({
                data: {
                    workOrderId: updated.id,
                    previousBomId: existing.bomId,
                    approvedBomId: finalBomId,
                    reviewedById: reviewer?.id || null,
                    reviewedByName: reviewer ? `${reviewer.employeeCode} - ${reviewer.name}` : (req.user.name || 'SYSTEM'),
                    status: normalizedStatus,
                    revisionBefore,
                    revisionAfter,
                    formulaChanged,
                    previousSnapshot: buildBomSnapshot(existing.bom),
                    approvedSnapshot: buildBomSnapshot({ ...finalBom, items: finalBomItems }),
                    remark: labRemark || null
                }
            });

            const demand = normalizedStatus === 'APPROVED'
                ? await ensureProductionDemand(tx, updated.id, updated.requestedById, 'Formula approved by Lab HOD')
                : null;

            if (normalizedStatus === 'REJECTED') {
                await tx.indent.updateMany({
                    where: { indentType: 'PRODUCTION', orderId: updated.id, isClosed: false },
                    data: {
                        status: 'REJECTED',
                        isClosed: true,
                        approvalRemark: labRemark || 'Formula rejected by Lab HOD'
                    }
                });
            }

            await notifyRequester(tx, updated, {
                title: normalizedStatus === 'APPROVED' ? 'Formula approved' : 'Formula rejected',
                message: `${updated.woNo} ke liye Lab HOD ne ${updated.bom.productName} formula ${normalizedStatus.toLowerCase()} kar diya hai.`
            });

            return { workOrder: updated, demand };
        });

        req.app.get('io')?.emit('workorder:updated', {
            woNo: result.workOrder.woNo,
            type: `LAB_${normalizedStatus}`
        });
        if (result.demand) {
            req.app.get('io')?.emit('indent:created', {
                indentNo: result.demand.indentNo,
                indentType: 'PRODUCTION',
                requestedBy: result.demand.requestedBy?.name
            });
        }

        res.json({ success: true, data: result.workOrder, demand: result.demand });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.recordProduction = async (req, res) => {
    try {
        const { woId, itemId, storeId, quantity, batchNo, rate, qcReportId } = req.body;

        const product = await prisma.product.create({
            data: {
                itemId,
                storeId,
                barcode: `PRD-${Date.now()}`,
                batchNo,
                quantity: parseFloat(quantity),
                rate: parseFloat(rate),
                mfgDate: new Date()
            }
        });

        await prisma.stockMovement.create({
            data: {
                productId: product.id,
                itemId,
                toStoreId: storeId,
                movementType: 'IN',
                quantity: parseFloat(quantity),
                remark: `Production Output from WO ${woId}`,
                createdBy: req.user.name || 'SYSTEM'
            }
        });

        req.app.get('io')?.emit('production:recorded', { woId, product: product.barcode });
        res.json({ success: true, data: product });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMaterialIssues = async (req, res) => {
    try {
        const data = await prisma.materialIssue.findMany({
            include: { 
                workOrder: { include: { bom: true } },
                indent: { select: { indentNo: true, requestMode: true, indentType: true } },
                issuedBy: true,
                items: { include: { item: { include: { unit: true } } } }
            },
            orderBy: { date: 'desc' }
        });
        res.json({ success: true, data });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.issueMaterial = async (req, res) => {
    try {
        const { woId, items, issuedById, toStoreId } = req.body;
        const cleanItems = (Array.isArray(items) ? items : [])
            .map(item => ({
                itemId: String(item.itemId || '').trim(),
                storeId: String(item.storeId || item.fromStoreId || '').trim(),
                qty: Number(item.qty || item.issueQty || 0)
            }))
            .filter(item => item.itemId);
        if (!woId) return res.status(400).json({ success: false, message: 'Work Order select karein.' });
        if (!cleanItems.length) return res.status(400).json({ success: false, message: 'Issue ke liye material lines required hain.' });
        if (cleanItems.some(item => !item.storeId || !Number.isFinite(item.qty) || item.qty <= 0)) {
            return res.status(400).json({ success: false, message: 'Har material ke liye source store aur valid issue qty required hai.' });
        }
        const targetUserId = issuedById || req.user.id;

        let employee = await prisma.employee.findFirst({ 
            where: { OR: [{ id: targetUserId }, { userId: targetUserId }] } 
        });
        
        // SELF-HEAL
        if (!employee) employee = await ensureEmployeeForUser(null, req.user);

        const issueNo = `ISS-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
        const issue = await prisma.$transaction(async (tx) => {
            const workOrder = await tx.workOrder.findUnique({
                where: { id: woId },
                select: { id: true, labStatus: true, status: true }
            });
            if (!workOrder) throw new Error('Work Order not found');
            if (workOrder.labStatus !== 'APPROVED') {
                throw new Error('Lab formula approval ke baad hi material floor ko issue hoga.');
            }

            const destinationStore = toStoreId
                ? await tx.store.findUnique({ where: { id: toStoreId } })
                : await tx.store.findFirst({ where: { storeType: 'FLOOR', isActive: true }, orderBy: { createdAt: 'asc' } });
            if (!destinationStore) {
                throw new Error('Production/Floor store select karein. Main store se issue hote hi material floor location par transfer hoga.');
            }

            const productionIndent = await tx.indent.findFirst({
                where: { indentType: 'PRODUCTION', orderId: woId, status: 'APPROVED' },
                include: { materialIssues: { select: { issueNo: true } } },
                orderBy: { createdAt: 'desc' }
            });
            if (!productionIndent) {
                throw new Error('Open production demand nahi mila. Lab approval ke baad demand store me jayegi, uske baad issue karein.');
            }
            if ((productionIndent.materialIssues || []).length) {
                throw new Error(`Is production demand par material issue already ban chuka hai (${productionIndent.materialIssues.map(issue => issue.issueNo).join(', ')}).`);
            }

            const createdIssue = await tx.materialIssue.create({
                data: {
                    issueNo,
                    woId,
                    indentId: productionIndent?.id || null,
                    toStoreId: destinationStore.id,
                    issuedById: employee.id,
                    status: 'APPROVED',
                    items: {
                        create: cleanItems.map(it => ({
                            itemId: it.itemId,
                            fromStoreId: it.storeId,
                            issueQty: it.qty
                        }))
                    }
                }
            });

            for (const it of cleanItems) {
                const qty = it.qty;
                const stockBatches = await tx.product.findMany({
                    where: { itemId: it.itemId, storeId: it.storeId, quantity: { gt: 0 } },
                    orderBy: { createdAt: 'asc' }
                });
                const available = stockBatches.reduce((sum, product) => sum + Number(product.quantity || 0), 0);
                if (available < qty) throw new Error(`Selected store me required stock available nahi hai. Required: ${qty}, Available: ${available}`);

                let remainingQty = qty;
                for (const product of stockBatches) {
                    if (remainingQty <= 0) break;
                    const deductQty = Math.min(Number(product.quantity || 0), remainingQty);

                    await tx.product.update({
                        where: { id: product.id },
                        data: { quantity: { decrement: deductQty } }
                    });

                    const floorBatch = await tx.product.findFirst({
                        where: {
                            itemId: it.itemId,
                            storeId: destinationStore.id,
                            batchNo: product.batchNo || null
                        }
                    });
                    let destinationProduct;
                    if (floorBatch) {
                        destinationProduct = await tx.product.update({
                            where: { id: floorBatch.id },
                            data: { quantity: { increment: deductQty } }
                        });
                    } else {
                        const barcode = await generateUniqueCode({
                            prisma: tx,
                            model: 'product',
                            field: 'barcode',
                            prefix: 'FL',
                            length: 10
                        });
                        destinationProduct = await tx.product.create({
                            data: {
                                itemId: it.itemId,
                                storeId: destinationStore.id,
                                barcode,
                                batchNo: product.batchNo,
                                mfgDate: product.mfgDate,
                                expDate: product.expDate,
                                quantity: deductQty,
                                rate: Number(product.rate || 0),
                                size: product.size,
                                remark: `Floor issue for WO ${woId} via ${issueNo}`
                            }
                        });
                    }

                    await tx.stockMovement.create({
                        data: {
                            productId: destinationProduct.id,
                            itemId: it.itemId,
                            fromStoreId: it.storeId,
                            toStoreId: destinationStore.id,
                            movementType: 'TRANSFER',
                            quantity: deductQty,
                            remark: `Issued to Work Order ${woId} / ${destinationStore.storeName}`,
                            createdBy: req.user.name || 'SYSTEM'
                        }
                    });

                    remainingQty -= deductQty;
                }
            }

            if (productionIndent?.id) {
                await tx.indent.update({
                    where: { id: productionIndent.id },
                    data: {
                        isClosed: true,
                        status: 'APPROVED',
                        approvalRemark: 'Closed automatically after store issue.'
                    }
                });
            }

            await tx.workOrder.update({
                where: { id: woId },
                data: { floorStoreId: destinationStore.id, status: 'APPROVED' }
            });

            return createdIssue;
        });
        req.app.get('io')?.emit('issue:updated', { issueNo: issue.issueNo, woId });
        res.json({ success: true, data: issue });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.getWorkOrderQC = async (req, res) => {
    try {
        const data = await prisma.qCReport.findMany({
            where: { woId: req.params.woId },
            include: { template: true },
            orderBy: { createdAt: 'desc' }
        });
        res.json({ success: true, data });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.recordWorkOrderQC = async (req, res) => {
    try {
        const { woId, processId, templateId, parameters, result, passOrFail } = req.body;
        if (!woId || !processId) return res.status(400).json({ success: false, message: 'Work Order aur QC process select karein.' });
        if (!templateId) return res.status(400).json({ success: false, message: 'Inspection template select karein.' });

        const data = await prisma.$transaction(async (tx) => {
            const process = await tx.workOrderProcess.findUnique({
                where: { id: processId },
                include: { workOrder: true }
            });
            if (!process || process.woId !== woId) throw new Error('Selected QC process is Work Order me nahi mila.');
            if (!process.qcRequired) throw new Error('Is process par QC gate enabled nahi hai.');

            const template = await tx.qCTemplate.findUnique({ where: { id: templateId } });
            if (!template) throw new Error('Selected inspection template nahi mila.');
            if (String(template.stage).toUpperCase() !== 'PROCESS') throw new Error('In-Process QC ke liye PROCESS stage template select karein.');

            const qcNo = await generateUniqueCode({
                prisma: tx,
                model: 'qCReport',
                field: 'qcNo',
                prefix: 'QC-PRC',
                separator: '-',
                length: 6
            });

            return tx.qCReport.create({
                data: {
                    qcNo,
                    woId,
                    processId,
                    templateId,
                    stage: 'PROCESS',
                    parameters: parameters || {},
                    result,
                    passOrFail: Boolean(passOrFail),
                    status: passOrFail ? 'APPROVED' : 'REJECTED',
                    approvedBy: passOrFail ? (req.user.name || 'SYSTEM') : null,
                    approvedAt: passOrFail ? new Date() : null,
                    createdBy: req.user.name
                }
            });
        });
        req.app.get('io')?.emit('workorder:updated', { id: woId, type: 'QC_RECORDED' });
        res.json({ success: true, data });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.convertSFGtoFG = async (req, res) => {
    try {
        const { sourceProductId, targetItemId, targetStoreId, sourceQty, targetQty, batchNo } = req.body;

        // 1. Consume Source SFG
        const sourceProduct = await prisma.product.findUnique({ where: { id: sourceProductId } });
        if (sourceProduct.quantity < sourceQty) throw new Error('Insufficient source quantity');

        await prisma.product.update({
            where: { id: sourceProductId },
            data: { quantity: { decrement: parseFloat(sourceQty) } }
        });

        await prisma.stockMovement.create({
            data: {
                productId: sourceProductId,
                itemId: sourceProduct.itemId,
                fromStoreId: sourceProduct.storeId,
                movementType: 'OUT',
                quantity: parseFloat(sourceQty),
                remark: `Consumed for Conversion to FG`,
                createdBy: req.user.name || 'SYSTEM'
            }
        });

        // 2. Add Target FG
        const fgProduct = await prisma.product.create({
            data: {
                itemId: targetItemId,
                storeId: targetStoreId,
                barcode: `FG-${Date.now()}`,
                batchNo,
                quantity: parseFloat(targetQty),
                rate: sourceProduct.rate * (sourceQty / targetQty) // Distributed rate
            }
        });

        await prisma.stockMovement.create({
            data: {
                productId: fgProduct.id,
                itemId: targetItemId,
                toStoreId: targetStoreId,
                movementType: 'IN',
                quantity: parseFloat(targetQty),
                remark: `Conversion Output from ${sourceProduct.barcode}`,
                createdBy: req.user.name || 'SYSTEM'
            }
        });

        res.json({ success: true, data: fgProduct });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.generateIndent = async (req, res) => {
    try {
        const { woId } = req.body;
        const wo = await prisma.workOrder.findUnique({ where: { id: woId }, include: { bom: { include: { items: true } } } });
        if (!wo) return res.status(404).json({ success: false, message: 'Work Order not found' });
        if (wo.labStatus !== 'APPROVED') {
            return res.status(400).json({ success: false, message: 'Lab HOD formula approve karega, uske baad hi production demand store ko jayegi.' });
        }

        const existing = await prisma.indent.findFirst({ where: { orderId: woId, indentType: 'PRODUCTION', isClosed: false } });
        if (existing) return res.json({ success: true, data: existing, message: 'Demand already raised for this Work Order' });

        const employee = await ensureEmployeeForUser(null, req.user);
        const indent = await ensureProductionDemand(prisma, wo.id, wo.requestedById || employee?.id, 'Manual daily production demand');

        res.json({ success: true, data: indent });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.getFormulaReviews = async (req, res) => {
    try {
        const data = await prisma.workOrderFormulaReview.findMany({
            include: {
                workOrder: {
                    include: {
                        bom: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const assertRouteCanRun = async (tx, woId, processId) => {
    const workOrder = await tx.workOrder.findUnique({
        where: { id: woId },
        include: {
            issues: { include: { items: true } },
            processes: { orderBy: { sequence: 'asc' } }
        }
    });
    if (!workOrder) throw new Error('Work Order not found');
    const issued = workOrder.issues.some(issue => issue.status === 'APPROVED' || (issue.items || []).length > 0);
    if (!issued) throw new Error('Store se floor material issue hone ke baad hi Job Route Card run hoga.');

    if (!processId) return;
    const currentIndex = workOrder.processes.findIndex(process => process.id === processId);
    if (currentIndex < 0) throw new Error('Selected process route card me nahi mila.');

    const previous = workOrder.processes[currentIndex - 1];
    if (!previous) return;
    if (previous.status !== 'COMPLETED') {
        throw new Error(`Pehle previous process "${previous.processName}" complete karein.`);
    }
    if (previous.qcRequired) {
        const approvedQc = await hasApprovedProcessQc(tx, woId, previous.id);
        if (!approvedQc) {
            throw new Error(`"${previous.processName}" me QC enable hai. QC approval ke bina next process start nahi hoga.`);
        }
    }
};

const hasApprovedProcessQc = async (tx, woId, processId) => tx.qCReport.findFirst({
    where: {
        woId,
        processId,
        stage: 'PROCESS',
        status: 'APPROVED',
        passOrFail: true
    },
    select: { id: true }
});

const findCompletionStockMovement = async (tx, woNo) => {
    if (!woNo) return null;
    return tx.stockMovement.findFirst({
        where: { remark: { contains: `Manufactured via WO: ${woNo}` } },
        select: { id: true }
    });
};

const floorStockForBom = async (tx, workOrder) => {
    if (!workOrder.floorStoreId) return { lines: [], maxQty: 0 };
    const bomItems = workOrder.bom?.items || [];
    const itemIds = [...new Set(bomItems.map(line => line.itemId).filter(Boolean))];
    const stockRows = itemIds.length ? await tx.product.groupBy({
        by: ['itemId'],
        where: {
            itemId: { in: itemIds },
            storeId: workOrder.floorStoreId,
            quantity: { gt: 0 }
        },
        _sum: { quantity: true }
    }) : [];
    const stockByItem = new Map(stockRows.map(row => [row.itemId, Number(row._sum.quantity || 0)]));
    const lines = bomItems.map(line => {
        const perUnitQty = Number(line.qty || 0);
        const availableQty = stockByItem.get(line.itemId) || 0;
        return {
            itemId: line.itemId,
            itemName: line.item?.itemName || line.itemId,
            unit: line.unit || line.item?.unit?.unitCode || 'NOS',
            perUnitQty,
            availableQty,
            possibleQty: perUnitQty > 0 ? Math.floor((availableQty / perUnitQty) * 1000) / 1000 : 0
        };
    });
    const positiveLines = lines.filter(line => line.perUnitQty > 0);
    const maxQty = positiveLines.length ? Math.min(...positiveLines.map(line => line.possibleQty)) : 0;
    return { lines, maxQty: Math.max(0, maxQty) };
};

const consumeFloorBomStock = async (tx, workOrder, consumeQty) => {
    const qtyToConsume = Number(consumeQty || 0);
    if (qtyToConsume <= 0) return;
    for (const line of workOrder.bom?.items || []) {
        let requiredQty = Number(line.qty || 0) * qtyToConsume;
        if (requiredQty <= 0) continue;
        const batches = await tx.product.findMany({
            where: {
                itemId: line.itemId,
                storeId: workOrder.floorStoreId,
                quantity: { gt: 0 }
            },
            orderBy: { createdAt: 'asc' }
        });
        for (const batch of batches) {
            if (requiredQty <= 0) break;
            const deductQty = Math.min(Number(batch.quantity || 0), requiredQty);
            await tx.product.update({
                where: { id: batch.id },
                data: { quantity: { decrement: deductQty } }
            });
            await tx.stockMovement.create({
                data: {
                    productId: batch.id,
                    itemId: line.itemId,
                    fromStoreId: workOrder.floorStoreId,
                    movementType: 'OUT',
                    quantity: deductQty,
                    remark: `Consumed in Job Route Card ${workOrder.woNo}`,
                    createdBy: 'SYSTEM'
                }
            });
            requiredQty -= deductQty;
        }
        if (requiredQty > 0.0001) {
            throw new Error(`${line.item?.itemName || 'Raw material'} floor stock insufficient hai.`);
        }
    }
};

const getRouteProductionLimit = async (tx, workOrder, process) => {
    const processes = workOrder.processes || [];
    const currentIndex = processes.findIndex(row => row.id === process.id);
    const currentUsedQty = Number(process.actualQty || 0) + Number(process.rejectQty || 0);
    const plannedBalance = Math.max(0, Number(process.plannedQty || workOrder.plannedQty || 0) - currentUsedQty);
    if (currentIndex <= 0) {
        const floorStock = await floorStockForBom(tx, workOrder);
        return { allowedQty: Math.min(plannedBalance, floorStock.maxQty), plannedBalance, floorStock, previousGoodQty: null };
    }
    const previous = processes[currentIndex - 1];
    const previousGoodQty = Number(previous.actualQty || 0);
    const allowedFromPrevious = Math.max(0, previousGoodQty - currentUsedQty);
    return { allowedQty: Math.min(plannedBalance, allowedFromPrevious), plannedBalance, floorStock: null, previousGoodQty };
};

const assertRouteEditable = async (tx, woId) => {
    const workOrder = await tx.workOrder.findUnique({
        where: { id: woId },
        include: { processes: { orderBy: { sequence: 'asc' } } }
    });
    if (!workOrder) throw new Error('Work Order not found');

    const completionMovement = await findCompletionStockMovement(tx, workOrder.woNo);
    if (completionMovement) {
        throw new Error('Ye Job Route Card finished/semi-finished stock me use ho chuka hai. Pehle stock reversal/adjustment karein, phir route edit hoga.');
    }
    return workOrder;
};

const reopenWorkOrderAfterRouteEdit = async (tx, woId) => tx.workOrder.update({
    where: { id: woId },
    data: { status: 'APPROVED', endDate: null }
});

const createFinishedGoodsForCompletedWorkOrder = async (tx, workOrder) => {
    const existingMovement = await findCompletionStockMovement(tx, workOrder.woNo);
    if (existingMovement) return;

    const fgStore = await tx.store.findFirst({ where: { storeType: 'FINISHED' } });
    if (!fgStore) return;

    const productItem = await tx.item.findFirst({
        where: { itemName: workOrder.bom.productName, itemType: 'FINISHED' }
    });
    if (!productItem) return;

    const product = await tx.product.create({
        data: {
            itemId: productItem.id,
            storeId: fgStore.id,
            barcode: `FG-${workOrder.woNo}-${Date.now()}`,
            quantity: workOrder.plannedQty,
            rate: 0,
            remark: `Production output from WO: ${workOrder.woNo}`
        }
    });

    await tx.stockMovement.create({
        data: {
            productId: product.id,
            itemId: productItem.id,
            toStoreId: fgStore.id,
            movementType: 'IN',
            quantity: workOrder.plannedQty,
            remark: `Manufactured via WO: ${workOrder.woNo}`,
            createdBy: 'SYSTEM'
        }
    });
};

exports.recordDailyOutput = async (req, res) => {
    try {
        const { woId, processId, processName, qtyProduced, qtyRejected, operatorName, shift, remarks, startTime, endTime, machineName } = req.body;
        const parsedProduced = parseFloat(qtyProduced);
        const parsedRejected = parseFloat(qtyRejected) || 0;
        if (!Number.isFinite(parsedProduced) || parsedProduced <= 0) {
            return res.status(400).json({ success: false, message: 'Produced quantity zero se greater honi chahiye.' });
        }
        const machineRemark = machineName ? `Machine: ${machineName}` : '';
        const timeRemark = startTime || endTime ? `Time: ${startTime || '-'} to ${endTime || '-'}` : '';
        const mergedRemarks = [machineRemark, timeRemark, remarks].filter(Boolean).join(' | ') || null;
        
        const output = await prisma.$transaction(async (tx) => {
            await assertRouteCanRun(tx, woId, processId);
            if (processId) {
                const process = await tx.workOrderProcess.findUnique({
                    where: { id: processId },
                    include: {
                        workOrder: {
                            include: {
                                bom: { include: { items: { include: { item: { include: { unit: true } } } } } },
                                processes: { orderBy: { sequence: 'asc' } }
                            }
                        }
                    }
                });
                if (!process || process.woId !== woId) throw new Error('Selected process route card me nahi mila.');
                if (process.workOrder.status === 'COMPLETED') {
                    const completionMovement = await findCompletionStockMovement(tx, process.workOrder.woNo);
                    if (completionMovement) {
                        throw new Error('Job Route Card complete hokar stock me post ho chuka hai. Pehle stock reversal/adjustment karein, phir telemetry edit hoga.');
                    }
                }
                const entryLoadQty = parsedProduced + parsedRejected;
                const routeLimit = await getRouteProductionLimit(tx, process.workOrder, process);
                if (entryLoadQty > routeLimit.allowedQty + 0.0001) {
                    const shortageLine = routeLimit.floorStock?.lines
                        ?.filter(line => line.perUnitQty > 0)
                        ?.sort((a, b) => a.possibleQty - b.possibleQty)[0];
                    const reason = shortageLine
                        ? `${shortageLine.itemName} floor stock se sirf ${routeLimit.allowedQty} qty possible hai. Available ${shortageLine.availableQty} ${shortageLine.unit}.`
                        : `Previous process/floor stock ke hisab se sirf ${routeLimit.allowedQty} qty possible hai.`;
                    throw new Error(`Production entry ${entryLoadQty} qty allowed limit ${routeLimit.allowedQty} se zyada hai. ${reason}`);
                }
                if ((process.workOrder.processes || [])[0]?.id === process.id) {
                    await consumeFloorBomStock(tx, process.workOrder, entryLoadQty);
                }
            }
            const daily = await tx.dailyOutput.create({
                data: {
                    woId,
                    processName,
                    qtyProduced: parsedProduced,
                    qtyRejected: parsedRejected,
                    operatorName,
                    shift,
                    remarks: mergedRemarks
                }
            });

            if (processId) {
                await tx.workOrderProcess.update({
                    where: { id: processId },
                    data: {
                        actualQty: { increment: parsedProduced },
                        rejectQty: { increment: parsedRejected },
                        operatorName,
                        startTime: startTime ? new Date(startTime) : undefined,
                        endTime: endTime ? new Date(endTime) : undefined,
                        status: 'IN_PROGRESS'
                    }
                });

                const wo = await tx.workOrder.findUnique({ where: { id: woId } });
                if (wo.status === 'PENDING' || wo.status === 'COMPLETED') {
                    await tx.workOrder.update({
                        where: { id: woId },
                        data: { status: 'APPROVED', endDate: null }
                    });
                }
            }
            return daily;
        });
        req.app.get('io')?.emit('production:output', { woId, qtyProduced });
        res.json({ success: true, data: output });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.updateProcessStatus = async (req, res) => {
    try {
        const { processId, status, woId } = req.body;
        const normalizedStatus = String(status || '').toUpperCase();
        if (!['PENDING', 'IN_PROGRESS', 'COMPLETED'].includes(normalizedStatus)) {
            return res.status(400).json({ success: false, message: 'Process status invalid hai.' });
        }

        const data = await prisma.$transaction(async (tx) => {
            const process = await tx.workOrderProcess.findUnique({
                where: { id: processId },
                include: { workOrder: { include: { bom: true } } }
            });
            if (!process) throw new Error('Process not found');
            const routeWoId = woId || process.woId;
            if (routeWoId !== process.woId) throw new Error('Selected process is Work Order me nahi mila.');

            if (['IN_PROGRESS', 'COMPLETED'].includes(normalizedStatus)) {
                await assertRouteCanRun(tx, process.woId, process.id);
            }
            if (normalizedStatus === 'COMPLETED' && process.qcRequired) {
                const approvedQc = await hasApprovedProcessQc(tx, process.woId, process.id);
                if (!approvedQc) {
                    throw new Error(`"${process.processName}" me QC gate required hai. Floor QC approval ke bina process complete nahi hoga.`);
                }
            }

            const updatedProcess = await tx.workOrderProcess.update({
                where: { id: process.id },
                data: { status: normalizedStatus }
            });

            const allProcesses = await tx.workOrderProcess.findMany({
                where: { woId: process.woId },
                orderBy: { sequence: 'asc' }
            });

            if (normalizedStatus === 'COMPLETED' && allProcesses.length && allProcesses.every(p => p.status === 'COMPLETED')) {
                for (const routeProcess of allProcesses.filter(p => p.qcRequired)) {
                    const approvedQc = await hasApprovedProcessQc(tx, process.woId, routeProcess.id);
                    if (!approvedQc) {
                        throw new Error(`"${routeProcess.processName}" ka QC approval pending hai. Job Route Card complete nahi hoga.`);
                    }
                }

                const completedWorkOrder = await tx.workOrder.update({
                    where: { id: process.woId },
                    data: { status: 'COMPLETED', endDate: new Date() },
                    include: { bom: true }
                });
                await createFinishedGoodsForCompletedWorkOrder(tx, completedWorkOrder);
            } else if (process.workOrder.status === 'COMPLETED') {
                await reopenWorkOrderAfterRouteEdit(tx, process.woId);
            }

            return updatedProcess;
        });

        req.app.get('io')?.emit('workorder:updated', { id: woId, processId, type: 'PROCESS_STATUS' });
        res.json({ success: true, data });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};

exports.addWorkOrderProcess = async (req, res) => {
    try {
        const { processName, plannedQty, qcRequired } = req.body;
        const cleanName = String(processName || '').trim().toUpperCase();
        if (!cleanName) return res.status(400).json({ success: false, message: 'Process name required' });

        const process = await prisma.$transaction(async (tx) => {
            const workOrder = await assertRouteEditable(tx, req.params.woId);
            const nextSequence = (workOrder.processes.at(-1)?.sequence || 0) + 1;
            const created = await tx.workOrderProcess.create({
                data: {
                    woId: workOrder.id,
                    processName: cleanName,
                    sequence: nextSequence,
                    plannedQty: Number(plannedQty || workOrder.plannedQty || 0),
                    qcRequired: Boolean(qcRequired) || cleanName.includes('QC')
                }
            });
            await reopenWorkOrderAfterRouteEdit(tx, workOrder.id);
            return { created, workOrder };
        });

        req.app.get('io')?.emit('workorder:updated', { woNo: process.workOrder.woNo, type: 'PROCESS_ADDED' });
        res.status(201).json({ success: true, data: process.created });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteWorkOrderProcess = async (req, res) => {
    try {
        const result = await prisma.$transaction(async (tx) => {
            const process = await tx.workOrderProcess.findUnique({ where: { id: req.params.processId } });
            if (!process) throw new Error('Process not found');
            const workOrder = await assertRouteEditable(tx, process.woId);
            const lastProcess = workOrder.processes.at(-1);
            if (!lastProcess || lastProcess.id !== process.id) {
                throw new Error('Process delete hamesha last route step se hoga. Pehle neeche/last process delete karein.');
            }
            if (process.status !== 'PENDING' || Number(process.actualQty || 0) > 0 || Number(process.rejectQty || 0) > 0) {
                throw new Error('Process start hone ke baad delete nahi hoga. Sirf accidentally added pending last process delete hoga.');
            }

            const linkedQc = await tx.qCReport.count({ where: { processId: process.id } });
            if (linkedQc > 0) {
                throw new Error('Is process par QC record ban chuka hai. QC reversal ke bina process delete nahi hoga.');
            }

            await tx.workOrderProcess.delete({ where: { id: process.id } });
            const remaining = await tx.workOrderProcess.findMany({
                where: { woId: process.woId },
                orderBy: { sequence: 'asc' }
            });
            for (let index = 0; index < remaining.length; index += 1) {
                await tx.workOrderProcess.update({
                    where: { id: remaining[index].id },
                    data: { sequence: index + 1 }
                });
            }
            await reopenWorkOrderAfterRouteEdit(tx, process.woId);
            return process;
        });

        req.app.get('io')?.emit('workorder:updated', { id: result.woId, type: 'PROCESS_DELETED' });
        res.json({ success: true, message: 'Process deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteWorkOrder = async (req, res) => {
    try {
        await prisma.$transaction(async (tx) => {
            const issues = await tx.materialIssue.findMany({ where: { woId: req.params.id }, select: { id: true } });
            const issueIds = issues.map(issue => issue.id);
            if (issueIds.length) {
                await tx.materialIssueItem.deleteMany({ where: { materialIssueId: { in: issueIds } } });
                await tx.materialIssue.deleteMany({ where: { id: { in: issueIds } } });
            }
            await tx.qCReport.deleteMany({ where: { woId: req.params.id } });
            await tx.dailyOutput.deleteMany({ where: { woId: req.params.id } });
            await tx.workOrderProcess.deleteMany({ where: { woId: req.params.id } });
            await tx.workOrderFormulaReview.deleteMany({ where: { workOrderId: req.params.id } });
            await tx.workOrder.delete({ where: { id: req.params.id } });
        });
        req.app.get('io')?.emit('workorder:updated', { id: req.params.id, type: 'DELETED' });
        res.json({ success: true, message: 'Deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteMaterialIssue = async (req, res) => {
    try {
        await prisma.$transaction(async (tx) => {
            await tx.materialIssueItem.deleteMany({ where: { materialIssueId: req.params.id } });
            await tx.materialIssue.delete({ where: { id: req.params.id } });
        });
        req.app.get('io')?.emit('issue:updated', { id: req.params.id, type: 'DELETED' });
        res.json({ success: true, message: 'Deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteDailyOutput = async (req, res) => {
    try {
        const deleted = await prisma.$transaction(async (tx) => {
            const output = await tx.dailyOutput.findUnique({
                where: { id: req.params.id },
                include: { workOrder: true }
            });
            if (!output) throw new Error('Production telemetry log not found');

            const latest = await tx.dailyOutput.findFirst({
                where: { woId: output.woId },
                orderBy: [{ createdAt: 'desc' }, { date: 'desc' }]
            });
            if (!latest || latest.id !== output.id) {
                throw new Error('Telemetry delete bottom/latest entry se start hoga. Pehle last production log delete karein.');
            }

            const completionMovement = await findCompletionStockMovement(tx, output.workOrder.woNo);
            if (completionMovement) {
                throw new Error('Job Route Card ka finished stock post ho chuka hai. Pehle stock reversal/adjustment karein, phir telemetry delete hoga.');
            }

            await tx.dailyOutput.delete({ where: { id: output.id } });

            const process = await tx.workOrderProcess.findFirst({
                where: { woId: output.woId, processName: output.processName },
                orderBy: { sequence: 'desc' }
            });
            if (process) {
                const remainingLogs = await tx.dailyOutput.findMany({
                    where: { woId: output.woId, processName: output.processName },
                    select: { qtyProduced: true, qtyRejected: true }
                });
                const actualQty = remainingLogs.reduce((sum, log) => sum + Number(log.qtyProduced || 0), 0);
                const rejectQty = remainingLogs.reduce((sum, log) => sum + Number(log.qtyRejected || 0), 0);
                await tx.workOrderProcess.update({
                    where: { id: process.id },
                    data: {
                        actualQty,
                        rejectQty,
                        status: actualQty > 0 || rejectQty > 0 ? 'IN_PROGRESS' : 'PENDING'
                    }
                });
            }

            if (output.workOrder.status === 'COMPLETED') {
                await reopenWorkOrderAfterRouteEdit(tx, output.woId);
            }
            return output;
        });
        req.app.get('io')?.emit('production:output', { id: req.params.id, woId: deleted.woId, type: 'DELETED' });
        res.json({ success: true, message: 'Deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
