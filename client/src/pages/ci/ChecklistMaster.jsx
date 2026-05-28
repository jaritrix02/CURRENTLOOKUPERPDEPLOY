import { useState, useEffect, useMemo } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { PageHeader, Modal, Spinner, Empty, ExcelFilter, RecordPagination, SearchableSelect, SortableHeader, useRecordPagination, useTableSort } from '../../components/ui'
import { RotateCcw } from 'lucide-react'

export default function ChecklistMaster() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [filters, setFilters] = useState({ records: null, types: null, departments: null })
  
  const [form, setForm] = useState({ title: '', department: '', type: 'QUALITY', points: [''] })

  const loadData = () => api.get('/ci/checklists').then(r => setData(r.data.data)).finally(() => setLoading(false))
  useEffect(() => { loadData() }, [])

  const handleSubmit = async () => {
    try {
      const payload = { ...form, points: JSON.stringify(form.points.filter(p => p.trim() !== '')) }
      if (editId) await api.put(`/ci/checklists/${editId}`, payload)
      else await api.post('/ci/checklists', payload)
      toast.success('Checklist saved')
      setModal(false)
      loadData()
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving') }
  }

  const deleteRecord = async (id) => {
    if (!confirm('Are you sure?')) return
    try {
      await api.delete(`/ci/checklists/${id}`)
      toast.success('Deleted')
      loadData()
    } catch (e) { toast.error('Error deleting') }
  }

  const updatePoint = (idx, val) => {
    const newPoints = [...form.points]
    newPoints[idx] = val
    setForm(p => ({ ...p, points: newPoints }))
  }

  const addPoint = () => setForm(p => ({ ...p, points: [...p.points, ''] }))
  const removePoint = (idx) => setForm(p => ({ ...p, points: p.points.filter((_, i) => i !== idx) }))
  const recordOptions = useMemo(() => data.map(item => ({ id: item.id, label: `${item.title || 'Checklist'} - ${item.type || ''}` })), [data])
  const typeOptions = useMemo(() => [...new Set(data.map(item => item.type).filter(Boolean))].map(type => ({ label: type, value: type })), [data])
  const departmentOptions = useMemo(() => [...new Set(data.map(item => item.department).filter(Boolean))].map(department => ({ label: department, value: department })), [data])
  const filteredRecords = useMemo(() => data.filter(item => {
    const matchRecord = !filters.records || filters.records.includes(item.id)
    const matchType = !filters.types || filters.types.includes(item.type)
    const matchDepartment = !filters.departments || filters.departments.includes(item.department)
    return matchRecord && matchType && matchDepartment
  }), [data, filters])
  const { sortedRecords, sortConfig, requestSort } = useTableSort(filteredRecords, { key: 'title', direction: 'asc' })
  const pagination = useRecordPagination(sortedRecords, { resetKey: JSON.stringify({ filters, sortConfig }) })
  const resetFilters = () => setFilters({ records: null, types: null, departments: null })

  return (
    <div className="pb-20">
      <PageHeader title="Checklist Master" subtitle="Standardize operational checklists"
        actions={<button className="btn-primary" onClick={() => { setEditId(null); setForm({ title: '', department: '', type: 'QUALITY', points: [''] }); setModal(true) }}>+ Add Checklist</button>} />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter label="Checklist Search" options={recordOptions} value={filters.records} labelKey="label" valueKey="id" onChange={values => setFilters(p => ({ ...p, records: values }))} placeholder="All Checklists" />
          </div>
          <ExcelFilter label="Type" options={typeOptions} value={filters.types} onChange={values => setFilters(p => ({ ...p, types: values }))} placeholder="All Types" />
          <ExcelFilter label="Department" options={departmentOptions} value={filters.departments} onChange={values => setFilters(p => ({ ...p, departments: values }))} placeholder="All Departments" />
          <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={resetFilters} title="Reset Filters"><RotateCcw size={16}/></button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase text-slate-500">
              <tr>
                <th className="px-6 py-4"><SortableHeader label="Title" sortKey="title" sortConfig={sortConfig} onSort={requestSort} /></th>
                <th className="px-6 py-4"><SortableHeader label="Type & Dept" sortKey="type" sortConfig={sortConfig} onSort={requestSort} /></th>
                <th className="px-6 py-4"><SortableHeader label="Points" sortKey={(row) => (typeof row.points === 'string' ? JSON.parse(row.points || '[]') : row.points)?.length || 0} sortConfig={sortConfig} onSort={requestSort} align="center" /></th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.length === 0 ? <tr><td colSpan={4}><Empty /></td></tr> : pagination.pageRecords.map(item => {
                const pts = typeof item.points === 'string' ? JSON.parse(item.points) : item.points
                return (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  <td className="px-6 py-4 font-black uppercase">{item.title}</td>
                  <td className="px-6 py-4">
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary-500">{item.type}</span>
                    <p className="text-[9px] font-bold text-slate-400 uppercase mt-1">{item.department || 'N/A'}</p>
                  </td>
                  <td className="px-6 py-4 text-center font-bold text-slate-400">{pts?.length || 0}</td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => { setEditId(item.id); setForm({ ...item, points: pts }); setModal(true) }} className="text-blue-500 font-black text-[10px] uppercase mr-4 hover:underline">Edit</button>
                    <button onClick={() => deleteRecord(item.id)} className="text-red-500 font-black text-[10px] uppercase hover:underline">Delete</button>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="checklists" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? "Edit Checklist" : "New Checklist"} size="md">
        <div className="space-y-4">
          <div><label className="label text-[10px] font-black uppercase">Title *</label><input className="input-field font-black uppercase" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label text-[10px] font-black uppercase">Type</label><SearchableSelect options={['QUALITY', 'SAFETY', 'MAINTENANCE', 'PROCESS'].map(type => ({ label: type, value: type }))} value={form.type} onChange={type => setForm(p => ({ ...p, type }))} placeholder="Select type..." /></div>
            <div><label className="label text-[10px] font-black uppercase">Department</label><input className="input-field font-bold uppercase" value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))} /></div>
          </div>
          <div>
            <label className="label text-[10px] font-black uppercase">Checklist Points</label>
            {form.points.map((pt, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input className="input-field font-bold flex-1" placeholder="Describe checkpoint..." value={pt} onChange={e => updatePoint(i, e.target.value)} />
                <button className="btn-secondary px-3" onClick={() => removePoint(i)}>✕</button>
              </div>
            ))}
            <button className="text-[10px] font-black text-primary-500 hover:underline uppercase mt-2" onClick={addPoint}>+ Add Point</button>
          </div>
          <button className="btn-primary w-full mt-4" onClick={handleSubmit}>Save Checklist</button>
        </div>
      </Modal>
    </div>
  )
}
