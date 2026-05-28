# ERP Connectivity, Storage, Permission, and UI Audit

Date: 2026-05-26

## Current Coverage

- Frontend page files scanned: 114
- Frontend pages/files with API calls: 94
- Prisma models found: 74
- App routes guarded by `ProtectedRoute`: 117 routed entries
- Client build status: passing
- Server syntax status for new permission layer: passing

## File / Temporary Storage Still In Use

These endpoints are not fully Prisma-table backed. They are stored in `server/data/demo-records.json` through `server/src/routes/demoRecords.js`.

| Endpoint | Store Key | Main Pages Using It | Recommendation |
|---|---|---|---|
| `/customers` | `customers` | Partners Customers, Sales Orders | Migrate to Prisma `Customer` model |
| `/groups` | `groups` | Partner Groups, Unified Partner pages, Vendor/Customer forms | Migrate to Prisma `PartnerGroup` model |
| `/transporters` | `transporters` | Partner Logistics, Purchase Order create | Migrate to Prisma `Transporter` model |
| `/jobs` | `jobs` | HR Recruitment | Migrate to Prisma `JobPosting` / `Candidate` models |
| `/trainings` | `trainings` | HR Training, HR Performance | Migrate to Prisma `TrainingProgram` / `EmployeeTraining` models |
| `/performance` | `performance` | HR Performance | Migrate to Prisma `PerformanceReview`, `Goal`, `KPI` models |
| `/exits` | `exits` | HR Exit Management | Add real exit model or map to employee lifecycle table |
| `/leaves` | `leaves` | HR Leave Management | Migrate to Prisma `LeaveRequest`, `LeaveBalance`, `LeavePolicy` models |
| `/gate-pass/outward` | `outward` | Gate Outward | Add real outward gate pass table or extend gate pass model |

## DB-Backed Areas Already Present

These modules are using Prisma-backed routes/models in the current codebase: users, employees, departments, designations, attendance, salary, advances, employee gate pass, items, units, GST, terms, vendors, stores, products, item openings, stock movements, indents, purchase orders, purchase gate pass, GRN, incoming inspection, purchase bills, purchase returns, BOM, work orders, QC reports/templates/parameters, machines, breakdowns, CI checklists/kaizens/pokayokes, sales orders, costing, tasks, notifications, audit logs, locations.

## Permission Hardening Applied

Added backend API permission enforcement in:

- `server/src/middleware/apiPermissionGuard.js`
- `server/src/index.js`
- `client/src/utils/moduleAliases.js`

The new backend layer checks permission centrally for:

- `read` on `GET`
- `write` on normal `POST/PUT/PATCH`
- `execute` on approval/reject/review/status/cancel/generate/convert actions
- `import` on import/bulk create actions
- `deleteSingle` on single delete
- `deleteMulti` on bulk delete paths

This means users cannot bypass UI buttons by directly calling APIs without the correct permission.

## Permission Notes

- Admin remains unrestricted.
- Route-level page access already uses `ProtectedRoute`.
- Backend now also blocks direct API access for mapped modules.
- Existing bulk delete route keeps its own detailed permission checks.
- Notification/report routes remain login-only because they are personal/system read utilities.

## UI / UX Risk Areas Found

Pages that still need deeper UI cleanup because they are file-backed or have older layouts:

- Gate Outward
- HR Recruitment
- HR Training
- HR Performance
- HR Exit Management
- HR Leave Management
- Partners Customers
- Partner Groups
- Partner Logistics / Transporters
- Partner Unified
- Purchase Report Viewer

## Remaining Work Recommended

1. Migrate the file-backed endpoints above from `demo-records.json` into Prisma tables.
2. Add missing real approval workflows where currently JSON/file records only simulate status.
3. Add page-level button hiding consistently on older pages that do not call `usePermissions`.
4. Run browser smoke testing route-by-route after migration because several pages have old layouts but still compile.
5. Add automated API permission tests for read/write/execute/delete/import/deleteMulti.
