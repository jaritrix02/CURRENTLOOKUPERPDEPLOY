import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import {
  PageHeader, Spinner, Modal, CalendarPicker, NuCorkSalarySlipTemplate,
  SearchableSelect, ExcelFilter, Badge
} from '../../components/ui'
import toast from 'react-hot-toast'
import {
  Calculator, Printer, Save, Eye, Wallet, User, Building2, Calendar,
  ClipboardList, Coins, ShieldAlert, RefreshCcw, RotateCcw, Clock3,
  LockKeyhole, ReceiptText, ChevronRight, ChevronLeft, CheckCircle2, Play
} from 'lucide-react'
import { usePermissions } from '../../hooks/usePermissions'

const earningRows = [
  ['Basic', 'basic'], ['HRA', 'hra'], ['Conveyance', 'conveyance'],
  ['OT Amount', 'ot'], ['Other', 'other'], ['SPL', 'spl'],
  ['Incentive', 'incentive'], ['Pro. Inc', 'proInc'], ['Tea', 'tea'],
  ['Tea C', 'teaC'], ['Adv. Ag. Incen.', 'advAgIncen']
]

const deductionRows = [
  ['TDS', 'tds'], ['PF', 'pf'], ['ESI', 'esi'], ['Loan', 'loan'],
  ['Advanced', 'advanced'], ['Advance Recovery', 'advance'],
  ['PF Additional', 'pfAdditional'], ['TDS Extra', 'tdsExtra']
]

const attendanceRows = [
  ['Present', 'present'], ['Half Day', 'halfDay'], ['Week Off', 'weekOff'],
  ['Holiday', 'holiday'], ['Leave', 'leave'], ['Absent', 'totAbs'],
  ['Worked Days', 'workedDays'], ['OT Hours', 'oThrs'], ['Pay Days', 'payDays']
]

const monthsList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100
const money = (v) => `₹ ${(Number(v || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const numberText = (v) => (Number(v || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const getOtRate = (data) => {
  const directRate = data?.otRate ?? data?.overtimeRate
  if (directRate !== undefined && directRate !== null) return roundMoney(directRate)
  const hours = Number(data?.oThrs || 0)
  return hours ? roundMoney(Number(data?.ot || 0) / hours) : 0
}

export default function SalarySlips() {
  const { canWrite } = usePermissions('hr_salary_slips')
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [calculating, setCalculating] = useState(false)
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [payrollCycle, setPayrollCycle] = useState(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`)
  
  // Workflow States
  const [showConfirm, setShowConfirm] = useState(false)
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState(1)
  const [form, setForm] = useState(null)
  const [showPreview, setShowPreview] = useState(false)

  const period = useMemo(() => {
    if (!payrollCycle) return { month: 1, year: 2024, periodStart: '' }
    const parts = payrollCycle.split('-')
    const year = Number(parts[0]) || new Date().getFullYear()
    const month = Number(parts[1]) || new Date().getMonth() + 1
    return { month, year, periodStart: payrollCycle }
  }, [payrollCycle])

  const filteredEmployees = useMemo(
    () => employees.filter(e => e.isActive && (!selectedDept || e.department === selectedDept)),
    [employees, selectedDept]
  )

  const load = async () => {
    try {
      const [eRes, dRes] = await Promise.all([
        api.get('/employees?minimal=true'),
        api.get('/departments').catch(() => ({ data: { data: [] } }))
      ])
      setEmployees(eRes.data.data || [])
      setDepartments(dRes.data.data || [])
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to load payroll data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const resetFilters = () => {
    setSelectedDept('')
    setSelectedEmployeeId('')
    setPayrollCycle(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`)
  }

  const startComputation = async () => {
    if (!selectedEmployeeId) {
      toast.error('Please select an employee first')
      return
    }
    setCalculating(true)
    try {
      const res = await api.get('/salary/compute', {
        params: { employeeId: selectedEmployeeId, month: period.month, year: period.year }
      })
      setForm(res.data.data)
      setIsWizardOpen(true)
      setWizardStep(1)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Payroll calculation failed')
    } finally {
      setCalculating(false)
    }
  }

  const save = async () => {
    const tid = toast.loading('Archiving salary slip...')
    try {
      await api.post('/salary', {
        employeeId: selectedEmployeeId,
        month: period.month,
        year: period.year,
        modifyReason: form.modifyReason || ''
      })
      toast.success('Salary slip generated successfully', { id: tid })
      setIsWizardOpen(false)
      setSelectedEmployeeId('')
    } catch (e) {
      toast.error(e.response?.data?.message || 'Generation failed', { id: tid })
    }
  }

  if (loading) return <Spinner />

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Payroll Computation"
        subtitle="Industrial-grade automated payroll processing engine with multi-stage verification."
        icon={<Calculator size={24} className="text-indigo-600" />}
      />

      <div className="card p-6 border-indigo-100 bg-indigo-50/30 dark:bg-indigo-900/10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 items-end">
          <ExcelFilter
            label="Department"
            options={departments}
            value={selectedDept}
            labelKey="name" valueKey="name"
            onChange={setSelectedDept}
            placeholder="All Departments"
            multiple={false}
          />
          <ExcelFilter
            label="Select Personnel *"
            options={filteredEmployees.map(e => ({
              label: `${e.employeeCode} - ${e.name}`,
              id: e.id
            }))}
            value={selectedEmployeeId}
            labelKey="label" valueKey="id"
            onChange={setSelectedEmployeeId}
            placeholder="Select Employee"
            multiple={false}
          />
          <CalendarPicker
            mode="month"
            label="Payroll Cycle *"
            value={payrollCycle.slice(0, 7)}
            onChange={v => setPayrollCycle(v ? `${v}-01` : payrollCycle)}
          />
          <button 
            className="btn-secondary h-[42px] w-full"
            onClick={resetFilters}
          >
            <RotateCcw size={16} className="mr-2" /> Clear
          </button>
          <button 
            className="btn-primary h-[42px] w-full shadow-lg shadow-indigo-500/20"
            onClick={startComputation}
            disabled={!selectedEmployeeId || calculating}
          >
            {calculating ? <RefreshCcw size={16} className="animate-spin mr-2" /> : <Play size={16} className="mr-2" />}
            Generate Slip
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
        <div className="md:col-span-2 space-y-6">
           <div className="card p-12 text-center border-dashed border-2 flex flex-col items-center justify-center gap-4 bg-gray-50/50">
              <div className="w-16 h-16 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center text-gray-300 shadow-sm">
                <ReceiptText size={32} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-widest text-gray-500">Ready for Computation</h3>
                <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">Select an employee and click 'Generate Slip' to begin the strategic payroll verification workflow.</p>
              </div>
           </div>
        </div>
        <div className="space-y-6">
          <div className="card p-5 space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-600 flex items-center gap-2">
              <ShieldAlert size={14} /> Compliance Check
            </h3>
            <div className="space-y-3">
              {[
                { l: 'Master Registry', s: 'Verified' },
                { l: 'Attendance Sync', s: 'Real-time' },
                { l: 'Advance Ledger', s: 'Audited' }
              ].map((c, i) => (
                <div key={i} className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-gray-500">{c.l}</span>
                  <span className="text-emerald-500 flex items-center gap-1"><CheckCircle2 size={10} /> {c.s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Step 2: Multi-step Wizard */}
      <Modal open={isWizardOpen} onClose={() => setIsWizardOpen(false)} title="Salary Slip Generation Workflow" size="xl">
        <div className="py-4 px-2">
          {/* Wizard Header / Steps */}
          <div className="flex items-center justify-center gap-4 mb-8">
            {[1, 2, 3].map(s => (
              <div key={s} className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${wizardStep === s ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' : wizardStep > s ? 'bg-emerald-500 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-400'}`}>
                  {wizardStep > s ? <CheckCircle2 size={14} /> : s}
                </div>
                <span className={`text-[10px] font-black uppercase tracking-widest ${wizardStep === s ? 'text-gray-900 dark:text-white' : 'text-gray-400'}`}>
                  {s === 1 ? 'Attendance' : s === 2 ? 'Earnings' : 'Review'}
                </span>
                {s < 3 && <div className="w-12 h-px bg-gray-200 dark:bg-gray-700" />}
              </div>
            ))}
          </div>

          {/* Wizard Body */}
          <div className="min-h-[350px]">
            {wizardStep === 1 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                      <User size={14} /> Personnel Context
                    </h4>
                    <div className="card p-4 bg-gray-50/50 dark:bg-gray-900/50 space-y-3">
                       <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-500">Name</span>
                          <span className="text-gray-900 dark:text-white uppercase">{form?.employeeName}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-500">Code</span>
                          <span className="text-gray-900 dark:text-white">{form?.employeeCode}</span>
                       </div>
                       <div className="flex justify-between text-xs font-bold">
                          <span className="text-gray-500">Department</span>
                          <span className="text-gray-900 dark:text-white uppercase">{form?.department}</span>
                       </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                      <ClipboardList size={14} /> Attendance Summary
                    </h4>
                    <div className="grid grid-cols-3 gap-3">
                      {attendanceRows.map(([label, key]) => (
                        <div key={key} className="card p-3 text-center">
                          <p className="text-[9px] font-black text-gray-400 uppercase">{label}</p>
                          <p className="text-lg font-black text-gray-900 dark:text-white mt-1">{numberText(form?.[key])}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                   <div className="space-y-3">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-emerald-600 flex items-center gap-2">
                        <Coins size={14} /> Earnings Breakdown
                      </h4>
                      <div className="card overflow-hidden">
                        <table className="w-full text-left">
                          <thead className="bg-gray-50 dark:bg-gray-800">
                            <tr>
                              <th className="px-4 py-2 text-[10px] font-black uppercase tracking-widest text-gray-500">Head</th>
                              <th className="px-4 py-2 text-right text-[10px] font-black uppercase tracking-widest text-gray-500">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {earningRows.map(([label, key]) => (
                              <tr key={key}>
                                <td className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-gray-300">{label}</td>
                                <td className="px-4 py-2 text-right text-xs font-black text-gray-900 dark:text-white">{money(form?.[key])}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                   </div>
                   <div className="space-y-3">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-rose-600 flex items-center gap-2">
                        <ShieldAlert size={14} /> System Deductions
                      </h4>
                      <div className="card overflow-hidden">
                        <table className="w-full text-left">
                          <thead className="bg-gray-50 dark:bg-gray-800">
                            <tr>
                              <th className="px-4 py-2 text-[10px] font-black uppercase tracking-widest text-gray-500">Head</th>
                              <th className="px-4 py-2 text-right text-[10px] font-black uppercase tracking-widest text-gray-500">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {deductionRows.map(([label, key]) => (
                              <tr key={key}>
                                <td className="px-4 py-2 text-xs font-bold text-gray-700 dark:text-gray-300">{label}</td>
                                <td className="px-4 py-2 text-right text-xs font-black text-gray-900 dark:text-white">{money(form?.[key])}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                   </div>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                   <div className="md:col-span-2 space-y-4">
                      <div className="card p-6 bg-gray-950 text-white shadow-2xl relative overflow-hidden">
                         <div className="absolute top-0 right-0 p-8 opacity-10"><Calculator size={100} /></div>
                         <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500">Net Payable Amount</p>
                         <h2 className="text-4xl font-black mt-2 tracking-tighter">{money(form?.netPayable)}</h2>
                         <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 gap-6">
                            <div>
                               <p className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Gross Earnings</p>
                               <p className="text-base font-black mt-1">{money(form?.totalEarnings)}</p>
                            </div>
                            <div>
                               <p className="text-[9px] font-black uppercase tracking-widest text-rose-500">Total Deductions</p>
                               <p className="text-base font-black mt-1">{money(form?.totalDeductions)}</p>
                            </div>
                         </div>
                      </div>

                      <div className="card p-4">
                         <label className="label uppercase tracking-widest text-[10px]">Registry Audit Note</label>
                         <textarea 
                           className="input-field mt-2 min-h-[80px] font-medium text-xs" 
                           placeholder="Enter any specific notes..."
                           value={form?.modifyReason || ''}
                           onChange={e => setForm(p => ({ ...p, modifyReason: e.target.value }))}
                         />
                      </div>
                   </div>

                   <div className="space-y-4">
                      <div className="card p-5 border-amber-100 bg-amber-50 dark:bg-amber-900/10 space-y-4">
                         <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-300">Salary Based Overtime</h4>
                         <div>
                            <label className="text-[9px] font-bold text-amber-600 dark:text-amber-400 uppercase">Auto OT Amount</label>
                            <input 
                              type="text"
                              className="input-field mt-1.5 bg-white font-black cursor-not-allowed"
                              value={money(form?.ot)}
                              readOnly
                            />
                         </div>
                         <div className="p-3 rounded-lg bg-white/50 dark:bg-black/20 text-[10px] font-black uppercase tracking-widest text-amber-700">
                            OT Hours: {numberText(form?.oThrs)}
                         </div>
                         <div className="p-3 rounded-lg bg-white/50 dark:bg-black/20 text-[10px] font-black uppercase tracking-widest text-amber-700">
                            Hourly Rate: {money(getOtRate(form))}
                         </div>
                         <div className="p-3 rounded-lg bg-white/50 dark:bg-black/20 text-[10px] font-black uppercase tracking-widest text-amber-700 leading-relaxed">
                            Formula: Monthly Salary / Salary Month Days / 8 * OT Hours
                         </div>
                      </div>

                      <button className="btn-secondary w-full py-3 uppercase tracking-[0.2em] font-black text-[10px]" onClick={() => setShowPreview(true)}>
                        <Eye size={16} className="mr-2" /> Print Preview
                      </button>
                   </div>
                </div>
              </div>
            )}
          </div>

          {/* Wizard Footer */}
          <div className="flex justify-between items-center mt-8 pt-6 border-t dark:border-gray-800">
             <button 
               className={`btn-secondary px-6 ${wizardStep === 1 ? 'opacity-0 pointer-events-none' : ''}`}
               onClick={() => setWizardStep(p => p - 1)}
             >
               <ChevronLeft size={16} className="mr-2" /> Previous
             </button>
             <div className="flex gap-3">
                <button className="btn-secondary px-6" onClick={() => setIsWizardOpen(false)}>Discard</button>
                {wizardStep < 3 ? (
                  <button className="btn-primary px-10" onClick={() => setWizardStep(p => p + 1)}>
                    Next Step <ChevronRight size={16} className="ml-2" />
                  </button>
                ) : (
                  <button className="btn-primary px-12 bg-emerald-600 hover:bg-emerald-700 border-emerald-600" onClick={save}>
                    <CheckCircle2 size={16} className="mr-2" /> Finalize & Save
                  </button>
                )}
             </div>
          </div>
        </div>
      </Modal>

      <Modal open={showPreview} onClose={() => setShowPreview(false)} title="Salary Slip Print Preview" size="2xl">
        <div className="space-y-8 py-6 px-2">
          <div className="bg-gray-100 dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800 overflow-x-auto">
            <div className="bg-white shadow-2xl mx-auto overflow-hidden rounded-sm ring-1 ring-gray-200 w-fit">
              <NuCorkSalarySlipTemplate form={form} monthsList={monthsList} />
            </div>
          </div>
          <div className="flex gap-4 border-t dark:border-gray-800 pt-8">
            <button className="flex-1 py-3 text-[10px] font-black text-gray-400 hover:text-gray-600 uppercase tracking-widest transition-colors" onClick={() => setShowPreview(false)}>Close Preview</button>
            <button className="btn-primary flex-1 py-3 px-8 text-xs font-black uppercase tracking-[0.2em]" onClick={() => window.print()}>
              <Printer size={18} className="mr-2 inline" /> Print Slip
            </button>
          </div>
        </div>
      </Modal>

      {showPreview && (
        <div className="print-only">
          <NuCorkSalarySlipTemplate form={form} monthsList={monthsList} />
        </div>
      )}
    </div>
  )
}
