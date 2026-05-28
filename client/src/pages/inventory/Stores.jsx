import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Warehouse, Plus, Search, RotateCcw, 
  Settings, Package, Database, Shield, 
  ChevronRight, ArrowRight, X, Info
} from 'lucide-react'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, SearchableSelect, RecordPagination, RecordSearchFilter, useRecordPagination, RECORDS_MUTATED_EVENT } from '../../components/ui'

const STORE_TYPE_OPTIONS = [
  { label: 'Raw Material Store', value: 'RAW_MATERIAL', tone: 'blue' },
  { label: 'Semi Finished Store', value: 'SEMI_FINISHED_1', tone: 'indigo' },
  { label: 'Finished Goods Store', value: 'FINISHED', tone: 'emerald' },
  { label: 'Shop Floor Location', value: 'FLOOR', tone: 'purple' },
  { label: 'Consumable Artifacts', value: 'CONSUMABLE', tone: 'cyan' },
  { label: 'Fixed Asset Artifacts', value: 'FIXED_ASSET', tone: 'slate' },
  { label: 'Tools & Fixtures Artifacts', value: 'TOOLS_FIXTURES', tone: 'amber' },
  { label: 'Measurement Instrument Artifacts', value: 'MEASUREMENT_INSTRUMENT', tone: 'blue' },
  { label: 'Service Item Artifacts', value: 'SERVICE_ITEM', tone: 'indigo' },
  { label: 'Packing Material Artifacts', value: 'PACKING_MATERIAL', tone: 'emerald' },
  { label: 'Repair & Maintenance Artifacts', value: 'REPAIR_MAINTENANCE', tone: 'rose' },
  { label: 'CNC Tooling Artifacts', value: 'CNC_TOOLING', tone: 'purple' },
  { label: 'VMC Tooling Artifacts', value: 'VMC_TOOLING', tone: 'cyan' },
  { label: 'Tooling Artifacts', value: 'TOOLING', tone: 'amber' },
  { label: 'Wastage & Scrap Artifacts', value: 'WASTAGE_SCRAP', tone: 'rose' }
]

const storeTypeLabel = Object.fromEntries([
  ...STORE_TYPE_OPTIONS.map(option => [option.value, option.label]),
  ['SEMI_FINISHED_2', 'Semi Finished Store']
])

const storeTypeTone = Object.fromEntries(STORE_TYPE_OPTIONS.map(option => [option.value, option.tone]))

export default function Stores() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ storeName:'', storeType:'RAW_MATERIAL', floorLocation:'' })
  const [editing, setEditing] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)

  const load = () => api.get('/stores').then(r => setList(r.data.data)).finally(()=>setLoading(false))
  useEffect(() => { load() }, [])

  useEffect(() => {
    const handler = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || '')
      if (!endpoint.includes('/stores')) return
      event.preventDefault()
      load()
    }
    window.addEventListener(RECORDS_MUTATED_EVENT, handler)
    return () => window.removeEventListener(RECORDS_MUTATED_EVENT, handler)
  }, [])

  const save = async () => {
    const tid = toast.loading('Synchronizing Configuration...')
    try {
      if (!form.storeName) throw new Error('Identity required')
      if (editing) await api.put(`/stores/${editing}`, form)
      else await api.post('/stores', form)
      toast.success('Warehouse Established Successfully', { id: tid })
      setModal(false); load()
    } catch(e) { toast.error(e.response?.data?.message || e.message || 'Configuration Failure', { id: tid }) }
  }

  const filteredList = useMemo(() => list.filter(s => {
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(s.id)
    return matchesExcel
  }), [list, recordFilterIds])

  const pagination = useRecordPagination(filteredList, {
    resetKey: JSON.stringify({ recordFilterIds })
  })

  return (
    <div className="animate-fade-in space-y-8 pb-12">
      <PageHeader 
        title="Warehouse Infrastructure" 
        subtitle="Strategic management of physical storage locations and inventory segregation centers."
        icon={<Warehouse size={28} className="text-blue-600" />}
        actions={<button className="btn-primary" onClick={() => { setForm({storeName:'',storeType:'RAW_MATERIAL',floorLocation:''}); setEditing(null); setModal(true) }}><Plus size={16} /> Establish Center</button>} 
      />

      {/* Premium Search Infrastructure */}
      <div className="card p-5 flex flex-col md:flex-row gap-6 items-end bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200 dark:border-white/5 shadow-xl">
        <div className="flex-1">
          <RecordSearchFilter
            label="Warehouse Search"
            records={list}
            getLabel={s => `${s.storeCode || ''} - ${s.storeName || ''} - ${s.floorLocation || 'No Location'} - ${storeTypeLabel[s.storeType] || s.storeType || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Warehouses"
          />
        </div>
        <button onClick={() => { setRecordFilterIds(null) }} className="btn-secondary py-2.5 px-6"><RotateCcw size={16}/></button>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-left">
              <thead className="table-head">
                <tr>
                  {['Warehouse Code', 'Warehouse Name', 'Classification', 'Floor Location', 'Current Stock', 'Batches', 'Actions'].map(h => (
                    <th key={h} className="table-th uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {pagination.pageRecords.length === 0 ? (
                  <tr><td colSpan={7}><Empty /></td></tr>
                ) : pagination.pageRecords.map(s => (
                  <tr key={s.id} data-record-id={s.id} className="transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5">
                    <td className="px-6 py-4 font-mono text-xs font-black uppercase tracking-widest text-blue-600">{s.storeCode}</td>
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">{s.storeName}</td>
                    <td className="px-6 py-4">
                      <Badge variant={storeTypeTone[s.storeType] || 'indigo'}>
                        {storeTypeLabel[s.storeType] || s.storeType?.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        {s.floorLocation || 'Not mapped'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm font-black text-slate-900 dark:text-white">{Number(s.stockQuantity || 0).toLocaleString()}</span>
                      <span className="ml-2 text-[9px] font-black uppercase tracking-widest text-slate-500">units</span>
                    </td>
                    <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500">{s.stockBatches || 0} active batches</td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => { setForm({storeName:s.storeName,storeType:s.storeType,floorLocation:s.floorLocation || ''}); setEditing(s.id); setModal(true) }} className="rounded-xl bg-slate-100 p-2 text-slate-500 shadow-sm transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5"><Settings size={14}/></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="warehouse records"
          />
        </div>
      )}

      {/* CONFIGURATION MODAL */}
      <Modal open={modal} onClose={()=>setModal(false)} title={editing?'Refine Center Parameters':'Establish New Infrastructure Center'} size="sm">
        <div className="space-y-8">
          <div className="p-6 bg-blue-600/5 rounded-3xl border border-blue-500/10">
            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2"><Info size={14}/> Architectural Context</p>
            <p className="text-[11px] font-bold text-slate-500 leading-relaxed">Unique warehouse identities are used for physical item segregation and batch genealogy tracking.</p>
          </div>

          <div className="space-y-6">
            <div><label className="label">Official Center Designation *</label><input className="input-field font-black uppercase" value={form.storeName} onChange={e=>setForm(p=>({...p,storeName:e.target.value.toUpperCase()}))} placeholder="E.G. RAW MATERIAL MAIN" /></div>
            <div>
              <label className="label">Infrastructural Classification *</label>
              <SearchableSelect 
                options={STORE_TYPE_OPTIONS}
                value={form.storeType}
                onChange={v => setForm(p => ({...p, storeType: v}))}
              />
            </div>
            <div>
              <label className="label">Floor / Location</label>
              <input
                className="input-field font-black uppercase"
                value={form.floorLocation}
                onChange={e => setForm(p => ({ ...p, floorLocation: e.target.value.toUpperCase() }))}
                placeholder="E.G. SHOP FLOOR A / FIRST FLOOR RACK 01"
              />
              <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Floor, rack, bay ya physical location yaha map karein.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-8 border-t dark:border-white/5">
            <button className="text-xs font-black text-slate-500 uppercase tracking-widest hover:text-slate-900 dark:hover:text-white px-8" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary min-w-[200px] shadow-lg shadow-blue-500/20" onClick={save}>{editing ? 'REFINE CENTER' : 'ESTABLISH CENTER'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
