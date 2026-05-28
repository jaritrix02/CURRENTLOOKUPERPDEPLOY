import { useEffect, useState } from 'react'
import { Plus, RotateCcw, Edit3, Trash2, Tag, Layers } from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, ImportButton, ExportButton, RecordPagination, useRecordPagination } from '../../components/ui'
import { CategoryForm } from '../../components/hr/MasterForms'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'

const blank = { name: '' }

export default function EmployeeCategories() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_categories')
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [selectedCategories, setSelectedCategories] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  const load = () => api.get('/employee-categories').then(r => setList(r.data.data)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const openAdd = () => { setForm(blank); setEditing(null); setModal(true) }
  const openEdit = (item) => { setForm({ name: item.name }); setEditing(item.id); setModal(true) }
  const apiError = (e, fallback) => e.response?.data?.message || fallback

  const deleteCategory = async (id) => {
    const res = await api.delete(`/employee-categories/${id}`)
    return res.data?.message || 'Category deleted'
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return toast.error('Please select categories to delete');
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} categories?`)) return;
    const tid = toast.loading('Deleting selected categories...')
    const results = await Promise.allSettled(selectedIds.map(id => deleteCategory(id)))
    const failed = results.filter(result => result.status === 'rejected')
    const deleted = results.length - failed.length
    if (failed.length) {
      toast.error(apiError(failed[0].reason, `${failed.length} categories could not be deleted`), { id: tid })
    } else {
      toast.success(`${deleted} categories deleted successfully`, { id: tid })
    }
    setSelectedIds([])
    load()
  }

  const toggleSelectAll = (e) => setSelectedIds(e.target.checked ? pagedCategories.map(d => d.id) : [])
  const toggleSelect = (id) => setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);

  const categoryOptions = list.map(item => ({ id: item.id, label: item.name, subLabel: `${item._count?.employees || 0} personnel` }))

  const filtered = selectedCategories === null ? list : list.filter(d => selectedCategories.includes(d.id))
  const categoryPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ selectedCategories })
  })
  const pagedCategories = categoryPagination.pageRecords

  const handleExport = () => {
    if (!filtered.length) return toast.error('No classifications to export')
    exportToCSV(filtered, 'Personnel_Classification', [{ label: 'name', key: 'name' }])
    toast.success('Classifications exported')
  }

  const handleImport = async (file) => {
    if (!file) return
    try {
      const rows = await parseCSV(file)
      const categories = rows.map(row => ({
        name: row.name || row.category || row.employeeCategory || row.classification || row['Category Name']
      })).filter(row => row.name)
      if (!categories.length) return toast.error('No classification rows found')
      const tid = toast.loading('Importing classifications...')
      try {
        const res = await api.post('/employee-categories/bulk', categories)
        toast.success(res.data?.message || 'Classifications imported', { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Classification import failed', { id: tid })
      }
    } catch (e) {
      toast.error('CSV file could not be read')
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader 
        title="Personnel Classification" 
        subtitle="Manage employee grouping logic, contract categories, and payroll classification sets."
        icon={<Tag size={24} className="text-indigo-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          {canWrite && <ImportButton onFileSelect={handleImport} accept=".csv" label="Import CSV" />}
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          {canWrite && <button className="btn-primary" onClick={openAdd}><Plus size={14} /> Create Category</button>}
        </>} 
      />

      <div className="card p-4">
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1 w-full">
            <ExcelFilter
              label="Classification Search"
              options={categoryOptions}
              value={selectedCategories}
              labelKey="label"
              valueKey="id"
              onChange={setSelectedCategories}
              placeholder="All Classifications"
            />
          </div>
          <button onClick={() => setSelectedCategories(null)} className="btn-secondary px-6 h-[42px]"><RotateCcw size={14} /></button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" onChange={toggleSelectAll} checked={pagedCategories.length > 0 && pagedCategories.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Classification Set</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Member Count</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 4 : 3}><Empty /></td></tr>
                ) : pagedCategories.map(item => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <Layers size={14} />
                        </div>
                        <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-gray-50 dark:bg-gray-900/20 text-gray-500 dark:text-gray-400 border border-gray-100 dark:border-gray-800 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:border-indigo-100 transition-all">
                        {item._count?.employees || 0} PERSONNEL
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canWrite && <button onClick={() => openEdit(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Classification"><Edit3 size={14}/></button>}
                        {canDeleteSingle && (
                          <button onClick={async () => {
                              if (!confirm('Are you sure you want to delete this category?')) return
                              const tid = toast.loading('Deleting category...')
                              try {
                                const message = await deleteCategory(item.id)
                                toast.success(message, { id: tid })
                                load()
                              } catch (e) {
                                toast.error(apiError(e, 'Category could not be deleted'), { id: tid })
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
            page={categoryPagination.page}
            totalRecords={categoryPagination.totalRecords}
            pageSize={categoryPagination.pageSize}
            onPageChange={categoryPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Classification Logic' : 'Log New Classification Set'} size="md">
        <div className="py-6">
          <CategoryForm 
            initialData={editing ? form : blank}
            onSave={() => { setModal(false); load() }}
            onCancel={() => setModal(false)}
          />
        </div>
      </Modal>
    </div>
  )
}


