import { useEffect, useState } from 'react'
import { Plus, RotateCcw, Edit3, Trash2, Award, UserCog } from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, ExcelFilter, ImportButton, ExportButton, RecordPagination, useRecordPagination } from '../../components/ui'
import { DesignationForm } from '../../components/hr/MasterForms'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'

const blank = { name: '' }

export default function Designations() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_designations')
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [selectedDesignations, setSelectedDesignations] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])

  const load = () => api.get('/designations').then(r => setList(r.data.data)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const openAdd = () => { setForm(blank); setEditing(null); setModal(true) }
  const openEdit = (item) => { setForm({ name: item.name }); setEditing(item.id); setModal(true) }
  const apiError = (e, fallback) => e.response?.data?.message || fallback

  const deleteDesignation = async (id) => {
    const res = await api.delete(`/designations/${id}`)
    return res.data?.message || 'Designation deleted'
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return toast.error('Please select designations to delete');
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} designations?`)) return;
    const tid = toast.loading('Deleting selected designations...')
    const results = await Promise.allSettled(selectedIds.map(id => deleteDesignation(id)))
    const failed = results.filter(result => result.status === 'rejected')
    const deleted = results.length - failed.length
    if (failed.length) {
      toast.error(apiError(failed[0].reason, `${failed.length} designations could not be deleted`), { id: tid })
    } else {
      toast.success(`${deleted} designations deleted successfully`, { id: tid })
    }
    setSelectedIds([])
    load()
  }

  const designationOptions = list.map(item => ({ id: item.id, label: item.name, subLabel: `${item._count?.employees || 0} members` }))

  const filtered = selectedDesignations === null ? list : list.filter(d => selectedDesignations.includes(d.id))
  const designationPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ selectedDesignations })
  })
  const pagedDesignations = designationPagination.pageRecords

  const handleExport = () => {
    if (!filtered.length) return toast.error('No designations to export')
    exportToCSV(filtered, 'Personnel_Designations', [{ label: 'name', key: 'name' }])
    toast.success('Designations exported')
  }

  const handleImport = async (file) => {
    if (!file) return
    try {
      const rows = await parseCSV(file)
      const designations = rows.map(row => ({
        name: row.name || row.designation || row.title || row['Designation Name']
      })).filter(row => row.name)
      if (!designations.length) return toast.error('No designation rows found')
      const tid = toast.loading('Importing designations...')
      try {
        const res = await api.post('/designations/bulk', designations)
        toast.success(res.data?.message || 'Designations imported', { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Designation import failed', { id: tid })
      }
    } catch (e) {
      toast.error('CSV file could not be read')
    }
  }

  return (
    <div className="record-page-shell">
      <PageHeader 
        title="Personnel Designations" 
        subtitle="Manage professional job titles, authority levels, and organizational roles."
        icon={<Award size={24} className="text-indigo-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          {canWrite && <ImportButton onFileSelect={handleImport} accept=".csv" label="Import CSV" />}
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          {canWrite && <button className="btn-primary" onClick={openAdd}><Plus size={14} /> Create Designation</button>}
        </>} 
      />

      <div className="card p-4">
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1 w-full">
            <ExcelFilter
              label="Designation Search"
              options={designationOptions}
              value={selectedDesignations}
              labelKey="label"
              valueKey="id"
              onChange={setSelectedDesignations}
              placeholder="All Designations"
            />
          </div>
          <button onClick={() => setSelectedDesignations(null)} className="btn-secondary px-6 h-[42px]"><RotateCcw size={14}/></button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" onChange={(e) => setSelectedIds(e.target.checked ? pagedDesignations.map(x => x.id) : [])} checked={pagedDesignations.length > 0 && pagedDesignations.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Professional Title</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-center">Associated Personnel</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 4 : 3}><Empty /></td></tr>
                ) : pagedDesignations.map((item) => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => setSelectedIds(p => p.includes(item.id) ? p.filter(x=>x!==item.id) : [...p, item.id])} className="accent-indigo-600 w-4 h-4" />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <UserCog size={14} />
                        </div>
                        <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-gray-50 dark:bg-gray-900/20 text-gray-500 dark:text-gray-400 border border-gray-100 dark:border-gray-800 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:border-indigo-100 transition-all">
                        {item._count?.employees || 0} MEMBERS
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canWrite && <button onClick={() => openEdit(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Correct Title"><Edit3 size={14}/></button>}
                        {canDeleteSingle && (
                          <button onClick={async () => {
                              if (!confirm('Are you sure you want to delete this designation?')) return
                              const tid = toast.loading('Deleting designation...')
                              try {
                                const message = await deleteDesignation(item.id)
                                toast.success(message, { id: tid })
                                load()
                              } catch (e) {
                                toast.error(apiError(e, 'Designation could not be deleted'), { id: tid })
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
            page={designationPagination.page}
            totalRecords={designationPagination.totalRecords}
            pageSize={designationPagination.pageSize}
            onPageChange={designationPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Revise Designation Protocol' : 'Log New Job Title'} size="md">
        <div className="py-6">
          <DesignationForm 
            initialData={editing ? form : blank}
            onSave={() => { setModal(false); load() }}
            onCancel={() => setModal(false)}
          />
        </div>
      </Modal>
    </div>
  )
}


