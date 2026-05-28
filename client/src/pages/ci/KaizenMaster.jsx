import { useState, useEffect, useMemo } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { PageHeader, Modal, Spinner, Empty, ExcelFilter, RecordPagination, SearchableSelect, SortableHeader, useRecordPagination, useTableSort } from '../../components/ui'
import { RotateCcw } from 'lucide-react'

export default function KaizenMaster() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [filters, setFilters] = useState({ records: null, departments: null, statuses: null })
  
  const [form, setForm] = useState({ 
    title: '', department: '', area: '', 
    problemStatement: '', solution: '', benefits: '', 
    status: 'OPEN', implementedBy: '', implementedDate: '' 
  })

  const loadData = () => api.get('/ci/kaizens').then(r => setData(r.data.data)).finally(() => setLoading(false))
  useEffect(() => { loadData() }, [])

  const handleSubmit = async () => {
    try {
      const payload = { ...form }
      if (payload.implementedDate) payload.implementedDate = new Date(payload.implementedDate).toISOString()
      else delete payload.implementedDate

      if (editId) await api.put(`/ci/kaizens/${editId}`, payload)
      else await api.post('/ci/kaizens', payload)
      toast.success('Kaizen saved')
      setModal(false)
      loadData()
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving') }
  }

  const deleteRecord = async (id) => {
    if (!confirm('Are you sure?')) return
    try {
      await api.delete(`/ci/kaizens/${id}`)
      toast.success('Deleted')
      loadData()
    } catch (e) { toast.error('Error deleting') }
  }

  const recordOptions = useMemo(() => data.map(item => ({
    id: item.id,
    label: `${item.kaizenNo || ''} - ${item.title || 'Kaizen'}`
  })), [data])
  const departmentOptions = useMemo(() => [...new Set(data.map(item => item.department).filter(Boolean))].map(department => ({ label: department, value: department })), [data])
  const statusOptions = useMemo(() => [...new Set(data.map(item => item.status).filter(Boolean))].map(status => ({ label: status, value: status })), [data])
  const filteredRecords = useMemo(() => data.filter(item => {
    const matchRecord = !filters.records || filters.records.includes(item.id)
    const matchDepartment = !filters.departments || filters.departments.includes(item.department)
    const matchStatus = !filters.statuses || filters.statuses.includes(item.status)
    return matchRecord && matchDepartment && matchStatus
  }), [data, filters])
  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredRecords, { key: 'kaizenNo', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ records: null, departments: null, statuses: null })

  return (
    <div className="pb-20">
      <PageHeader title="Kaizen Records" subtitle="Track continuous improvement ideas and implementation"
        actions={<button className="btn-primary" onClick={() => { setEditId(null); setForm({ title: '', department: '', area: '', problemStatement: '', solution: '', benefits: '', status: 'OPEN', implementedBy: '', implementedDate: '' }); setModal(true) }}>+ Add Kaizen</button>} />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter label="Kaizen Search" options={recordOptions} value={filters.records} labelKey="label" valueKey="id" onChange={values => setFilters(p => ({ ...p, records: values }))} placeholder="All Kaizens" />
          </div>
          <ExcelFilter label="Department" options={departmentOptions} value={filters.departments} onChange={values => setFilters(p => ({ ...p, departments: values }))} placeholder="All Departments" />
          <ExcelFilter label="Status" options={statusOptions} value={filters.statuses} onChange={values => setFilters(p => ({ ...p, statuses: values }))} placeholder="All Status" />
          <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={resetFilters} title="Reset Filters"><RotateCcw size={16}/></button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase text-slate-500">
              <tr>
                <th className="px-6 py-4"><SortableHeader label="Kaizen No" sortKey="kaizenNo" sortConfig={sortConfig} onSort={requestSort} /></th>
                <th className="px-6 py-4"><SortableHeader label="Title & Dept" sortKey="title" sortConfig={sortConfig} onSort={requestSort} /></th>
                <th className="px-6 py-4"><SortableHeader label="Status" sortKey="status" sortConfig={sortConfig} onSort={requestSort} align="center" /></th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.length === 0 ? <tr><td colSpan={4}><Empty /></td></tr> : pagination.pageRecords.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs font-black text-primary-600">{item.kaizenNo}</td>
                  <td className="px-6 py-4">
                    <p className="font-black uppercase text-sm">{item.title}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">{item.department} | Area: {item.area}</p>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${item.status === 'IMPLEMENTED' ? 'bg-emerald-100 text-emerald-700' : item.status === 'OPEN' ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'}`}>{item.status}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => { setEditId(item.id); setForm({ ...item, implementedDate: item.implementedDate ? item.implementedDate.split('T')[0] : '' }); setModal(true) }} className="text-blue-500 font-black text-[10px] uppercase mr-4 hover:underline">Edit</button>
                    <button onClick={() => deleteRecord(item.id)} className="text-red-500 font-black text-[10px] uppercase hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="kaizens" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? "Edit Kaizen" : "Log New Kaizen"} size="lg">
        <div className="space-y-4">
          <div><label className="label text-[10px] font-black uppercase">Title *</label><input className="input-field font-black uppercase" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
          
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label text-[10px] font-black uppercase">Department</label><input className="input-field font-bold uppercase" value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))} /></div>
            <div><label className="label text-[10px] font-black uppercase">Area / Machine</label><input className="input-field font-bold uppercase" value={form.area} onChange={e => setForm(p => ({ ...p, area: e.target.value }))} /></div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label text-[10px] font-black uppercase">Problem Statement *</label><textarea rows={3} className="input-field font-bold" value={form.problemStatement} onChange={e => setForm(p => ({ ...p, problemStatement: e.target.value }))} /></div>
            <div><label className="label text-[10px] font-black uppercase">Proposed Solution *</label><textarea rows={3} className="input-field font-bold" value={form.solution} onChange={e => setForm(p => ({ ...p, solution: e.target.value }))} /></div>
          </div>

          <div><label className="label text-[10px] font-black uppercase">Expected / Actual Benefits</label><input className="input-field font-bold" value={form.benefits} onChange={e => setForm(p => ({ ...p, benefits: e.target.value }))} placeholder="e.g. Saved 2 mins per cycle, Improved Safety" /></div>

          <div className="grid grid-cols-3 gap-4 p-4 bg-slate-50 dark:bg-slate-800 rounded-xl">
            <div><label className="label text-[10px] font-black uppercase">Status</label>
              <SearchableSelect
                options={['OPEN', 'IMPLEMENTED', 'REJECTED'].map(status => ({ label: status, value: status }))}
                value={form.status}
                onChange={status => setForm(p => ({ ...p, status }))}
                placeholder="Select status..."
              />
            </div>
            <div><label className="label text-[10px] font-black uppercase">Implemented By</label><input className="input-field font-bold uppercase" value={form.implementedBy} onChange={e => setForm(p => ({ ...p, implementedBy: e.target.value }))} /></div>
            <div><label className="label text-[10px] font-black uppercase">Implementation Date</label><input type="date" className="input-field font-bold" value={form.implementedDate} onChange={e => setForm(p => ({ ...p, implementedDate: e.target.value }))} /></div>
          </div>

          <button className="btn-primary w-full mt-4" onClick={handleSubmit}>Save Kaizen</button>
        </div>
      </Modal>
    </div>
  )
}
