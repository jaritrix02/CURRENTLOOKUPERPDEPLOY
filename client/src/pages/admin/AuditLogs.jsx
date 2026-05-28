import { useEffect, useMemo, useState } from 'react'
import { Clock, Database, Eye, FileWarning, RotateCcw, Search, ShieldAlert, Trash2, User, ArrowRight, CheckCircle2, XCircle } from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { CalendarPicker, Empty, ExcelFilter, ExportButton, Modal, PageHeader, Spinner, RecordPagination, useRecordPagination } from '../../components/ui'
import { exportToCSV } from '../../utils/exportUtils'
import { formatDisplayDate, formatDisplayTime, toLocalDateInputValue } from '../../utils/attendanceUtils'

const actionOptions = ['ADD', 'MODIFY', 'DELETE', 'IMPORT'].map(action => ({ label: action, value: action }))

const defaultModules = [
  'Attendance',
  'Employee Master',
  'Functional Departments',
  'Personnel Designations',
  'Personnel Classification',
  'Salary',
  'Employee Advances',
  'Employee Gate Pass',
  'Visitor Gate Pass',
  'Item Master',
  'Vendors',
  'Stores',
  'Products',
  'Stock Ledger',
  'Material Indent',
  'Purchase Orders',
  'Sales Orders',
  'Costing',
  'Gate Pass',
  'GRN',
  'Incoming Inspection',
  'Purchase Bills',
  'Purchase Returns',
  'BOM',
  'Manufacturing',
  'Quality Control',
  'User Management'
]

const actionClass = {
  ADD: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20',
  MODIFY: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20',
  IMPORT: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20'
}

const formatValue = (value) => {
  if (value === null || value === undefined || value === '') return '-'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') {
    const maybeDate = /^\d{4}-\d{2}-\d{2}T/.test(value) || /^\d{4}-\d{2}-\d{2}$/.test(value)
    if (maybeDate) return `${formatDisplayDate(value)} ${value.includes('T') ? formatDisplayTime(value) : ''}`.trim()
    return value
  }
  return JSON.stringify(value)
}

const getChangedFields = (before, after) => {
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object') return []
  const changes = []
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)])
  
  const ignoreKeys = new Set(['updatedAt', 'createdAt', 'modifyReason', 'modifiedBy', 'id', 'id_proof'])

  allKeys.forEach(key => {
    if (ignoreKeys.has(key)) return
    const v1 = before[key]
    const v2 = after[key]
    
    // Simple comparison for JSON values
    if (JSON.stringify(v1) !== JSON.stringify(v2)) {
      changes.push({
        field: key,
        oldValue: formatValue(v1),
        newValue: formatValue(v2)
      })
    }
  })
  return changes
}

const DiffView = ({ before, after }) => {
  const changes = getChangedFields(before, after)
  
  if (!changes.length) {
    return <div className="px-4 py-5 text-[11px] font-bold uppercase tracking-widest text-gray-400 border rounded-lg">No field-level changes detected</div>
  }

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-800">
      <div className="bg-gray-50 dark:bg-gray-900 px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-600 dark:text-gray-300">Data Modifications (Highlights)</p>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-gray-700">
        {changes.map((change, index) => (
          <div key={index} className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 px-4 py-3 items-center">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">{change.field.replace(/([A-Z])/g, ' $1')}</span>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="px-2 py-1 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 rounded line-through decoration-rose-300">{change.oldValue}</span>
              <ArrowRight size={14} className="text-gray-300" />
              <span className="px-2 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 rounded shadow-sm ring-1 ring-emerald-200/50 dark:ring-emerald-500/20">{change.newValue}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const SnapshotView = ({ title, data, type = 'default' }) => {
  if (!data || typeof data !== 'object') return null
  const rows = Object.entries(data).filter(([k]) => k !== 'modifyReason')
  
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-800">
      <div className={`px-4 py-3 border-b border-gray-100 dark:border-gray-700 ${type === 'add' ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-gray-50 dark:bg-gray-900'}`}>
        <p className={`text-[10px] font-black uppercase tracking-widest ${type === 'add' ? 'text-emerald-700 dark:text-emerald-400' : 'text-gray-600 dark:text-gray-300'}`}>{title}</p>
      </div>
      <div className="max-h-80 overflow-auto custom-scrollbar divide-y divide-gray-100 dark:divide-gray-700">
        {rows.map(([key, val], idx) => (
          <div key={idx} className="grid grid-cols-[180px_1fr] gap-4 px-4 py-2.5 items-center">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">{key.replace(/([A-Z])/g, ' $1')}</span>
            <span className="text-xs font-semibold text-gray-800 dark:text-gray-100">{formatValue(val)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AuditLogs() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [clearModal, setClearModal] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [filters, setFilters] = useState({
    from: '',
    to: toLocalDateInputValue(new Date()),
    module: '',
    action: '',
    search: ''
  })

  const moduleOptions = useMemo(() => {
    return [...new Set([...defaultModules, ...records.map(record => record.module).filter(Boolean)])]
      .sort()
      .map(module => ({ label: module, value: module }))
  }, [records])
  const auditPagination = useRecordPagination(records, {
    resetKey: JSON.stringify(filters)
  })
  const pagedRecords = auditPagination.pageRecords

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/attendance/delete-audit', { params: filters })
      setRecords(res.data.data || [])
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to load audit logs')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const handler = setTimeout(() => {
      load()
    }, 500)
    return () => clearTimeout(handler)
  }, [filters.from, filters.to, filters.module, filters.action, filters.search])

  const handleExport = () => {
    if (!records.length) return toast.error('No audit data to export')
    exportToCSV(records, 'System_Audit_Log', [
      { label: 'DATE TIME', key: 'happenedAt' },
      { label: 'MODULE', key: 'module' },
      { label: 'ACTION', key: 'action' },
      { label: 'RECORD LABEL', key: 'recordLabel' },
      { label: 'SUMMARY', key: 'summary' },
      { label: 'REASON', key: 'reason' },
      { label: 'USER', key: 'userName' },
      { label: 'USER EMAIL', key: 'userEmail' }
    ])
    toast.success('Audit logs exported')
  }

  const handleClearAudit = async () => {
    if (clearing) return
    setClearing(true)
    const tid = toast.loading('Cleaning audit logs...')
    try {
      await api.delete('/attendance/delete-audit')
      setRecords([])
      setSelectedRecord(null)
      setClearModal(false)
      toast.success('Audit logs cleared', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Audit logs could not be cleared', { id: tid })
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Full Audit Record"
        subtitle="Comprehensive tracking of all data modifications. Highlights changes, record additions, and user justifications."
        icon={<ShieldAlert size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={() => setClearModal(true)} disabled={!records.length || clearing}>
            <Trash2 size={14} /> Clear Logs
          </button>
          <ExportButton onClick={handleExport} />
        </div>}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 card p-4 items-end bg-white/50 dark:bg-gray-800/50 backdrop-blur-sm border-indigo-100/50 dark:border-indigo-500/10">
        <CalendarPicker label="From Date" value={filters.from} onChange={v => setFilters(p => ({ ...p, from: v }))} />
        <CalendarPicker label="To Date" value={filters.to} onChange={v => setFilters(p => ({ ...p, to: v }))} />
        <ExcelFilter label="Module" options={moduleOptions} value={filters.module} onChange={v => setFilters(p => ({ ...p, module: v }))} placeholder="All Modules" multiple={false} />
        <ExcelFilter label="Action" options={actionOptions} value={filters.action} onChange={v => setFilters(p => ({ ...p, action: v }))} placeholder="All Actions" multiple={false} />
        <div className="lg:col-span-1">
          <label className="label">Search Logs</label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" placeholder="Record, user, reason..." value={filters.search} onChange={e => setFilters(p => ({ ...p, search: e.target.value }))} />
          </div>
        </div>
        <button className="btn-primary w-full h-[42px] bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200/50" onClick={load}><RotateCcw size={14} /> Refresh Logs</button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden border-gray-200/60 dark:border-gray-700/60 shadow-xl shadow-gray-200/20 dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50/80 dark:bg-gray-900/80 backdrop-blur-md">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Timestamp</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Module & Route</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Action Type</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Target Record</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">User Justification</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Initiator</th>
                  <th className="px-6 py-4 text-right text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {records.length === 0 ? (
                  <tr><td colSpan={7}><Empty message="No audit records found" /></td></tr>
                ) : pagedRecords.map(record => (
                      <tr key={record.id} data-record-id={record.id} className="hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg text-indigo-600 dark:text-indigo-400">
                          <Clock size={16} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white tracking-tight">{formatDisplayDate(record.happenedAt)}</span>
                          <span className="text-[10px] font-bold text-gray-400">{formatDisplayTime(record.happenedAt)}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
                        <Database size={14} className="text-indigo-500" />
                        <span>{record.module}</span>
                      </div>
                      <p className="mt-1 text-[9px] font-bold text-gray-400 truncate max-w-[150px]">{record.route}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-[9px] font-black uppercase tracking-widest shadow-sm ${actionClass[record.action] || actionClass.MODIFY}`}>
                        {record.action === 'ADD' && <CheckCircle2 size={10} className="mr-1.5" />}
                        {record.action === 'DELETE' && <XCircle size={10} className="mr-1.5" />}
                        {record.action}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-gray-900 dark:text-white group-hover:text-indigo-600 transition-colors">{record.recordLabel || 'System Record'}</span>
                        <span className="text-[10px] font-bold text-gray-400 font-mono tracking-tighter">{record.recordId?.slice(0, 8)}...</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 max-w-[200px]">
                      <div className="flex items-start gap-2 bg-gray-50 dark:bg-gray-900/50 p-2 rounded-lg border border-gray-100 dark:border-gray-700">
                        <FileWarning size={14} className="mt-0.5 shrink-0 text-amber-500" />
                        <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300 leading-relaxed italic line-clamp-2 break-words">
                          {record.reason || record.summary || 'No justification provided'}
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center border border-gray-200 dark:border-gray-600">
                          <User size={14} className="text-gray-500" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white tracking-tight">{record.userName || 'System'}</span>
                          <span className="text-[10px] font-bold text-gray-400">{record.userEmail}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="btn-secondary py-2 px-4 text-[10px] font-black uppercase tracking-widest bg-white dark:bg-gray-800 shadow-sm border-gray-200 dark:border-gray-700 hover:border-indigo-500 hover:text-indigo-600 transition-all active:scale-95" onClick={() => setSelectedRecord(record)}>
                        <Eye size={14} className="mr-2" /> View Audit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={auditPagination.page}
            totalRecords={auditPagination.totalRecords}
            pageSize={auditPagination.pageSize}
            onPageChange={auditPagination.setPage}
          />
        </div>
      )}

      <Modal open={!!selectedRecord} onClose={() => setSelectedRecord(null)} title="Audit Transaction Details" size="3xl">
        {selectedRecord && (
          <div className="space-y-6">
            {/* Header Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Module', val: selectedRecord.module, color: 'text-indigo-600' },
                { label: 'Action', val: selectedRecord.action, color: selectedRecord.action === 'DELETE' ? 'text-rose-600' : 'text-emerald-600' },
                { label: 'Initiator', val: selectedRecord.userName || 'System' },
                { label: 'Timestamp', val: `${formatDisplayDate(selectedRecord.happenedAt)} ${formatDisplayTime(selectedRecord.happenedAt)}` }
              ].map((stat, i) => (
                <div key={i} className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-inner">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">{stat.label}</p>
                  <p className={`text-sm font-black truncate ${stat.color || 'text-gray-900 dark:text-white'}`}>{stat.val}</p>
                </div>
              ))}
            </div>

            {/* Justification Box */}
            <div className="bg-indigo-50/50 dark:bg-indigo-900/10 p-5 rounded-xl border border-indigo-100 dark:border-indigo-500/20">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-1.5 bg-indigo-100 dark:bg-indigo-500/20 rounded-md text-indigo-600">
                  <FileWarning size={16} />
                </div>
                <h4 className="text-[11px] font-black uppercase tracking-widest text-indigo-900 dark:text-indigo-300">Administrative Justification</h4>
              </div>
              <p className="text-sm font-bold text-gray-800 dark:text-gray-200 italic leading-relaxed">
                "{selectedRecord.reason || selectedRecord.summary || 'Reason not recorded for this transaction.'}"
              </p>
            </div>

            {/* Content Logic */}
            <div className="space-y-6">
              {selectedRecord.action === 'MODIFY' ? (
                <DiffView before={selectedRecord.beforeSnapshot} after={selectedRecord.afterSnapshot} />
              ) : selectedRecord.action === 'ADD' ? (
                <SnapshotView title="New Record Data Fields" data={selectedRecord.afterSnapshot || selectedRecord.requestPayload} type="add" />
              ) : (
                <SnapshotView title="Deleted Record Snapshot" data={selectedRecord.beforeSnapshot} />
              )}
              
              {/* Technical Context */}
              <div className="bg-gray-50 dark:bg-gray-900/30 p-4 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Technical Metadata</p>
                <div className="grid grid-cols-2 gap-4 text-[10px] font-bold text-gray-500">
                  <p>Request Route: <span className="font-mono text-gray-700 dark:text-gray-300">{selectedRecord.route}</span></p>
                  <p>Method: <span className="text-gray-700 dark:text-gray-300">{selectedRecord.method}</span></p>
                  <p>Transaction ID: <span className="font-mono text-gray-700 dark:text-gray-300">{selectedRecord.id}</span></p>
                  <p>Status Code: <span className="text-emerald-600">{selectedRecord.statusCode}</span></p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={clearModal} onClose={() => setClearModal(false)} title="Security Action: Wipe Audit Data" size="lg">
        <div className="space-y-6 py-4 text-center">
          <div className="mx-auto w-16 h-16 bg-rose-50 dark:bg-rose-900/20 rounded-full flex items-center justify-center text-rose-600 animate-pulse">
            <Trash2 size={32} />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Are you absolutely sure?</h3>
            <p className="text-sm font-semibold text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
              This will permanently delete all audit trails. You will no longer be able to track historical changes or user justifications.
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-6">
            <button className="btn-secondary px-8 h-[42px]" onClick={() => setClearModal(false)} disabled={clearing}>Cancel</button>
            <button className="btn-primary bg-rose-600 hover:bg-rose-700 px-10 h-[42px] border-none shadow-lg shadow-rose-200 dark:shadow-none" onClick={handleClearAudit} disabled={clearing}>
              {clearing ? 'Wiping Logs...' : 'Yes, Wipe Everything'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
