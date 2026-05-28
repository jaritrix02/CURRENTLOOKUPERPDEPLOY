import { useEffect, useMemo, useState } from 'react'
import { Percent, Plus, RotateCcw } from 'lucide-react'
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
  useRecordPagination,
  useTableSort
} from '../../components/ui'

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

const gstLabel = (rate) => {
  const code = rate.hsnCode || rate.rateName || 'GST'
  const name = rate.hsnName || rate.rateName || ''
  return `${code}${name ? ` - ${name}` : ''}`
}

const normalizeNameKey = (value) => String(value || '').trim().toUpperCase()

export default function GSTRates() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [filters, setFilters] = useState({ records: null, status: null })

  const load = () => api.get('/gst').then(r => setList(r.data.data || [])).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const openAdd = () => {
    setEditing(null)
    setForm(blank)
    setModal(true)
  }

  const openEdit = (rate) => {
    setEditing(rate.id)
    setForm({
      hsnCode: rate.hsnCode || '',
      hsnName: rate.hsnName || rate.rateName || '',
      sgstRate: rate.sgstRate ?? 0,
      cgstRate: rate.cgstRate ?? 0,
      igstRate: rate.igstRate ?? rate.rate ?? 0,
      status: rate.status || 'Active',
      type: rate.type || 'IGST',
      rateName: rate.rateName || '',
      rate: rate.rate ?? rate.igstRate ?? 0
    })
    setModal(true)
  }

  const save = async () => {
    if (!form.hsnCode || !form.hsnName) {
      toast.error('Item HSN Code aur Item HSN Name required hai')
      return
    }
    const hsnNameKey = normalizeNameKey(form.hsnName)
    const duplicateName = list.find(rate => (
      rate.id !== editing &&
      normalizeNameKey(rate.hsnName || rate.rateName) === hsnNameKey
    ))
    if (duplicateName) {
      toast.error('Item HSN Name duplicate allowed nahi hai. HSN Code same ho sakta hai.')
      return
    }
    const tid = toast.loading('GST / HSN saving...')
    try {
      const payload = {
        ...form,
        hsnCode: form.hsnCode.trim().toUpperCase(),
        hsnName: hsnNameKey,
        sgstRate: Number(form.sgstRate || 0),
        cgstRate: Number(form.cgstRate || 0),
        igstRate: Number(form.igstRate || 0),
        rate: Number(form.igstRate || form.rate || 0),
        rateName: form.rateName || form.hsnName || form.hsnCode,
        type: form.type || 'IGST',
        status: form.status || 'Active'
      }
      if (editing) await api.put(`/gst/${editing}`, payload)
      else await api.post('/gst', payload)
      toast.success('GST / HSN saved', { id: tid })
      setModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'GST save nahi ho paaya', { id: tid })
    }
  }

  const recordOptions = useMemo(() => list.map(rate => ({
    id: rate.id,
    label: `${gstLabel(rate)} / SGST ${rate.sgstRate ?? 0}% CGST ${rate.cgstRate ?? 0}% IGST ${rate.igstRate ?? rate.rate ?? 0}%`
  })), [list])

  const filteredRates = useMemo(() => list.filter(rate => {
    const matchRecord = !filters.records || filters.records.includes(rate.id)
    const matchStatus = !filters.status || filters.status.includes(rate.status || 'Active')
    return matchRecord && matchStatus
  }), [list, filters])

  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredRates, { key: 'hsnCode', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ records: null, status: null })

  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="GST / HSN Rates"
        subtitle="Item HSN Name unique rahega; same HSN Code multiple records me allowed hai."
        icon={<Percent size={24} className="text-violet-600 dark:text-violet-300" />}
        actions={<button className="btn-primary" onClick={openAdd}><Plus size={16} /> Add GST / HSN</button>}
      />

      <section className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:items-end">
          <div className="md:col-span-2">
            <ExcelFilter
              label="GST / HSN Search"
              options={recordOptions}
              value={filters.records}
              labelKey="label"
              valueKey="id"
              onChange={values => setFilters(p => ({ ...p, records: values }))}
              placeholder="All GST / HSN"
            />
          </div>
          <ExcelFilter
            label="Status"
            options={statusOptions}
            value={filters.status}
            onChange={values => setFilters(p => ({ ...p, status: values }))}
            placeholder="All Status"
          />
          <button className="btn-secondary h-[42px] px-3" onClick={resetFilters} title="Reset Filters">
            <RotateCcw size={16} /> Reset
          </button>
        </div>
      </section>

      {loading ? <Spinner /> : (
        <section className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1080px] text-left">
              <thead className="table-head">
                <tr>
                  <th className="table-th"><SortableHeader label="Item HSN Code" sortKey="hsnCode" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="table-th"><SortableHeader label="Item HSN Name" sortKey="hsnName" sortConfig={sortConfig} onSort={requestSort} /></th>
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
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-300">{rate.hsnCode || '-'}</td>
                    <td className="px-6 py-4 text-xs font-black uppercase text-slate-950 dark:text-white">{rate.hsnName || rate.rateName}</td>
                    <td className="px-6 py-4 text-xs font-black text-slate-700 dark:text-slate-200">{rate.sgstRate ?? 0}%</td>
                    <td className="px-6 py-4 text-xs font-black text-slate-700 dark:text-slate-200">{rate.cgstRate ?? 0}%</td>
                    <td className="px-6 py-4 text-xs font-black text-slate-700 dark:text-slate-200">{rate.igstRate ?? rate.rate ?? 0}%</td>
                    <td className="px-6 py-4"><Badge status={String(rate.status || 'Active').toUpperCase()} /></td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => openEdit(rate)} className="btn-secondary px-4 py-2 text-[10px] font-black uppercase tracking-widest">Edit</button>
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
            <input className="input-field font-black uppercase" value={form.hsnCode} onChange={event => setForm(p => ({ ...p, hsnCode: event.target.value.toUpperCase() }))} placeholder="e.g. 40021990" />
          </div>
          <div>
            <label className="label">Item HSN Name *</label>
            <input className="input-field font-black uppercase" value={form.hsnName} onChange={event => setForm(p => ({ ...p, hsnName: event.target.value.toUpperCase(), rateName: event.target.value.toUpperCase() }))} placeholder="e.g. SYNTHETIC RUBBER SBR-1502" />
            <p className="mt-2 text-[10px] font-black uppercase tracking-[0.18em] text-amber-600 dark:text-amber-300">Duplicate HSN name allowed nahi hai. HSN code repeat ho sakta hai.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="label">SGST Rate *</label>
              <input type="number" className="input-field font-black" value={form.sgstRate} onChange={event => setForm(p => ({ ...p, sgstRate: event.target.value }))} />
            </div>
            <div>
              <label className="label">CGST Rate *</label>
              <input type="number" className="input-field font-black" value={form.cgstRate} onChange={event => setForm(p => ({ ...p, cgstRate: event.target.value }))} />
            </div>
            <div>
              <label className="label">IGST Rate *</label>
              <input type="number" className="input-field font-black" value={form.igstRate} onChange={event => setForm(p => ({ ...p, igstRate: event.target.value, rate: event.target.value }))} />
            </div>
          </div>
          <SearchableSelect
            label="Status"
            options={statusOptions}
            value={form.status}
            onChange={status => setForm(p => ({ ...p, status }))}
          />
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-6 dark:border-white/10">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={save}>Save GST / HSN</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
