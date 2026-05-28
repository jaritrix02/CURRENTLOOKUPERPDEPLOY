import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import {
  Badge,
  Empty,
  ExcelFilter,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  RECORDS_MUTATED_EVENT,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'
import { Eye, Pencil, Printer, RotateCcw } from 'lucide-react'

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const STATUS_CARDS = [
  { value: 'PENDING', label: 'Pending', active: 'bg-amber-500 text-white shadow-md shadow-amber-500/15', idle: 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300' },
  { value: 'APPROVED', label: 'Pass QC', active: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15', idle: 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300' },
  { value: 'REJECTED', label: 'Fail QC', active: 'bg-red-600 text-white shadow-md shadow-red-500/15', idle: 'bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300' },
  { value: 'ALL', label: 'All Records', active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15', idle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10' }
]

const emptyForm = () => ({
  grnId: '',
  itemId: '',
  receivedQty: '',
  acceptedQty: '',
  rejectedQty: '',
  remark: '',
  qcObservations: []
})

const getRows = inspection => inspection?.qcObservations || inspection?.qcParameters || []

const rowPass = row => {
  const type = String(row.type || 'RANGE').toUpperCase()
  if (['TEXT', 'OBSERVATION', 'YES_NO'].includes(type)) {
    const observed = String(row.observation || row.observed || '').trim()
    const expected = String(row.expectedValue || '').trim()
    return expected ? observed.toUpperCase() === expected.toUpperCase() : observed.length > 0
  }
  const observed = number(row.observed)
  const min = row.minValue === null || row.minValue === undefined || row.minValue === '' ? null : number(row.minValue)
  const max = row.maxValue === null || row.maxValue === undefined || row.maxValue === '' ? null : number(row.maxValue)
  return (min === null || observed >= min) && (max === null || observed <= max)
}

const calculateQcResult = rows => rows.length && rows.every(rowPass) ? 'PASS' : 'FAIL'
const resultTone = result => result === 'PASS' ? 'text-emerald-500' : result === 'PARTIAL' ? 'text-amber-500' : 'text-rose-500'
const calculateFinalResult = (form) => {
  const acceptedQty = number(form.acceptedQty)
  const rejectedQty = number(form.rejectedQty)
  if (acceptedQty <= 0 && rejectedQty > 0) return 'FAIL'
  if (acceptedQty > 0 && rejectedQty > 0) return 'PARTIAL'
  return calculateQcResult(form.qcObservations)
}

const linkedPurchaseBillsForInspection = (inspection) => (
  (inspection?.grn?.purchaseBills || []).filter(bill => (
    bill.status !== 'REJECTED'
    && (!inspection.itemId || !bill.itemId || bill.itemId === inspection.itemId)
  ))
)

const isInspectionLocked = inspection => linkedPurchaseBillsForInspection(inspection).length > 0

const inspectionLockMessage = inspection => {
  const bills = linkedPurchaseBillsForInspection(inspection)
  const billText = bills.map(bill => bill.billNo).filter(Boolean).slice(0, 3).join(', ')
  return `Purchase Bill ${billText || 'linked'} ban chuka hai. QC edit locked hai.`
}

const printCertificate = (inspection) => {
  const receipt = inspection?.grn || {}
  const po = receipt.po || {}
  const rows = getRows(inspection)
  const html = `
    <html>
      <head>
        <title>Incoming Inspection Certificate - ${inspection?.inspectionNo || ''}</title>
        <style>
          @page { size: auto; margin: 8mm; }
          body { font-family: Arial, sans-serif; color: #111827; margin: 0; padding: 16px; }
          .sheet { border: 2px solid #111827; padding: 18px; }
          h1 { margin: 0; text-align: center; font-size: 19px; letter-spacing: .04em; text-transform: uppercase; }
          h2 { margin: 6px 0 18px; text-align: center; font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: #475569; }
          .grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 16px; }
          .box { border: 1px solid #cbd5e1; padding: 8px; font-size: 11px; }
          .label { display: block; color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 9px; margin-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; page-break-inside: auto; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; break-inside: avoid; }
          th, td { border: 1px solid #111827; padding: 7px; text-align: left; font-size: 10px; }
          th { background: #111827; color: white; text-transform: uppercase; font-size: 9px; }
          .decision { margin: 16px 0; border: 2px solid ${inspection?.qcResult === 'PASS' ? '#059669' : '#e11d48'}; padding: 12px; font-weight: 800; text-transform: uppercase; }
          .sign { display: flex; justify-content: space-between; margin-top: 48px; }
          .sign div { width: 180px; border-top: 1px solid #111827; padding-top: 7px; text-align: center; font-size: 9px; font-weight: 800; text-transform: uppercase; }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1>Nu-Cork Products Private Limited</h1>
          <h2>Incoming Inspection Certificate</h2>
          <div class="grid">
            <div class="box"><span class="label">Inspection No</span>${inspection?.inspectionNo || '-'}</div>
            <div class="box"><span class="label">Receipt No</span>${receipt.grnNo || '-'}</div>
            <div class="box"><span class="label">PO No</span>${po.poNo || receipt.gatePass?.manualPoRefNo || '-'}</div>
            <div class="box"><span class="label">Vendor</span>${po.vendor?.companyName || receipt.gatePass?.vendor?.companyName || '-'}</div>
            <div class="box"><span class="label">Item</span>${inspection?.item?.itemName || 'Direct GRN Item'}</div>
            <div class="box"><span class="label">QC Result</span>${inspection?.qcResult || '-'}</div>
            <div class="box"><span class="label">Received Qty</span>${number(inspection?.receivedQty).toLocaleString('en-IN')}</div>
            <div class="box"><span class="label">Accepted Qty</span>${number(inspection?.acceptedQty).toLocaleString('en-IN')}</div>
            <div class="box"><span class="label">Rejected Qty</span>${number(inspection?.rejectedQty).toLocaleString('en-IN')}</div>
          </div>
          <table>
            <thead><tr><th>Parameter</th><th>Spec Min</th><th>Spec Max</th><th>Observed / Observation</th><th>Result</th></tr></thead>
            <tbody>
              ${rows.map(row => `<tr><td>${row.name || '-'}</td><td>${row.expectedValue || (row.minValue ?? '-')}</td><td>${row.expectedValue ? '-' : (row.maxValue ?? '-')}</td><td>${row.observed || row.observation || '-'}</td><td>${row.pass ? 'PASS' : 'FAIL'}</td></tr>`).join('')}
            </tbody>
          </table>
          <div class="decision">Final QC Decision: ${inspection?.qcResult || '-'}</div>
          <div class="box"><span class="label">Remark</span>${inspection?.remark || 'No remark'}</div>
          <div class="sign"><div>Prepared By</div><div>Verified By</div><div>Quality Approval</div></div>
        </div>
      </body>
    </html>
  `
  const win = window.open('', '_blank', 'width=1000,height=760')
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
}

export default function IncomingInspectionPage() {
  const [list, setList] = useState([])
  const [grns, setGrns] = useState([])
  const [qcParams, setQcParams] = useState([])
  const [itemStandards, setItemStandards] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [viewRecord, setViewRecord] = useState(null)
  const [editId, setEditId] = useState('')
  const [form, setForm] = useState(emptyForm())
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [typeFilter, setTypeFilter] = useState('')
  const [recordFilterIds, setRecordFilterIds] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [inspectionRes, grnRes, paramRes, standardRes] = await Promise.all([
        api.get('/incoming-inspection'),
        api.get('/grn', { params: { status: 'APPROVED' } }),
        api.get('/qc-parameters'),
        api.get('/item-qc-standards')
      ])
      setList(inspectionRes.data.data || [])
      setGrns(grnRes.data.data || [])
      setQcParams(paramRes.data.data || [])
      setItemStandards(standardRes.data.data || [])
    } catch (error) {
      toast.error(error.response?.data?.message || 'Incoming inspection data load nahi ho paaya')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const handler = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || event.detail?.url || '')
      if (!endpoint.includes('/incoming-inspection')) return
      if (event.cancelable) event.preventDefault()
      load()
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handler)
    window.addEventListener('nexuserp:mutation', handler)
    return () => {
      window.removeEventListener(RECORDS_MUTATED_EVENT, handler)
      window.removeEventListener('nexuserp:mutation', handler)
    }
  }, [load])

  const usedKeys = useMemo(() => {
    const keys = new Set()
    list.forEach(inspection => {
      keys.add(`${inspection.grnId}:${inspection.itemId || 'DIRECT'}`)
    })
    return keys
  }, [list])

  const receiptItemOptions = useMemo(() => grns.flatMap(grn => {
    const lineItems = Array.isArray(grn.lineItems) && grn.lineItems.length
      ? grn.lineItems
      : (grn.po?.items || []).map(line => ({
        itemId: line.itemId,
        itemCode: line.item?.itemCode || '',
        itemName: line.item?.itemName || '',
        receivedQty: line.qty
      }))
    if (!lineItems.length) {
      const key = `${grn.id}:DIRECT`
      return usedKeys.has(key) ? [] : [{
        value: `GRN:${grn.id}:DIRECT`,
        grnId: grn.id,
        itemId: '',
        label: `${grn.grnNo} - Direct Receipt Item`,
        subLabel: `${grn.gatePass?.vendor?.companyName || grn.po?.vendor?.companyName || 'Vendor'} | Received ${number(grn.receivedQty).toLocaleString('en-IN')}`
      }]
    }
    return lineItems
      .filter(line => !usedKeys.has(`${grn.id}:${line.itemId}`) && number(line.receivedQty ?? line.qty) > 0)
      .map(line => ({
        value: `GRN:${grn.id}:${line.itemId}`,
        grnId: grn.id,
        itemId: line.itemId,
        itemCode: line.itemCode || line.item?.itemCode || '',
        itemName: line.itemName || line.item?.itemName || '',
        receivedQty: number(line.receivedQty ?? line.qty),
        label: `${grn.grnNo} - ${line.itemName || line.item?.itemName || line.itemId}`,
        subLabel: `${grn.po?.vendor?.companyName || grn.gatePass?.vendor?.companyName || 'Vendor'} | PO ${grn.po?.poNo || grn.gatePass?.manualPoRefNo || '-'} | Received ${number(line.receivedQty ?? line.qty).toLocaleString('en-IN')}`
      }))
  }), [grns, usedKeys])

  const selectedOptionValue = form.grnId
    ? `GRN:${form.grnId}:${form.itemId || 'DIRECT'}`
    : ''
  const selectedOption = receiptItemOptions.find(option => option.value === selectedOptionValue)
  const qcResult = calculateFinalResult(form)

  const buildRowsFromItemStandards = (item = {}) => {
    const itemId = typeof item === 'string' ? item : item.itemId
    const itemCode = String(item.itemCode || '').trim().toUpperCase()
    const itemName = String(item.itemName || '').trim().toUpperCase()
    const matchedStandards = itemStandards.filter(standard => {
      const standardCode = String(standard.item?.itemCode || '').trim().toUpperCase()
      const standardName = String(standard.item?.itemName || '').trim().toUpperCase()
      return standard.isActive !== false && (
        standard.itemId === itemId ||
        (itemCode && standardCode === itemCode) ||
        (itemName && standardName === itemName)
      )
    })
    return matchedStandards
    .map(standard => ({
      parameterId: standard.parameterId,
      name: standard.parameter?.name || 'QC Parameter',
      unit: standard.parameter?.unit || '',
      type: standard.type || standard.parameter?.type || 'RANGE',
      minValue: standard.minValue ?? standard.parameter?.minValue ?? '',
      maxValue: standard.maxValue ?? standard.parameter?.maxValue ?? '',
      expectedValue: standard.expectedValue || '',
      observed: '',
      observation: '',
      pass: false
    }))
  }

  const buildRowsFromGlobalParameters = () => qcParams.map(param => ({
    parameterId: param.id,
    name: param.name,
    unit: param.unit || '',
    type: param.type || 'RANGE',
    minValue: param.minValue ?? '',
    maxValue: param.maxValue ?? '',
    expectedValue: '',
    observed: '',
    observation: '',
    pass: false
  }))

  const statusCounts = useMemo(() => list.reduce((acc, item) => {
    acc.ALL += 1
    acc[item.status || 'PENDING'] = (acc[item.status || 'PENDING'] || 0) + 1
    return acc
  }, { ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 }), [list])

  const updateRow = (index, patch) => {
    setForm(current => {
      const rows = current.qcObservations.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row)
      return { ...current, qcObservations: rows.map(row => ({ ...row, pass: rowPass(row) })) }
    })
  }

  const save = async () => {
    if (!form.grnId) return toast.error('Approved GRN item select karein.')
    if (!form.qcObservations.length) return toast.error('Kam se kam ek QC parameter add karein.')
    if (number(form.receivedQty) <= 0) return toast.error('QC received qty missing hai.')
    if (Math.abs(number(form.acceptedQty) + number(form.rejectedQty) - number(form.receivedQty)) > 0.0001) {
      return toast.error('Accepted + rejected qty received qty ke equal honi chahiye.')
    }
    const payload = {
      ...form,
      grnId: form.grnId || undefined,
      qcResult,
      status: qcResult === 'PASS' ? 'APPROVED' : 'REJECTED',
      qcObservations: form.qcObservations.map(row => ({ ...row, pass: rowPass(row) }))
    }
    try {
      if (editId) await api.put(`/incoming-inspection/${editId}`, payload)
      else await api.post('/incoming-inspection', payload)
      toast.success(`Incoming QC ${qcResult}`)
      setModal(false)
      setEditId('')
      setForm(emptyForm())
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Incoming inspection save nahi ho paaya')
    }
  }

  const openCreate = () => {
    setEditId('')
    setForm(emptyForm())
    setModal(true)
  }

  const openEdit = (inspection) => {
    if (isInspectionLocked(inspection)) {
      toast.error(inspectionLockMessage(inspection))
      return
    }
    setEditId(inspection.id)
    setForm({
      grnId: inspection.grnId,
      itemId: inspection.itemId || '',
      receivedQty: inspection.receivedQty || '',
      acceptedQty: inspection.acceptedQty || '',
      rejectedQty: inspection.rejectedQty || '',
      remark: inspection.remark || '',
      qcObservations: getRows(inspection)
    })
    setModal(true)
  }

  const filtered = list.filter(inspection => {
    const matchesStatus = statusFilter === 'ALL' || inspection.status === statusFilter
    const matchesType = !typeFilter || (typeFilter === 'PO_ITEM' ? Boolean(inspection.itemId) : !inspection.itemId)
    const matchesSearch = recordFilterIds === null || recordFilterIds.includes(inspection.id)
    return matchesStatus && matchesType && matchesSearch
  })

  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ statusFilter, typeFilter, recordFilterIds }),
    pageSize: 50
  })

  return (
    <div className="record-page-shell">
      <PageHeader
        title="Incoming Inspection"
        subtitle="Approved GRN ke har item ki Incoming QC, observation, auto PASS/FAIL aur certificate print."
        actions={<button className="btn-primary" onClick={openCreate}>+ Create Inspection</button>}
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {STATUS_CARDS.map(card => (
          <button key={card.value} type="button" onClick={() => setStatusFilter(card.value)} className={`rounded-lg px-3 py-2 text-left transition-all ${statusFilter === card.value ? card.active : card.idle}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest">{card.label}</span>
              <span className="text-lg font-black">{statusCounts[card.value] || 0}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="record-filter-card card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(180px,240px)_44px] xl:items-end">
        <RecordSearchFilter
          label="Incoming Inspection Search"
          records={list}
          getLabel={inspection => `${inspection.inspectionNo || ''} - ${inspection.grn?.grnNo || ''} - ${inspection.grn?.po?.poNo || inspection.grn?.gatePass?.manualPoRefNo || ''} - ${inspection.item?.itemName || ''} - ${inspection.qcResult || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Incoming QC Records"
          compact
        />
        <ExcelFilter
          label="QC Type"
          options={[{ value: 'PO_ITEM', label: 'PO Item QC' }, { value: 'DIRECT', label: 'Direct GRN QC' }]}
          value={typeFilter}
          onChange={value => setTypeFilter(value || '')}
          placeholder="All QC Type"
          multiple={false}
          compact
        />
        <button type="button" onClick={() => { setStatusFilter('PENDING'); setTypeFilter(''); setRecordFilterIds(null) }} className="btn-secondary !h-9 !w-11 !p-0" title="Reset filters">
          <RotateCcw size={15} />
        </button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card table-container border-b-4 border-black shadow-2xl dark:border-white">
          <table className="w-full min-w-[1120px]">
            <thead className="table-head">
              <tr>{['Inspection No', 'Receipt / PO', 'Item', 'Received', 'Accepted', 'Rejected', 'QC Result', 'Status', 'Date', 'Actions'].map(header => <th key={header} className="table-th">{header}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={10}><Empty message="No incoming inspection records found" /></td></tr>
              ) : pagination.pageRecords.map(inspection => (
                <tr key={inspection.id} data-record-id={inspection.id} className="border-b border-slate-100 transition-colors hover:bg-slate-50 dark:border-slate-800/50 dark:hover:bg-slate-800/50">
                  <td className="px-6 py-4 font-mono text-xs font-bold tracking-widest text-blue-600">{inspection.inspectionNo}</td>
                  <td className="px-6 py-4">
                    <p className="font-mono text-xs font-black text-slate-700 dark:text-slate-200">{inspection.grn?.grnNo}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">{inspection.grn?.po?.poNo || inspection.grn?.gatePass?.manualPoRefNo || 'DIRECT'} / {inspection.grn?.po?.vendor?.companyName || inspection.grn?.gatePass?.vendor?.companyName || '-'}</p>
                  </td>
                  <td className="px-6 py-4 text-xs font-black uppercase text-black dark:text-white">{inspection.item?.itemName || 'Direct GRN Item'}</td>
                  <td className="px-6 py-4 text-xs font-black">{number(inspection.receivedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4 text-xs font-black text-emerald-500">{number(inspection.acceptedQty).toLocaleString('en-IN')}</td>
                  <td className="px-6 py-4 text-xs font-black text-rose-500">{number(inspection.rejectedQty).toLocaleString('en-IN')}</td>
                  <td className={`px-6 py-4 text-xs font-black ${resultTone(inspection.qcResult)}`}>{inspection.qcResult || '-'}</td>
                  <td className="px-6 py-4"><Badge status={inspection.status} /></td>
                  <td className="px-6 py-4 text-[10px] font-bold uppercase text-slate-400">{inspection.date?.slice(0, 10)}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setViewRecord(inspection)} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white" title="View"><Eye size={15} /></button>
                      <button
                        onClick={() => openEdit(inspection)}
                        disabled={isInspectionLocked(inspection)}
                        className="btn-secondary !h-9 !w-9 !p-0 text-amber-600 hover:!bg-amber-600 hover:!text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:!bg-transparent disabled:hover:!text-amber-600"
                        title={isInspectionLocked(inspection) ? inspectionLockMessage(inspection) : 'Edit QC'}
                      >
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => printCertificate(inspection)} className="btn-secondary !h-9 !w-9 !p-0 text-indigo-600 hover:!bg-indigo-600 hover:!text-white" title="Print Certificate"><Printer size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="incoming inspections" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editId ? 'Edit Incoming QC' : 'Create Incoming QC'} size="xl">
        <div className="space-y-5 text-black dark:text-white">
          <SearchableSelect
            label="GRN / Receipt Item *"
            placeholder="Select approved GRN item for QC..."
            options={receiptItemOptions}
            value={selectedOptionValue}
            onChange={value => {
              const option = receiptItemOptions.find(item => item.value === value)
              const itemRows = option?.itemId ? buildRowsFromItemStandards(option) : []
              const autoRows = itemRows.length ? itemRows : (option?.itemId ? buildRowsFromGlobalParameters() : [])
              setForm(current => ({
                ...current,
                grnId: option?.grnId || '',
                itemId: option?.itemId || '',
                receivedQty: option?.receivedQty || '',
                acceptedQty: '',
                rejectedQty: '',
                qcObservations: autoRows
              }))
              if (option?.itemId && itemRows.length) toast.success(`${itemRows.length} item-wise QC parameter auto loaded`)
              if (option?.itemId && !itemRows.length && autoRows.length) toast.success(`${autoRows.length} QC parameter master se loaded. Item-wise standard mapping baad me add kar sakte hain.`)
              if (option?.itemId && !autoRows.length) toast.error('Is item ke liye item-wise QC standard nahi mila. Manual parameter add karein.')
            }}
            disabled={Boolean(editId)}
          />

          {(selectedOption || editId) && (
            <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4 text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-300">
              Item-wise QC rahegi. Har item ka alag inspection certificate print hoga. Received qty ke against accepted/rejected qty yahin decide hogi. Current result: {qcResult}
            </div>
          )}

          <FormRow cols={3}>
            <div>
              <label className="label">Received Qty</label>
              <input className="input-field font-bold" value={form.receivedQty} readOnly />
            </div>
            <div>
              <label className="label">Accepted Qty *</label>
              <input
                type="number"
                step="0.001"
                className="input-field font-bold"
                value={form.acceptedQty}
                onChange={event => setForm(current => ({ ...current, acceptedQty: event.target.value }))}
                placeholder="QC pass qty"
              />
            </div>
            <div>
              <label className="label">Rejected Qty *</label>
              <input
                type="number"
                step="0.001"
                className="input-field font-bold"
                value={form.rejectedQty}
                onChange={event => setForm(current => ({ ...current, rejectedQty: event.target.value }))}
                placeholder="QC fail qty"
              />
            </div>
          </FormRow>

          <div>
            <label className="label">Final QC Result</label>
            <div className={`input-field flex items-center font-black ${resultTone(qcResult)}`}>{qcResult}</div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[860px] text-left">
              <thead className="bg-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:bg-white/5">
                <tr>{['Parameter', 'Standard', 'Observed / Observation', 'Result'].map(header => <th key={header} className="px-3 py-3">{header}</th>)}</tr>
              </thead>
              <tbody>
                {form.qcObservations.length === 0 ? (
                  <tr><td colSpan={4} className="px-3 py-5 text-xs font-bold text-slate-400">QC parameter add karein.</td></tr>
                ) : form.qcObservations.map((row, index) => (
                  <tr key={`${row.parameterId}-${index}`} className="border-t border-slate-100 dark:border-white/5">
                    <td className="px-3 py-3 text-xs font-black uppercase">{row.name}<span className="ml-1 text-slate-400">{row.unit}</span></td>
                    <td className="px-3 py-3 text-xs font-bold uppercase">
                      {['YES_NO', 'OBSERVATION', 'TEXT'].includes(String(row.type || '').toUpperCase())
                        ? (row.expectedValue || 'Observation Required')
                        : `${row.minValue || '-'} - ${row.maxValue || '-'} ${row.unit || ''}`}
                    </td>
                    <td className="px-3 py-3"><input className="input-field h-9 font-bold" value={row.observed} onChange={event => updateRow(index, { observed: event.target.value, observation: event.target.value })} placeholder={['TEXT', 'OBSERVATION', 'YES_NO'].includes(String(row.type || '').toUpperCase()) ? 'QC observation' : 'Observed value'} /></td>
                    <td className={`px-3 py-3 text-xs font-black ${rowPass(row) ? 'text-emerald-500' : 'text-rose-500'}`}>{rowPass(row) ? 'PASS' : 'FAIL'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <label className="label">QC Remark</label>
            <textarea className="input-field" rows={2} value={form.remark} onChange={event => setForm(current => ({ ...current, remark: event.target.value }))} />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className={qcResult === 'FAIL' ? 'btn-danger px-10' : 'btn-primary px-10'} onClick={save}>Save {qcResult}</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title={`Incoming QC - ${viewRecord?.inspectionNo || ''}`} size="lg">
        {viewRecord && (
          <div className="space-y-4 text-black dark:text-white">
            <div className="grid gap-3 md:grid-cols-4">
              {[
                ['Receipt', viewRecord.grn?.grnNo || '-'],
                ['Item', viewRecord.item?.itemName || 'Direct GRN Item'],
                ['Result', viewRecord.qcResult || '-'],
                ['Received', number(viewRecord.receivedQty).toLocaleString('en-IN')],
                ['Accepted', number(viewRecord.acceptedQty).toLocaleString('en-IN')],
                ['Rejected', number(viewRecord.rejectedQty).toLocaleString('en-IN')]
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                  <p className="mt-1 text-sm font-bold">{value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-slate-100 font-black uppercase text-slate-500 dark:bg-white/5">
                  <tr>{['Parameter', 'Spec', 'Observed / Observation', 'Result'].map(header => <th key={header} className="px-3 py-3">{header}</th>)}</tr>
                </thead>
                <tbody>
                  {getRows(viewRecord).map((row, index) => (
                    <tr key={index} className="border-t border-slate-100 dark:border-white/5">
                      <td className="px-3 py-3 font-black">{row.name}</td>
                      <td className="px-3 py-3">{row.expectedValue || `${row.minValue ?? '-'} - ${row.maxValue ?? '-'} ${row.unit || ''}`}</td>
                      <td className="px-3 py-3">{row.observed || row.observation || '-'}</td>
                      <td className={`px-3 py-3 font-black ${row.pass ? 'text-emerald-500' : 'text-rose-500'}`}>{row.pass ? 'PASS' : 'FAIL'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button className="btn-primary" onClick={() => printCertificate(viewRecord)}><Printer size={15} /> Print Certificate</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
