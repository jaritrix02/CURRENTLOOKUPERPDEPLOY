import { useEffect, useMemo, useState } from 'react'
import { Percent, Plus, RotateCcw, ShieldCheck, Database, Eye } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import {
  Badge,
  Empty,
  ExcelFilter,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  SortableHeader,
  Spinner,
  StatCard,
  useRecordPagination,
  useTableSort
} from '../../components/ui'
import ExcelColumnFilter from '../../components/ExcelColumnFilter'

const blank = {
  hsnCode: '',
  hsnName: '',
  sgstRate: 9,
  cgstRate: 9,
  igstRate: 18,
  status: 'Active',
  type: 'IGST',
  rateName: '',
  rate: 18
}

const statusOptions = [
  { label: 'Active', value: 'Active' },
  { label: 'Inactive', value: 'Inactive' }
]

export default function GSTRates() {
  const [list, setList] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [filters, setFilters] = useState({ codes: null, names: null, status: null })

  const existingCodes = useMemo(() => {
    if (!editing) return new Set(list.map(r => r.hsnCode?.toUpperCase()))
    return new Set(list.filter(r => r.id !== editing).map(r => r.hsnCode?.toUpperCase()))
  }, [list, editing])

  const load = () => { setLoading(true); Promise.all([api.get('/gst'), api.get('/items')]).then(([gstRes, itemRes]) => { setList(gstRes.data.data || []); setItems(itemRes.data.data || []) }).finally(() => setLoading(false)) }
  useEffect(() => { load() }, [])

  // Listen for PageHeader Refresh → reload data
  useEffect(() => {
    const handler = () => load()
    window.addEventListener('nexuserp:mutation', handler)
    return () => window.removeEventListener('nexuserp:mutation', handler)
  }, [load])

  const openAdd = () => { setEditing(null); setForm(blank); setModal(true) }
  const openEdit = (rate) => {
    setEditing(rate.id)
    setForm({
      hsnCode: rate.hsnCode || '',
      hsnName: rate.hsnName || rate.rateName || '',
      sgstRate: rate.sgstRate ?? 0, cgstRate: rate.cgstRate ?? 0, igstRate: rate.igstRate ?? rate.rate ?? 0,
      status: rate.status || 'Active', type: rate.type || 'IGST', rateName: rate.rateName || '', rate: rate.rate ?? rate.igstRate ?? 0
    })
    setModal(true)
  }

  const save = async () => {
    if (!form.hsnCode || !form.hsnName) return toast.error('HSN Code aur Name required hai')
    if (existingCodes.has(form.hsnCode.trim().toUpperCase())) return toast.error('HSN Code already exists!')
    const tid = toast.loading('GST / HSN saving...')
    try {
      const payload = {
        ...form, hsnCode: form.hsnCode.trim().toUpperCase(),
        hsnName: form.hsnName.trim().toUpperCase(), rateName: form.rateName || form.hsnName,
        sgstRate: Number(form.sgstRate || 0), cgstRate: Number(form.cgstRate || 0),
        igstRate: Number(form.igstRate || 0), rate: Number(form.igstRate || form.rate || 0),
        type: form.type || 'IGST', status: form.status || 'Active'
      }
      if (editing) await api.put(`/gst/${editing}`, payload); else await api.post('/gst', payload)
      toast.success('GST / HSN saved', { id: tid }); setModal(false); load()
    } catch (error) { toast.error(error.response?.data?.message || 'GST save nahi ho paaya', { id: tid }) }
  }

  const filteredRates = useMemo(() => list.filter(rate => {
    const matchCode = !filters.codes || filters.codes.includes(rate.hsnCode)
    const matchName = !filters.names || filters.names.includes(rate.hsnName || rate.rateName)
    const matchStatus = !filters.status || filters.status.includes(rate.status || 'Active')
    return matchCode && matchName && matchStatus
  }), [list, filters])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredRates, { key: 'hsnCode', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ codes: null, names: null, status: null })

  const codeOptions = useMemo(() => [...new Set(filteredRates.map(r => r.hsnCode).filter(Boolean))].map(c => ({ label: c, value: c })), [filteredRates])
  const nameOptions = useMemo(() => [...new Set(list.map(r => (r.hsnName || r.rateName)).filter(Boolean))].map(n => ({ label: n, value: n })), [list])

  const gstItemCount = useMemo(() => {
    const counts = {}
    items.forEach(item => { const id = item.gstId; if (id) counts[id] = (counts[id] || 0) + 1 })
    return counts
  }, [items])

  const inUseCount = useMemo(() => filteredRates.reduce((sum, r) => sum + (gstItemCount[r.id] || 0), 0), [filteredRates, gstItemCount])



  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="GST / HSN Rates"
        subtitle="HSN Name can be duplicate. HSN Code must be unique."
        icon={<Percent size={24} className="text-violet-600 dark:text-violet-300" />}
        hidePrint
        actions={
          <>

            <button className="btn-primary" onClick={openAdd}><Plus size={16} /> Add GST / HSN</button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <StatCard label="Total Rates" value={list.length} icon={<Percent size={20} />} color="blue" />
        <StatCard label="Active" value={list.filter(r => (r.status||'Active') === 'Active').length} icon={<ShieldCheck size={20} />} color="emerald" />
        <StatCard label="In Use" value={inUseCount} icon={<Database size={20} />} color="amber" />
        <StatCard label="In View" value={filteredRates.length} icon={<Eye size={20} />} color="purple" />
      </div>

      {loading ? <Spinner /> : (
        <section className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1080px] text-left excel-table">
              <thead className="table-head">
                <tr>
                  <th className="table-th">
                    <div className="flex items-center gap-1">
                      <SortableHeader label="HSN Code" sortKey="hsnCode" sortConfig={sortConfig} onSort={requestSort} />
                      <ExcelColumnFilter field="hsnCode" label="HSN Code" data={list} value={filters.codes} onChange={(f) => setFilters(prev => ({ ...prev, codes: f.values || null }))} />
                    </div>
                  </th>
                  <th className="table-th">
                    <div className="flex items-center gap-1">
                      <SortableHeader label="HSN Name" sortKey="hsnName" sortConfig={sortConfig} onSort={requestSort} />
                      <ExcelColumnFilter field="hsnName" label="HSN Name" data={list} value={filters.names} onChange={(f) => setFilters(prev => ({ ...prev, names: f.values || null }))} />
                    </div>
                  </th>
                  <th className="table-th"><SortableHeader label="SGST Rate" sortKey="sgstRate" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="CGST Rate" sortKey="cgstRate" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="IGST Rate" sortKey="igstRate" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 bg-white dark:divide-white/5 dark:bg-[#141922]">
                {!pagination.pageRecords.length ? (
                  <tr><td colSpan={7}><Empty message="No GST / HSN rates found" /></td></tr>
                ) : pagination.pageRecords.map(rate => (
                  <tr key={rate.id} data-record-id={rate.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="px-4 py-3 text-xs font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300">{rate.hsnCode || '-'}</td>
                    <td className="px-4 py-3 text-xs font-black uppercase text-slate-950 dark:text-white">{rate.hsnName || rate.rateName}</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{rate.sgstRate ?? 0}%</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{rate.cgstRate ?? 0}%</td>
                    <td className="px-4 py-3 text-xs font-black text-slate-700 dark:text-slate-200">{rate.igstRate ?? rate.rate ?? 0}%</td>
                    <td className="px-4 py-3"><Badge status={String(rate.status || 'Active').toUpperCase()} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openEdit(rate)} className="btn-secondary px-3 py-1.5 text-[10px] font-black uppercase tracking-widest">Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="gst hsn rates" />
        </section>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit GST / HSN' : 'Add GST / HSN'} size="lg">
        <div className="space-y-5">
          <div>
            <label className="label">Item HSN Code *</label>
            <input className={`input-field font-black uppercase ${form.hsnCode && existingCodes.has(form.hsnCode.toUpperCase()) ? 'border-red-400 dark:border-red-500' : ''}`} value={form.hsnCode} onChange={event => setForm(p => ({ ...p, hsnCode: event.target.value.toUpperCase() }))} placeholder="e.g. 40021990" />
            {form.hsnCode && existingCodes.has(form.hsnCode.toUpperCase()) && (
              <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-red-500">⚠ This HSN code already exists!</p>
            )}
          </div>
          <div>
            <label className="label">Item HSN Name *</label>
            <input className="input-field font-black uppercase" value={form.hsnName} onChange={event => setForm(p => ({ ...p, hsnName: event.target.value.toUpperCase(), rateName: event.target.value.toUpperCase() }))} placeholder="e.g. SYNTHETIC RUBBER SBR-1502" />
            <p className="mt-2 text-[10px] font-black uppercase tracking-[0.18em] text-amber-600 dark:text-amber-300">HSN Name duplicate allowed hai.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div><label className="label">SGST Rate *</label><input type="number" className="input-field font-black" value={form.sgstRate} onChange={event => setForm(p => ({ ...p, sgstRate: event.target.value }))} /></div>
            <div><label className="label">CGST Rate *</label><input type="number" className="input-field font-black" value={form.cgstRate} onChange={event => setForm(p => ({ ...p, cgstRate: event.target.value }))} /></div>
            <div><label className="label">IGST Rate *</label><input type="number" className="input-field font-black" value={form.igstRate} onChange={event => setForm(p => ({ ...p, igstRate: event.target.value, rate: event.target.value }))} /></div>
          </div>
          <SearchableSelect label="Status" options={statusOptions} value={form.status} onChange={status => setForm(p => ({ ...p, status }))} />
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-white/10">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={save}>Save GST / HSN</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
