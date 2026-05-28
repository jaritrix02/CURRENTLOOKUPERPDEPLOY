import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import api from '../../services/api'
import { PageHeader, Spinner, Modal, Empty, CalendarPicker, NuCorkSalarySlipTemplate, ExcelFilter, ExportButton, RecordPagination, useRecordPagination } from '../../components/ui'
import toast from 'react-hot-toast'
import { Download, Trash2, Printer, RotateCcw, Landmark, User, Receipt, Plus } from 'lucide-react'
import { exportToCSV } from '../../utils/exportUtils'
import { usePermissions } from '../../hooks/usePermissions'

export default function SalaryRecords() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_salary_slips')
  const [slips, setSlips] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  
  const [selectedSlip, setSelectedSlip] = useState(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])

  const [filters, setFilters] = useState({
    employeeId: '',
    department: '',
    month: '',
    year: new Date().getFullYear(),
    slipIds: null
  })

  const monthsList = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const load = async () => {
    try {
        const [salRes, depRes] = await Promise.all([
            api.get('/salary'),
            api.get('/departments').catch(() => ({ data: { data: [] } }))
        ])
        setSlips(salRes.data.data || [])
        setDepartments(depRes.data.data || [])
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to load salary records') } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  // 1. Filter by Cycle first (always the primary constraint for Archive)
  const cycleFilteredSlips = useMemo(() => {
    return slips.filter(s => {
      const matchMonth = !filters.month || s.month === Number(filters.month)
      const matchYear = !filters.year || s.year === Number(filters.year)
      return matchMonth && matchYear
    })
  }, [slips, filters.month, filters.year])

  // 2. Derive available departments from cycle-filtered slips
  const filteredDepartments = useMemo(() => {
    const visibleDepts = new Set(cycleFilteredSlips.map(s => s.employee?.department).filter(Boolean))
    return departments.filter(d => visibleDepts.has(d.name))
  }, [departments, cycleFilteredSlips])

  // 3. Filter by Department
  const deptFilteredSlips = useMemo(() => {
    return cycleFilteredSlips.filter(s => {
      return !filters.department || s.employee?.department === filters.department
    })
  }, [cycleFilteredSlips, filters.department])

  // 4. Derive available personnel from cycle+dept filtered slips
  const filteredPersonnelOptions = useMemo(() => {
    const personnel = []
    const seen = new Set()
    deptFilteredSlips.forEach(s => {
      if (s.employeeId && !seen.has(s.employeeId)) {
        seen.add(s.employeeId)
        personnel.push({
          label: `${s.employee?.employeeCode || ''} - ${s.employee?.name || 'Unknown'}`,
          value: s.employeeId,
          subLabel: s.employee?.department
        })
      }
    })
    return personnel
  }, [deptFilteredSlips])

  // 5. Final Result set
  const finalFilteredSlips = useMemo(() => {
    return deptFilteredSlips.filter(s => {
      const matchEmployee = !filters.employeeId || s.employeeId === filters.employeeId
      const matchSlipSearch = filters.slipIds === null || filters.slipIds.includes(s.id)
      return matchEmployee && matchSlipSearch
    })
  }, [deptFilteredSlips, filters.employeeId, filters.slipIds])

  const salaryPagination = useRecordPagination(finalFilteredSlips, {
    resetKey: JSON.stringify({ filters })
  })
  const pagedSlips = salaryPagination.pageRecords

  const handleExport = () => {
    if (finalFilteredSlips.length === 0) return toast.error('No data to export');
    
    const headers = [
      { label: 'CYCLE', key: 'cycle' },
      { label: 'NAME', key: 'employee.name' },
      { label: 'CODE', key: 'employee.employeeCode' },
      { label: 'DEPARTMENT', key: 'employee.department' },
      { label: 'EARNINGS', key: 'totalEarnings' },
      { label: 'DEDUCTIONS', key: 'totalDeductions' },
      { label: 'NET PAYABLE', key: 'netPayable' }
    ]
    
    const formatted = finalFilteredSlips.map(s => ({
      ...s,
      cycle: `${monthsList[s.month-1]} ${s.year}`
    }))

    exportToCSV(formatted, `Salary_Registry_${new Date().toISOString().slice(0,10)}`, headers)
    toast.success('Payroll registry exported')
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return toast.error('Please select records to delete');
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} salary records?`)) return;
    const tid = toast.loading('Deleting selected records...')
    try {
      await Promise.all(selectedIds.map(id => api.delete(`/salary/${id}`)));
      toast.success('Selected records deleted successfully', { id: tid });
      setSelectedIds([]);
      load();
    } catch (e) { toast.error('Some records could not be deleted', { id: tid }); }
  }

  const handleSingleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this salary record?')) return
    const tid = toast.loading('Deleting salary record...')
    try {
      await api.delete(`/salary/${id}`)
      toast.success('Salary record deleted', { id: tid })
      setSelectedIds(p => p.filter(item => item !== id))
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Salary record could not be deleted', { id: tid })
    }
  }

  const toggleSelectAll = (e) => setSelectedIds(e.target.checked ? pagedSlips.map(s => s.id) : [])
  const toggleSelect = (id) => setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);

  const resetFilters = () => {
    setFilters({ employeeId: '', department: '', month: '', year: new Date().getFullYear(), slipIds: null })
    setSelectedIds([])
  }

  const cycleValue = filters.month && filters.year
    ? `${filters.year}-${String(filters.month).padStart(2, '0')}`
    : ''

  const salarySlipSearchOptions = useMemo(() => deptFilteredSlips.map(slip => ({
    label: `${slip.employee?.employeeCode || '-'} - ${slip.employee?.name || 'Unknown'} - ${monthsList[slip.month - 1] || 'Cycle'} ${slip.year}`,
    value: slip.id,
    subLabel: slip.employee?.department || ''
  })), [deptFilteredSlips, monthsList])

  return (
    <>
    <div className="record-page-shell no-print">
      <PageHeader 
        title="Payroll Archive" 
        subtitle="Historical repository of verified salary disbursements, tax computations, and statutory compliance logs."
        icon={<Landmark size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}>
              <Trash2 size={14} /> Delete Selected ({selectedIds.length})
            </button>
          )}
          <ExportButton onClick={handleExport} />
          {canWrite && (
            <Link to="/hr/salary-slips" className="btn-primary">
              <Plus size={14} /> Generate Slip
            </Link>
          )}
        </div>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <CalendarPicker
            mode="month"
            label="Payroll Month"
            value={cycleValue}
            onChange={value => {
              if (!value) return setFilters(p => ({ ...p, month: '', year: '', employeeId: '', department: '', slipIds: null }))
              const [year, month] = value.split('-')
              setFilters(p => ({ ...p, year: Number(year), month: Number(month), employeeId: '', department: '', slipIds: null }))
            }}
            placeholder="All Months"
          />
          <ExcelFilter
            label="Department"
            options={filteredDepartments}
            value={filters.department}
            labelKey="name"
            valueKey="name"
            onChange={value => setFilters(p => ({ ...p, department: value, employeeId: '', slipIds: null }))}
            placeholder="All Departments"
            multiple={false}
          />
          <ExcelFilter
            label="Employee"
            options={filteredPersonnelOptions}
            value={filters.employeeId}
            onChange={value => setFilters(p => ({ ...p, employeeId: value, slipIds: null }))}
            placeholder="All Employees"
            multiple={false}
          />
          <ExcelFilter
            label="Salary Slip Search"
            options={salarySlipSearchOptions}
            value={filters.slipIds}
            onChange={value => setFilters(p => ({ ...p, slipIds: value }))}
            placeholder="All Salary Slips"
          />
          <button className="btn-secondary h-[42px] w-full" onClick={resetFilters}><RotateCcw size={14} /> Reset Filters</button>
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
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4" onChange={toggleSelectAll} checked={pagedSlips.length > 0 && pagedSlips.every(slip => selectedIds.includes(slip.id))} />
                    </th>
                  )}
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Disbursement Cycle</th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Beneficiary Personnel</th>
                  <th className="px-6 py-3 text-center text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Net Disbursement</th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {finalFilteredSlips.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 5 : 4}><Empty /></td></tr>
                ) : pagedSlips.map(slip => (
                      <tr key={slip.id} data-record-id={slip.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4" checked={selectedIds.includes(slip.id)} onChange={() => toggleSelect(slip.id)} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Receipt size={14} className="text-gray-400" />
                        <span className="text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded border border-gray-200 dark:border-gray-600">
                          {(monthsList[slip.month-1] || 'CYCLE')} {slip.year}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{slip.employee?.name || 'Unknown Personnel'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{slip.employee?.employeeCode || '-'} • {slip.employee?.department || 'Unassigned Unit'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800">
                        ₹{(Number(slip.netPayable) || 0).toLocaleString()}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => { setSelectedSlip(slip); setPreviewOpen(true); }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-indigo-600" title="Preview & Download"><Download size={14}/></button>
                        {canDeleteSingle && <button onClick={() => handleSingleDelete(slip.id)} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 uppercase tracking-widest" title="Delete Record"><Trash2 size={14}/></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={salaryPagination.page}
            totalRecords={salaryPagination.totalRecords}
            pageSize={salaryPagination.pageSize}
            onPageChange={salaryPagination.setPage}
          />
        </div>
      )}

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Salary Slip Print Preview" size="2xl">
         {selectedSlip && (
            <div className="flex h-full min-h-0 flex-col gap-4">
                <div className="salary-slip-preview-pane custom-scrollbar flex-1 overflow-auto rounded-2xl border border-slate-200/80 bg-slate-100 p-4 dark:border-white/10 dark:bg-[#0d121b]">
                    <div className="salary-slip-preview-sheet mx-auto overflow-hidden rounded-sm bg-white shadow-2xl ring-1 ring-slate-200">
                        <NuCorkSalarySlipTemplate form={selectedSlip} monthsList={monthsList} />
                    </div>
                </div>
                <div className="no-print flex shrink-0 gap-4 border-t border-slate-200/80 pt-4 dark:border-white/10">
                    <button className="flex-1 py-3 text-[10px] font-black text-gray-400 hover:text-gray-600 uppercase tracking-widest transition-colors" onClick={() => setPreviewOpen(false)}>Close Preview</button>
                    <button className="btn-primary flex-1 py-3" onClick={() => window.print()}><Printer size={16} /> Print</button>
                </div>
            </div>
         )}
      </Modal>
    </div>
    {previewOpen && selectedSlip && (
      <div className="print-only">
        <NuCorkSalarySlipTemplate form={selectedSlip} monthsList={monthsList} />
      </div>
    )}
    </>
  )
}
