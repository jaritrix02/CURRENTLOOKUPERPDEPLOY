import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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

const JobCard = () => {
  const { canExport } = usePermissions('manufacturing_job_card');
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
    remarks: ''
  });
  const [processForm, setProcessForm] = useState({ processName: PROCESS_OPTIONS[0], plannedQty: '', qcRequired: false });
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);

  const load = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/manufacturing');
      const nextWorkOrders = res.data.data || [];
      setWorkOrders(nextWorkOrders);
      if (selectedWO) {
        const updated = nextWorkOrders.find(wo => wo.id === selectedWO.id);
        if (updated) setSelectedWO(updated);
      }
      return nextWorkOrders;
    } catch (err) { toast.error('Production Archive Link Failure'); }
    finally { if (!silent) setLoading(false); }
    return [];
  };

  useEffect(() => { load(); }, []);

  const runnableWorkOrders = useMemo(() => workOrders.filter(wo => wo.labStatus === 'APPROVED' && hasStoreIssue(wo)), [workOrders]);

  const filteredWOs = useMemo(() => {
    return runnableWorkOrders.filter(wo => {
      const s = search.toLowerCase();
      const matchesSearch = !s || wo.woNo?.toLowerCase().includes(s) || wo.bom?.productName?.toLowerCase().includes(s);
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
        toast.success('Operation Finalized', { id: tid }); load({ silent: true });
    } catch (err) { toast.error(err.response?.data?.message || 'Authorization Denied', { id: tid }); }
  };

  const openEntryModal = (proc) => {
    if (!hasStoreIssue(selectedWO)) return toast.error('Store issue ke baad hi job route card run hoga');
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
      remarks: ''
    });
    setShowEntryModal(true);
  };

  const submitEntry = async () => {
    if (!entryForm.qtyProduced || !entryForm.operatorName) return toast.error('Technical parameters incomplete');
    if (!hasStoreIssue(selectedWO)) return toast.error('Store issue ke baad hi job route card run hoga');
    const tid = toast.loading('Synchronizing Production Logs...');
    try {
      await api.post('/manufacturing/daily-output', { woId: selectedWO.id, processId: selectedProcess.id, processName: selectedProcess.processName, ...entryForm });
      toast.success('Log Synchronized', { id: tid }); setShowEntryModal(false); load({ silent: true });
    } catch (err) { toast.error(err.response?.data?.message || 'Transmission Failure', { id: tid }); }
  };

  const raiseDemand = async () => {
    if (!selectedWO?.id) return;
    const tid = toast.loading('Synchronizing BOM demand slip...');
    try {
      const res = await api.post('/manufacturing/generate-indent', { woId: selectedWO.id });
      toast.success(res.data.message || 'Demand Material Slip ready', { id: tid });
      load({ silent: true });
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
      load({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Process add failed', { id: tid });
    }
  };

  const deleteProcess = async (proc) => {
    if (!proc?.id) return;
    if (!window.confirm(`${proc.processName} process delete karna hai?`)) return;
    const tid = toast.loading('Deleting process...');
    try {
      await api.delete(`/manufacturing/processes/${proc.id}`);
      toast.success('Process deleted', { id: tid });
      load({ silent: true });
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
      load({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Telemetry delete nahi hua', { id: tid });
    }
  };

  const getRequiredQty = (wo) => (wo?.bom?.items || []).reduce((sum, item) => sum + (Number(item.qty || 0) * Number(wo.plannedQty || 0)), 0);
  const getCompletedProcesses = (wo) => (wo?.processes || []).filter(process => process.status === 'COMPLETED').length;
  const getQcGates = (wo) => (wo?.processes || []).filter(process => process.qcRequired).length;

  return (
    <div className="record-page-shell animate-fade-in space-y-4 pb-4">
      <PageHeader 
        title="Job Route Card" 
        subtitle="Store issue ke baad production process, operator log, QC gate aur output tracking."
        icon={<Cpu size={22} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <div className="w-72">
             <RecordSearchFilter
               label="Job Card Search"
               placeholder="All Job Cards"
               options={runnableWorkOrders.map(wo => ({ label: `${wo.woNo || ''} - ${wo.bom?.productName || ''}`, value: wo.id }))}
               value={recordFilterIds}
               onChange={setRecordFilterIds}
             />
          </div>
        </>} 
      />

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-4">
        {[
          { l: 'Live Job Cards', v: workOrders.filter(w => w.status === 'APPROVED').length, i: <Activity size={20}/>, c: 'blue' },
          { l: 'Yield Efficiency', v: '96.2%', i: <ShieldCheck size={20}/>, c: 'emerald' },
          { l: 'Pending Operations', v: workOrders.reduce((acc, w) => acc + w.processes.filter(p => p.status === 'PENDING').length, 0), i: <Clock size={20}/>, c: 'amber' },
          { l: 'Rejected Qty Logs', v: workOrders.reduce((acc, w) => acc + (w.dailyOutputs || []).reduce((sum, log) => sum + Number(log.qtyRejected || 0), 0), 0), i: <AlertTriangle size={20}/>, c: 'rose' }
        ].map((stat, i) => (
          <motion.div key={i} initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay: i * 0.1 }}
            className="card min-h-[64px] rounded-xl p-3 bg-white/70 dark:bg-slate-900/70 border-slate-200 dark:border-white/5"
          >
            <div className="flex h-full items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[10px] font-black uppercase tracking-widest text-slate-400">{stat.l}</p>
                <p className="mt-1 text-xl font-black text-slate-900 dark:text-white">{stat.v}</p>
              </div>
              <div className="rounded-xl bg-slate-100 p-2 text-slate-500 dark:bg-white/10 dark:text-slate-300">{stat.i}</div>
            </div>
          </motion.div>
        ))}
      </div>

      {loading ? <Spinner size="lg" /> : (
        <>
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left">
              <thead className="table-head">
                <tr>
                  {['Job Card', 'Formula', 'Batch Qty', 'RM Usage', 'Operations', 'QC Gates', 'Status', 'Action'].map(header => (
                    <th key={header} className="table-th">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredWOs.length === 0 ? (
                  <tr><td colSpan={8}><Empty message="Store issue approved hone ke baad job cards yaha run honge." /></td></tr>
                ) : woPagination.pageRecords.map(wo => (
                  <tr key={wo.id} data-record-id={wo.id} className="transition-colors hover:bg-muted/50">
                    <td className="table-td">
                      <div className="font-mono text-xs font-black text-primary">{wo.woNo}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">Last {wo.updatedAt ? new Date(wo.updatedAt).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : '-'}</div>
                    </td>
                    <td className="table-td">
                      <div className="text-xs font-black uppercase text-foreground">{wo.bom?.productName}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{wo.bom?.bomCode}</div>
                    </td>
                    <td className="table-td text-xs font-black text-foreground">{wo.plannedQty} LOT</td>
                    <td className="table-td">
                      <div className="text-xs font-black text-foreground">{getRequiredQty(wo).toFixed(2)}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{wo.bom?.items?.length || 0} raw lines</div>
                    </td>
                    <td className="table-td">
                      <div className="text-xs font-black text-foreground">{getCompletedProcesses(wo)} / {wo.processes?.length || 0}</div>
                      <div className="mt-2 flex max-w-[220px] gap-1">
                        {(wo.processes || []).map(process => (
                          <span key={process.id} className={`h-1.5 flex-1 rounded-full ${process.status === 'COMPLETED' ? 'bg-emerald-500' : process.status === 'IN_PROGRESS' ? 'bg-blue-500' : 'bg-muted'}`} />
                        ))}
                      </div>
                    </td>
                    <td className="table-td">
                      <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${getQcGates(wo) ? 'bg-amber-500/10 text-amber-500' : 'bg-muted text-muted-foreground'}`}>
                        {getQcGates(wo)} gate
                      </span>
                    </td>
                    <td className="table-td"><Badge status={wo.status} /></td>
                    <td className="table-td">
                      <button type="button" onClick={() => { setSelectedWO(wo); setShowModal(true); }} className="btn-primary h-9 px-4 text-[10px]">
                        Open Route
                      </button>
                    </td>
                  </tr>
                ))}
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
                      <h3 className="text-[14px] font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none mt-2">{wo.bom.productName}</h3>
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
                   <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Clock size={10}/> Last Synced: {new Date(wo.updatedAt).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}</span>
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

      {/* JOB CARD DETAIL MODAL */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={`Job Route Card - ${selectedWO?.woNo || ''}`} size="xl">
        <div className="flex max-h-[82vh] flex-col">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-4">
            {/* Mission Critical Header */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-white md:grid-cols-4">
               <div className="hidden" />
               <div className="col-span-2 min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-500 flex items-center gap-2"><Target size={14}/> Production Item</p>
                  <h2 className="mt-1 truncate text-lg font-black uppercase">{selectedWO?.bom.productName}</h2>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">BOM: {selectedWO?.bom.bomCode} / Version {selectedWO?.bom.version}</p>
               </div>
               <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Target Qty</p>
                  <p className="mt-1 text-xl font-black">{selectedWO?.plannedQty} <span className="text-xs text-blue-500">LOT</span></p>
               </div>
               <div className="flex items-center justify-start gap-3 md:justify-end">
                  <Badge status={selectedWO?.status} />
                  <div className="hidden">
                     <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest flex items-center gap-2"><ShieldCheck size={14}/> Operational Safety</p>
                     <p className="text-[8px] font-bold text-slate-400 mt-1 uppercase">Material Authorization Verified</p>
                  </div>
               </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <button
                type="button"
                onClick={raiseDemand}
                disabled={hasStoreIssue(selectedWO)}
                className={`card rounded-xl p-3 text-left border transition-all ${hasStoreIssue(selectedWO) ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' : 'bg-amber-500/10 border-amber-500/20 text-amber-600 hover:bg-amber-500/20'}`}
              >
                <div className="flex items-center gap-3">
                  {hasStoreIssue(selectedWO) ? <PackageCheck size={20} /> : <FileText size={20} />}
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em]">{hasStoreIssue(selectedWO) ? 'Store Issue Done' : 'Demand Material Slip'}</p>
                    <p className="mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">{hasStoreIssue(selectedWO) ? 'Issued demand pending list se hide rahegi.' : 'BOM ke raw materials se demand sync karein.'}</p>
                  </div>
                </div>
              </button>
              <div className="card rounded-xl p-3 bg-cyan-500/10 border-cyan-500/20">
                <p className="text-[10px] font-black uppercase tracking-widest text-cyan-500">RM Consumption</p>
                <p className="mt-1 text-xl font-black text-slate-900 dark:text-white">{selectedWO?.bom?.items?.length || 0}</p>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">BOM material lines auto fetched</p>
              </div>
              <div className="card rounded-xl p-3 bg-violet-500/10 border-violet-500/20">
                <p className="text-[10px] font-black uppercase tracking-widest text-violet-500">Daily Production</p>
                <p className="mt-1 text-xl font-black text-slate-900 dark:text-white">{selectedWO?.dailyOutputs?.length || 0}</p>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Time, operator and machine remarks</p>
              </div>
            </div>

            {/* Process Synchronization Timeline */}
            <div className="space-y-2">
               <div className="flex flex-wrap items-center justify-between gap-3">
                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Layers size={14}/> Route Timeline</p>
                 <button type="button" onClick={openProcessModal} className="btn-secondary h-10 px-5 text-[10px]"><Plus size={14}/> Add Process</button>
               </div>
               <div className="card rounded-xl p-4 bg-white dark:bg-[#060912] border-slate-200 dark:border-white/5">
                  <div className="relative flex gap-3 overflow-x-auto pb-1">
                     <div className="hidden" />
                     {selectedWO?.processes?.length ? selectedWO.processes.map((proc, i) => (
                        <div key={proc.id} className="flex min-w-[150px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                           <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-black text-xs ${
                              proc.status === 'COMPLETED' ? 'bg-emerald-500 text-white' :
                              proc.status === 'IN_PROGRESS' ? 'bg-blue-600 text-white' :
                              'bg-white dark:bg-slate-800 text-slate-400'
                           }`}>
                              {proc.status === 'COMPLETED' ? <CheckCircle2 size={16} /> : i + 1}
                           </div>
                           <div className="min-w-0">
                              <p className={`truncate text-[10px] font-black uppercase leading-tight ${proc.status === 'PENDING' ? 'text-slate-400' : 'text-slate-900 dark:text-white'}`}>{proc.processName}</p>
                              <p className="text-[8px] font-bold text-slate-400 uppercase">{proc.status}</p>
                           </div>
                        </div>
                     )) : <Empty message="No route process mapped. Add process to start route card." />}
                  </div>
               </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
               {/* Technical Routing Matrix */}
               <div className="lg:col-span-3 record-table-card card overflow-hidden border border-slate-200 dark:border-white/5">
                  <div className="bg-slate-50 dark:bg-[#060912] px-4 py-3 border-b dark:border-white/5 flex justify-between items-center">
                     <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Routing Control</p>
                     <div className="flex gap-4">
                        <button className="p-2 rounded-lg bg-white dark:bg-white/5 text-slate-400 hover:text-blue-600 transition-colors"><Printer size={14}/></button>
                     </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                       <thead className="bg-white dark:bg-[#0f172a] border-b dark:border-white/5">
                          <tr className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">
                             <th className="px-4 py-3">Seq</th>
                             <th className="px-4 py-3">Process</th>
                             <th className="px-4 py-3 text-center">Plan</th>
                             <th className="px-4 py-3 text-center">Actual</th>
                             <th className="px-4 py-3 text-center">Reject</th>
                             <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {selectedWO?.processes?.map((proc) => (
                      <tr key={proc.id} data-record-id={proc.id} className={`hover:bg-blue-50/30 dark:hover:bg-blue-600/5 transition-all duration-300 ${proc.status === 'IN_PROGRESS' ? 'bg-blue-600/5' : ''}`}>
                                <td className="px-4 py-4 font-mono font-black text-slate-400 text-[11px]">#{proc.sequence.toString().padStart(2, '0')}</td>
                                <td className="px-4 py-4">
                                   <div className="flex flex-col">
                                      <span className="text-[12px] font-black text-slate-900 dark:text-white uppercase tracking-tight">{proc.processName}</span>
                                      <span className="text-[8px] font-bold text-slate-400 mt-2 uppercase">ID: {proc.id.slice(0,8)}</span>
                                      {proc.qcRequired && (
                                        <span className={`text-[8px] font-black mt-1 uppercase ${isProcessQcApproved(selectedWO, proc.id) ? 'text-emerald-500' : 'text-amber-500'}`}>
                                          {isProcessQcApproved(selectedWO, proc.id) ? 'QC approved for floor gate' : 'QC gate required before next process'}
                                        </span>
                                      )}
                                      {(proc.operatorName || proc.startTime || proc.endTime) && (
                                        <span className="text-[8px] font-bold text-blue-500 mt-1 uppercase">
                                          {proc.operatorName || 'OPERATOR'} {proc.startTime ? `| ${new Date(proc.startTime).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}` : ''}{proc.endTime ? ` - ${new Date(proc.endTime).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}` : ''}
                                        </span>
                                      )}
                                   </div>
                                </td>
                                <td className="px-4 py-4 text-center font-black text-slate-500 text-[12px]">{proc.plannedQty}</td>
                                <td className="px-4 py-4 text-center">
                                   <span className="px-4 py-1 bg-slate-100 dark:bg-white/5 rounded-lg font-black text-slate-900 dark:text-white text-[12px]">{proc.actualQty}</span>
                                </td>
                                <td className="px-4 py-4 text-center">
                                   <span className={`font-black text-[12px] ${proc.rejectQty > 0 ? 'text-rose-500' : 'text-slate-400'}`}>{proc.rejectQty}</span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                   <div className="flex justify-end gap-2">
                                      {proc.status === 'PENDING' && <button onClick={()=>openEntryModal(proc)} className="px-6 py-2 bg-blue-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest shadow-lg shadow-blue-500/20 transition-colors hover:bg-blue-700">Initialize</button>}
                                      {proc.status === 'PENDING' && (
                                        <button
                                          onClick={()=>deleteProcess(proc)}
                                          disabled={selectedWO?.processes?.at(-1)?.id !== proc.id}
                                          title={selectedWO?.processes?.at(-1)?.id === proc.id ? 'Delete last process' : 'Process delete hamesha last step se hoga'}
                                          className={`p-2.5 rounded-xl transition-all ${selectedWO?.processes?.at(-1)?.id === proc.id ? 'bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white' : 'bg-slate-100 text-slate-300 cursor-not-allowed dark:bg-white/5 dark:text-slate-600'}`}
                                        >
                                          <Trash2 size={14}/>
                                        </button>
                                      )}
                                      {proc.status === 'IN_PROGRESS' && (
                                        <>
                                          <button onClick={()=>openEntryModal(proc)} className="p-2.5 rounded-xl bg-blue-600/10 text-blue-600 hover:bg-blue-600 hover:text-white transition-all"><Zap size={14}/></button>
                                          <button
                                            onClick={()=>finishProcess(proc)}
                                            className={`px-6 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest shadow-lg transition-colors ${proc.qcRequired && !isProcessQcApproved(selectedWO, proc.id) ? 'bg-amber-500/10 text-amber-500 shadow-none' : 'bg-emerald-600 text-white shadow-emerald-500/20 hover:bg-emerald-700'}`}
                                          >
                                            {proc.qcRequired && !isProcessQcApproved(selectedWO, proc.id) ? 'QC Pending' : 'Finalize'}
                                          </button>
                                        </>
                                      )}
                                      {proc.status === 'COMPLETED' && <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600"><CheckCircle2 size={16}/></div>}
                                   </div>
                                </td>
                             </tr>
                          ))}
                       </tbody>
                    </table>
                  </div>
               </div>

               {/* Tactical Side Panel */}
               <div className="space-y-4">
                  <div className="card rounded-xl p-4 bg-slate-900 text-white relative overflow-hidden">
                     <div className="absolute top-0 right-0 p-4 opacity-[0.05]"><FlaskConical size={72}/></div>
                     <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-3 flex items-center gap-2">Formula Lines</p>
                     <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                        {selectedWO?.bom?.items?.map((it, idx) => (
                           <div key={idx} className="flex justify-between items-center gap-3 rounded-lg border border-white/5 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors">
                              <span className="text-[10px] font-bold uppercase text-slate-400 truncate w-32">{it.item?.itemName}</span>
                              <span className="text-[11px] font-black text-white">{(it.qty * selectedWO.plannedQty).toFixed(2)} {it.unit || it.item?.unit?.unitCode || ''}</span>
                           </div>
                        ))}
                     </div>
                  </div>

                  <div className="card rounded-xl p-4 bg-white dark:bg-[#060912] border border-slate-200 dark:border-white/5">
                     <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Yield Efficiency</p>
                     <div className="space-y-4">
                        {(() => {
                           const prod = selectedWO?.dailyOutputs?.reduce((s, l) => s + (l.qtyProduced || 0), 0) || 0;
                           const rej = selectedWO?.dailyOutputs?.reduce((s, l) => s + (l.qtyRejected || 0), 0) || 0;
                           const total = prod + rej;
                           const yieldPct = total > 0 ? ((prod / total) * 100).toFixed(1) : '100';
                           return (
                             <>
                               <div className="relative pt-1">
                                  <div className="flex mb-2 items-center justify-between">
                                     <span className="text-[9px] font-black uppercase text-emerald-600 tracking-widest">Quality Yield</span>
                                     <span className="text-[10px] font-black text-emerald-600">{yieldPct}%</span>
                                  </div>
                                  <div className="overflow-hidden h-2 mb-4 text-xs flex rounded-full bg-emerald-500/10">
                                     <motion.div initial={{ width: 0 }} animate={{ width: `${yieldPct}%` }} transition={{ duration: 1.5 }} className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)]"></motion.div>
                                  </div>
                               </div>
                               <div className="grid grid-cols-2 gap-4 pt-4 border-t dark:border-white/5">
                                  <div className="text-center">
                                     <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Produced</p>
                                     <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{prod}</p>
                                  </div>
                                  <div className="text-center">
                                     <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Rejected</p>
                                     <p className="text-lg font-black text-rose-500 leading-none">{rej}</p>
                                  </div>
                               </div>
                             </>
                           );
                        })()}
                     </div>
                  </div>
               </div>
            </div>

            <div className="record-table-card card rounded-xl bg-white dark:bg-[#060912] border border-slate-200 dark:border-white/5 overflow-hidden">
               <h3 className="border-b border-slate-200 px-4 py-3 text-[10px] font-black text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-2 dark:border-white/5"><Activity size={14} className="text-blue-600"/> Production Log</h3>
               <div className="overflow-x-auto">
                  <table className="w-full">
                     <thead className="bg-slate-50 dark:bg-white/5 border-b dark:border-white/10">
                        <tr className="text-[9px] font-black uppercase tracking-[0.25em] text-slate-400">
                           <th className="px-4 py-3">Date</th>
                           <th className="px-4 py-3">Process</th>
                           <th className="px-4 py-3 text-center">Produced</th>
                           <th className="px-4 py-3 text-center">Rejected</th>
                           <th className="px-6 py-4">Operator Entity</th>
                           <th className="px-4 py-3">Shift</th>
                           <th className="px-4 py-3">Notes</th>
                           <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {(() => {
                          const logs = sortTelemetryLogs(selectedWO?.dailyOutputs || []);
                          const latestLogId = logs.at(-1)?.id;
                          if (!logs.length) return <tr><td colSpan={8}><Empty /></td></tr>;
                          return logs.map((log, idx) => (
                             <tr key={log.id || idx} className="hover:bg-blue-50/30 dark:hover:bg-blue-600/5 transition-all">
                                <td className="px-6 py-5 font-mono text-[10px] font-black text-slate-500 tracking-widest">{new Date(log.date).toLocaleDateString()}</td>
                                <td className="px-6 py-5 text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-tight">{log.processName}</td>
                                <td className="px-6 py-5 text-center font-black text-emerald-600 text-[12px]">{log.qtyProduced} NOS</td>
                                <td className="px-6 py-5 text-center font-black text-rose-500 text-[12px]">{log.qtyRejected} NOS</td>
                                <td className="px-6 py-5">
                                   <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full bg-blue-600/10 flex items-center justify-center text-blue-600 text-[10px] font-black">{(log.operatorName || '?').charAt(0)}</div>
                                      <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 uppercase">{log.operatorName}</span>
                                   </div>
                                </td>
                                <td className="px-6 py-5"><span className="px-3 py-1 bg-slate-100 dark:bg-white/5 rounded-lg text-[9px] font-black text-slate-400 tracking-widest uppercase">{log.shift}</span></td>
                                <td className="px-6 py-5 text-[10px] font-bold text-slate-400 uppercase max-w-[220px]">{log.remarks || '-'}</td>
                                <td className="px-6 py-5 text-right">
                                  <button
                                    onClick={() => deleteTelemetryLog(log)}
                                    disabled={log.id !== latestLogId}
                                    title={log.id === latestLogId ? 'Delete latest/bottom telemetry log' : 'Telemetry delete bottom/latest entry se start hoga'}
                                    className={`p-2.5 rounded-xl transition-all ${log.id === latestLogId ? 'bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white' : 'bg-slate-100 text-slate-300 cursor-not-allowed dark:bg-white/5 dark:text-slate-600'}`}
                                  >
                                    <Trash2 size={14}/>
                                  </button>
                                </td>
                             </tr>
                          ));
                        })()}
                     </tbody>
                  </table>
               </div>
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-3 pt-4 border-t dark:border-white/5 mt-auto">
            <button className="btn-secondary px-8" onClick={() => setShowModal(false)}>Close</button>
            {canExport && <button className="btn-primary min-w-[240px] shadow-blue-500/30" onClick={handleExport}><Download size={16} className="mr-2"/> Audit Export</button>}
          </div>
        </div>
      </Modal>

      {/* DAILY OUTPUT ENTRY MODAL */}
      <Modal open={showEntryModal} onClose={()=>setShowEntryModal(false)} title={`Production Entry: ${selectedProcess?.processName}`} size="md">
         <div className="space-y-5">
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
