import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Search, RotateCcw, Trash2, Edit3, Save, X,
  Layers, Tag, ArrowLeft, FolderPlus,
  Package, Boxes, PackageCheck, PackagePlus, Factory,
  Cpu, Gauge, ShieldCheck, Wrench, Barcode,
  ChevronDown
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Empty, Spinner, PageHeader } from '../../components/ui'

const ITEM_TYPE_BADGES = {
  RAW_MATERIAL: ['bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300', Package],
  SEMI_FINISHED: ['bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300', Boxes],
  FINISHED: ['bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300', PackageCheck],
  CONSUMABLE: ['bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300', Wrench],
  FIXED_ASSET: ['bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300', Factory],
  TOOLS_FIXTURES: ['bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300', Wrench],
  MEASUREMENT_INSTRUMENT: ['bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300', Gauge],
  SERVICE_ITEM: ['bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300', ShieldCheck],
  PACKING_MATERIAL: ['bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300', PackagePlus],
  REPAIR_MAINTENANCE: ['bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300', Wrench],
  CNC_TOOLING: ['bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300', Cpu],
  VMC_TOOLING: ['bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300', Cpu],
  TOOLING: ['bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300', Tag],
  WASTAGE_SCRAP: ['bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300', RotateCcw]
}

const normalizeType = (t) => String(t || '').replace(/_/g, ' ')

export default function ItemCategories() {
  const navigate = useNavigate()
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formName, setFormName] = useState('')
  const [formType, setFormType] = useState(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [itemsByCategory, setItemsByCategory] = useState({})

  const ITEM_TYPE_OPTIONS = useMemo(() => [
    { value: 'RAW_MATERIAL', label: 'Raw Material', color: 'amber' },
    { value: 'SEMI_FINISHED', label: 'Semi Finished', color: 'violet' },
    { value: 'FINISHED', label: 'Finished Goods', color: 'emerald' },
    { value: 'CONSUMABLE', label: 'Consumable', color: 'cyan' },
    { value: 'FIXED_ASSET', label: 'Fixed Asset', color: 'blue' },
    { value: 'TOOLS_FIXTURES', label: 'Tools & Fixtures', color: 'amber' },
    { value: 'MEASUREMENT_INSTRUMENT', label: 'Measurement Instrument', color: 'cyan' },
    { value: 'SERVICE_ITEM', label: 'Service Item', color: 'violet' },
    { value: 'PACKING_MATERIAL', label: 'Packing Material', color: 'emerald' },
    { value: 'REPAIR_MAINTENANCE', label: 'Repair & Maintenance', color: 'rose' },
    { value: 'CNC_TOOLING', label: 'CNC Tooling', color: 'blue' },
    { value: 'VMC_TOOLING', label: 'VMC Tooling', color: 'cyan' },
    { value: 'TOOLING', label: 'Tooling', color: 'amber' },
    { value: 'WASTAGE_SCRAP', label: 'Wastage & Scrap', color: 'rose' }
  ], [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [catRes, itemRes] = await Promise.all([
        api.get('/item-categories'),
        api.get('/items', { params: { limit: 1000 } })
      ])
      setList(catRes.data.data || [])
      // Build category -> first itemType map
      const items = itemRes.data?.data || itemRes.data || []
      const map = {}
      items.forEach(item => {
        if (!item.category) return
        const cat = item.category.toUpperCase()
        // take first itemType if exists
        const type = (item.itemTypes?.length ?? 0) > 0 ? item.itemTypes[0] : ''
        map[cat] = type
      })
      setItemsByCategory(map)
    } catch (e) {
      toast.error('Failed to load categories')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filteredList = useMemo(() => {
    if (!search) return list
    const q = search.toLowerCase()
    return list.filter(c => c.name?.toLowerCase().includes(q))
  }, [list, search])

  const openAdd = () => {
    setEditingId(null)
    setFormName('')
    setFormType(null)
    setDropdownOpen(false)
    setModal(true)
  }

  const openEdit = (cat) => {
    setEditingId(cat.id)
    setFormName(cat.name || '')
    setFormType(cat.itemTypes?.[0] ?? null)
    setDropdownOpen(false)
    setModal(true)
  }

  const save = async () => {
    const name = formName.trim().toUpperCase()
    if (!name) return toast.error('Category name is required')
    if (formType === null) return toast.error('Material group is required')
    const tid = toast.loading(editingId ? 'Updating...' : 'Creating...')
    try {
      if (editingId) {
        await api.put(`/item-categories/${editingId}`, { name, itemTypes: formType ? [formType] : [] })
        toast.success('Category updated', { id: tid })
      } else {
        await api.post('/item-categories', { name, itemTypes: formType ? [formType] : [] })
        toast.success('Category created', { id: tid })
      }
      setModal(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Failed to save', { id: tid })
    }
  }

  const remove = async (id, name) => {
    if (!confirm(`Delete category "${name}"?`)) return
    try {
      await api.delete(`/item-categories/${id}`)
      toast.success('Category deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Delete failed')
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') save()
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="mb-6 bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/masters/items')}
              className="h-9 w-9 flex items-center justify-center rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all"
              title="Back to Items"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center shadow-md">
              <Layers size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-black text-gray-900 dark:text-white leading-tight tracking-tight">Category Management</h1>
              <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{list.length} Categories</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search categories..."
                className="pl-9 pr-3 h-9 text-xs rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-48 focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 outline-none transition-all"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X size={14} />
                </button>
              )}
            </div>
            <button onClick={load} className="h-9 w-9 flex items-center justify-center rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all" title="Refresh">
              <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button onClick={openAdd} className="h-9 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 hover:from-indigo-700 hover:to-indigo-800 shadow-md hover:shadow-lg transition-all">
              <Plus size={15} /> Add Category
            </button>
          </div>
        </div>
      </div>

      {/* Category List */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20"><Spinner /></div>
        ) : !filteredList.length ? (
          <div className="py-16">
            <Empty
              message={search ? 'No matching categories found' : 'No categories yet'}
              action={!search ? { label: 'Add your first category', onClick: openAdd } : undefined}
            />
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {filteredList.map((cat, idx) => (
              <div
                key={cat.id || idx}
                className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors group"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center flex-shrink-0">
                    <Tag size={15} className="text-indigo-500" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{cat.name}</p>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      {(() => {
                        const typeKey = itemsByCategory[cat.name.toUpperCase()]
                        if (!typeKey) return <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">No items assigned</span>
                        const badge = ITEM_TYPE_BADGES[typeKey]
                        const BadgeIcon = badge?.[1] || Tag
                        return (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${badge?.[0] || 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
                            <BadgeIcon size={10} />
                            {normalizeType(typeKey)}
                          </span>
                        )
                      })()}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => openEdit(cat)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-amber-50 dark:hover:bg-amber-500/10 text-amber-500 transition-colors"
                    title="Edit"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    onClick={() => remove(cat.id, cat.name)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-rose-50 dark:bg-rose-500/10 text-rose-500 transition-colors"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={editingId ? 'Edit Category' : 'Add Category'} size="sm">
        <div className="py-4 space-y-5">
          <div>
            <label className="label text-xs font-bold text-gray-600 dark:text-gray-400 mb-1.5 block">Category Name *</label>
            <input
              autoFocus
              value={formName}
              onChange={e => setFormName(e.target.value.toUpperCase())}
              onKeyDown={handleKeyDown}
              className="input-field text-sm font-bold uppercase"
              placeholder="Enter category name (e.g. RAW MATERIALS)"
            />
          </div>
          <div>
            <label className="label text-xs font-bold text-gray-600 dark:text-gray-400 mb-2 block">Material Group *</label>
            <div className="relative">
              <div
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer flex items-center justify-between"
              >
                {formType === null ? (
                  <span className="text-sm text-gray-400 dark:text-gray-500">Select material group...</span>
                ) : (
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-${ITEM_TYPE_OPTIONS.find(o => o.value === formType)?.color || 'gray'}-100 text-${ITEM_TYPE_OPTIONS.find(o => o.value === formType)?.color || 'gray'}-800 dark:bg-${ITEM_TYPE_OPTIONS.find(o => o.value === formType)?.color || 'gray'}-500/20 dark:text-${ITEM_TYPE_OPTIONS.find(o => o.value === formType)?.color || 'gray'}-300`}>
                    {ITEM_TYPE_OPTIONS.find(o => o.value === formType)?.label}
                  </span>
                )}
                <ChevronDown size={14} className={`ml-2 text-gray-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </div>
              {dropdownOpen && (
                <div className="mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg">
                  <div className="max-h-60 overflow-y-auto p-2 space-y-1">
                    {ITEM_TYPE_OPTIONS.map(opt => (
                      <label
                        key={opt.value}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-all ${formType === opt.value ? 'bg-indigo-50 dark:bg-indigo-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
                      >
                        <input
                          type="radio"
                          checked={formType === opt.value}
                          onChange={() => {
                            setFormType(opt.value)
                            setDropdownOpen(false)
                          }}
                          className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="flex items-center gap-2 flex-1">
                          <span className={`w-2 h-2 rounded-full bg-${opt.color}-500`} />
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{opt.label}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <button onClick={() => setModal(false)} className="px-6 py-2.5 text-sm font-bold text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors">
              Cancel
            </button>
            <button onClick={save} className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 text-white text-sm font-bold hover:from-indigo-700 hover:to-indigo-800 flex items-center gap-2 shadow-md transition-all">
              <Save size={15} />
              {editingId ? 'Update' : 'Create'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}