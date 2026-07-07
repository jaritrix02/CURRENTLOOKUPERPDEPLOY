# NexusERP — Project Memory

> **Auto-generated master map of the entire codebase.**
> Read this before any update so you know exactly what exists, where, and how it connects.
> Last scanned: 2026-07-06. Counts: **75 Prisma models · 48 API route files · 118 frontend page files · ~148 routes · 16 page modules**.

---

## 1. What is this project?

**NexusERP** — a full-featured Enterprise Resource Planning system for a manufacturing company (references to "NuCork", "Vertex", "GK Vertex" in code). Monorepo with 3 apps:

| App | Path | Stack | Port |
|-----|------|-------|------|
| **Web frontend** | `client/` | React 18 + Vite 5 + Tailwind + Redux Toolkit | `5173` |
| **Backend API** | `server/` | Node.js + Express + Prisma + PostgreSQL | `5000` (env override) |
| **Mobile app** | `client-mobile/` | React Native (Expo SDK 51) + TypeScript | Expo dev |

Vite proxies `/api`, `/uploads`, `/socket.io` → `http://127.0.0.1:5001` (note: proxy target 5001, but server default is 5000 — set `PORT=5001` in `server/.env`).

---

## 2. Run commands (root `package.json`)

```bash
npm run setup      # install client + server deps
npm run dev        # concurrently run server + client (waits for tcp:5001)
npm run dev:mem    # dev with 4GB node memory
npm run build      # build client + prisma generate + prisma db push
npm run start      # server only (production)
# server only:
cd server && npm run dev          # nodemon
cd server && npm run db:push      # prisma db push
cd server && npm run migrate      # prisma migrate dev
cd server && npm run studio       # prisma studio
```

**Required env (`server/.env`):** `DATABASE_URL` (postgres), `JWT_SECRET`, `CLIENT_URL`, `PORT` (use 5001 to match vite proxy).

---

## 3. Frontend (`client/`)

### 3.1 Tech stack
- **React 18** + **Vite 5** (`@vitejs/plugin-react`)
- **State:** Redux Toolkit + react-redux (`store/slices/authSlice.js`)
- **Routing:** react-router-dom v6 (148 routes in `App.jsx`)
- **Forms:** react-hook-form + @hookform/resolvers + **yup** validation
- **HTTP:** axios (`services/api.js`)
- **Styling:** Tailwind CSS 3.4 + postcss + autoprefixer
- **Charts:** recharts
- **Realtime:** socket.io-client (`services/socket.js`)
- **Other:** framer-motion, react-hot-toast, react-to-print, jsbarcode, papaparse (CSV), date-fns, lucide-react, bwip-js

### 3.2 Source layout (`client/src/`)
```
App.jsx              ← route tree + ProtectedRoute (148 routes, lazy-loaded)
main.jsx             ← React entry
index.css            ← Tailwind base
store/index.js
store/slices/authSlice.js   ← login, token persistence, fetchMe bootstrap
services/api.js      ← axios instance, token interceptor, 401→/login, mutation broadcast
services/socket.js   ← socket.io client
hooks/usePermissions.js     ← RBAC hook for hiding buttons/actions
utils/
  accessScope.js, dashboardAccess.js, moduleAliases.js
  filterUtils.js, exportUtils.js, batchLabelPrint.js
  importDuplicateGuard.js, attendanceUtils.js
components/
  layout/   ← Layout, Topbar, ModuleRail
  ui/       ← ExcelFilter, SearchableSelect, ReportPrintTemplate, POPrintTemplate,
              QCReportTemplate, SalarySlipTemplate, NuCorkSalarySlipTemplate,
              EmployeeDossierTemplate, HRRegisterPrintTemplate, CalendarPicker,
              FlipClock, LiveMeter, ModuleCommandDashboard, LocationFields,
              RecordPagination, PretextText
  hr/MasterForms.jsx
  (root) DataTableWithFilters.tsx, FilterPopup.tsx, ExcelFilter.tsx, ExcelColumnFilter.jsx
pages/   ← 16 module folders (see §3.4)
```

### 3.3 Auth & permissions (frontend)
- Token stored in **`sessionStorage`** under key `token`.
- `services/api.js` injects `Authorization: Bearer <token>` on every request.
- On **401** → clears token, redirects to `/login`.
- `App.jsx` wraps protected routes in `ProtectedRoute` (permission-based).
- `hooks/usePermissions.js` reads user permissions → UI buttons hidden/shown by action (`read/write/execute/import/export/deleteSingle/deleteMulti`).
- `utils/moduleAliases.js` maps modules to permission keys.

### 3.4 Page modules (`client/src/pages/`) — 16 folders, 118 files

| Module | Key pages |
|--------|-----------|
| **auth** | Login |
| **admin** | AdminDashboard, Users, AuditLogs, TaskMaster, TaskModuleDashboard |
| **Dashboard** | Dashboard.jsx (root) + Profile.jsx |
| **hr** (16) | Employees, Attendance, AttendanceHistory, Departments, Designations, EmployeeCategories, SalaryRecords, SalarySlips, EmployeeAdvances, EmployeeGatePass, LeaveManagement, Performance, Training, Recruitment, ExitManagement, ESSPortal, HRModuleDashboard |
| **inventory** (8) | Stores, Products, Items, ItemOpening, StockByType, StockMovements, StockRequestApprovals, InventoryDashboard |
| **purchase** (13) | Indents, CreateIndent, IndentApprovals, PurchaseOrders, QuotationComparison, GatePass, GRN, IncomingInspection, PurchaseBills, PurchaseReturns, PurchaseTracking, PurchaseReportViewer, PurchaseModuleDashboard |
| **manufacturing** (11) | BOMManagement, WorkOrders, JobCard, MaterialIssue, IssueHistory, ProductionOutput, ProductionDemand, SFGConversion, ProcessQC, FormulaReviews, ManufacturingDashboard |
| **qc** (7) | IncomingInspection, QCProcess, QCFinal, QCSemiFinished, QCParameters, ItemQCStandards, QCDashboard |
| **sales** (3) | SalesOrders, SalesWorkflow, SalesDashboard |
| **costing** (2) | CostingJobs, CostingDashboard (+ costingUtils.js) |
| **gate** (3) | InwardGatePass, OutwardGatePass, VisitorPass, GateDashboard |
| **maintenance** (3) | MachineMaster, BreakdownReports, MaintenanceDashboard |
| **ci** (Continuous Improvement) (4) | ChecklistMaster, KaizenMaster, PokaYokeMaster, CIDashboard |
| **masters** (24) | Items, Categories, ItemCategoryPage, Units, GSTRates, Terms, Country, State, City, RawMaterials, SemiFinished, FinishedGoods, PackingMaterials, Consumables, ServiceItems, Tooling, CNCTooling, VMCTooling, ToolsFixtures, MeasurementInstruments, FixedAssets, RepairMaintenanceItems, WastageScrap, OtherItemsMaster, MastersDashboard, vendor/ |
| **partners** (7) | CustomerForm, CustomerList, VendorList, GroupMaster, TransportersMaster, PartnerConsolidated, MasterRegistry |
| **reports** | index.jsx |

### 3.5 API mutation broadcast (important pattern)
`services/api.js` dispatches `nexuserp:records-mutated`, `nexuserp:mutation`, and `nexuserp:soft-refresh` custom window events after successful POST/PUT/PATCH/DELETE — used by lists to auto-refresh across tabs.

---

## 4. Backend (`server/`)

### 4.1 Tech stack
- **Express 4** + **Prisma 5** (`@prisma/client`) + **PostgreSQL**
- Auth: **JWT** (jsonwebtoken) + **bcryptjs**
- Uploads: **multer** (`middleware/upload.js`) → `server/uploads/`
- Security: **helmet**, **cors**, **express-rate-limit** (5000 req / 15 min)
- Realtime: **socket.io** (`io` attached to app via `app.set('io', io)`)
- Logging: **morgan** + custom `utils/logger.js`
- Exports/PDF: **exceljs**, **pdfkit**, **bwip-js** (barcodes)
- HTTP server via `createServer` (needed for socket.io), trust proxy 1 (ngrok support).

### 4.2 Entry point (`server/src/index.js`)
Middleware order:
1. `helmet()` → 2. `cors({credentials})` → 3. `express.json({limit:'10mb'})` + JSON parse error handler → 4. `morgan('dev')` → 5. `/uploads` static → 6. ngrok-skip header → 7. rate limiter on `/api/` → 8. `auditMiddleware`.

**Route mounting pattern:**
```
/api/auth            ← public (login) — NO protect
/api  (protect + apiPermissionGuard) ← ALL other routes mounted after this are JWT-protected
/api/users, /api/employees, /api/departments, ... (see §4.4)
/api/demoRecords     ← file-backed (JSON) fallback routes
```
**Important:** `app.use('/api', protect, apiPermissionGuard)` sits BEFORE all module mounts, so every `/api/<module>` is centrally auth + permission guarded.

### 4.3 Auth & permissions (backend)
- `middleware/auth.js` exports: `protect`, `adminOnly`, `checkPermission(module, action)`.
- `protect`: verifies Bearer JWT → loads user + permissions + employee. **Emergency admin** bypass via `EMERGENCY_ADMIN_ID` (see `services/authService.js`).
- `adminOnly`: role === 'ADMIN' gate.
- `checkPermission(module, action)`: action ∈ `read | write | execute | import | export | deleteSingle | deleteMulti`. ADMIN always passes.
- `middleware/apiPermissionGuard.js`: central RBAC by HTTP method → action mapping (GET=read, POST/PUT/PATCH=write, approval verbs=execute, import=import, delete=deleteSingle/deleteMulti).
- `services/moduleCatalog.js`: `resolvePermission()` — the source of truth mapping modules→permission keys.

### 4.4 API routes (`server/src/routes/`) — 48 files

| Domain | Routes |
|--------|--------|
| **Auth** | auth |
| **Admin** | users, notifications, bulkOperations, demoRecords (JSON), locations, reports |
| **HR** | employees, departments, designations, categories, attendance, biometricAttendance, leave, salary, employeeAdvances, employeeGatePasses, visitorGatePasses |
| **Masters** | items, itemCategories, units, gst, terms, stores, products |
| **Inventory** | itemOpenings, movements, stockSummary |
| **Purchase** | indents, purchaseOrders, gatePass, grn, incomingInspection, purchaseBills, purchaseReturns |
| **Sales** | salesOrders |
| **Manufacturing** | bom, workOrders (mounted as `/api/manufacturing`) |
| **QC** | qc, qcParameters, itemQcStandards |
| **Costing** | costing |
| **Maintenance** | machines, breakdowns |
| **CI** | ci (checklist/kaizen/pokayoke) |
| **Tasks** | tasks |
| **Dashboard** | dashboard |

**Aliases mounted:** `/api/advances` → employeeAdvances; `/api/gatepass` → employeeGatePasses.

### 4.5 Controllers (`server/src/controllers/`) — 20 files
advance, attendance, auth, biometricAttendance, costing, departments, designations, employeeCategories, employeeGatePass, employees, indents, itemCategories, items, leave, manufacturing, notification, salary, salesOrders, users, visitorGatePass.

### 4.6 Services (`server/src/services/`)
- `authService.js` — login, token, **EMERGENCY_ADMIN_ID**, emergency admin payload.
- `moduleCatalog.js` — permission module → key resolver (RBAC core).
- `demoDataService.js` — reads/writes `server/data/demo-records.json`.
- `employeeService.js`, `leaveService.js`, `payrollService.js`.
- `purchaseStockDeleteChain.js` — cascading stock cleanup on purchase delete.

### 4.7 Utils (`server/src/utils/`)
`accessLevel.js`, `accessScope.js`, `auditLogger.js` (SystemAuditLog writes + auditMiddleware), `codeGenerator.js` (doc no. gen), `costingCalculator.js`, `employeeStatus.js`, `logger.js`.

### 4.8 Data dirs
- `server/data/demo-records.json` — file-backed store for **customers, groups, transporters, jobs, trainings, performance, exits, leaves, outward gate pass** (see PROJECT_AUDIT_REPORT.md — these are pending Prisma migration).
- `server/uploads/` — multer file uploads.

---

## 5. Database — Prisma (`server/prisma/schema.prisma`)

- **Provider:** `postgresql`, URL from `DATABASE_URL` env.
- **75 models**, **14 enums**.

### 5.1 Enums
`Role` (ADMIN, HOD, MANAGER, SUPERVISOR, PURCHASE, STORE, HR, QC, …), `IndentType`, `ApprovalStatus`, `StoreType`, `ItemType`, `AttendanceStatus`, `QCStage`, `MovementType`, `GSTType`, `LeaveType`, `LeaveStatus`, `DocumentCategory`, `PerformanceRating`, `GoalStatus`.

### 5.2 Models (75) — grouped

**Auth/Admin:** User, Notification, ModulePermission, AccessLevelOption, SystemAuditLog
**HR:** Employee, Department, Designation, EmployeeCategory, EmployeeDocument, Attendance, AttendanceDevice, AttendanceRawLog, AttendanceDeleteAudit, LeavePolicy, LeaveBalance, LeaveRequest, SalarySlip, EmployeeAdvance, EmployeeGatePass, ReviewCycle, PerformanceReview, Goal, KPI, JobPosting, Candidate, TrainingProgram, EmployeeTraining, Task
**Masters/Geo:** Country, State, City, UnitOfMeasurement, GSTRate, TermsAndConditions, ItemCategory, Item, Vendor, Store, Product, PartnerGroup, Transporter, Customer
**Inventory:** ItemOpening, StockMovement
**Purchase:** Indent, IndentItem, PurchaseOrder, POItem, GatePass, GRN, IncomingInspection, PurchaseBill, PurchaseReturn
**Sales:** SalesOrder
**Manufacturing:** BOM, BOMItem, WorkOrder, WorkOrderFormulaReview, WorkOrderProcess, DailyOutput, MaterialIssue, MaterialIssueItem, CostingJob
**QC:** QCTemplate, QCReport, QCParameter, ItemQCStandard
**CI:** ChecklistMaster, Kaizen, PokaYoke
**Maintenance:** Machine, MaintenanceCheckpoint, BreakdownReport
**Gate:** VisitorGatePass

---

## 6. Mobile app (`client-mobile/`)

- **Expo SDK 51** + React Native 0.74 + **TypeScript**.
- Nav: `@react-navigation` (native-stack + bottom-tabs + per-domain stacks).
- State: Redux Toolkit + **redux-persist** (AsyncStorage).
- HTTP: axios (`api/axios.ts`); Auth: JWT in storage.
- Features: biometric auth (expo-local-authentication), push notifs (expo-notifications), offline (netinfo), fonts (Inter, JetBrains Mono), charts (react-native-chart-kit), i18n (i18n-js).
- Structure: `theme/`, `utils/`, `services/` (storage, biometric, notification), `api/` (auth, dashboard, inventory, orders, hr, finance, reports), `store/slices/` (auth, dashboard, inventory, orders, hr, finance, ui), `hooks/`, `navigation/` (AuthNavigator, BottomTabNavigator, stacks: Inventory/Orders/HR/Finance).
- **Status:** Structured but companion to web — covers dashboard, inventory, orders, HR, finance, reports.

---

## 7. Misc root items

- `capacitor.config.json` — Android wrapper (appId `com.nexuserp.app`, webDir `client/dist`). Note: `android/` folder is **deleted in working tree** (git status shows D).
- `tools/ngrok` — ngrok binary for tunneling.
- `config/mcporter.json`, `.mcp.json`, `opencode.json`, `.cursor`, `.gemini`, `.zed`, `.codex`, `.hermes` — various agent/editor configs.
- `excel-like-filter-system/` — standalone filter-system prototype/build dir.
- `import_template/` — CSV/Excel import templates.
- `outputs/` — generated output artifacts.
- `docs/project-map.md` — authoritative module ownership map.
- `docs/route-auth-policy.md` — RBAC policy per route.
- `PROJECT_AUDIT_REPORT.md` — 2026-05-26 audit: lists file-backed endpoints pending Prisma migration + UI cleanup areas.
- `items_diff.txt`, `ui_index_diff.txt` — diff artifacts (large).

---

## 8. Core business workflows (end-to-end)

1. **Auth:** `Login.jsx` → `authSlice` → `POST /api/auth` → JWT → sessionStorage.
2. **Procure-to-stock:** Indent → (approve) → PurchaseOrder → GatePass (inward) → GRN → IncomingInspection → PurchaseBill → StockMovement. Returns via PurchaseReturn.
3. **Manufacturing:** BOM → WorkOrder → MaterialIssue → DailyOutput/ProductionOutput → ProcessQC → SFGConversion.
4. **QC stages:** Incoming (purchase) → Process (manufacturing) → SemiFinished → Final. Params in QCParameter; item standards in ItemQCStandard.
5. **HR/Payroll:** Employees → Attendance (incl. biometric) → Leave → Salary → Advances → GatePass. Performance: ReviewCycle/Goal/KPI. Recruitment: JobPosting/Candidate. Training: TrainingProgram/EmployeeTraining. Exits via ExitManagement (file-backed).
6. **Sales:** SalesOrder → costing → (manufacturing) → dispatch.
7. **CI/Maintenance:** Checklist/Kaizen/PokaYoke; Machines + MaintenanceCheckpoints + BreakdownReports.

---

## 9. Known gaps / pending work (from audit)

File-backed (JSON, not DB) — to migrate to Prisma: **customers, groups, transporters, jobs, trainings, performance, exits, leaves, outward gate pass**. UI cleanup needed on older pages (Gate Outward, HR Recruitment/Training/Performance/Exit/Leave, Partners, PurchaseReportViewer).

---

## 10. Conventions

- **Language:** Code & comments in English; user communication often in Hindi/Hinglish.
- API response shape: `{ success: boolean, message?: string, data?: ... }`.
- Permission actions: `read | write | execute | import | export | deleteSingle | deleteMulti`.
- Frontend lists auto-refresh via `nexuserp:*` window events after mutations.
- Lazy-load pages in `App.jsx`; route guarded by `ProtectedRoute`.
- Admin role bypasses all permission checks (frontend + backend).
