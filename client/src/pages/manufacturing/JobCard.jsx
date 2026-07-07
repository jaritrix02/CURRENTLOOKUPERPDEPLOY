import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { 
  ClipboardList, Plus, Search, RotateCcw, 
  Activity, Play, CheckCircle2, XCircle, 
  Trash2, Edit3, ChevronRight, Download, 
  Zap, X, Info, Filter, LayoutGrid, 
  Printer, Target, Layers, Box, Cpu, 
  Users, Clock, AlertTriangle, ShieldCheck, FlaskConical,
  FileText, PackageCheck
} from 'lucide-react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { 
  Modal, Badge, PageHeader, Spinner, Empty, FormRow, 
  SearchableSelect, RecordSearchFilter, ExportButton, RecordPagination, useRecordPagination
} from '../../components/ui';
import { exportToCSV } from '../../utils/exportUtils';
import { usePermissions } from '../../hooks/usePermissions';

const PROCESS_OPTIONS = [
  'KNEADER MIX',
  'ROLLING',
  'PACKING',
  'QC PARAMETER CHECK',
  'CORK MIXING INSPECTION',
  'SHEET COOLING',
  'BLOCK MAKING',
  'FINAL PACKING'
];

const hasStoreIssue = (wo) => (wo?.issues || []).some(issue =>
  issue.status === 'APPROVED' || (issue.items || []).length > 0
);

const isProcessQcApproved = (wo, processId) => (wo?.qcReports || []).some(report =>
  report.processId === processId && report.status === 'APPROVED' && report.passOrFail
);

const sortTelemetryLogs = (logs = []) => [...logs].sort((a, b) =>
  new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime()
);

const number = (value) => {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const qty = (value) => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${formatDate(value)} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};

const escapeHtml = (value) => String(value ?? '-')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const getMaterialLines = (wo) => (
  wo?.routeReadiness?.materialLines?.length ? wo.routeReadiness.materialLines : wo?.bom?.items || []
);

const materialLineName = (line) => line?.itemName || line?.item?.itemName || line?.itemId || '-';
const materialLineCode = (line) => line?.itemCode || line?.item?.itemCode || line?.itemId || '-';
const materialLineUnit = (line) => {
  if (typeof line?.unit === 'string') return line.unit;
  if (typeof line?.item?.unit?.unitCode === 'string') return line.item.unit.unitCode;
  if (typeof line?.item?.unit === 'string') return line.item.unit;
  return 'NOS';
};
const materialLinePerUnitQty = (line) => number(line?.perUnitQty ?? line?.qty);
const materialLineRequiredQty = (line, wo) => materialLinePerUnitQty(line) * number(wo?.plannedQty);

const getTotalProduced = (wo) => (wo?.dailyOutputs || []).reduce((sum, log) => sum + number(log.qtyProduced), 0);
const getTotalRejected = (wo) => (wo?.dailyOutputs || []).reduce((sum, log) => sum + number(log.qtyRejected), 0);

const getYieldPercent = (wo) => {
  const totalProduced = getTotalProduced(wo);
  const totalRejected = getTotalRejected(wo);
  const total = totalProduced + totalRejected;
  if (!total) return '100.0';
  return ((totalProduced / total) * 100).toFixed(1);
};

const getRouteMaterialStatus = (wo) => {
  if (!wo?.productionDemand) return 'Demand Not Sent';
  if (hasStoreIssue(wo)) return `Floor Ready ${qty(wo?.routeReadiness?.maxProductionQty)}`;
  if (wo.productionDemand.status === 'APPROVED') return 'Store Issue Pending';
  return 'Approval Pending';
};

const printStatusClass = (status = '') => {
  const key = String(status).toUpperCase();
  if (key.includes('COMPLETE') || key.includes('APPROVED') || key.includes('READY') || key.includes('DONE')) return 'ok';
  if (key.includes('PENDING') || key.includes('IN_PROGRESS') || key.includes('ISSUE')) return 'warn';
  if (key.includes('REJECT') || key.includes('FAIL')) return 'bad';
  return 'neutral';
};

const printPill = (value) => `<span class="pill ${printStatusClass(value)}">${escapeHtml(value || '-')}</span>`;

const buildJobRouteCardPrintHtml = (wo) => {
  const processes = wo?.processes || [];
  const logs = sortTelemetryLogs(wo?.dailyOutputs || []);
  const materialLines = getMaterialLines(wo);
  const qcGateCount = processes.filter(process => process.qcRequired).length;
  const completedCount = processes.filter(process => process.status === 'COMPLETED').length;
  const generatedAt = new Date();
  const totalProduced = getTotalProduced(wo);
  const totalRejected = getTotalRejected(wo);
  const routeNo = wo?.woNo || 'JOB-ROUTE-CARD';

  const materialRows = materialLines.length ? materialLines.map((line, index) => {
    const availableQty = line?.availableQty === undefined ? '-' : qty(line.availableQty);
    const possibleQty = line?.possibleQty === undefined ? '-' : qty(line.possibleQty);
    const stockStatus = line?.availableQty === undefined
      ? 'BOM'
      : number(line.availableQty) >= materialLineRequiredQty(line, wo)
        ? 'Available'
        : 'Shortage';
    return `
      <tr>
        <td class="center">${index + 1}</td>
        <td>
          <strong>${escapeHtml(materialLineCode(line))}</strong>
          <span>${escapeHtml(materialLineName(line))}</span>
        </td>
        <td class="center">${escapeHtml(materialLineUnit(line))}</td>
        <td class="num">${qty(materialLinePerUnitQty(line))}</td>
        <td class="num">${qty(materialLineRequiredQty(line, wo))}</td>
        <td class="num">${escapeHtml(availableQty)}</td>
        <td class="num">${escapeHtml(possibleQty)}</td>
        <td class="center">${printPill(stockStatus)}</td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="8" class="empty">No BOM / floor-stock material lines found.</td></tr>';

  const operationRows = processes.length ? processes.map((process, index) => `
    <tr>
      <td class="center">${escapeHtml(process.sequence || index + 1)}</td>
      <td>
        <strong>${escapeHtml(process.processName)}</strong>
        <span>Operation ID: ${escapeHtml(String(process.id || '').slice(0, 8))}</span>
      </td>
      <td class="num">${qty(process.plannedQty)}</td>
      <td class="num">${qty(process.actualQty)}</td>
      <td class="num">${qty(process.rejectQty)}</td>
      <td class="center">${printPill(process.status)}</td>
      <td class="center">${process.qcRequired ? printPill('QC Gate') : printPill('Not Required')}</td>
      <td>${escapeHtml(process.operatorName || '-')}</td>
      <td>${escapeHtml(formatDateTime(process.startTime))}</td>
      <td>${escapeHtml(formatDateTime(process.endTime))}</td>
      <td class="sign-cell"></td>
    </tr>
  `).join('') : '<tr><td colspan="11" class="empty">No routing operations mapped.</td></tr>';

  const logRows = logs.length ? logs.map((log, index) => `
    <tr>
      <td class="center">${index + 1}</td>
      <td>${escapeHtml(formatDate(log.date))}</td>
      <td>${escapeHtml(log.processName)}</td>
      <td class="num">${qty(log.qtyProduced)}</td>
      <td class="num">${qty(log.qtyRejected)}</td>
      <td>${escapeHtml(log.operatorName)}</td>
      <td class="center">${escapeHtml(log.shift || '-')}</td>
      <td>${escapeHtml(log.remarks || '-')}</td>
    </tr>
  `).join('') : '<tr><td colspan="8" class="empty">No production confirmation logs recorded.</td></tr>';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Job Route Card - ${escapeHtml(routeNo)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #eef2f7; color: #111827; font-family: Arial, Helvetica, sans-serif; font-size: 11px; }
    .sheet { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; padding: 12mm; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16); }
    .topbar { display: grid; grid-template-columns: 1.2fr 1.7fr 1.1fr; border: 2px solid #111827; }
    .brand, .title, .docbox { padding: 10px; min-height: 82px; }
    .brand { border-right: 1px solid #111827; }
    .brand h1 { margin: 0 0 5px; font-size: 18px; letter-spacing: 0.08em; text-transform: uppercase; }
    .brand p, .docbox p { margin: 2px 0; color: #475569; font-size: 10px; font-weight: 700; text-transform: uppercase; }
    .title { border-right: 1px solid #111827; text-align: center; display: flex; flex-direction: column; justify-content: center; }
    .title h2 { margin: 0; font-size: 24px; letter-spacing: 0.12em; text-transform: uppercase; }
    .title p { margin: 6px 0 0; color: #334155; font-size: 10px; font-weight: 800; text-transform: uppercase; }
    .docbox strong { color: #111827; display: inline-block; min-width: 86px; }
    .section-title { margin: 14px 0 0; border: 1px solid #111827; border-bottom: 0; background: #111827; color: #fff; padding: 6px 9px; font-size: 10px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; }
    .info-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #111827; border-right: 0; border-bottom: 0; }
    .field { min-height: 44px; padding: 7px 9px; border-right: 1px solid #111827; border-bottom: 1px solid #111827; }
    .field label { display: block; margin-bottom: 4px; color: #64748b; font-size: 8px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; }
    .field strong { display: block; color: #0f172a; font-size: 12px; line-height: 1.25; text-transform: uppercase; }
    .metrics { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; margin-top: 12px; }
    .metric { border: 1px solid #cbd5e1; padding: 8px; min-height: 54px; }
    .metric label { display: block; color: #64748b; font-size: 8px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; }
    .metric strong { display: block; margin-top: 5px; font-size: 14px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #111827; padding: 6px 7px; vertical-align: top; word-break: break-word; }
    th { background: #e5e7eb; color: #111827; font-size: 8px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; }
    td strong { display: block; font-size: 10px; text-transform: uppercase; }
    td span { display: block; color: #475569; font-size: 9px; margin-top: 2px; }
    .center { text-align: center; }
    .num { text-align: right; font-family: Consolas, 'Courier New', monospace; font-weight: 800; }
    .empty { text-align: center; color: #64748b; font-weight: 800; padding: 16px; text-transform: uppercase; }
    .pill { display: inline-block; min-width: 72px; border-radius: 999px; padding: 3px 7px; font-size: 8px; font-weight: 900; text-align: center; text-transform: uppercase; }
    .pill.ok { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
    .pill.warn { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .pill.bad { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    .pill.neutral { background: #e2e8f0; color: #334155; border: 1px solid #cbd5e1; }
    .sign-cell { height: 36px; }
    .approval-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #111827; border-right: 0; margin-top: 12px; }
    .approval { min-height: 76px; border-right: 1px solid #111827; padding: 8px; }
    .approval label { display: block; color: #64748b; font-size: 8px; font-weight: 900; letter-spacing: 0.1em; text-transform: uppercase; }
    .approval .line { border-bottom: 1px solid #111827; height: 32px; margin: 8px 0 6px; }
    .footer-note { margin-top: 10px; color: #64748b; font-size: 9px; font-weight: 700; line-height: 1.5; }
    @media print {
      body { background: #fff; }
      .sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
      .no-print { display: none !important; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar">
      <div class="brand">
        <h1>NexusERP</h1>
        <p>Manufacturing Control</p>
        <p>Shop Floor Route Card</p>
      </div>
      <div class="title">
        <h2>Job Route Card</h2>
        <p>Production order routing, material traceability and QC checkpoints</p>
      </div>
      <div class="docbox">
        <p><strong>Doc No</strong> ${escapeHtml(routeNo)}</p>
        <p><strong>Rev</strong> ${escapeHtml(wo?.formulaRevision || 1)}</p>
        <p><strong>Printed</strong> ${escapeHtml(formatDateTime(generatedAt))}</p>
      </div>
    </div>

    <div class="section-title">Production Order Header</div>
    <div class="info-grid">
      <div class="field"><label>Job Card / WO</label><strong>${escapeHtml(routeNo)}</strong></div>
      <div class="field"><label>Product / Formula</label><strong>${escapeHtml(wo?.bom?.productName || 'Formula not linked')}</strong></div>
      <div class="field"><label>BOM Code / Version</label><strong>${escapeHtml(`${wo?.bom?.bomCode || '-'} / ${wo?.bom?.version || '-'}`)}</strong></div>
      <div class="field"><label>Batch Qty</label><strong>${escapeHtml(qty(wo?.plannedQty))} LOT</strong></div>
      <div class="field"><label>Start Date</label><strong>${escapeHtml(formatDate(wo?.startDate))}</strong></div>
      <div class="field"><label>Target End Date</label><strong>${escapeHtml(formatDate(wo?.endDate))}</strong></div>
      <div class="field"><label>Requested By</label><strong>${escapeHtml(wo?.requestedBy?.name || wo?.requestDepartment || '-')}</strong></div>
      <div class="field"><label>Lab Approval</label><strong>${escapeHtml(wo?.labStatus || '-')}</strong></div>
    </div>

    <div class="metrics">
      <div class="metric"><label>Material Flow</label><strong>${escapeHtml(getRouteMaterialStatus(wo))}</strong></div>
      <div class="metric"><label>Operations</label><strong>${completedCount}/${processes.length}</strong></div>
      <div class="metric"><label>QC Gates</label><strong>${qcGateCount}</strong></div>
      <div class="metric"><label>Good / Reject</label><strong>${escapeHtml(`${qty(totalProduced)} / ${qty(totalRejected)}`)}</strong></div>
      <div class="metric"><label>Yield</label><strong>${escapeHtml(getYieldPercent(wo))}%</strong></div>
    </div>

    <div class="section-title">BOM Material Issue / Floor Stock</div>
    <table>
      <thead>
        <tr>
          <th style="width:36px">Seq</th>
          <th>Material</th>
          <th style="width:58px">UOM</th>
          <th style="width:76px">BOM / Lot</th>
          <th style="width:88px">Required</th>
          <th style="width:88px">Floor Stock</th>
          <th style="width:88px">Possible</th>
          <th style="width:88px">Status</th>
        </tr>
      </thead>
      <tbody>${materialRows}</tbody>
    </table>

    <div class="section-title">Operation Routing And Confirmation</div>
    <table>
      <thead>
        <tr>
          <th style="width:36px">Seq</th>
          <th>Operation / Work Center</th>
          <th style="width:70px">Plan</th>
          <th style="width:70px">Good</th>
          <th style="width:70px">Reject</th>
          <th style="width:82px">Status</th>
          <th style="width:82px">QC</th>
          <th style="width:92px">Operator</th>
          <th style="width:88px">Start</th>
          <th style="width:88px">End</th>
          <th style="width:78px">Sign</th>
        </tr>
      </thead>
      <tbody>${operationRows}</tbody>
    </table>

    <div class="section-title">Daily Production Log</div>
    <table>
      <thead>
        <tr>
          <th style="width:36px">Seq</th>
          <th style="width:82px">Date</th>
          <th>Process</th>
          <th style="width:78px">Produced</th>
          <th style="width:78px">Rejected</th>
          <th style="width:100px">Operator</th>
          <th style="width:70px">Shift</th>
          <th>Remarks</th>
        </tr>
      </thead>
      <tbody>${logRows}</tbody>
    </table>

    <div class="approval-grid">
      <div class="approval"><label>Prepared By</label><div class="line"></div><span>Name / Date</span></div>
      <div class="approval"><label>Production Incharge</label><div class="line"></div><span>Sign / Date</span></div>
      <div class="approval"><label>Quality Approval</label><div class="line"></div><span>Sign / Date</span></div>
      <div class="approval"><label>Stores Verification</label><div class="line"></div><span>Sign / Date</span></div>
    </div>

    <p class="footer-note">
      Controlled ERP document. Material consumption, operation confirmation, rejections and QC decisions must be updated in NexusERP before physical closure of this route card.
    </p>
  </div>
  <script>
    window.addEventListener('load', function () {
      window.focus();
      setTimeout(function () { window.print(); }, 300);
    });
  </script>
</body>
</html>`;
};

const openJobRouteCardPrint = (wo) => {
  if (!wo) return toast.error('Job Route Card select karein');
  const printWindow = window.open('', '_blank', 'width=1100,height=1400');
  if (!printWindow) return toast.error('Print popup blocked. Browser popup allow karein.');
  printWindow.document.open();
  printWindow.document.write(buildJobRouteCardPrintHtml(wo));
  printWindow.document.close();
  return true;
};

const processLoadQty = (process) => number(process?.actualQty) + number(process?.rejectQty);

const safeTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const getLastProcessId = (wo) => {
  const processes = wo?.processes || [];
  return processes.length ? processes[processes.length - 1]?.id : null;
};

const getProcessAllowedQty = (wo, process) => {
  const processes = wo?.processes || [];
  const currentIndex = processes.findIndex(row => row.id === process?.id);
  const currentUsed = processLoadQty(process);
  const plannedBalance = Math.max(0, number(process?.plannedQty || wo?.plannedQty) - currentUsed);
  if (currentIndex <= 0) return Math.min(plannedBalance, number(wo?.routeReadiness?.maxProductionQty));
  const previous = processes[currentIndex - 1];
  return Math.min(plannedBalance, Math.max(0, number(previous?.actualQty) - currentUsed));
};

const nextRunnableProcess = (wo) => (wo?.processes || []).find(process => process.status !== 'COMPLETED') || null;

const dash = (value) => {
  const text = String(value ?? '').trim();
  return text || '-';
};

const getCompletedProcessCount = (wo) => (wo?.processes || []).filter(process => process.status === 'COMPLETED').length;
const getQcGateCount = (wo) => (wo?.processes || []).filter(process => process.qcRequired).length;
const getRouteProgress = (wo) => {
  const total = wo?.processes?.length || 0;
  if (!total) return 0;
  return Math.round((getCompletedProcessCount(wo) / total) * 100);
};

const getProcessProducedQty = (wo, process) => (wo?.dailyOutputs || [])
  .filter(log => log.processId === process?.id || log.processName === process?.processName)
  .reduce((sum, log) => sum + number(log.qtyProduced), 0);

const getLastProcessName = (wo) => {
  const processes = wo?.processes || [];
  if (!processes.length) return 'No process mapped';
  const active = processes.find(process => process.status === 'IN_PROGRESS');
  if (active) return active.processName;
  const lastCompleted = [...processes].reverse().find(process => process.status === 'COMPLETED');
  if (lastCompleted && getRouteProgress(wo) === 100) return 'All process completed';
  if (lastCompleted) return lastCompleted.processName;
  return 'Pending start';
};

const getStatusTone = (status = '') => {
  const key = String(status).toUpperCase();
  if (key.includes('COMPLETE') || key.includes('APPROVED') || key.includes('READY')) return 'emerald';
  if (key.includes('IN_PROGRESS') || key.includes('ISSUE')) return 'blue';
  if (key.includes('PENDING') || key.includes('DEMAND')) return 'amber';
  if (key.includes('REJECT') || key.includes('FAIL')) return 'rose';
  return 'slate';
};

const toneClasses = {
  blue: {
    box: 'border-blue-200/80 bg-blue-50/80 text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-200',
    icon: 'bg-blue-600 text-white shadow-blue-500/20',
    bar: 'bg-blue-600'
  },
  emerald: {
    box: 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-500/10 dark:text-emerald-200',
    icon: 'bg-emerald-600 text-white shadow-emerald-500/20',
    bar: 'bg-emerald-500'
  },
  amber: {
    box: 'border-amber-200/80 bg-amber-50/80 text-amber-700 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200',
    icon: 'bg-amber-500 text-white shadow-amber-500/20',
    bar: 'bg-amber-500'
  },
  rose: {
    box: 'border-rose-200/80 bg-rose-50/80 text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200',
    icon: 'bg-rose-600 text-white shadow-rose-500/20',
    bar: 'bg-rose-500'
  },
  slate: {
    box: 'border-slate-200/80 bg-slate-50/80 text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200',
    icon: 'bg-slate-700 text-white shadow-slate-500/20',
    bar: 'bg-slate-400'
  }
};

function MetricTile({ label, value, hint, icon: Icon, tone = 'blue' }) {
  const classes = toneClasses[tone] || toneClasses.blue;
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/85 p-3 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1 truncate text-lg font-black text-slate-950 dark:text-white">{value}</p>
          {hint && <p className="mt-0.5 truncate text-[10px] font-bold text-slate-500 dark:text-slate-500">{hint}</p>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg shadow-lg ${classes.icon}`}>
          <Icon size={17} />
        </div>
      </div>
    </div>
  );
}

function DetailTile({ label, value, mono = false }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
      <p className="truncate text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-1 truncate text-sm font-black text-slate-950 dark:text-white ${mono ? 'font-mono' : ''}`} title={dash(value)}>
        {dash(value)}
      </p>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, action }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-blue-600 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-cyan-200">
          <Icon size={16} />
        </span>
        <h3 className="truncate text-sm font-black uppercase text-slate-950 dark:text-white">{title}</h3>
      </div>
      {action}
    </div>
  );
}

function RouteProgress({ value }) {
  const tone = value >= 100 ? 'emerald' : value > 0 ? 'blue' : 'slate';
  return (
    <div className="min-w-[160px]">
      <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
        <span>Progress</span>
        <span>{value}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        <div className={`h-full rounded-full ${toneClasses[tone].bar}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function StatusPill({ status, children }) {
  const tone = getStatusTone(status || children);
  const classes = toneClasses[tone] || toneClasses.slate;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${classes.box}`}>
      {children || String(status || 'UNKNOWN').replaceAll('_', ' ')}
    </span>
  );
}

const JobCard = () => {
  const navigate = useNavigate();
  const { canDeleteSingle } = usePermissions('manufacturing_job_card');
  const [workOrders, setWorkOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedWO, setSelectedWO] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [selectedProcess, setSelectedProcess] = useState(null);
  const [entryForm, setEntryForm] = useState({
    qtyProduced: '',
    qtyRejected: '',
    operatorName: '',
    shift: 'MORNING',
    startTime: '',
    endTime: '',
    machineName: '',
    machineCost: '',
    laborCost: '',
    remarks: ''
  });
  const [processForm, setProcessForm] = useState({ processName: PROCESS_OPTIONS[0], plannedQty: '', qcRequired: false });
  const [isNewJobCard, setIsNewJobCard] = useState(false);
  const [tempSelectedWO, setTempSelectedWO] = useState(null);
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);

  const handleSaveNewJobCard = async () => {
    if (!tempSelectedWO) {
      toast.error("Pehle ek Production Work Order select karein.");
      return;
    }
    const tid = toast.loading("Saving and activating Job Route Card...");
    try {
      await api.put(`/manufacturing/${tempSelectedWO.id}/lab-approval`, {
        status: 'APPROVED',
        bomId: tempSelectedWO.bomId
      });
      toast.success("Job Route Card saved & activated successfully!", { id: tid });
      setShowModal(false);
      setIsNewJobCard(false);
      setTempSelectedWO(null);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to activate Job Route Card", { id: tid });
    }
  };

  const load = async ({ silent = false, selectedId } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/manufacturing');
      const nextWorkOrders = res.data.data || [];
      setWorkOrders(nextWorkOrders);
      const activeSelectedId = selectedId === undefined ? selectedWO?.id : selectedId;
      if (activeSelectedId) {
        const updated = nextWorkOrders.find(wo => wo.id === activeSelectedId);
        if (updated) setSelectedWO(updated);
      }
      return nextWorkOrders;
    } catch (err) { toast.error('Production Archive Link Failure'); }
    finally { if (!silent) setLoading(false); }
    return [];
  };

  useEffect(() => {
    load();

    const handleMutation = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || event.detail?.url || event.detail?.path || '');
      if (endpoint.includes('/manufacturing')) {
        load({ silent: true });
      }
    };

    window.addEventListener('nexuserp:mutation', handleMutation);
    window.addEventListener('nexuserp:records-mutated', handleMutation);

    return () => {
      window.removeEventListener('nexuserp:mutation', handleMutation);
      window.removeEventListener('nexuserp:records-mutated', handleMutation);
    };
  }, [selectedWO?.id]);

  const refreshOpenRoute = async (woId = selectedWO?.id) => {
    if (!woId) return null;
    const nextWorkOrders = await load({ silent: true, selectedId: woId });
    const updated = nextWorkOrders.find(wo => wo.id === woId);
    if (updated) {
      setSelectedWO(updated);
      setShowModal(true);
    }
    return updated || null;
  };

  const runnableWorkOrders = useMemo(() => workOrders.filter(wo => wo.labStatus === 'APPROVED'), [workOrders]);
  const activeWO = isNewJobCard ? tempSelectedWO : selectedWO;

  const filteredWOs = useMemo(() => {
    return runnableWorkOrders.filter(wo => {
      const s = search.toLowerCase();
      const matchesSearch = !s || String(wo.woNo || '').toLowerCase().includes(s) || String(wo.bom?.productName || '').toLowerCase().includes(s);
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(wo.id);
      return matchesSearch && matchesExcel;
    });
  }, [runnableWorkOrders, search, recordFilterIds]);
  const woPagination = useRecordPagination(filteredWOs, {
    resetKey: JSON.stringify({ search, recordFilterIds })
  });

  const handleExport = () => {
    const headers = [
      { label: 'JOB NO', key: 'woNo' },
      { label: 'PRODUCT', key: 'bom.productName' },
      { label: 'TARGET QTY', key: 'plannedQty' },
      { label: 'STATUS', key: 'status' }
    ];
    exportToCSV(filteredWOs, 'Production_Job_Archive', headers);
    toast.success('Production Ledger Exported');
  };

  const finishProcess = async (proc) => {
    if (proc.qcRequired && !isProcessQcApproved(selectedWO, proc.id)) {
      return toast.error('Is process ka Floor QC approval pending hai. QC pass ke baad hi finalize hoga.');
    }
    const tid = toast.loading(`Archiving ${proc.processName}...`);
    try {
        await api.put('/manufacturing/process-status', { processId: proc.id, status: 'COMPLETED', woId: selectedWO.id });
        toast.success('Operation Finalized', { id: tid });
        await refreshOpenRoute(selectedWO?.id);
    } catch (err) { toast.error(err.response?.data?.message || 'Authorization Denied', { id: tid }); }
  };

  const openEntryModal = (proc) => {
    if (!hasStoreIssue(selectedWO)) return toast.error('Store issue ke baad hi job route card run hoga');
    const allowedQty = getProcessAllowedQty(selectedWO, proc);
    if (allowedQty <= 0) return toast.error('Is process ke liye abhi allowed production qty zero hai. Material/previous process output check karein.');
    const now = new Date();
    const localNow = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setSelectedProcess(proc);
    setEntryForm({
      qtyProduced: '',
      qtyRejected: '',
      operatorName: proc.operatorName || '',
      shift: 'MORNING',
      startTime: proc.startTime ? proc.startTime.slice(0, 16) : localNow,
      endTime: '',
      machineName: '',
      machineCost: '',
      laborCost: '',
      remarks: ''
    });
    setShowEntryModal(true);
  };

  const submitEntry = async () => {
    if (!entryForm.qtyProduced || !entryForm.operatorName) return toast.error('Technical parameters incomplete');
    if (!hasStoreIssue(selectedWO)) return toast.error('Store issue ke baad hi job route card run hoga');
    const entryLoadQty = number(entryForm.qtyProduced) + number(entryForm.qtyRejected);
    const allowedQty = getProcessAllowedQty(selectedWO, selectedProcess);
    if (entryLoadQty > allowedQty) return toast.error(`Entry ${qty(entryLoadQty)} allowed qty ${qty(allowedQty)} se zyada hai.`);
    const tid = toast.loading('Synchronizing Production Logs...');
    try {
      const costRemark = [
        entryForm.machineCost ? `Machine Cost: ${entryForm.machineCost}` : '',
        entryForm.laborCost ? `Labor Cost: ${entryForm.laborCost}` : ''
      ].filter(Boolean).join(' | ');
      await api.post('/manufacturing/daily-output', {
        woId: selectedWO.id,
        processId: selectedProcess.id,
        processName: selectedProcess.processName,
        ...entryForm,
        remarks: [entryForm.remarks, costRemark].filter(Boolean).join(' | ')
      });
      toast.success('Log Synchronized', { id: tid });
      setShowEntryModal(false);
      await refreshOpenRoute(selectedWO?.id);
    } catch (err) { toast.error(err.response?.data?.message || 'Transmission Failure', { id: tid }); }
  };

  const raiseDemand = async () => {
    if (!selectedWO?.id) return;
    const tid = toast.loading('Synchronizing BOM demand slip...');
    try {
      const res = await api.post('/manufacturing/generate-indent', { woId: selectedWO.id });
      toast.success(res.data.message || 'Demand Material Slip ready', { id: tid });
      await refreshOpenRoute(selectedWO.id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Demand slip failed', { id: tid });
    }
  };

  const openProcessModal = () => {
    setProcessForm({
      processName: PROCESS_OPTIONS[0],
      plannedQty: selectedWO?.plannedQty || '',
      qcRequired: false
    });
    setShowProcessModal(true);
  };

  const submitProcess = async () => {
    if (!selectedWO?.id || !processForm.processName) return toast.error('Select process first');
    const tid = toast.loading('Adding process to route card...');
    try {
      await api.post(`/manufacturing/${selectedWO.id}/processes`, processForm);
      toast.success('Process added to Job Route Card', { id: tid });
      setShowProcessModal(false);
      await refreshOpenRoute(selectedWO.id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Process add failed', { id: tid });
    }
  };

  const deleteWorkOrder = async (wo) => {
    if (!wo?.id) return;
    if (!canDeleteSingle) return toast.error('Job Route Card delete permission required');
    const label = wo.woNo || wo.bom?.productName || 'selected route card';
    if (!window.confirm(`${label} Job Route Card permanently delete karna hai? Iske process, production log, QC aur issue links bhi remove honge.`)) return;
    const tid = toast.loading('Deleting Job Route Card...');
    try {
      await api.delete(`/manufacturing/${wo.id}`);
      toast.success('Job Route Card deleted', { id: tid });
      if (selectedWO?.id === wo.id) {
        setShowModal(false);
        setSelectedWO(null);
      }
      setRecordFilterIds(prev => Array.isArray(prev) ? prev.filter(id => id !== wo.id) : prev);
      await load({ silent: true, selectedId: null });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Job Route Card delete nahi hua', { id: tid });
    }
  };

  const deleteProcess = async (proc) => {
    if (!proc?.id) return;
    if (!window.confirm(`${proc.processName} process delete karna hai?`)) return;
    const tid = toast.loading('Deleting process...');
    try {
      const routeId = selectedWO?.id || proc.woId;
      await api.delete(`/manufacturing/processes/${proc.id}`);
      toast.success('Process deleted', { id: tid });
      await refreshOpenRoute(routeId);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Process delete nahi hua', { id: tid });
    }
  };

  const deleteTelemetryLog = async (log) => {
    if (!log?.id) return;
    if (!window.confirm('Last production telemetry log delete karna hai?')) return;
    const tid = toast.loading('Deleting telemetry log...');
    try {
      await api.delete(`/manufacturing/daily-output/${log.id}`);
      toast.success('Telemetry log deleted', { id: tid });
      await refreshOpenRoute(selectedWO?.id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Telemetry delete nahi hua', { id: tid });
    }
  };

  const pageStats = useMemo(() => ({
    total: runnableWorkOrders.length,
    floorReady: runnableWorkOrders.filter(hasStoreIssue).length,
    running: runnableWorkOrders.filter(wo => (wo.processes || []).some(process => process.status === 'IN_PROGRESS')).length,
    completed: runnableWorkOrders.filter(wo => getRouteProgress(wo) === 100 && (wo.processes || []).length > 0).length
  }), [runnableWorkOrders]);

  const getRequiredQty = (wo) => (wo?.bom?.items || []).reduce((sum, item) => sum + (Number(item.qty || 0) * Number(wo.plannedQty || 0)), 0);
  const getMaterialStatus = (wo) => {
    if (!wo?.productionDemand) return 'DEMAND NOT SENT';
    if (hasStoreIssue(wo)) return `FLOOR READY ${qty(wo.routeReadiness?.maxProductionQty)}`;
    if (wo.productionDemand.status === 'APPROVED') return 'STORE ISSUE PENDING';
    return 'APPROVAL PENDING';
  };

  const activeProcesses = activeWO?.processes || [];
  const activeLogs = sortTelemetryLogs(activeWO?.dailyOutputs || []);
  const activeMaterialLines = getMaterialLines(activeWO);
  const activeProgress = getRouteProgress(activeWO);
  const activeProduced = getTotalProduced(activeWO);
  const activeRejected = getTotalRejected(activeWO);

  return (
    <div className="record-page-shell animate-fade-in pb-4">
      <PageHeader 
        title="Job Route Card" 
        subtitle="Store issue ke baad production process, operator log, QC gate aur output tracking."
        icon={<Cpu size={22} className="text-blue-600" />}
        actions={<>
          <button type="button" onClick={() => { setSelectedWO(null); setTempSelectedWO(null); setIsNewJobCard(true); setShowModal(true); }} className="btn-primary h-[42px] px-4">
            <Plus size={16} /> Add Job Route Card
          </button>
          <ExportButton onClick={handleExport} moduleName="manufacturing_job_card" />
          <button type="button" onClick={() => load()} className="btn-secondary h-[42px] px-4">
            <RotateCcw size={15} /> Refresh
          </button>
        </>} 
      />

      <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile label="Route Cards" value={pageStats.total} hint="approved job cards" icon={ClipboardList} tone="blue" />
        <MetricTile label="Floor Ready" value={pageStats.floorReady} hint="material issued" icon={PackageCheck} tone="emerald" />
        <MetricTile label="Running" value={pageStats.running} hint="active operation" icon={Activity} tone="amber" />
        <MetricTile label="Completed" value={pageStats.completed} hint="all processes done" icon={CheckCircle2} tone="emerald" />
      </section>

      <section className="rounded-xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(260px,0.9fr)_minmax(320px,1.2fr)_auto] xl:items-end">
          <div>
            <label className="label">Quick Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="input-field pl-10"
                placeholder="Job card, product, BOM..."
              />
            </div>
          </div>
          <RecordSearchFilter
            label="Job Card Filter"
            placeholder="All Job Cards"
            records={runnableWorkOrders}
            getLabel={(wo) => `${wo.woNo || ''} - ${wo.bom?.productName || 'Formula not linked'}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
          />
          <button type="button" onClick={() => { setSearch(''); setRecordFilterIds(null); }} className="btn-secondary h-[42px] px-7">
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </section>

      {loading ? <Spinner size="lg" /> : (
        <section className="record-table-card overflow-hidden rounded-xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1180px]">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Job Card</th>
                  <th className="table-th">Product</th>
                  <th className="table-th">Material</th>
                  <th className="table-th">Operations</th>
                  <th className="table-th">Output</th>
                  <th className="table-th">Batch</th>
                  <th className="table-th">Updated</th>
                  <th className="table-th sticky right-0 z-30 w-24 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                <AnimatePresence>
                  {!woPagination.pageRecords.length ? (
                    <tr>
                      <td colSpan={8} className="p-4">
                        <Empty message="Lab formula approve hone ke baad job route card yaha auto show hoga." />
                      </td>
                    </tr>
                  ) : woPagination.pageRecords.map((wo, index) => {
                    const progress = getRouteProgress(wo);
                    const completed = getCompletedProcessCount(wo);
                    const total = wo.processes?.length || 0;
                    return (
                      <motion.tr
                        key={wo.id}
                        data-record-id={wo.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: index * 0.015 }}
                        className="group cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                        onClick={() => { setSelectedWO(wo); setShowModal(true); }}
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                              <Cpu size={18} />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-black uppercase text-slate-950 dark:text-white">{dash(wo.woNo)}</p>
                              <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{formatDate(wo.startDate || wo.createdAt)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <p className="max-w-[260px] truncate text-sm font-black text-slate-950 dark:text-white" title={wo.bom?.productName}>{dash(wo.bom?.productName)}</p>
                          <p className="mt-1 text-[10px] font-black uppercase text-blue-600 dark:text-cyan-300">{dash(wo.bom?.bomCode)} / {dash(wo.referenceNo)}</p>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-2">
                            <StatusPill status={getMaterialStatus(wo)}>{getMaterialStatus(wo)}</StatusPill>
                            <p className="text-[10px] font-bold uppercase text-slate-500">{qty(getRequiredQty(wo))} required</p>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-black text-slate-950 dark:text-white">{completed}/{total}</span>
                              <span className="text-[10px] font-bold uppercase text-slate-500">{getLastProcessName(wo)}</span>
                            </div>
                            <RouteProgress value={progress} />
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <div className="grid min-w-[160px] grid-cols-2 gap-2">
                            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50 px-3 py-2 dark:border-emerald-400/20 dark:bg-emerald-500/10">
                              <p className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-300">Good</p>
                              <p className="mt-1 text-sm font-black text-slate-950 dark:text-white">{qty(getTotalProduced(wo))}</p>
                            </div>
                            <div className="rounded-xl border border-rose-200/80 bg-rose-50 px-3 py-2 dark:border-rose-400/20 dark:bg-rose-500/10">
                              <p className="text-[9px] font-black uppercase text-rose-600 dark:text-rose-300">Reject</p>
                              <p className="mt-1 text-sm font-black text-slate-950 dark:text-white">{qty(getTotalRejected(wo))}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-sm font-black text-slate-950 dark:text-white">{qty(wo.plannedQty)} NOS</p>
                          <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{dash(wo.batchNo)}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-sm font-black text-slate-950 dark:text-white">{formatDate(wo.updatedAt || wo.createdAt)}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{safeTime(wo.updatedAt || wo.createdAt)}</p>
                        </td>
                        <td className="sticky right-0 z-10 bg-white/95 px-4 py-4 text-center shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                          <button
                            type="button"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-300/40 bg-blue-500/10 text-blue-600 transition hover:bg-blue-600 hover:text-white dark:text-cyan-200"
                            title="Open route card"
                            aria-label="Open route card"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedWO(wo);
                              setShowModal(true);
                            }}
                          >
                            <ChevronRight size={16} />
                          </button>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={woPagination.page}
            totalRecords={woPagination.totalRecords}
            pageSize={woPagination.pageSize}
            onPageChange={woPagination.setPage}
            label="job cards"
          />
        </section>
      )}

      {false && (
        <>
        <div className="card overflow-hidden shadow-sm bg-white border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-800 text-[11px] font-bold">
                  {['Job Card No', 'Job Type', 'Job Date', 'SOP/MAO No.', 'Item Code', 'Item Name', 'Job Qty', 'Batch No.', 'Last Process Name', 'Remark'].map(header => (
                    <th key={header} className="border border-slate-300 px-2 py-1 text-left whitespace-nowrap">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredWOs.length === 0 ? (
                  <tr><td colSpan={10} className="border border-slate-300"><Empty message="Lab formula approve hone ke baad job route card yaha auto show hoga." /></td></tr>
                ) : woPagination.pageRecords.map((wo, index) => {
                  const lastCompletedProcess = (wo.processes || []).slice().reverse().find(p => p.status === 'COMPLETED');
                  const lastProcessName = lastCompletedProcess ? lastCompletedProcess.processName : (wo.processes?.[0] ? 'PENDING START' : 'ALL PROCESS COMPLETED');
                  return (
                    <tr 
                      key={wo.id} 
                      data-record-id={wo.id} 
                      className={`cursor-pointer transition-colors hover:bg-orange-50 ${index % 2 === 0 ? 'bg-white' : 'bg-[#fff5e6]'}`}
                      onClick={() => { setSelectedWO(wo); setShowModal(true); }}
                    >
                      <td className="border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-900">{wo.woNo}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">Make to Stock</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">{new Date(wo.startDate || wo.createdAt).toLocaleDateString('en-GB')}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">{wo.referenceNo || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">{wo.bom?.bomCode || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900 font-medium truncate max-w-[150px]" title={wo.bom?.productName}>{wo.bom?.productName || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900 text-right">{wo.plannedQty}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">{wo.batchNo || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900">{lastProcessName}</td>
                      <td className="border border-slate-300 px-2 py-1 text-[11px] text-slate-900 truncate max-w-[100px]">{wo.remarks || wo.labRemark || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={woPagination.page}
            totalRecords={woPagination.totalRecords}
            pageSize={woPagination.pageSize}
            onPageChange={woPagination.setPage}
            label="job cards"
          />
        </div>

        <div className="hidden">
          <AnimatePresence>
            {filteredWOs.length === 0 ? (
              <div className="col-span-full"><Empty message="No operational job cards detected in registry" /></div>
            ) : woPagination.pageRecords.map((wo, idx) => (
              <motion.div 
                key={wo.id} 
                initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }} transition={{ delay: idx * 0.05 }}
                className="card p-8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl hover:shadow-blue-500/10 transition-all duration-500 group relative overflow-hidden cursor-pointer"
                onClick={() => { setSelectedWO(wo); setShowModal(true); }}
              >
                <div className="absolute top-0 right-0 p-8 text-blue-600/5"><Box size={120}/></div>
                
                <div className="flex justify-between items-start relative z-10 mb-8">
                   <div className="space-y-1">
                      <p className="text-[9px] font-black text-blue-600 uppercase tracking-[0.3em]">Card Registry: {wo.woNo}</p>
                      <h3 className="text-[14px] font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none mt-2">{wo.bom?.productName || 'Formula not linked'}</h3>
                   </div>
                   <Badge status={wo.status} />
                </div>

                <div className="grid grid-cols-2 gap-4 relative z-10 mb-8">
                   <div className="p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/10 group-hover:bg-blue-600/5 transition-colors">
                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Batch Qty</p>
                      <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{wo.plannedQty} <span className="text-[10px]">LOT</span></p>
                   </div>
                   <div className="p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/10 group-hover:bg-blue-600/5 transition-colors">
                      <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Operations</p>
                      <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{wo.processes?.length || 0} <span className="text-[10px]">PHASES</span></p>
                   </div>
                </div>

                <div className="flex items-center gap-1.5 relative z-10">
                   {wo.processes?.map((p, i) => (
                      <div key={i} className={`h-1.5 flex-1 rounded-full ${p.status === 'COMPLETED' ? 'bg-emerald-500' : p.status === 'IN_PROGRESS' ? 'bg-blue-500 animate-pulse' : 'bg-slate-200 dark:bg-white/10'}`} />
                   ))}
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-white/5 flex justify-between items-center relative z-10">
                   <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Clock size={10}/> Last Synced: {safeTime(wo.updatedAt)}</span>
                   <button className="p-2 rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-500/20"><ChevronRight size={16}/></button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <div className="col-span-full">
            <RecordPagination
              page={woPagination.page}
              totalRecords={woPagination.totalRecords}
              pageSize={woPagination.pageSize}
              onPageChange={woPagination.setPage}
              label="job cards"
            />
          </div>
        </div>
        </>
      )}

      {/* REDESIGNED JOB CARD DETAIL MODAL */}
      <Modal
        open={showModal}
        onClose={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }}
        title={isNewJobCard ? 'New Job Route Card' : `Job Route Card - ${activeWO?.woNo || ''}`}
        size="full"
      >
        <div className="space-y-4">
          {isNewJobCard && (
            <section className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-4 dark:border-cyan-400/20 dark:bg-cyan-400/10">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[220px_1fr] lg:items-center">
                <div>
                  <p className="text-[10px] font-black uppercase text-blue-700 dark:text-cyan-200">Production Work Order</p>
                  <p className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">Select a pending order to activate its route card.</p>
                </div>
                <SearchableSelect
                  options={workOrders.filter(wo => wo.labStatus === 'PENDING').map(wo => ({
                    label: `${wo.woNo} - ${wo.bom?.productName || 'Formula not linked'} (${wo.plannedQty} NOS)`,
                    value: wo.id
                  }))}
                  value={tempSelectedWO?.id || ''}
                  onChange={(id) => {
                    const found = workOrders.find(wo => wo.id === id);
                    setTempSelectedWO(found);
                  }}
                  placeholder="Choose pending work order..."
                />
              </div>
            </section>
          )}

          {!activeWO ? (
            <Empty message="Pending production work order select karein." />
          ) : (
            <>
              <section className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white shadow-lg dark:bg-white dark:text-slate-950">
                      <Cpu size={21} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-xl font-black text-slate-950 dark:text-white">{dash(activeWO.woNo)}</h2>
                        <StatusPill status={activeWO.status}>{dash(activeWO.status)}</StatusPill>
                        <StatusPill status={getMaterialStatus(activeWO)}>{getMaterialStatus(activeWO)}</StatusPill>
                      </div>
                      <p className="mt-1 max-w-4xl truncate text-sm font-bold text-slate-600 dark:text-slate-300" title={activeWO.bom?.productName}>
                        {dash(activeWO.bom?.productName)}
                      </p>
                      <p className="mt-1 text-[10px] font-black uppercase text-slate-500">
                        BOM {dash(activeWO.bom?.bomCode)} / Ref {dash(activeWO.referenceNo)} / Batch {dash(activeWO.batchNo)}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:min-w-[560px]">
                    <MetricTile label="Planned Qty" value={`${qty(activeWO.plannedQty)} NOS`} hint="batch size" icon={Target} tone="blue" />
                    <MetricTile label="Operations" value={`${getCompletedProcessCount(activeWO)}/${activeProcesses.length}`} hint={`${getQcGateCount(activeWO)} QC gates`} icon={Layers} tone="emerald" />
                    <MetricTile label="Good / Reject" value={`${qty(activeProduced)} / ${qty(activeRejected)}`} hint={`${getYieldPercent(activeWO)}% yield`} icon={Activity} tone={activeRejected > 0 ? 'amber' : 'emerald'} />
                    <MetricTile label="Required BOM" value={qty(getRequiredQty(activeWO))} hint="material qty" icon={PackageCheck} tone="amber" />
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_0.9fr]">
                <div className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-[#141922]/90">
                  <SectionHeader icon={FileText} title="Route Header" />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    <DetailTile label="Job Card Date" value={formatDate(activeWO.startDate || activeWO.createdAt)} />
                    <DetailTile label="Job Type" value="Make to Stock" />
                    <DetailTile label="Item Code" value={activeWO.bom?.bomCode} mono />
                    <DetailTile label="Unit" value="NOS" />
                    <DetailTile label="Requested By" value={activeWO.requestedBy?.name || activeWO.requestDepartment} />
                    <DetailTile label="Approved By" value={activeWO.labApprovedBy?.name} />
                    <DetailTile label="Formula Rev" value={activeWO.formulaRevision || activeWO.bom?.version || 1} />
                    <DetailTile label="Last Sync" value={`${formatDate(activeWO.updatedAt || activeWO.createdAt)} ${safeTime(activeWO.updatedAt || activeWO.createdAt)}`} />
                  </div>
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/5">
                    <p className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">Remarks</p>
                    <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">{dash(activeWO.remarks || activeWO.labRemark)}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-[#141922]/90">
                  <SectionHeader icon={ShieldCheck} title="Readiness" />
                  <div className="space-y-4">
                    <RouteProgress value={activeProgress} />
                    <div className="grid grid-cols-2 gap-2">
                      <DetailTile label="Floor Capacity" value={activeWO.routeReadiness?.maxProductionQty ? qty(activeWO.routeReadiness.maxProductionQty) : '-'} />
                      <DetailTile label="Demand Status" value={activeWO.productionDemand?.status || 'Not Sent'} />
                      <DetailTile label="Material Lines" value={activeMaterialLines.length} />
                      <DetailTile label="Production Logs" value={activeLogs.length} />
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-[#141922]/90">
                <SectionHeader
                  icon={Layers}
                  title="Operation Routing"
                  action={(
                    <button type="button" disabled={isNewJobCard} onClick={openProcessModal} className="btn-secondary h-9 px-4 disabled:pointer-events-none disabled:opacity-50">
                      <Plus size={14} /> Add Process
                    </button>
                  )}
                />
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full min-w-[980px]">
                    <thead className="table-head">
                      <tr>
                        <th className="table-th">Process</th>
                        <th className="table-th">Flow</th>
                        <th className="table-th">Load</th>
                        <th className="table-th">Good</th>
                        <th className="table-th">Balance</th>
                        <th className="table-th">QC</th>
                        <th className="table-th">Status</th>
                        <th className="table-th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                      {!activeProcesses.length ? (
                        <tr>
                          <td colSpan={8} className="p-4">
                            <Empty message="Process route abhi map nahi hua." />
                          </td>
                        </tr>
                      ) : activeProcesses.map((proc, index) => {
                        const produced = getProcessProducedQty(activeWO, proc);
                        const balance = Math.max(0, number(proc.plannedQty || activeWO.plannedQty) - produced);
                        const qcApproved = isProcessQcApproved(activeWO, proc.id);
                        return (
                          <tr key={proc.id} className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.03]">
                            <td className="px-6 py-4">
                              <p className="text-sm font-black text-slate-950 dark:text-white">{dash(proc.processName)}</p>
                              <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">Operator {dash(proc.operatorName)}</p>
                            </td>
                            <td className="px-6 py-4 text-sm font-black text-slate-950 dark:text-white">{proc.sequence || index + 1}</td>
                            <td className="px-6 py-4 text-sm font-black text-slate-950 dark:text-white">{qty(proc.plannedQty || activeWO.plannedQty)}</td>
                            <td className="px-6 py-4 text-sm font-black text-emerald-700 dark:text-emerald-300">{qty(produced)}</td>
                            <td className="px-6 py-4 text-sm font-black text-slate-950 dark:text-white">{qty(balance)}</td>
                            <td className="px-6 py-4">
                              {proc.qcRequired ? (
                                <StatusPill status={qcApproved ? 'APPROVED' : 'PENDING'}>{qcApproved ? 'QC Approved' : 'QC Pending'}</StatusPill>
                              ) : (
                                <StatusPill status="NEUTRAL">Not Required</StatusPill>
                              )}
                            </td>
                            <td className="px-6 py-4"><StatusPill status={proc.status}>{dash(proc.status).replaceAll('_', ' ')}</StatusPill></td>
                            <td className="px-6 py-4">
                              <div className="flex justify-end gap-2">
                                <button type="button" disabled={isNewJobCard || proc.status === 'COMPLETED'} onClick={() => openEntryModal(proc)} className="btn-secondary h-9 px-3 disabled:pointer-events-none disabled:opacity-50" title="Production entry">
                                  <Activity size={14} />
                                </button>
                                <button type="button" disabled={isNewJobCard || proc.status === 'COMPLETED'} onClick={() => finishProcess(proc)} className="btn-secondary h-9 px-3 disabled:pointer-events-none disabled:opacity-50" title="Complete process">
                                  <CheckCircle2 size={14} />
                                </button>
                                <button type="button" disabled={isNewJobCard} onClick={() => deleteProcess(proc)} className="btn-danger-icon h-9 w-9 disabled:pointer-events-none disabled:opacity-50" title="Delete process">
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-[#141922]/90">
                  <SectionHeader icon={PackageCheck} title="Material Lines" />
                  <div className="max-h-[320px] overflow-auto custom-scrollbar">
                    <table className="w-full min-w-[620px]">
                      <thead className="table-head">
                        <tr>
                          <th className="table-th">Material</th>
                          <th className="table-th">Per Lot</th>
                          <th className="table-th">Required</th>
                          <th className="table-th">Available</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                        {!activeMaterialLines.length ? (
                          <tr><td colSpan={4} className="p-4"><Empty message="BOM material lines nahi mile." /></td></tr>
                        ) : activeMaterialLines.map((line, index) => (
                          <tr key={line.id || line.itemId || index}>
                            <td className="px-5 py-4">
                              <p className="text-sm font-black text-slate-950 dark:text-white">{materialLineName(line)}</p>
                              <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{materialLineCode(line)} / {materialLineUnit(line)}</p>
                            </td>
                            <td className="px-5 py-4 text-sm font-black text-slate-950 dark:text-white">{qty(materialLinePerUnitQty(line))}</td>
                            <td className="px-5 py-4 text-sm font-black text-slate-950 dark:text-white">{qty(materialLineRequiredQty(line, activeWO))}</td>
                            <td className="px-5 py-4 text-sm font-black text-slate-950 dark:text-white">{line.availableQty === undefined ? '-' : qty(line.availableQty)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-white/10 dark:bg-[#141922]/90">
                  <SectionHeader icon={Clock} title="Production Log" />
                  <div className="max-h-[320px] overflow-auto custom-scrollbar">
                    <table className="w-full min-w-[780px]">
                      <thead className="table-head">
                        <tr>
                          <th className="table-th">Process</th>
                          <th className="table-th">Date</th>
                          <th className="table-th">Good</th>
                          <th className="table-th">Reject</th>
                          <th className="table-th">Machine</th>
                          <th className="table-th">Operator</th>
                          <th className="table-th">Shift</th>
                          <th className="table-th text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                        {!activeLogs.length ? (
                          <tr><td colSpan={8} className="p-4"><Empty message="Production log abhi record nahi hua." /></td></tr>
                        ) : activeLogs.map(log => (
                          <tr key={log.id} className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.03]">
                            <td className="px-5 py-4 text-sm font-black text-slate-950 dark:text-white">{dash(log.processName)}</td>
                            <td className="px-5 py-4 text-sm font-bold text-slate-700 dark:text-slate-200">{formatDate(log.date)}</td>
                            <td className="px-5 py-4 text-sm font-black text-emerald-700 dark:text-emerald-300">{qty(log.qtyProduced)}</td>
                            <td className="px-5 py-4 text-sm font-black text-rose-700 dark:text-rose-300">{qty(log.qtyRejected)}</td>
                            <td className="px-5 py-4 text-sm font-bold text-slate-700 dark:text-slate-200">{dash(log.machineName)}</td>
                            <td className="px-5 py-4 text-sm font-bold text-slate-700 dark:text-slate-200">{dash(log.operatorName)}</td>
                            <td className="px-5 py-4"><StatusPill status="NEUTRAL">{dash(log.shift)}</StatusPill></td>
                            <td className="px-5 py-4 text-right">
                              <button type="button" onClick={() => deleteTelemetryLog(log)} className="btn-danger-icon h-9 w-9" title="Delete log">
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </>
          )}

          <div className="sticky bottom-0 z-20 -mx-3 -mb-4 border-t border-slate-200/80 bg-white/95 px-3 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/95 sm:-mx-5 sm:-mb-5 sm:px-5">
            {isNewJobCard ? (
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" className="btn-secondary px-6" onClick={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }}>Cancel</button>
                <button type="button" disabled={!tempSelectedWO} className="btn-primary px-7 disabled:pointer-events-none disabled:opacity-50" onClick={handleSaveNewJobCard}>
                  <Play size={15} /> Save And Run
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-3">
                <button type="button" disabled={!activeWO || hasStoreIssue(activeWO)} className="btn-secondary px-4 disabled:pointer-events-none disabled:opacity-50" onClick={raiseDemand}>
                  <ClipboardList size={15} /> Demand Slip
                </button>
                <button type="button" disabled={!activeWO} className="btn-secondary px-4 disabled:pointer-events-none disabled:opacity-50" onClick={() => {
                  const process = nextRunnableProcess(activeWO);
                  if (process) openEntryModal(process);
                  else toast.error('No pending process');
                }}>
                  <Activity size={15} /> Production Entry
                </button>
                <button type="button" disabled={!activeWO} className="btn-secondary px-4 disabled:pointer-events-none disabled:opacity-50" onClick={() => openJobRouteCardPrint(activeWO)}>
                  <Printer size={15} /> Print
                </button>
                {canDeleteSingle && (
                  <button type="button" disabled={!activeWO} className="btn-danger px-4 disabled:pointer-events-none disabled:opacity-50" onClick={() => deleteWorkOrder(activeWO)}>
                    <Trash2 size={15} /> Delete
                  </button>
                )}
                <button type="button" className="btn-primary px-6" onClick={() => toast.success('Route card saved')}>
                  <CheckCircle2 size={15} /> Save
                </button>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* JOB CARD DETAIL MODAL */}
      <Modal open={false} onClose={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }} size="xl">
        <div className="flex flex-col bg-[#f0f0f0] text-black font-sans w-full border-2 border-slate-400 p-1 -m-6 sm:m-0 h-full">
          {/* Header */}
          <div className="bg-[#ff6600] text-white font-bold text-[13px] px-2 py-1 mb-1 shadow-sm flex justify-between items-center">
            <span>{isNewJobCard ? 'Job Route Card (New)' : `Job Route Card - ${activeWO?.woNo || ''}`}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }} className="bg-red-600 px-2 rounded-sm border border-red-800 text-xs">X Close</button>
            </div>
          </div>

          {isNewJobCard && (
            <div className="flex items-center gap-2 mb-1 text-[11px] bg-slate-100 p-2 border border-slate-300">
              <span className="font-bold text-[#cc3300]">Select Production Work Order:</span>
              <div className="w-96 text-black">
                <SearchableSelect
                  options={workOrders.filter(wo => wo.labStatus === 'PENDING').map(wo => ({
                    label: `${wo.woNo} - ${wo.bom?.productName || 'Formula not linked'} (${wo.plannedQty} NOS)`,
                    value: wo.id
                  }))}
                  value={tempSelectedWO?.id || ''}
                  onChange={(id) => {
                    const found = workOrders.find(wo => wo.id === id);
                    setTempSelectedWO(found);
                  }}
                  placeholder="Choose pending work order..."
                />
              </div>
            </div>
          )}

          <div className="border border-slate-400 bg-white p-2 mb-1 shadow-sm">
             <div className="grid grid-cols-[100px_1fr_100px_1fr_80px_1fr_80px_1fr] gap-x-2 gap-y-1 items-center text-[11px] mb-2">
                <label className="text-[#cc3300]">Job Card No.</label>
                <input readOnly value={activeWO?.woNo || ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100 font-mono text-blue-800" />
                <label className="text-[#cc3300]">Job Card Dt.</label>
                <input readOnly value={activeWO?.startDate ? new Date(activeWO.startDate).toLocaleDateString('en-GB') : ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100" />
                <label className="text-[#cc3300]">SOP/MAO No.</label>
                <input readOnly value={activeWO?.referenceNo || ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100" />
                <label className="text-[#cc3300]">SOP/MAO Dt.</label>
                <input readOnly value="" className="border border-slate-400 px-1 py-0.5 bg-gray-100" />

                <label className="text-[#cc3300]">Job Type</label>
                <input readOnly value="Make to Stock" className="border border-slate-400 px-1 py-0.5 bg-gray-100 col-span-3" />
                <label className="text-[#cc3300]">Party Code</label>
                <input readOnly value="" className="border border-slate-400 px-1 py-0.5 bg-gray-100 col-span-3" />
                
                <label className="text-[#cc3300]">Job Card Type</label>
                <input readOnly value="Job Card" className="border border-slate-400 px-1 py-0.5 bg-gray-100" />
                <label className="text-[#cc3300]">Item Code</label>
                <input readOnly value={activeWO?.bom?.bomCode || ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100 col-span-2" />
                <label className="text-[#cc3300]">Item Name</label>
                <input readOnly value={activeWO?.bom?.productName || ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100 col-span-2" />
                <label className="text-[#cc3300]">Unit</label>
                <input readOnly value="NOS" className="border border-slate-400 px-1 py-0.5 bg-gray-100" />

                <label className="text-[#cc3300]">Remarks</label>
                <input readOnly value={activeWO?.remarks || activeWO?.labRemark || ''} className="border border-slate-400 px-1 py-0.5 bg-gray-100 col-span-7" />
             </div>

             <div className="grid grid-cols-[1fr_2fr] gap-2 mt-2">
                <fieldset className="border border-slate-400 p-2">
                   <legend className="text-[#cc3300] font-bold text-[11px] px-1">Production Detail</legend>
                   <div className="grid grid-cols-[150px_1fr] gap-x-2 gap-y-1 items-center text-[11px]">
                      <label className="text-[#cc3300]">Job Card Qty (Qty.)</label>
                      <input readOnly value={activeWO?.plannedQty || '0.0000'} className="border border-slate-400 px-1 py-0.5 text-right font-mono" />
                      
                      <label className="text-[#cc3300]">Expected Produce Time [Hrs]</label>
                      <input readOnly value="0.00" className="border border-slate-400 px-1 py-0.5 text-right font-mono" />

                      <label className="text-[#cc3300]">Commitment Delivery Date</label>
                      <input readOnly value="" className="border border-slate-400 px-1 py-0.5" />

                      <label className="text-[#000099] font-bold">Batch No.</label>
                      <input readOnly value={activeWO?.batchNo || ''} className="border border-slate-400 px-1 py-0.5 font-mono" />
                   </div>
                   <div className="mt-2 text-[#000099] font-bold text-[11px]">Special Instruction by Sales Department</div>
                   <textarea readOnly className="border border-slate-400 w-full mt-1 h-12 bg-gray-100"></textarea>
                   <div className="grid grid-cols-2 gap-4 mt-1 text-[10px] text-[#cc3300]">
                      <div>
                        <div>Generated By</div>
                        <input readOnly value={activeWO?.requestedBy?.name || ''} className="border border-slate-400 w-full mt-0.5 bg-gray-100" />
                      </div>
                      <div>
                        <div>Approved By</div>
                        <input readOnly value={activeWO?.labApprovedBy?.name || ''} className="border border-slate-400 w-full mt-0.5 bg-gray-100" />
                      </div>
                   </div>
                </fieldset>

                <fieldset className="border border-slate-400 p-2 flex flex-col">
                   <legend className="text-[#000099] font-bold text-[11px] px-1">Production Process Detail</legend>
                   <div className="flex-1 border border-slate-400 overflow-y-auto min-h-[140px] bg-white">
                     <table className="w-full text-left border-collapse text-[11px]">
                       <thead>
                         <tr className="bg-[#f0f0f0] border-b border-slate-400 text-slate-800">
                           <th className="border-r border-slate-400 px-1 font-normal">Process Name</th>
                           <th className="border-r border-slate-400 px-1 font-normal">Pro. Flow No.</th>
                           <th className="border-r border-slate-400 px-1 font-normal text-right">Load Qty.</th>
                           <th className="border-r border-slate-400 px-1 font-normal text-right">Prod. Qty.</th>
                           <th className="border-r border-slate-400 px-1 font-normal text-right">Balance Qty.</th>
                           <th className="px-1 font-normal">Status</th>
                         </tr>
                       </thead>
                       <tbody>
                         {activeWO?.processes?.map((proc, i) => {
                            const produced = activeWO?.dailyOutputs?.filter(l => l.processName === proc.processName).reduce((s, l) => s + (l.qtyProduced || 0), 0) || 0;
                            const balance = (Number(proc.plannedQty) || 0) - produced;
                            return (
                              <tr key={proc.id} className="border-b border-slate-200 hover:bg-yellow-50 cursor-pointer" onClick={() => { if (!isNewJobCard) { setSelectedProcess(proc) || setShowEntryModal(true); } }}>
                                <td className="border-r border-slate-300 px-1 text-[#000099]">{proc.processName}</td>
                                <td className="border-r border-slate-300 px-1 text-center">{i + 1}</td>
                                <td className="border-r border-slate-300 px-1 text-right">{proc.plannedQty}</td>
                                <td className="border-r border-slate-300 px-1 text-right">{produced}</td>
                                <td className="border-r border-slate-300 px-1 text-right">{balance}</td>
                                <td className="px-1">{proc.status}</td>
                              </tr>
                            );
                         })}
                       </tbody>
                     </table>
                   </div>
                   <div className="flex justify-between items-end mt-2">
                      <div className="flex flex-col">
                        <span className="text-[#cc3300] text-[10px]">Press [F11]</span>
                        <button type="button" disabled={isNewJobCard} className="text-[#000099] font-bold text-[11px] underline cursor-pointer hover:text-blue-500 disabled:opacity-50" onClick={openProcessModal}>Process Desc (Add Process)</button>
                      </div>
                      <fieldset className="border border-slate-400 p-1 flex gap-2">
                         <legend className="text-[#cc3300] text-[10px] px-1">Attach File</legend>
                         <input type="text" readOnly className="border border-slate-400 w-48 bg-gray-100 px-1 text-[11px]" />
                         <button type="button" disabled={isNewJobCard} className="border border-slate-400 bg-[#f0f0f0] px-2 text-[10px] disabled:opacity-50">Browse</button>
                         <button type="button" disabled={isNewJobCard} className="border border-slate-400 bg-[#f0f0f0] px-2 text-[10px] disabled:opacity-50">View</button>
                      </fieldset>
                   </div>
                </fieldset>
             </div>
             
             <fieldset className="border border-slate-400 p-2 mt-2">
                <legend className="bg-[#f0f0f0] border border-slate-400 font-bold text-[11px] px-2 py-0.5">Production Detail (Log)</legend>
                <div className="border border-slate-400 overflow-y-auto min-h-[90px] bg-white mt-1">
                   <table className="w-full text-left border-collapse text-[11px]">
                       <thead>
                         <tr className="bg-[#f0f0f0] border-b border-slate-400 text-slate-800">
                           <th className="border-r border-slate-400 px-1 font-normal">Process Name</th>
                           <th className="border-r border-slate-400 px-1 font-normal">Production Dt.</th>
                           <th className="border-r border-slate-400 px-1 font-normal text-right">Prod. P. Qty.</th>
                           <th className="border-r border-slate-400 px-1 font-normal text-right">Reject Qty.</th>
                           <th className="border-r border-slate-400 px-1 font-normal">Machine Name</th>
                           <th className="border-r border-slate-400 px-1 font-normal">Operator</th>
                           <th className="px-1 font-normal">Shift</th>
                         </tr>
                       </thead>
                       <tbody>
                          {activeWO?.dailyOutputs?.map(log => (
                             <tr key={log.id} className="border-b border-slate-200 hover:bg-red-50" title="Double click to delete" onDoubleClick={() => deleteTelemetryLog(log)}>
                                <td className="border-r border-slate-300 px-1">{log.processName}</td>
                                <td className="border-r border-slate-300 px-1">{new Date(log.date).toLocaleDateString()}</td>
                                <td className="border-r border-slate-300 px-1 text-right">{log.qtyProduced}</td>
                                <td className="border-r border-slate-300 px-1 text-right text-red-600">{log.qtyRejected}</td>
                                <td className="border-r border-slate-300 px-1">{log.machineName || '-'}</td>
                                <td className="border-r border-slate-300 px-1">{log.operatorName || '-'}</td>
                                <td className="px-1">{log.shift}</td>
                             </tr>
                          ))}
                       </tbody>
                   </table>
                </div>
             </fieldset>
          </div>
          
          <div className="flex gap-2 justify-center py-2 bg-[#f0f0f0]">
             {isNewJobCard ? (
               <>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-6 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300 text-blue-800" onClick={handleSaveNewJobCard}>Save & Run Job Card</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-4 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300 text-red-600" onClick={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }}>Cancel</button>
               </>
             ) : (
               <>
                 <button type="button" disabled={hasStoreIssue(activeWO)} className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300 disabled:opacity-50" onClick={raiseDemand}>Demand Material Slip</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300" onClick={() => { const p = nextRunnableProcess(activeWO); if(p) { setSelectedProcess(p); setShowEntryModal(true); } else { toast.error("No pending process"); } }}>Daily Production Entry</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300">RM Consumption</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300">BAR Code Print</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300">BOM Attachment show</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300" onClick={() => openJobRouteCardPrint(activeWO)}>Print ERP Route Card</button>
                 {canDeleteSingle && <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-3 py-1 text-[11px] font-bold shadow-sm hover:bg-red-200 text-red-800" onClick={() => deleteWorkOrder(activeWO)}>Delete Job Card</button>}
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-6 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300 text-blue-800" onClick={() => toast.success("Saved successfully")}>Save</button>
                 <button type="button" className="border-2 border-slate-400 bg-[#e0e0e0] px-4 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-300 text-red-600" onClick={() => { setShowModal(false); setIsNewJobCard(false); setTempSelectedWO(null); }}>Cancel</button>
               </>
             )}
          </div>
        </div>
      </Modal>

      {/* DAILY OUTPUT ENTRY MODAL */}
      <Modal open={showEntryModal} onClose={()=>setShowEntryModal(false)} title={`Production Entry: ${selectedProcess?.processName}`} size="md">
         <div className="space-y-5">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-500">Allowed Production Qty</p>
              <p className="mt-1 text-2xl font-black text-slate-950 dark:text-white">{qty(getProcessAllowedQty(selectedWO, selectedProcess))}</p>
              <p className="mt-1 text-[11px] font-bold uppercase text-slate-500">
                First process me floor raw material consume hoga. Next process previous process ke good output se chalega.
              </p>
            </div>
            <div className="rounded-xl border border-blue-500/10 bg-blue-600/5 p-4">
               <p className="mb-4 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-blue-600"><Activity size={14}/> Yield Entry</p>
               <FormRow cols={2}>
                  <div><label className="label">Produced Artifacts *</label><input type="number" className="input-field font-black" value={entryForm.qtyProduced} onChange={e=>setEntryForm(p=>({...p, qtyProduced: e.target.value}))} placeholder="0" /></div>
                  <div><label className="label">Deviations (Rej)</label><input type="number" className="input-field font-black" value={entryForm.qtyRejected} onChange={e=>setEntryForm(p=>({...p, qtyRejected: e.target.value}))} placeholder="0" /></div>
               </FormRow>
            </div>
            
            <div className="space-y-4">
               <p className="flex items-center gap-2 px-1 text-[10px] font-black uppercase tracking-widest text-slate-400"><Users size={14}/> Operator</p>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div><label className="label">Operator Personnel Entity *</label><input className="input-field font-black uppercase tracking-widest" value={entryForm.operatorName} onChange={e=>setEntryForm(p=>({...p, operatorName: e.target.value.toUpperCase()}))} placeholder="ENTITY IDENTITY..." /></div>
                  <SearchableSelect label="Deployment Shift Matrix" options={['MORNING', 'EVENING', 'NIGHT'].map(s => ({ label: s, value: s }))} value={entryForm.shift} onChange={v => setEntryForm(p=>({...p, shift: v}))} />
               </div>
               <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div><label className="label">Start Time</label><input type="datetime-local" className="input-field font-black" value={entryForm.startTime} onChange={e=>setEntryForm(p=>({...p, startTime: e.target.value}))} /></div>
                  <div><label className="label">End Time</label><input type="datetime-local" className="input-field font-black" value={entryForm.endTime} onChange={e=>setEntryForm(p=>({...p, endTime: e.target.value}))} /></div>
                  <div><label className="label">Machine Name</label><input className="input-field font-black uppercase" value={entryForm.machineName} onChange={e=>setEntryForm(p=>({...p, machineName: e.target.value.toUpperCase()}))} placeholder="MACHINE / LINE..." /></div>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div><label className="label">Machine Cost</label><input type="number" className="input-field font-black" value={entryForm.machineCost} onChange={e=>setEntryForm(p=>({...p, machineCost: e.target.value}))} placeholder="0" /></div>
                  <div><label className="label">Labour Cost</label><input type="number" className="input-field font-black" value={entryForm.laborCost} onChange={e=>setEntryForm(p=>({...p, laborCost: e.target.value}))} placeholder="0" /></div>
               </div>
            </div>

            <div><label className="label">Production Notes</label><textarea className="input-field font-black text-[10px]" rows={3} value={entryForm.remarks} onChange={e=>setEntryForm(p=>({...p, remarks: e.target.value}))} placeholder="Machine, time, observation, rejection reason..." /></div>

            <div className="flex justify-end gap-4 pt-8 border-t dark:border-white/5">
               <button className="btn-secondary px-8" onClick={()=>setShowEntryModal(false)}>Cancel</button>
               <button className="btn-primary px-12 shadow-blue-500/30" onClick={submitEntry}>Save Entry</button>
            </div>
         </div>
      </Modal>

      <Modal open={showProcessModal} onClose={()=>setShowProcessModal(false)} title="Add Process To Job Route Card" size="md">
         <div className="space-y-6">
            <SearchableSelect
              label="Process"
              options={PROCESS_OPTIONS.map(name => ({ label: name, value: name }))}
              value={processForm.processName}
              onChange={value => setProcessForm(prev => ({ ...prev, processName: value, qcRequired: prev.qcRequired || String(value).includes('QC') }))}
              placeholder="Select process"
            />
            <FormRow cols={2}>
              <div>
                <label className="label">Load Qty</label>
                <input type="number" className="input-field font-black" value={processForm.plannedQty} onChange={e=>setProcessForm(prev=>({...prev, plannedQty: e.target.value}))} />
              </div>
              <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:border-white/10 dark:bg-white/5">
                <input type="checkbox" checked={processForm.qcRequired} onChange={e=>setProcessForm(prev=>({...prev, qcRequired: e.target.checked}))} />
                QC Required
              </label>
            </FormRow>
            <div className="flex justify-end gap-4 pt-6 border-t dark:border-white/5">
              <button className="btn-secondary px-8" onClick={()=>setShowProcessModal(false)}>Cancel</button>
              <button className="btn-primary px-10" onClick={submitProcess}>Add Process</button>
            </div>
         </div>
      </Modal>
    </div>
  );
};

export default JobCard;
