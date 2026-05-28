import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Edit3, Eye, Link2, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import ReportPrintTemplate from '../../components/ui/ReportPrintTemplate'
import {
  Empty,
  FormRow,
  Modal,
  PageHeader,
  RecordPagination,
  SearchableSelect,
  Spinner,
  useRecordPagination
} from '../../components/ui'

const DEFAULT_FORM = {
  itemId: '',
  parameterId: '',
  type: 'RANGE',
  minValue: '',
  maxValue: '',
  expectedValue: '',
  remark: ''
}

const DEFAULT_ROW = {
  parameterId: '',
  type: 'RANGE',
  minValue: '',
  maxValue: '',
  expectedValue: '',
  remark: ''
}

const ITEM_TYPE_OPTIONS = [
  { label: 'Raw Material', value: 'RAW_MATERIAL' },
  { label: 'Semi Finished', value: 'SEMI_FINISHED' },
  { label: 'Finished Goods', value: 'FINISHED' },
  { label: 'Consumable Items', value: 'CONSUMABLE' },
  { label: 'Fixed Assets', value: 'FIXED_ASSET' },
  { label: 'Tools & Fixtures', value: 'TOOLS_FIXTURES' },
  { label: 'Measurement Instrument', value: 'MEASUREMENT_INSTRUMENT' },
  { label: 'Service Item', value: 'SERVICE_ITEM' },
  { label: 'Packing Material', value: 'PACKING_MATERIAL' },
  { label: 'Repair & Maintenance', value: 'REPAIR_MAINTENANCE' },
  { label: 'CNC Tooling', value: 'CNC_TOOLING' },
  { label: 'VMC Tooling', value: 'VMC_TOOLING' },
  { label: 'Tooling', value: 'TOOLING' },
  { label: 'Wastage & Scrap', value: 'WASTAGE_SCRAP' }
]

const MODALITY_OPTIONS = [
  { label: 'RANGE (MIN - MAX)', value: 'RANGE' },
  { label: 'MINIMUM REQUIRED', value: 'MIN_ONLY' },
  { label: 'MAXIMUM ALLOWED', value: 'MAX_ONLY' },
  { label: 'FIXED VALUE', value: 'FIXED' },
  { label: 'YES / NO', value: 'YES_NO' },
  { label: 'OBSERVATION / TEXT VALUE', value: 'OBSERVATION' }
]

const getRangeDisplay = (parameter = {}) => {
  if (parameter.type === 'YES_NO') return 'YES / NO'
  if (parameter.type === 'OBSERVATION' || parameter.type === 'TEXT') return 'OBSERVATION'
  if (parameter.type === 'MIN_ONLY') return `>= ${parameter.minValue ?? '-'}`
  if (parameter.type === 'MAX_ONLY') return `<= ${parameter.maxValue ?? '-'}`
  if (parameter.type === 'FIXED') return `${parameter.minValue ?? '-'}`
  return `${parameter.minValue ?? '-'} - ${parameter.maxValue ?? '-'}`
}

const getStandardDisplay = (standard) => {
  if (['YES_NO', 'OBSERVATION', 'TEXT'].includes(standard.type)) return standard.expectedValue || 'Observation required'
  if (standard.type === 'MIN_ONLY') return `>= ${standard.minValue ?? standard.parameter?.minValue ?? '-'}`
  if (standard.type === 'MAX_ONLY') return `<= ${standard.maxValue ?? standard.parameter?.maxValue ?? '-'}`
  if (standard.type === 'FIXED') return `${standard.minValue ?? standard.parameter?.minValue ?? '-'}`
  return `${standard.minValue ?? standard.parameter?.minValue ?? '-'} - ${standard.maxValue ?? standard.parameter?.maxValue ?? '-'}`
}

const unwrapList = (response) => {
  const payload = response?.data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

const normalizeType = (value) => String(value || '')
  .trim()
  .toUpperCase()
  .replace(/&/g, ' AND ')
  .replace(/[^A-Z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '')

export default function ItemQCStandards() {
  const [parameters, setParameters] = useState([])
  const [items, setItems] = useState([])
  const [standards, setStandards] = useState([])
  const [loading, setLoading] = useState(true)
  const [isPreview, setIsPreview] = useState(false)
  const [printData, setPrintData] = useState(null)
  const [modal, setModal] = useState(false)
  const [editGroup, setEditGroup] = useState(null)
  const [viewGroup, setViewGroup] = useState(null)
  const [form, setForm] = useState(DEFAULT_FORM)
  const [rows, setRows] = useState([DEFAULT_ROW])
  const [deletedRowIds, setDeletedRowIds] = useState([])
  const [category, setCategory] = useState('')
  const [standardSearch, setStandardSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [itemFilter, setItemFilter] = useState('')
  const [modalityFilter, setModalityFilter] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const printContentRef = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const [paramRes, itemRes, standardRes] = await Promise.allSettled([
        api.get('/qc-parameters'),
        api.get('/items'),
        api.get('/item-qc-standards', { params: { activeOnly: false } })
      ])
      if (paramRes.status === 'fulfilled') setParameters(unwrapList(paramRes.value))
      else toast.error(paramRes.reason?.message || 'QC parameters load nahi huye')
      if (itemRes.status === 'fulfilled') setItems(unwrapList(itemRes.value))
      else toast.error(itemRes.reason?.message || 'Items load nahi huye')
      if (standardRes.status === 'fulfilled') setStandards(unwrapList(standardRes.value))
      else toast.error(standardRes.reason?.message || 'Item QC standards load nahi huye')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const itemIdsWithStandards = useMemo(() => (
    new Set(standards.map(standard => standard.itemId || standard.item?.id).filter(Boolean))
  ), [standards])

  const filteredItems = useMemo(() => {
    if (!category) return []
    const categoryItems = items.filter(item => normalizeType(item.itemType || item.type || item.category) === normalizeType(category))
    if (editGroup) return categoryItems
    return categoryItems.filter(item => !itemIdsWithStandards.has(item.id))
  }, [category, editGroup, itemIdsWithStandards, items])

  const selectedItemId = form.itemId
  const existingParameterIdsForItem = useMemo(() => (
    new Set(standards.filter(standard => standard.itemId === selectedItemId).map(standard => standard.parameterId))
  ), [standards, selectedItemId])

  const getParameterOptions = (currentRowIndex) => {
    const currentRow = rows[currentRowIndex]
    const selectedRowParameterIds = new Set(
      rows
        .map((row, index) => index === currentRowIndex ? '' : row.parameterId)
        .filter(Boolean)
    )
    return parameters
      .filter(parameter => {
        const isCurrentRowParameter = parameter.id === currentRow?.parameterId
        return isCurrentRowParameter || (!existingParameterIdsForItem.has(parameter.id) && !selectedRowParameterIds.has(parameter.id))
      })
      .map(parameter => ({
        value: parameter.id,
        label: parameter.name,
        subLabel: `${parameter.type || 'RANGE'} | ${getRangeDisplay(parameter)} ${parameter.unit || ''}`
      }))
  }

  const groupedStandardsAll = useMemo(() => {
    const groups = new Map()
    standards.forEach(standard => {
      const key = standard.itemId || standard.item?.id || standard.id
      if (!groups.has(key)) {
        groups.set(key, {
          id: key,
          item: standard.item,
          standards: []
        })
      }
      groups.get(key).standards.push(standard)
    })
    return Array.from(groups.values())
  }, [standards])

  const groupedStandards = useMemo(() => {
    const search = standardSearch.trim().toLowerCase()
    return groupedStandardsAll.filter(group => {
      const matchesCategory = !categoryFilter || group.item?.itemType === categoryFilter
      const matchesItem = !itemFilter || group.id === itemFilter
      const matchesModality = !modalityFilter || group.standards.some(standard => standard.type === modalityFilter)
      const matchesMethod = !methodFilter || group.standards.some(standard => standard.parameter?.method === methodFilter)
      const searchText = [
        group.item?.itemCode,
        group.item?.itemName,
        group.item?.itemType,
        ...group.standards.flatMap(standard => [
          standard.parameter?.name,
          standard.type,
          standard.expectedValue,
          standard.remark
        ])
      ].filter(Boolean).join(' ').toLowerCase()
      const matchesSearch = !search || searchText.includes(search)
      return matchesCategory && matchesItem && matchesModality && matchesMethod && matchesSearch
    })
  }, [categoryFilter, groupedStandardsAll, itemFilter, methodFilter, modalityFilter, standardSearch])

  const pagination = useRecordPagination(groupedStandards, {
    resetKey: JSON.stringify({ standardSearch, categoryFilter, itemFilter, modalityFilter, methodFilter })
  })

  const itemFilterOptions = useMemo(() => (
    groupedStandardsAll
      .filter(group => !categoryFilter || group.item?.itemType === categoryFilter)
      .map(group => ({
        value: group.id,
        label: `${group.item?.itemCode || ''} - ${group.item?.itemName || '-'}`,
        subLabel: `${group.item?.itemType || '-'} | ${group.standards.length} Parameters`
      }))
      .sort((left, right) => left.label.localeCompare(right.label))
  ), [categoryFilter, groupedStandardsAll])

  const methodOptions = useMemo(() => {
    const methodMap = new Map()
    standards.forEach(standard => {
      const method = standard.parameter?.method
      if (method) methodMap.set(method, { value: method, label: method })
    })
    return Array.from(methodMap.values()).sort((left, right) => left.label.localeCompare(right.label))
  }, [standards])

  const rowsFromGroup = (group) => group.standards.map(standard => ({
    id: standard.id,
    itemId: standard.itemId || group.id,
    parameterId: standard.parameterId || '',
    type: standard.type || standard.parameter?.type || 'RANGE',
    minValue: standard.minValue ?? '',
    maxValue: standard.maxValue ?? '',
    expectedValue: standard.expectedValue || '',
    remark: standard.remark || ''
  }))

  const openAddModal = () => {
    setEditGroup(null)
    setDeletedRowIds([])
    setForm(DEFAULT_FORM)
    setRows([{ ...DEFAULT_ROW }])
    setCategory('')
    setModal(true)
  }

  const openGroupEdit = (group) => {
    setEditGroup(group)
    setDeletedRowIds([])
    setForm({ ...DEFAULT_FORM, itemId: group.id })
    setRows(rowsFromGroup(group))
    setCategory(group.item?.itemType || '')
    setModal(true)
  }

  const updateRow = (index, patch) => {
    setRows(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row))
  }

  const addRow = () => setRows(current => [...current, { ...DEFAULT_ROW }])

  const removeRow = (index) => {
    setRows(current => {
      if (current.length === 1) return current
      const row = current[index]
      if (row?.id) setDeletedRowIds(previous => [...previous, row.id])
      return current.filter((_, rowIndex) => rowIndex !== index)
    })
  }

  const preparePayload = (row, itemId) => {
    const parameter = parameters.find(item => item.id === row.parameterId)
    if (!itemId) throw new Error('Pehle category choose karke item select karein.')
    if (!row.parameterId) throw new Error('QC parameter select karein.')

    const payload = {
      itemId,
      ...row,
      type: row.type || parameter?.type || 'RANGE',
      minValue: row.minValue === '' ? parameter?.minValue ?? null : row.minValue,
      maxValue: row.maxValue === '' ? parameter?.maxValue ?? null : row.maxValue
    }

    if (['YES_NO', 'OBSERVATION', 'TEXT'].includes(payload.type)) {
      payload.minValue = null
      payload.maxValue = null
    }
    if (payload.type === 'YES_NO' && !['YES', 'NO'].includes(payload.expectedValue)) {
      throw new Error('YES / NO ke liye YES ya NO select karein.')
    }
    if (['OBSERVATION', 'TEXT'].includes(payload.type) && !payload.expectedValue) {
      throw new Error('Observation value fill karein.')
    }

    return payload
  }

  const handleSubmit = async () => {
    const tid = toast.loading('Saving Item QC Standards...')
    try {
      const filledRows = rows.filter(row => row.parameterId)
      if (filledRows.length === 0) throw new Error('Kam se kam ek QC parameter select karein.')
      const duplicateParameter = filledRows.find((row, index) => filledRows.findIndex(item => item.parameterId === row.parameterId) !== index)
      if (duplicateParameter) throw new Error('Same item ke liye same parameter duplicate nahi ho sakta.')

      const payloads = filledRows.map(row => preparePayload(row, selectedItemId))
      await Promise.all([
        ...deletedRowIds.map(id => api.delete(`/item-qc-standards/${id}`)),
        ...payloads.map(payload => payload.id
          ? api.put(`/item-qc-standards/${payload.id}`, payload)
          : api.post('/item-qc-standards', payload))
      ])

      toast.success('Item QC Standards saved', { id: tid })
      setModal(false)
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Item QC Standard save nahi hua', { id: tid })
    }
  }

  const deleteGroup = async (group) => {
    if (!confirm(`Delete all QC standards for ${group.item?.itemName || 'this item'}?`)) return
    const tid = toast.loading('Deleting Item QC Standards...')
    try {
      await Promise.all(group.standards.map(standard => api.delete(`/item-qc-standards/${standard.id}`)))
      toast.success('Item QC Standards deleted', { id: tid })
      load()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Item QC Standards delete nahi huye', { id: tid })
    }
  }

  const printGroup = (group) => {
    const columns = [
      {
        header: 'Parameter',
        render: standard => (
          <div>
            <p className="font-black uppercase text-slate-950">{standard.parameter?.name || '-'}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase text-slate-500">{standard.parameter?.unit ? `UOM: ${standard.parameter.unit}` : 'UOM: -'}</p>
          </div>
        )
      },
      { header: 'Modality', render: standard => <span className="font-black uppercase">{standard.type || '-'}</span> },
      { header: 'Standard / Observation', render: standard => <span className="font-black uppercase">{getStandardDisplay(standard)}</span> },
      { header: 'Instrument / Method', render: standard => (
        <div>
          <p className="font-bold uppercase">{standard.parameter?.instrument || 'Manual Verification'}</p>
          <p className="mt-1 text-[10px] font-semibold uppercase text-slate-500">{standard.parameter?.method || 'Standard Procedure'}</p>
        </div>
      ) },
      { header: 'Remark', render: standard => standard.remark || '-' }
    ]

    setPrintData({
      title: 'Item QC Standard',
      subtitle: `${group.item?.itemCode || '-'} | ${group.item?.itemName || '-'}`,
      date: new Date(),
      data: group.standards || [],
      columns,
      summaryData: [
        { label: 'Item Code', value: group.item?.itemCode || '-' },
        { label: 'Item Name', value: group.item?.itemName || '-' },
        { label: 'Category', value: group.item?.itemType || '-' },
        { label: 'Parameters', value: `${group.standards.length}` }
      ],
      notes: [
        { title: 'Incoming Inspection', body: 'Incoming Inspection me item select karte hi ye QC parameters auto-load honge.' },
        { title: 'Standard Values', body: 'Numeric, YES/NO aur observation values item-wise maintained hain.' }
      ],
      companyTagline: 'Quality Control Department',
      footerNote: 'This Item QC Standard is generated from Quality Control Master and is used for incoming inspection parameter validation.'
    })
    setIsPreview(true)
  }

  const handlePrintDocument = () => {
    const printContent = printContentRef.current
    if (!printContent) {
      window.print()
      return
    }

    const styleMarkup = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map(node => node.outerHTML)
      .join('\n')
    const printWindow = window.open('', '_blank', 'width=980,height=1200')

    if (!printWindow) {
      window.print()
      return
    }

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          <title>${printData?.title || 'Item QC Standard'}</title>
          ${styleMarkup}
          <style>
            @page {
              margin: 8mm;
              size: auto;
            }
            html,
            body {
              width: auto !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              background: #fff !important;
            }
            body *,
            .qc-standard-print-window,
            .qc-standard-print-window * {
              visibility: visible !important;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .qc-standard-print-window,
            .report-print-template,
            .report-print-template > div {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
              margin: 0 !important;
              padding: 0 !important;
              border: 0 !important;
              box-shadow: none !important;
            }
            .report-print-template table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .report-print-template th,
            .report-print-template td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .report-print-template thead {
              display: table-header-group !important;
            }
            .report-print-template tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .no-print {
              display: none !important;
            }
            @media screen {
              body {
                padding: 16px !important;
              }
              .qc-standard-print-window {
                max-width: 100% !important;
              }
            }
          </style>
        </head>
        <body>
          <main class="qc-standard-print-window">${printContent.innerHTML}</main>
          <script>
            window.addEventListener('load', () => {
              setTimeout(() => {
                window.focus();
                window.print();
              }, 300);
            });
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <div className="animate-fade-in space-y-8 pb-12">
      <PageHeader
        title="Item QC Standard"
        subtitle="Category choose karein, item select karein, phir us item ke QC parameters aur expected observation value add karein."
        icon={<Link2 size={28} className="text-blue-600" />}
        actions={<button className="btn-primary" onClick={openAddModal}><Plus size={16} /> Add Item Parameter</button>}
      />

      <div className="card grid grid-cols-1 items-end gap-4 border-slate-200 bg-white/70 p-5 shadow-xl backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]">
        <div className="min-w-0">
          <SearchableSelect
            label="Category Filter"
            placeholder="All Categories"
            options={ITEM_TYPE_OPTIONS}
            value={categoryFilter}
            onChange={value => {
              setCategoryFilter(value)
              setItemFilter('')
            }}
          />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Item Filter" placeholder="All Items" options={itemFilterOptions} value={itemFilter} onChange={setItemFilter} />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Modality Filter" placeholder="All Modalities" options={MODALITY_OPTIONS} value={modalityFilter} onChange={setModalityFilter} />
        </div>
        <div className="min-w-0">
          <SearchableSelect label="Method Filter" placeholder="All Methods" options={methodOptions} value={methodFilter} onChange={setMethodFilter} />
        </div>
        <div className="min-w-0">
          <label className="label">Item / Parameter Search</label>
          <input
            className="input-field h-[42px] font-bold uppercase"
            value={standardSearch}
            onChange={event => setStandardSearch(event.target.value)}
            placeholder="SEARCH ITEM CODE, ITEM NAME, PARAMETER..."
          />
        </div>
        <button onClick={() => { setCategoryFilter(''); setItemFilter(''); setModalityFilter(''); setMethodFilter(''); setStandardSearch('') }} className="btn-secondary h-[42px] w-full px-7 xl:w-auto"><RotateCcw size={16} /> Reset</button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="border-b border-slate-100 p-5 dark:border-white/5">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">Item Wise Parameters</p>
            <p className="mt-1 text-xs font-bold text-slate-500">50 records per page. Incoming Inspection me item select karte hi ye parameters auto-load honge.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left">
              <thead className="table-head">
                <tr>
                  {['Item', 'Category', 'Parameter Count', 'Parameter Names', 'Actions'].map(header => (
                    <th key={header} className="table-th uppercase">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {groupedStandards.length === 0 ? (
                  <tr><td colSpan={5}><Empty message="Item-wise QC standards add karein" /></td></tr>
                ) : pagination.pageRecords.map(group => (
                  <tr key={group.id} data-record-id={group.standards[0]?.id} className="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5">
                    <td className="px-6 py-4">
                      <p className="text-xs font-black uppercase text-slate-900 dark:text-white">{group.item?.itemName || '-'}</p>
                      <p className="mt-1 font-mono text-[10px] font-bold text-slate-400">{group.item?.itemCode || ''}</p>
                    </td>
                    <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">{group.item?.itemType || '-'}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-600/10 px-3 text-sm font-black text-blue-600">
                        {group.standards.length}
                      </span>
                    </td>
                    <td className="max-w-[560px] px-6 py-3">
                      <div className="flex max-w-[560px] flex-nowrap gap-1.5 overflow-x-auto overflow-y-hidden pr-1 custom-scrollbar">
                        {group.standards.map(standard => (
                          <span key={standard.id} className="inline-flex h-7 max-w-[180px] shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-black uppercase text-blue-600 dark:border-white/10 dark:bg-white/[0.03]">
                            <span className="truncate leading-none">{standard.parameter?.name || '-'}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setViewGroup(group)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-cyan-600 hover:text-white dark:bg-white/5" title="View"><Eye size={14} /></button>
                        <button onClick={() => printGroup(group)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-emerald-600 hover:text-white dark:bg-white/5" title="Print Preview"><Printer size={14} /></button>
                        <button onClick={() => openGroupEdit(group)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5" title="Edit Item Parameters"><Edit3 size={14} /></button>
                        <button onClick={() => deleteGroup(group)} className="rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-rose-600 hover:text-white dark:bg-white/5" title="Delete All"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="items" />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editGroup ? 'Edit Item Wise Parameters' : 'Add Item Wise Parameter'} size="2xl">
        <div className="space-y-6">
          <FormRow cols={2}>
            <SearchableSelect
              label="Category Filter *"
              placeholder="Choose category first..."
              options={ITEM_TYPE_OPTIONS}
              value={category}
              onChange={value => {
                setCategory(value)
                setForm(current => ({ ...current, itemId: '' }))
                setRows([{ ...DEFAULT_ROW }])
              }}
              disabled={Boolean(editGroup)}
            />
            <SearchableSelect
              label="Item *"
              placeholder={category ? 'Select item...' : 'Category choose karein...'}
              options={filteredItems.map(item => ({
                value: item.id,
                label: `${item.itemCode || ''} - ${item.itemName || ''}`,
                subLabel: item.itemType || ''
              }))}
              value={form.itemId}
              onChange={value => setForm(current => ({ ...current, itemId: value }))}
              disabled={Boolean(editGroup) || !category}
            />
          </FormRow>

          {!editGroup && category && filteredItems.length === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200">
              Is category ke sabhi items ke QC standards already add ho chuke hain. Existing item ko search karke Edit button se update karein.
            </div>
          )}

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">Parameter Rows</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{rows.filter(row => row.parameterId).length} selected / {Math.max(parameters.length - existingParameterIdsForItem.size + rows.filter(row => row.id).length, 0)} available</p>
              </div>
              <button type="button" onClick={addRow} className="btn-secondary h-9 px-4 text-[10px]"><Plus size={14} /> Add More</button>
            </div>

            <div className="max-h-[48vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[1120px] text-left">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
                  <tr>
                    {['#', 'Parameter', 'Modality', 'Standard Value', 'Remark', ''].map(header => (
                      <th key={header} className="px-3 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  {rows.map((row, index) => (
                    <tr key={row.id || index} className="align-top">
                      <td className="w-12 px-3 py-3 text-xs font-black text-slate-500">{index + 1}</td>
                      <td className="w-[310px] px-3 py-3">
                        <SearchableSelect
                          placeholder="Select parameter..."
                          options={getParameterOptions(index)}
                          value={row.parameterId}
                          onChange={value => {
                            const parameter = parameters.find(item => item.id === value)
                            updateRow(index, {
                              parameterId: value,
                              type: parameter?.type || 'RANGE',
                              minValue: parameter?.minValue ?? '',
                              maxValue: parameter?.maxValue ?? '',
                              expectedValue: ''
                            })
                          }}
                          disabled={Boolean(row.id)}
                        />
                      </td>
                      <td className="w-[250px] px-3 py-3">
                        <SearchableSelect options={MODALITY_OPTIONS} value={row.type} onChange={value => updateRow(index, { type: value })} />
                      </td>
                      <td className="w-[260px] px-3 py-3">
                        {row.type === 'YES_NO' ? (
                          <SearchableSelect
                            placeholder="YES / NO"
                            options={[{ label: 'YES', value: 'YES' }, { label: 'NO', value: 'NO' }]}
                            value={row.expectedValue}
                            onChange={value => updateRow(index, { expectedValue: value })}
                          />
                        ) : ['OBSERVATION', 'TEXT'].includes(row.type) ? (
                          <input className="input-field h-[42px] font-black uppercase" value={row.expectedValue} onChange={event => updateRow(index, { expectedValue: event.target.value.toUpperCase() })} placeholder="E.G. WHITE" />
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {(row.type === 'RANGE' || row.type === 'MIN_ONLY' || row.type === 'FIXED') && (
                              <input type="number" className="input-field h-[42px] font-black" value={row.minValue} onChange={event => updateRow(index, { minValue: event.target.value })} placeholder={row.type === 'FIXED' ? 'Value' : 'Min'} />
                            )}
                            {(row.type === 'RANGE' || row.type === 'MAX_ONLY') && (
                              <input type="number" className="input-field h-[42px] font-black" value={row.maxValue} onChange={event => updateRow(index, { maxValue: event.target.value })} placeholder="Max" />
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <input className="input-field h-[42px]" value={row.remark} onChange={event => updateRow(index, { remark: event.target.value })} placeholder="Optional note" />
                      </td>
                      <td className="w-14 px-3 py-3 text-right">
                        <button type="button" onClick={() => removeRow(index)} disabled={rows.length === 1} className="rounded-xl bg-white p-2 text-slate-500 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5" title="Remove"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedItemId && parameters.length - existingParameterIdsForItem.size <= 0 && !editGroup && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200">
                Is item ke liye saare available parameters already add ho chuke hain.
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
            <button className="btn-secondary px-8" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary px-10" onClick={handleSubmit}>Save All Parameters</button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(viewGroup)} onClose={() => setViewGroup(null)} title="View Item QC Standards" size="2xl">
        {viewGroup && (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03] md:grid-cols-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Item Code</p>
                <p className="mt-1 text-sm font-black uppercase text-slate-900 dark:text-white">{viewGroup.item?.itemCode || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Item Name</p>
                <p className="mt-1 text-sm font-black uppercase text-slate-900 dark:text-white">{viewGroup.item?.itemName || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Category</p>
                <p className="mt-1 text-sm font-black uppercase text-slate-900 dark:text-white">{viewGroup.item?.itemType || '-'}</p>
              </div>
            </div>
            <div className="max-h-[52vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[820px] text-left">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900">
                  <tr>
                    {['#', 'Parameter', 'Modality', 'Standard / Observation', 'UOM', 'Remark'].map(header => (
                      <th key={header} className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500">{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  {viewGroup.standards.map((standard, index) => (
                    <tr key={standard.id}>
                      <td className="px-4 py-3 text-xs font-black text-slate-500">{index + 1}</td>
                      <td className="px-4 py-3 text-xs font-black uppercase text-blue-600">{standard.parameter?.name || '-'}</td>
                      <td className="px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500">{standard.type || '-'}</td>
                      <td className="px-4 py-3 text-xs font-black uppercase text-slate-800 dark:text-slate-100">{getStandardDisplay(standard)}</td>
                      <td className="px-4 py-3 text-xs font-bold uppercase text-slate-500">{standard.parameter?.unit || '-'}</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-500">{standard.remark || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5">
              <button className="btn-secondary px-8" onClick={() => setViewGroup(null)}>Close</button>
              <button className="btn-primary px-8" onClick={() => printGroup(viewGroup)}><Printer size={16} /> Print Preview</button>
            </div>
          </div>
        )}
      </Modal>

      <AnimatePresence>
        {isPreview && printData && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="qc-standard-print-preview fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6">
            <div className="report-print-sheet mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl print:rounded-none print:shadow-none">
              <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><Printer size={18} /></div>
                  <div>
                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-900">Item QC Standard</h2>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-500">Print preview and document output</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setIsPreview(false)} className="rounded-xl bg-slate-100 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-200">Exit</button>
                  <button onClick={handlePrintDocument} className="rounded-xl bg-blue-600 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700">Print Document</button>
                </div>
              </div>
              <div ref={printContentRef}>
                <ReportPrintTemplate {...printData} />
              </div>
            </div>
            <style dangerouslySetInnerHTML={{ __html: `
              @media print {
                html,
                body {
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                }
                #root,
                #root > *,
                .record-page-shell,
                .record-page-shell > *,
                main,
                main > * {
                  position: static !important;
                  height: auto !important;
                  min-height: auto !important;
                  max-height: none !important;
                  overflow: visible !important;
                }
                body * {
                  visibility: hidden !important;
                }
                .qc-standard-print-preview {
                  position: absolute !important;
                  inset: 0 auto auto 0 !important;
                  z-index: auto !important;
                  display: block !important;
                  width: 100% !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                  padding: 0 !important;
                }
                .report-print-sheet,
                .report-print-sheet * {
                  visibility: visible !important;
                }
                .report-print-sheet {
                  position: static !important;
                  inset: auto !important;
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                }
                .report-print-sheet .no-print {
                  display: none !important;
                  visibility: hidden !important;
                }
              }
            `}} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
