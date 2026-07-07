import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Calculator, Plus, Search, RotateCcw, 
  Layers, Package, Ruler, Droplets, ShoppingCart,
  Trash2, Edit3, ChevronRight, Download, 
  Zap, X, Info, DollarSign, Activity, 
  Box, Maximize, Printer, ClipboardList, Target
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, SearchableSelect, ExcelFilter, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui'
import { socket } from '../../services/socket'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV } from '../../utils/exportUtils'
import {
  blankCostingJob,
  blankLine,
  calculateCostingSummary,
  DEPARTMENT_CONFIG,
  FORMULA_FIELD_CONFIG,
  FORMULA_OPTIONS,
  getDepartmentConfig,
  getPresetDensity,
  normalizeLineForFormula,
  toEditorState,
} from './costingUtils'

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const formatCurrency = (value) => currency.format(Number(value || 0))

const openCostingPrint = (job) => {
  const items = Array.isArray(job.items) ? job.items : []
  const win = window.open('', '_blank', 'width=980,height=720')
  if (!win) return toast.error('Print popup blocked hai. Browser popup allow karein.')
  win.document.write(`
    <html>
      <head>
        <title>Costing Sheet - ${job.drawingNo || ''}</title>
        <style>
          body{font-family:Arial,sans-serif;margin:24px;color:#111}
          h1{font-size:22px;margin:0;text-transform:uppercase}
          h2{font-size:14px;margin:18px 0 8px;text-transform:uppercase}
          .muted{color:#666;font-size:11px;text-transform:uppercase}
          .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:16px}
          .box{border:1px solid #111;padding:10px;min-height:46px}
          table{width:100%;border-collapse:collapse;margin-top:12px}
          th,td{border:1px solid #111;padding:8px;text-align:left;font-size:12px}
          th{background:#f1f5f9;text-transform:uppercase}
          .right{text-align:right}
          @media print{button{display:none} body{margin:12mm}}
        </style>
      </head>
      <body>
        <h1>Costing Sheet</h1>
        <div class="muted">${job.drawingNo || '-'} | ${job.departmentType || '-'} | ${job.projectName || 'Standalone'}</div>
        <div class="grid">
          <div class="box"><b>Material</b><br/>${job.materialName || '-'}</div>
          <div class="box"><b>Weight</b><br/>${Number(job.totalWeight || 0).toFixed(3)} KG</div>
          <div class="box"><b>Sheets</b><br/>${Number(job.totalSheets || 0).toFixed(2)}</div>
          <div class="box"><b>Set Cost</b><br/>${formatCurrency(job.totalSetCost)}</div>
        </div>
        <h2>Cost Parameters</h2>
        <table>
          <tbody>
            <tr><th>Sheet Size</th><td>${job.sheetLength} x ${job.sheetWidth} x ${job.sheetThickness}</td><th>Sheet Cost</th><td class="right">${formatCurrency(job.sheetCostPerSheet)}</td></tr>
            <tr><th>Utilization</th><td>${job.utilizationPct}%</td><th>Wastage</th><td>${Number(job.wastagePct || 0) * 100}%</td></tr>
            <tr><th>Profit</th><td>${Number(job.profitPct || 0) * 100}%</td><th>Packaging</th><td class="right">${formatCurrency(job.packagingCost)}</td></tr>
          </tbody>
        </table>
        <h2>Line Items</h2>
        <table>
          <thead><tr><th>Formula</th><th class="right">Dim 1</th><th class="right">Dim 2</th><th class="right">Dim 3</th><th class="right">Volume</th><th class="right">Weight</th></tr></thead>
          <tbody>${items.map(item => `<tr><td>${item.formulaLabel || item.formulaType || '-'}</td><td class="right">${item.dim1 || 0}</td><td class="right">${item.dim2 || 0}</td><td class="right">${item.dim3 || 0}</td><td class="right">${Number(item.volume || 0).toFixed(0)}</td><td class="right">${Number(item.weight || 0).toFixed(3)}</td></tr>`).join('')}</tbody>
        </table>
        <h2>Notes</h2>
        <div class="box">${job.notes || '-'}</div>
        <script>window.onload=()=>window.print()</script>
      </body>
    </html>
  `)
  win.document.close()
}

const buildBlankForm = (departmentType) => {
  const base = blankCostingJob()
  const activeType = departmentType ? String(departmentType).toUpperCase() : 'RUBBER'
  const config = getDepartmentConfig(activeType)
  return {
    ...base,
    departmentType: activeType,
    materialName: config.defaultMaterial,
    density: getPresetDensity(config.defaultMaterial) ?? base.density,
    items: [{ ...blankLine(), formulaType: config.formulas[0] || 'A_OD_ID' }],
  }
}

export default function CostingJobs({ departmentType = null, title, subtitle }) {
  const normalizedDepartment = departmentType ? String(departmentType).toUpperCase() : null
  const { canWrite, canExecute } = usePermissions('sales_costing')
  const [jobs, setJobs] = useState([])
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [salesOrders, setSalesOrders] = useState([])
  const [finishedItems, setFinishedItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [referenceLoading, setReferenceLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [materialFilter, setMaterialFilter] = useState('ALL')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(() => buildBlankForm(normalizedDepartment))

  const activeDepartment = normalizedDepartment || form.departmentType || 'RUBBER'
  const departmentConfig = useMemo(() => getDepartmentConfig(activeDepartment), [activeDepartment])
  const allowedFormulaOptions = useMemo(
    () => FORMULA_OPTIONS.filter((option) => departmentConfig.formulas.includes(option.value)),
    [departmentConfig],
  )

  const pageTitle = title || (normalizedDepartment ? `${departmentConfig.label} Costing` : 'Costing Register')
  const pageSubtitle = subtitle || (normalizedDepartment ? `${departmentConfig.label} item costing, sheet utilization, and quotation-ready print.` : 'Weight calculation, material costing, sheet utilization, margin, and quote sheet print.')

  const loadJobs = async () => {
    setLoading(true)
    try {
      const res = await api.get('/costing', { params: normalizedDepartment ? { departmentType: normalizedDepartment } : {} })
      setJobs(res.data.data || [])
    } catch (error) { toast.error('Costing Data Sync Failure') }
    finally { setLoading(false) }
  }

  const loadReferences = async () => {
    if (purchaseOrders.length > 0 && salesOrders.length > 0 && finishedItems.length > 0) return
    setReferenceLoading(true)
    try {
      const [poRes, soRes, itemRes] = await Promise.all([
        api.get('/purchase-orders', { params: { status: 'APPROVED' } }),
        api.get('/sales-orders'),
        api.get('/items', { params: { type: 'FINISHED' } })
      ])
      setPurchaseOrders(poRes.data.data || [])
      setSalesOrders(soRes.data.data || [])
      setFinishedItems(itemRes.data.data || [])
    } catch (error) { toast.error('Costing reference load failed') }
    finally { setReferenceLoading(false) }
  }

  useEffect(() => {
    loadJobs()
    socket.on('costing:updated', loadJobs)
    return () => socket.off('costing:updated', loadJobs)
  }, [normalizedDepartment])

  const materials = useMemo(() => {
    const source = normalizedDepartment ? departmentConfig.materials : Object.keys(DEPARTMENT_CONFIG).flatMap((key) => DEPARTMENT_CONFIG[key].materials)
    const set = new Set(source); jobs.forEach((job) => { if (job.materialName) set.add(job.materialName) });
    return Array.from(set)
  }, [normalizedDepartment, departmentConfig, jobs])

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const s = search.toLowerCase()
      const matchesSearch = !s || job.drawingNo?.toLowerCase().includes(s) || job.projectName?.toLowerCase().includes(s) || job.materialName?.toLowerCase().includes(s) || job.purchaseOrderNo?.toLowerCase().includes(s) || job.salesOrderNo?.toLowerCase().includes(s) || job.sourceItemCode?.toLowerCase().includes(s)
      const matchesMaterial = materialFilter === 'ALL' || job.materialName === materialFilter
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(job.id)
      return matchesSearch && matchesMaterial && matchesExcel
    })
  }, [jobs, search, materialFilter, recordFilterIds])
  const jobPagination = useRecordPagination(filteredJobs, {
    resetKey: JSON.stringify({ search, materialFilter, recordFilterIds })
  })

  const preview = useMemo(() => calculateCostingSummary(form), [form])
  const selectedPurchaseOrder = useMemo(() => purchaseOrders.find((po) => po.id === form.purchaseOrderId) || null, [purchaseOrders, form.purchaseOrderId])
  const selectedSalesOrder = useMemo(() => salesOrders.find((so) => so.id === form.salesOrderId) || null, [salesOrders, form.salesOrderId])
  const availablePoItems = selectedPurchaseOrder?.items || []
  const salesLinkedItem = useMemo(() => {
    if (!selectedSalesOrder) return null
    return finishedItems.find((item) =>
      item.id === selectedSalesOrder.productItemId ||
      String(item.itemCode || '').toUpperCase() === String(selectedSalesOrder.productItemCode || '').toUpperCase() ||
      String(item.itemName || '').toUpperCase() === String(selectedSalesOrder.productName || '').toUpperCase()
    ) || null
  }, [finishedItems, selectedSalesOrder])

  const handleExport = () => {
    const headers = [
      { label: 'DRAWING NO', key: 'drawingNo' },
      { label: 'PROJECT', key: 'projectName' },
      { label: 'PO NO', key: 'purchaseOrderNo' },
      { label: 'MATERIAL', key: 'materialName' },
      { label: 'TOTAL WEIGHT', key: 'totalWeight' },
      { label: 'SET COST', key: 'totalSetCost' }
    ]
    exportToCSV(filteredJobs, 'Strategic_Costing_Archive', headers)
    toast.success('Costing register exported')
  }

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const updateDepartment = (nextDepartment) => {
    const config = getDepartmentConfig(nextDepartment)
    const materialName = config.defaultMaterial
    const density = getPresetDensity(materialName)
    setForm((prev) => ({
      ...prev,
      departmentType: nextDepartment,
      materialName,
      density: density ?? prev.density,
      items: prev.items.map((item, index) => ({
        ...item,
        formulaType: config.formulas.includes(item.formulaType) ? item.formulaType : (index === 0 ? config.formulas[0] : item.formulaType),
      })),
    }))
  }

  const updateMaterial = (materialName) => {
    const density = getPresetDensity(materialName)
    setForm((prev) => ({ ...prev, materialName, density: density ?? prev.density }))
  }

  const updateLine = (index, key, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item
        return key === 'formulaType'
          ? normalizeLineForFormula(item, value)
          : { ...item, [key]: value }
      })
    }))
  }

  const addLine = () => setForm((prev) => ({ ...prev, items: [...prev.items, { ...blankLine(), formulaType: departmentConfig.formulas[0] || 'A_OD_ID' }] }))
  const removeLine = (index) => setForm((prev) => ({ ...prev, items: prev.items.length > 1 ? prev.items.filter((_, i) => i !== index) : [{ ...blankLine(), formulaType: departmentConfig.formulas[0] || 'A_OD_ID' }] }))

  const openCreate = async () => { setEditingId(null); setForm(buildBlankForm(normalizedDepartment)); await loadReferences(); setModal(true); }
  const openEdit = async (job) => { setEditingId(job.id); setForm(toEditorState(job)); await loadReferences(); setModal(true); }

  const applySourceItem = (item) => {
    setForm((prev) => ({
      ...prev,
      sourceItemId: item?.id || '',
      sourceItemCode: item?.itemCode || '',
      sourceItemName: item?.itemName || '',
      projectName: prev.projectName || item?.itemName || ''
    }))
  }

  const handleSalesOrderChange = (salesOrderId) => {
    const order = salesOrders.find((entry) => entry.id === salesOrderId)
    const item = finishedItems.find((entry) =>
      entry.id === order?.productItemId ||
      String(entry.itemCode || '').toUpperCase() === String(order?.productItemCode || '').toUpperCase() ||
      String(entry.itemName || '').toUpperCase() === String(order?.productName || '').toUpperCase()
    )
    setForm((prev) => ({
      ...prev,
      salesOrderId: order?.id || '',
      salesOrderNo: order?.orderNo || '',
      projectName: order?.productName || prev.projectName,
      sourceItemId: item?.id || order?.productItemId || '',
      sourceItemCode: item?.itemCode || order?.productItemCode || '',
      sourceItemName: item?.itemName || order?.productName || ''
    }))
  }

  const handlePOChange = (poId) => {
    const po = purchaseOrders.find((entry) => entry.id === poId)
    setForm((prev) => ({ ...prev, purchaseOrderId: po?.id || '', purchaseOrderNo: po?.poNo || '', sourceItemId: '', sourceItemCode: '', sourceItemName: '' }))
  }

  const handleSourceItemChange = (poItemId) => {
    const poItem = availablePoItems.find((entry) => entry.itemId === poItemId || entry.id === poItemId)
    const item = poItem?.item
    setForm((prev) => ({ ...prev, sourceItemId: item?.id || poItem?.itemId || '', sourceItemCode: item?.itemCode || '', sourceItemName: item?.itemName || '', projectName: prev.projectName || item?.itemName || '' }))
  }

  const handleFinishedItemChange = (itemId) => {
    const item = finishedItems.find((entry) => entry.id === itemId)
    applySourceItem(item)
  }

  const saveJob = async () => {
    const tid = toast.loading('Saving costing job...');
    try {
      const payload = { 
        ...form, 
        departmentType: activeDepartment,
        density: Number(form.density),
        sheetLength: Number(form.sheetLength),
        sheetWidth: Number(form.sheetWidth),
        sheetThickness: Number(form.sheetThickness),
        sheetCostPerSheet: Number(form.sheetCostPerSheet),
        packagingCost: Number(form.packagingCost),
        wastagePct: Number(form.wastagePct),
        profitPct: Number(form.profitPct),
        designPct: Number(form.designPct),
        holesPct: Number(form.holesPct),
        rejectionPct: Number(form.rejectionPct),
        items: form.items.map(item => normalizeLineForFormula(item)),
      }
      if (editingId) await api.put(`/costing/${editingId}`, payload)
      else await api.post('/costing', payload)
      toast.success('Costing job saved', { id: tid }); setModal(false); loadJobs()
    } catch (e) { toast.error(e.response?.data?.message || 'Transaction error', { id: tid }) }
  }

  const renderLineInput = (line, idx, field) => (
    <div key={field.key}>
      <label className="label flex items-center justify-between">
        <span>{field.label}</span>
        <span className="text-[9px] text-slate-400">{field.suffix}</span>
      </label>
      <input
        type="number"
        step={field.key === 'qty' ? '1' : '0.001'}
        className="input-field h-10 font-black"
        value={line[field.key] ?? ''}
        onChange={event => updateLine(idx, field.key, event.target.value)}
        placeholder={field.placeholder}
      />
    </div>
  )

  return (
    <div className="animate-fade-in space-y-10 pb-20 h-full overflow-y-auto custom-scrollbar">
      <PageHeader 
        title={pageTitle} 
        subtitle={pageSubtitle}
        icon={<Calculator size={28} className="text-blue-600" />}
        actions={<>
          <div className="w-56">
             <ExcelFilter
               placeholder="All Compositions"
               options={materials.map(m => ({ label: m, value: m }))}
               value={materialFilter === 'ALL' ? '' : materialFilter}
               onChange={v => setMaterialFilter(v || 'ALL')}
               multiple={false}
             />
          </div>
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={openCreate}><Plus size={16} /> New Costing</button>}
        </>} 
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {[
          { l: 'Costing Jobs', v: filteredJobs.length, i: <ClipboardList size={20}/>, c: 'blue' },
          { l: 'Total Cost Value', v: formatCurrency(filteredJobs.reduce((s,j) => s + Number(j.totalSetCost || 0), 0)), i: <DollarSign size={20}/>, c: 'amber' },
          { l: 'Total Weight', v: `${filteredJobs.reduce((s,j) => s + Number(j.totalWeight || 0), 0).toFixed(2)} KG`, i: <Package size={20}/>, c: 'emerald' },
          { l: 'Avg Utilization', v: `${(filteredJobs.length ? filteredJobs.reduce((s,j) => s + Number(j.utilizationPct || 0), 0) / filteredJobs.length : 0).toFixed(1)}%`, i: <Activity size={20}/>, c: 'cyan' }
        ].map((stat, i) => (
          <motion.div key={i} initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay: i * 0.1 }}
            className="card p-8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl relative overflow-hidden group"
          >
            <div className={`absolute -right-4 -bottom-4 w-32 h-32 bg-${stat.c}-500/10 rounded-full blur-3xl`} />
            <div className="flex justify-between items-start relative z-10">
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">{stat.l}</p>
              <div className={`p-3 rounded-2xl bg-${stat.c}-600/10 text-${stat.c}-600 shadow-sm`}>{stat.i}</div>
            </div>
            <p className="mt-6 text-3xl font-black text-slate-900 dark:text-white relative z-10 tracking-tighter">{stat.v}</p>
          </motion.div>
        ))}
      </div>

      <div className="card p-6 flex flex-col md:flex-row gap-6 items-end bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl">
        <div className="flex-1">
          <RecordSearchFilter
            label="Costing Job Search"
            records={jobs}
            getLabel={job => `${job.drawingNo || job.projectName || 'Costing'} - ${job.poNo || ''} - ${job.materialName || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Jobs"
          />
        </div>
        <button onClick={() => { setSearch(''); setMaterialFilter('ALL'); setRecordFilterIds(null); }} className="btn-secondary py-3.5 px-8 transition-all hover:bg-slate-100"><RotateCcw size={16}/></button>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  {['Drawing','Item / Sales Order','Material','Weight Metrics','Costing','Actions'].map(h => (
                    <th key={h} className="table-th text-white uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filteredJobs.length === 0 ? (
                    <tr><td colSpan={6}><Empty /></td></tr>
                  ) : jobPagination.pageRecords.map((job, idx) => (
                    <motion.tr 
                      key={job.id} 
                      data-record-id={job.id}
                      initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-blue-50/40 dark:hover:bg-blue-600/5 transition-all duration-300"
                    >
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                           <span className="text-[12px] font-black text-blue-600 tracking-widest leading-none">{job.drawingNo}</span>
                           <span className="text-[9px] font-black text-slate-400 uppercase mt-2 tracking-[0.2em]">{job.departmentType}</span>
                        </div>
                      </td>
                      <td className="py-6">
                        <div className="flex flex-col">
                           <span className="text-[11px] font-black text-slate-900 dark:text-white uppercase leading-none">{job.projectName || 'STANDALONE COSTING'}</span>
                           <span className="text-[9px] font-bold text-slate-400 mt-2 tracking-tighter">SO: {job.salesOrderNo || 'DIRECT ITEM'} | ITEM: {job.sourceItemCode || '-'}</span>
                        </div>
                      </td>
                      <td className="py-6">
                        <div className="flex flex-col">
                           <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase leading-none">{job.materialName}</span>
                           <span className="text-[9px] font-bold text-slate-400 mt-2 tracking-widest">DENSITY: {job.density}</span>
                        </div>
                      </td>
                      <td className="py-6">
                         <div className="flex flex-col">
                            <span className="text-[11px] font-black text-emerald-600 leading-none">{job.totalWeight} KG</span>
                            <span className="text-[9px] font-bold text-slate-400 mt-2 uppercase tracking-widest">{job.totalLineItems} SEGMENTS</span>
                         </div>
                      </td>
                      <td className="py-6">
                         <div className="flex flex-col">
                            <span className="text-[12px] font-black text-slate-900 dark:text-white tracking-tighter leading-none">{formatCurrency(job.totalSetCost)}</span>
                            <span className="text-[9px] font-black text-cyan-600 mt-2 uppercase tracking-widest">{job.utilizationPct}% UTIL</span>
                         </div>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex justify-end gap-3">
                          {canWrite && <button onClick={() => openEdit(job)} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Edit3 size={14}/></button>}
                          <button onClick={() => openCostingPrint(job)} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm" title="Print Costing Sheet"><Printer size={14}/></button>
                          {canExecute && <button onClick={() => { if(confirm('Authorize permanent archival?')) api.delete(`/costing/${job.id}`).then(loadJobs) }} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-rose-600 hover:text-white transition-all shadow-sm"><Trash2 size={14}/></button>}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={jobPagination.page}
            totalRecords={jobPagination.totalRecords}
            pageSize={jobPagination.pageSize}
            onPageChange={jobPagination.setPage}
            label="costing jobs"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editingId ? 'Edit Costing' : 'New Costing'} size="xl">
        <div className="flex max-h-[82vh] flex-col">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
               <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.2em] mb-4 flex items-center gap-3"><Target size={16}/> Costing Identity</p>
               <FormRow cols={2}>
                 <div><label className="label">Drawing No *</label><input className="input-field font-black uppercase tracking-widest" value={form.drawingNo} onChange={e => updateField('drawingNo', e.target.value.toUpperCase())} /></div>
                 <div><label className="label">Project / Customer Part</label><input className="input-field font-black uppercase" value={form.projectName} onChange={e => updateField('projectName', e.target.value.toUpperCase())} /></div>
               </FormRow>
               <FormRow cols={3}>
                  <SearchableSelect label="Department" options={Object.keys(DEPARTMENT_CONFIG).map(k => ({ label: DEPARTMENT_CONFIG[k].label.toUpperCase(), value: k }))} value={form.departmentType} onChange={v => updateDepartment(v)} />
                  <SearchableSelect label="Material *" options={materials.filter(m => departmentConfig.materials.includes(m) || m === form.materialName).map(m => ({ label: m.toUpperCase(), value: m }))} value={form.materialName} onChange={v => updateMaterial(v)} />
                  <div><label className="label">Density *</label><input type="number" step="0.01" className="input-field font-black" value={form.density} onChange={e => updateField('density', e.target.value)} /></div>
               </FormRow>
            </div>

            <div className="p-5 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/10">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-5 flex items-center gap-3"><ShoppingCart size={16}/> Sales Order / Item Weight Link</p>
               <FormRow cols={2}>
                 <SearchableSelect
                   label="Sales Order"
                   placeholder={referenceLoading ? 'Loading...' : 'Search sales order...'}
                   options={salesOrders.map(order => ({
                     label: `${order.orderNo} - ${order.productName}`,
                     value: order.id,
                     subLabel: `${order.customerName || ''} | Qty ${Number(order.quantity || 0).toLocaleString('en-IN')} | Wt ${Number(order.totalWeightKg || 0).toFixed(3)} KG`
                   }))}
                   value={form.salesOrderId}
                   onChange={handleSalesOrderChange}
                 />
                 <SearchableSelect
                   label="Finished Item To Save Weight"
                   placeholder="Select item..."
                   options={finishedItems.map(item => ({
                     label: `${item.itemCode || ''} - ${item.itemName || ''}`.trim(),
                     value: item.id,
                     subLabel: `Saved Wt ${Number(item.costingWeightKg || 0).toFixed(3)} KG | ${item.itemType?.replace(/_/g, ' ')}`
                   }))}
                   value={form.sourceItemId || salesLinkedItem?.id || ''}
                   onChange={handleFinishedItemChange}
                 />
               </FormRow>
               <FormRow cols={2}>
                 <SearchableSelect label="Approved Purchase Order (Optional)" placeholder={referenceLoading ? 'Loading...' : 'Search PO...'} options={purchaseOrders.map(p => ({ label: p.poNo, value: p.id, subLabel: p.vendor?.companyName }))} value={form.purchaseOrderId} onChange={handlePOChange} />
                 <SearchableSelect label="PO Item (Optional)" options={availablePoItems.map(pi => ({ label: pi.item?.itemCode, value: pi.itemId, subLabel: pi.item?.itemName }))} value={form.sourceItemId} onChange={handleSourceItemChange} />
               </FormRow>
               <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-[11px] font-black uppercase text-slate-500 dark:text-slate-300 md:grid-cols-3">
                 <div>Selected Item: <span className="text-cyan-500">{form.sourceItemCode || '-'}</span></div>
                 <div>Saved Item Wt: <span className="text-emerald-500">{Number((finishedItems.find(i => i.id === form.sourceItemId) || {}).costingWeightKg || 0).toFixed(3)} KG</span></div>
                 <div>New Preview Wt: <span className="text-blue-500">{preview.totals.totalWeight.toFixed(3)} KG</span></div>
               </div>
            </div>

            <div className="space-y-4">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-3"><Maximize size={16}/> Sheet Setup</p>
               <FormRow cols={4}>
                 <div><label className="label">Sheet Length (mm)</label><input type="number" className="input-field font-black" value={form.sheetLength} onChange={e => updateField('sheetLength', e.target.value)} /></div>
                 <div><label className="label">Sheet Width (mm)</label><input type="number" className="input-field font-black" value={form.sheetWidth} onChange={e => updateField('sheetWidth', e.target.value)} /></div>
                 <div><label className="label">Sheet Thick (mm)</label><input type="number" step="0.01" className="input-field font-black" value={form.sheetThickness} onChange={e => updateField('sheetThickness', e.target.value)} /></div>
                 <div><label className="label">Cost / Sheet</label><input type="number" step="0.01" className="input-field font-black" value={form.sheetCostPerSheet} onChange={e => updateField('sheetCostPerSheet', e.target.value)} /></div>
               </FormRow>
            </div>

            <div className="space-y-4">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-3"><Calculator size={16}/> Extra Cost Modifiers (%)</p>
               <FormRow cols={4}>
                  <div><label className="label">Wastage %</label><input type="number" step="0.01" className="input-field" value={form.wastagePct} onChange={e => updateField('wastagePct', e.target.value)} /></div>
                  <div><label className="label">Rejection %</label><input type="number" step="0.01" className="input-field" value={form.rejectionPct} onChange={e => updateField('rejectionPct', e.target.value)} /></div>
                  <div><label className="label">Profit %</label><input type="number" step="0.01" className="input-field" value={form.profitPct} onChange={e => updateField('profitPct', e.target.value)} /></div>
                  <div><label className="label">Design %</label><input type="number" step="0.01" className="input-field" value={form.designPct} onChange={e => updateField('designPct', e.target.value)} /></div>
               </FormRow>
               <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                 0.05 ka matlab 5% hai. Blank/default 0 rahega, isliye 50 sheets x Rs. 700 = Rs. 35,000.
               </p>
            </div>

            <div className="space-y-4">
               <div className="flex justify-between items-center">
                  <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] flex items-center gap-3"><Layers size={16}/> Costing Lines</p>
                  <button onClick={addLine} className="text-[10px] font-black text-blue-600 uppercase tracking-widest flex items-center gap-2 px-6 py-2 bg-blue-600/5 rounded-xl hover:bg-blue-600 hover:text-white transition-all"><Plus size={14}/> Add Line</button>
               </div>

               <div className="space-y-3">
                  {form.items.map((line, idx) => {
                    const metrics = calculateCostingSummary({ ...form, items: [line] }).items[0] || { volume: 0, weight: 0, area: 0 }
                    const config = FORMULA_FIELD_CONFIG[String(line.formulaType || 'C_OIL_GAUGE').toUpperCase()] || FORMULA_FIELD_CONFIG.C_OIL_GAUGE
                    return (
                      <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
                        <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)_160px_44px] xl:items-end">
                          <SearchableSelect label="Shape / Formula" options={allowedFormulaOptions} value={line.formulaType} onChange={v => updateLine(idx, 'formulaType', v)} />
                          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                            {config.fields.map(field => renderLineInput(line, idx, field))}
                          </div>
                          <div className="rounded-xl border border-blue-500/15 bg-blue-500/5 px-4 py-3">
                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Line Weight</p>
                            <p className="mt-1 text-lg font-black text-blue-600">{Number(metrics.weight || 0).toFixed(3)} KG</p>
                            <p className="mt-1 text-[10px] font-bold text-slate-400">{Number(metrics.volume || 0).toFixed(0)} mm3</p>
                          </div>
                          <button onClick={() => removeLine(idx)} className="btn-danger-icon h-10 w-10" title="Remove line"><X size={14}/></button>
                        </div>
                        <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{config.title}: {allowedFormulaOptions.find(option => option.value === line.formulaType)?.hint}</p>
                      </div>
                    )
                  })}
               </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
               {[
                 { l: 'Aggregate Volume', v: `${preview.totals.totalVolume.toFixed(0)} MMÂ³`, c: 'blue' },
                 { l: 'Aggregate Weight', v: `${preview.totals.totalWeight.toFixed(3)} KG`, c: 'emerald' },
                 { l: 'Utilization Index', v: `${preview.totals.utilizationPct.toFixed(1)} %`, c: 'cyan' },
                 { l: 'Unit Sheets', v: `${preview.totals.totalSheets.toFixed(2)} PCS`, c: 'amber' },
                 { l: 'Estimated Set Cost', v: formatCurrency(preview.totals.totalSetCost), c: 'indigo' }
               ].map((res, i) => (
                 <div key={i} className={`p-6 rounded-[2rem] border bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 shadow-sm`}>
                    <p className="text-[8px] font-black uppercase text-slate-400 tracking-widest mb-3">{res.l}</p>
                    <p className={`text-lg font-black tracking-tighter text-slate-900 dark:text-white`}>{res.v}</p>
                 </div>
               ))}
            </div>

            <div>
               <label className="label">Notes & Assumptions</label>
               <textarea className="input-field min-h-[120px]" rows={4} value={form.notes} onChange={e => updateField('notes', e.target.value)} placeholder="Tooling, wastage, rejection, packing, or commercial assumptions..." />
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-4 pt-10 border-t dark:border-white/5 mt-auto">
            <button className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-10" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary min-w-[240px] shadow-blue-500/30" onClick={saveJob}>{editingId ? 'Update Costing' : 'Save Costing'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

