import { useEffect, useState, useMemo } from 'react'
import {
  Plus, RotateCcw,
  Edit3, Trash2, MapPin, Building2,
  GitBranch, Users
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, ImportButton, ExportButton, RecordPagination, useRecordPagination } from '../../components/ui'
import { DepartmentForm } from '../../components/hr/MasterForms'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'

const blank = { name: '', location: '' }

export default function Departments() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_departments')
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [selectedDepartments, setSelectedDepartments] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  const load = () => api.get('/departments').then(r => setList(r.data.data)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const openAdd = () => { setForm(blank); setEditing(null); setModal(true) }
  const openEdit = (dep) => { setForm({ name: dep.name, location: dep.location || '' }); setEditing(dep.id); setModal(true) }
  const resetAll = () => {
    setSelectedDepartments(null)
    setSelectedIds([])
  }
  const apiError = (e, fallback) => e.response?.data?.message || fallback

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return toast.error('Please select departments to delete');
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} departments?`)) return;
    const tid = toast.loading('Deleting selected departments...')
    const results = await Promise.allSettled(selectedIds.map(id => api.delete(`/departments/${id}`)))
    const failed = results.filter(result => result.status === 'rejected')
    const deleted = results.length - failed.length
    if (failed.length) {
      toast.error(apiError(failed[0].reason, `${failed.length} departments could not be deleted`), { id: tid })
    } else {
      toast.success(`${deleted} departments deleted successfully`, { id: tid })
    }
    setSelectedIds([]);
    load();
  }

  const toggleSelectAll = (e) => setSelectedIds(e.target.checked ? pagedDepartments.map(d => d.id) : [])
  const toggleSelect = (id) => setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id])

  const departmentOptions = useMemo(() => {
    return list.map(dep => ({ id: dep.id, label: dep.name, subLabel: dep.location || 'Site not specified' }))
  }, [list])

  const filtered = selectedDepartments === null ? list : list.filter(d => selectedDepartments.includes(d.id))
  const departmentPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ selectedDepartments })
  })
  const pagedDepartments = departmentPagination.pageRecords

  const handleExport = () => {
    if (!filtered.length) return toast.error('No departments to export')
    exportToCSV(filtered, 'Functional_Departments', [
      { label: 'name', key: 'name' },
      { label: 'location', key: 'location' }
    ])
    toast.success('Departments exported')
  }

  const handleImport = async (file) => {
    if (!file) return
    try {
      const rows = await parseCSV(file)
      const departments = rows.map(row => ({
        name: row.name || row.department || row.departmentName || row['Department Name'],
        location: row.location || row.departmentLocation || row['Department Location'] || row.siteLocation
      })).filter(row => row.name)
      if (!departments.length) return toast.error('No department rows found')
      const tid = toast.loading('Importing departments...')
      try {
        const res = await api.post('/departments/bulk', departments)
        toast.success(res.data?.message || 'Departments imported', { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Department import failed', { id: tid })
      }
    } catch (e) {
      toast.error('CSV file could not be read')
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader 
        title="Functional Departments" 
        subtitle="Orchestrate corporate hierarchy, physical site locations, and departmental mandates."
        icon={<Building2 size={24} className="text-indigo-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          {canWrite && <ImportButton onFileSelect={handleImport} accept=".csv" label="Import CSV" />}
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          {canWrite && <button className="btn-primary" onClick={openAdd}><Plus size={14} /> Create Department</button>}
        </>} 
      />

      <div className="card p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1 w-full">
            <ExcelFilter
              label="Department Search"
              options={departmentOptions}
              value={selectedDepartments}
              labelKey="label"
              valueKey="id"
              onChange={setSelectedDepartments}
              placeholder="All Department Search"
            />
          </div>
          <button className="btn-secondary h-[42px] min-w-[180px] font-black uppercase tracking-widest" onClick={resetAll}>
            <RotateCcw size={14} /> Reset Filters
          </button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  {canDeleteMulti && (
                    <th className="px-6 py-3 w-10">
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" onChange={toggleSelectAll} checked={pagedDepartments.length > 0 && pagedDepartments.every(dep => selectedIds.includes(dep.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Functional Name</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Site Location</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Headcount</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 5 : 4}><Empty /></td></tr>
                ) : pagedDepartments.map((dep) => (
                      <tr key={dep.id} data-record-id={dep.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={selectedIds.includes(dep.id)} onChange={() => toggleSelect(dep.id)} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <GitBranch size={14} />
                        </div>
                        <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{dep.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-tight">
                        <MapPin size={12} className="text-gray-400" />
                        {dep.location || 'SITE NOT SPECIFIED'}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-gray-50 dark:bg-gray-900/20 text-gray-500 dark:text-gray-400 border border-gray-100 dark:border-gray-800 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:border-indigo-100 transition-all">
                        <Users size={12} /> {dep._count?.employees || 0}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canWrite && <button onClick={() => openEdit(dep)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Entry"><Edit3 size={14}/></button>}
                        {canDeleteSingle && (
                          <button onClick={async () => {
                              if (!confirm('Are you sure you want to delete this department?')) return
                              const tid = toast.loading('Deleting department...')
                              try {
                                const res = await api.delete(`/departments/${dep.id}`)
                                toast.success(res.data?.message || 'Department deleted', { id: tid })
                                load()
                              } catch (e) {
                                toast.error(apiError(e, 'Department could not be deleted'), { id: tid })
                              }
                            }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-rose-600 border-rose-100 hover:bg-rose-600 hover:text-white transition-all" title="Remove Entry"><Trash2 size={14}/></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={departmentPagination.page}
            totalRecords={departmentPagination.totalRecords}
            pageSize={departmentPagination.pageSize}
            onPageChange={departmentPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Department Protocol' : 'Log New Functional Unit'} size="md">
        <div className="py-6">
          <DepartmentForm 
            initialData={editing ? form : blank}
            onSave={() => { setModal(false); load() }}
            onCancel={() => setModal(false)}
          />
        </div>
      </Modal>
    </div>
  )
}
