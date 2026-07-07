const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { createServer } = require('http');
const { Server } = require('socket.io');

require('dotenv').config();
const { auditMiddleware } = require('./utils/auditLogger');
const { protect } = require('./middleware/auth');
const apiPermissionGuard = require('./middleware/apiPermissionGuard');

const app = express();
app.set('trust proxy', 1); // Trust first proxy (ngrok) to satisfy express-rate-limit security requirements
const httpServer = createServer(app);

// ─── Socket.io Setup ─────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: !process.env.CLIENT_URL || process.env.CLIENT_URL === '*' ? true : process.env.CLIENT_URL,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
  }
});

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

app.set('io', io); // make io accessible in controllers

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ 
  origin: process.env.CLIENT_URL === '*' ? true : process.env.CLIENT_URL, 
  credentials: true 
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body. Please submit valid JSON or use the import CSV option for spreadsheet data.'
    });
  }
  return next(err);
});
app.use(morgan('dev'));
app.use('/uploads', express.static('uploads'));

app.use((req, res, next) => {
  res.setHeader('ngrok-skip-browser-warning', 'true');
  next();
});

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5000 });
app.use('/api/', limiter);
app.use(auditMiddleware);

// Health check must stay before the protected /api catch-all routes.
app.get('/api/health', (req, res) => res.json({ status: 'OK', time: new Date() }));

const realtimeMutationMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const shouldEmitRealtimeMutation = (req, res) => {
  if (!req.originalUrl?.startsWith('/api/')) return false;
  if (!realtimeMutationMethods.has(req.method)) return false;
  if (res.statusCode >= 400) return false;
  if (req.originalUrl.startsWith('/api/auth')) return false;
  if (req.originalUrl.startsWith('/api/notifications')) return false;
  if (/\/search(?:\?|$)/.test(req.originalUrl)) return false;
  return true;
};

app.use((req, res, next) => {
  res.on('finish', () => {
    if (!shouldEmitRealtimeMutation(req, res)) return;
    req.app.get('io')?.emit('records:updated', {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      at: new Date().toISOString()
    });
  });
  next();
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',       require('./routes/auth'));
app.use('/api', protect, apiPermissionGuard);
app.use('/api/users',      require('./routes/users'));
app.use('/api/employees',  require('./routes/employees'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/designations', require('./routes/designations'));
app.use('/api/employee-categories', require('./routes/categories'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/biometric-attendance', require('./routes/biometricAttendance'));
app.use('/api/units',      require('./routes/units'));
app.use('/api/gst',        require('./routes/gst'));
app.use('/api/terms',      require('./routes/terms'));
app.use('/api/items',      require('./routes/items'));
app.use('/api/vendors',    require('./routes/vendors'));
app.use('/api/stores',     require('./routes/stores'));
app.use('/api/products',   require('./routes/products'));
app.use('/api/item-openings', require('./routes/itemOpenings'));
app.use('/api/stock-summary', require('./routes/stockSummary'));
app.use('/api/movements',  require('./routes/movements'));
app.use('/api/indents',    require('./routes/indents'));
app.use('/api/purchase-orders', require('./routes/purchaseOrders'));
app.use('/api/sales-orders', require('./routes/salesOrders'));
app.use('/api/costing', require('./routes/costing'));
app.use('/api/gate-pass',  require('./routes/gatePass'));
app.use('/api/grn',        require('./routes/grn'));
app.use('/api/incoming-inspection', require('./routes/incomingInspection'));
app.use('/api/purchase-bills', require('./routes/purchaseBills'));
app.use('/api/purchase-returns', require('./routes/purchaseReturns'));
app.use('/api/bom', require('./routes/bom'));
app.use('/api/manufacturing', require('./routes/workOrders'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/item-categories', require('./routes/itemCategories'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/salary', require('./routes/salary'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/qc-parameters', require('./routes/qcParameters'));
app.use('/api/item-qc-standards', require('./routes/itemQcStandards'));
app.use('/api/qc', require('./routes/qc'));
app.use('/api/machines', require('./routes/machines'));
app.use('/api/breakdowns', require('./routes/breakdowns'));
app.use('/api/ci', require('./routes/ci'));

app.use('/api/employee-advances', require('./routes/employeeAdvances'));
app.use('/api/advances', require('./routes/employeeAdvances')); // Alias
app.use('/api/employee-gate-passes', require('./routes/employeeGatePasses'));
app.use('/api/gatepass', require('./routes/employeeGatePasses')); // Alias
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/leaves', require('./routes/leave'));
app.use('/api/bulk-operations', require('./routes/bulkOperations'));
app.use('/api', require('./routes/demoRecords'));
app.use('/api/visitor-gate-passes', require('./routes/visitorGatePasses'));
app.use('/api/locations', require('./routes/locations'));

// ─── Serve Frontend in Production ─────────────────────────────────────────────
const path = require('path');
const clientPath = path.join(__dirname, '../../client/dist');
app.use(express.static(clientPath));

app.get('*', (req, res, next) => {
  if (req.originalUrl.startsWith('/api')) return next();
  res.sendFile(path.join(clientPath, 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: err.message || 'Server Error' });
});

const { prisma, connectDB } = require('./db');
const bcrypt = require('bcryptjs');

const logger = require('./utils/logger');
const { ensureDemoData } = require('./services/demoDataService');
const { syncModulePermissionCatalog } = require('./services/moduleCatalog');
const { startLeaveReturnScheduler } = require('./services/leaveService');
const { startPayrollArchiveScheduler } = require('./services/payrollService');

const PORT = process.env.PORT || 5000;
httpServer.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use. Close the old server process or set a different PORT in server/.env.`);
    process.exit(1);
  }
  throw error;
});

httpServer.listen(PORT, async () => {
  logger.system(`GK Vertex Server running on port ${PORT}`);
  const connected = await connectDB();
  if (!connected) return;

  if (process.env.SEED_DEMO_USERS === 'true') {
    try {
      logger.info('Syncing demo users for all departments...');
      const hashedPassword = await bcrypt.hash('ChangeMe123!', 10);
      
      const demoUsers = [
        { name: 'Admin User',    email: 'admin@nexuserp.com',    role: 'ADMIN' },
        { name: 'HOD User',      email: 'hod@nexuserp.com',      role: 'HOD' },
        { name: 'Purchase User', email: 'purchase@nexuserp.com', role: 'PURCHASE' },
        { name: 'Store User',    email: 'store@nexuserp.com',    role: 'STORE' },
        { name: 'HR User',       email: 'hr@nexuserp.com',       role: 'HR' },
        { name: 'QC User',       email: 'qc@nexuserp.com',       role: 'QC' },
        { name: 'Gate User',     email: 'gate@nexuserp.com',     role: 'GATE' },
        { name: 'Sales User',    email: 'sales@nexuserp.com',    role: 'SALES' },
        { name: 'Maint. User',   email: 'maintenance@nexuserp.com', role: 'MAINTENANCE' },
      ];

      for (const u of demoUsers) {
        try {
          await prisma.user.upsert({
            where: { email: u.email },
            update: { 
              password: hashedPassword,
              role: u.role,
              isActive: true
            },
            create: {
              name: u.name,
              email: u.email,
              password: hashedPassword,
              role: u.role,
              isActive: true,
              permissions: {
                create: [
                  { moduleName: 'Dashboard', canRead: true, canWrite: true, canExecute: true },
                  { moduleName: u.role, canRead: true, canWrite: true, canExecute: true }
                ]
              }
            }
          });
          logger.info(`Synced user: ${u.email} (${u.role})`);
        } catch (userError) {
          logger.error(`Failed to sync user ${u.email}: ${userError.message}`);
        }
      }
      logger.success('Demo users sync cycle completed!');
    } catch (error) {
      logger.error(`Failed to seed demo users: ${error.message}`);
    }
  } else {
    logger.info('Demo users sync skipped. Set SEED_DEMO_USERS=true to enable demo users.');
  }

  if (process.env.SEED_DEMO_DATA === 'true') {
    try {
      const summary = await ensureDemoData();
      logger.success(`Demo data ready: ${summary.employees} employees, ${summary.modules} modules, ${summary.workOrder} work order`);
    } catch (error) {
      logger.error(`Failed to seed demo records: ${error.message}`);
    }
  } else {
    logger.info('Demo data seed skipped. Set SEED_DEMO_DATA=true to enable sample ERP records.');
  }

  try {
    await syncModulePermissionCatalog(prisma, logger);
  } catch (error) {
    logger.error(`Failed to sync module permission catalog: ${error.message}`);
  }

  startPayrollArchiveScheduler({ prisma, logger });
  startLeaveReturnScheduler({ prisma, io, logger });
});
