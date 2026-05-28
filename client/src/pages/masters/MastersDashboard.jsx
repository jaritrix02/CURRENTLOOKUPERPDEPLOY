import { useEffect, useState } from 'react'
import { Boxes, Building, Cpu, Factory, FileText, Gauge, Globe, MapPin, Package, PackagePlus, Percent, RotateCcw, Ruler, Settings2, ShieldCheck, Tags, Wrench } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/masters/items', label: 'Item Master', description: 'Unified item registry and classifications', group: 'Item Masters', icon: Boxes, tone: 'blue', progress: 84 },
  { to: '/masters/raw-materials', label: 'Raw Materials', description: 'Raw material master and technical details', group: 'Item Masters', icon: Package, tone: 'amber', progress: 78 },
  { to: '/masters/semi-finished', label: 'Semi Finished', description: 'SFG item master and conversion control', group: 'Item Masters', icon: Settings2, tone: 'violet', progress: 68 },
  { to: '/masters/finished', label: 'Finished Goods', description: 'FG master and dispatch-ready products', group: 'Item Masters', icon: Tags, tone: 'emerald', progress: 80 },
  { to: '/masters/consumables', label: 'Consumables', description: 'Consumable and maintenance item master', group: 'Item Masters', icon: Wrench, tone: 'cyan', progress: 66 },
  { to: '/masters/fixed-assets', label: 'Fixed Assets', description: 'Capital assets and long-life equipment records', group: 'Asset & Tools', icon: Factory, tone: 'blue', progress: 64 },
  { to: '/masters/tools-fixtures', label: 'Tools & Fixtures', description: 'Reusable production tools and fixture records', group: 'Asset & Tools', icon: Wrench, tone: 'amber', progress: 64 },
  { to: '/masters/measurement-instruments', label: 'Measurement Instruments', description: 'Gauges, meters, and calibration instruments', group: 'Asset & Tools', icon: Gauge, tone: 'cyan', progress: 64 },
  { to: '/masters/service-items', label: 'Service Items', description: 'Service purchase item registry', group: 'Asset & Tools', icon: ShieldCheck, tone: 'violet', progress: 64 },
  { to: '/masters/packing-materials', label: 'Packing Material', description: 'Packing, labels, bags, and carton master', group: 'Production Support', icon: PackagePlus, tone: 'emerald', progress: 66 },
  { to: '/masters/repair-maintenance', label: 'Repair & Maintenance', description: 'Repair spares and maintenance consumables', group: 'Production Support', icon: Wrench, tone: 'rose', progress: 66 },
  { to: '/masters/cnc-tooling', label: 'CNC Tooling', description: 'CNC tools, inserts, and machining aids', group: 'Tooling', icon: Cpu, tone: 'blue', progress: 62 },
  { to: '/masters/vmc-tooling', label: 'VMC Tooling', description: 'VMC cutters, holders, and accessories', group: 'Tooling', icon: Cpu, tone: 'cyan', progress: 62 },
  { to: '/masters/tooling', label: 'Tooling', description: 'General tooling registry', group: 'Tooling', icon: Tags, tone: 'amber', progress: 62 },
  { to: '/masters/wastage-scrap', label: 'Wastage & Scrap', description: 'Scrap, wastage, and recoverable residue', group: 'Production Support', icon: RotateCcw, tone: 'rose', progress: 60 },
  { to: '/masters/units', label: 'Units', description: 'Unit of measurement setup', group: 'Configuration', icon: Ruler, tone: 'amber', progress: 72 },
  { to: '/masters/gst', label: 'GST Rates', description: 'Tax rate configuration', group: 'Configuration', icon: Percent, tone: 'violet', progress: 64 },
  { to: '/masters/terms', label: 'Terms', description: 'Commercial terms and conditions', group: 'Configuration', icon: FileText, tone: 'cyan', progress: 62 },
  { to: '/masters/countries', label: 'Countries', description: 'Global country master', group: 'Location', icon: Globe, tone: 'blue', progress: 100 },
  { to: '/masters/states', label: 'States', description: 'Regional state/province master', group: 'Location', icon: MapPin, tone: 'amber', progress: 100 },
  { to: '/masters/cities', label: 'Cities', description: 'City and locality master', group: 'Location', icon: Building, tone: 'emerald', progress: 100 }
]

export default function MastersDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/items').catch(() => ({ data: { data: [] } })),
      api.get('/units').catch(() => ({ data: { data: [] } })),
      api.get('/gst').catch(() => ({ data: { data: [] } }))
    ]).then(([itemRes, unitRes, gstRes]) => {
      const items = itemRes.data.data || []
      setStats([
        { label: 'Total Items', value: items.length, hint: 'Item registry', icon: Boxes, tone: 'blue' },
        { label: 'Raw Materials', value: items.filter(item => item.itemType === 'RAW_MATERIAL').length, hint: 'RM master', icon: Package, tone: 'amber' },
        { label: 'Semi Finished', value: items.filter(item => item.itemType === 'SEMI_FINISHED').length, hint: 'SFG master', icon: Settings2, tone: 'violet' },
        { label: 'Finished Goods', value: items.filter(item => item.itemType === 'FINISHED').length, hint: 'FG master', icon: Tags, tone: 'emerald' },
        { label: 'Support Items', value: items.filter(item => ['CONSUMABLE', 'PACKING_MATERIAL', 'REPAIR_MAINTENANCE', 'WASTAGE_SCRAP'].includes(item.itemType)).length, hint: 'Consumable, packing, scrap', icon: PackagePlus, tone: 'cyan' },
        { label: 'Tools & Assets', value: items.filter(item => ['FIXED_ASSET', 'TOOLS_FIXTURES', 'MEASUREMENT_INSTRUMENT', 'CNC_TOOLING', 'VMC_TOOLING', 'TOOLING'].includes(item.itemType)).length, hint: 'Asset and tooling master', icon: Factory, tone: 'blue' },
        { label: 'Units', value: unitRes.data.data?.length || 0, hint: 'UOM setup', icon: Ruler, tone: 'amber' },
        { label: 'GST Rates', value: gstRes.data.data?.length || 0, hint: 'Tax setup', icon: Percent, tone: 'violet' }
      ])

      setActivity(items.slice(0, 5).map(item => ({
        label: item.name || item.itemName || item.code || 'Item',
        detail: item.itemType || item.category || 'Master record',
        tone: 'blue'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Masters Command Center"
      subtitle="Item, unit, GST, terms, location, and core configuration control."
      eyebrow="Operational Registry"
      icon={Boxes}
      accent="cyan"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
