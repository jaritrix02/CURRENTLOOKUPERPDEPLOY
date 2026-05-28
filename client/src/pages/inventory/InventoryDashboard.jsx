import { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Boxes, ClipboardCheck, Factory, Package, PackageMinus, PackagePlus, Repeat2, Store } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/inventory/stores', label: 'Store Setup', description: 'Stores, locations, and stock points', group: 'Control', icon: Store, tone: 'violet', progress: 76 },
  { to: '/inventory/products', label: 'Current Stock', description: 'Stock availability and reorder position', group: 'Stock Desk', icon: Package, tone: 'emerald', progress: 88 },
  { to: '/inventory/item-opening', label: 'Item Opening', description: 'Central opening stock entry for all item categories', group: 'Stock Desk', icon: PackagePlus, tone: 'blue', progress: 84, module: 'inventory_item_opening' },
  { to: '/inventory/floor-stock', label: 'Floor Stock Opening', description: 'Raw and semi finished stock lying on shop floor', group: 'Stock Desk', icon: Factory, tone: 'amber', progress: 78, module: 'inventory_floor_stock' },
  { to: '/inventory/raw-material-stock', label: 'Raw Material Stock', description: 'Raw material stock from purchase receipt flow', group: 'Stock Desk', icon: PackagePlus, tone: 'cyan', progress: 86, module: 'inventory_raw_stock' },
  { to: '/inventory/semi-finished-stock', label: 'Semi Finished Stock', description: 'Intermediate production stock by store and batch', group: 'Stock Desk', icon: Boxes, tone: 'violet', progress: 78, module: 'inventory_semi_finished_stock' },
  { to: '/inventory/finished-goods-stock', label: 'Finished Goods Stock', description: 'Dispatch-ready finished goods stock summary', group: 'Stock Desk', icon: PackageMinus, tone: 'emerald', progress: 82, module: 'inventory_finished_stock' },
  { to: '/inventory/stock-requests', label: 'Stock Requests', description: 'Approve or reject internal stock demands', group: 'Movement', icon: ClipboardCheck, tone: 'blue', progress: 80, module: 'inventory_movements' },
  { to: '/inventory/movements/in', label: 'Stock IN', description: 'Inward stock entries by receipt and demand', group: 'Movement', icon: ArrowDownLeft, tone: 'emerald', progress: 80, module: 'inventory_movements' },
  { to: '/inventory/movements/out', label: 'Stock OUT', description: 'Outward issue entries against approved demand', group: 'Movement', icon: ArrowUpRight, tone: 'rose', progress: 80, module: 'inventory_movements' },
  { to: '/inventory/movements', label: 'Stock Ledger', description: 'Material movement history and audit', group: 'Stock Desk', icon: Repeat2, tone: 'cyan', progress: 80 },
  { to: '/qc/incoming-inspection', label: 'Incoming Inspection', description: 'Store inward verification and certificate', group: 'Stock Desk', icon: PackageMinus, tone: 'amber', progress: 68, module: 'qc_raw_material' }
]

export default function InventoryDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/products').catch(() => ({ data: { data: [] } })),
      api.get('/stores').catch(() => ({ data: { data: [] } })),
      api.get('/movements').catch(() => ({ data: { data: [] } }))
    ]).then(([productRes, storeRes, movementRes]) => {
      const products = productRes.data.data || []
      const stores = storeRes.data.data || []
      const movements = movementRes.data.data || []
      const today = new Date().toISOString().slice(0, 10)
      const getQty = item => Number(item.quantity ?? item.currentQty ?? 0)
      const getMinStock = item => Number(item.item?.minStockLevel ?? item.minStock ?? 0)

      setStats([
        { label: 'Total SKUs', value: products.length, hint: 'Stock items', icon: Boxes, tone: 'blue' },
        { label: 'Low Stock', value: products.filter(item => getQty(item) > 0 && getMinStock(item) > 0 && getQty(item) <= getMinStock(item)).length, hint: 'Reorder needed', icon: PackageMinus, tone: 'amber' },
        { label: 'Out Of Stock', value: products.filter(item => getQty(item) <= 0).length, hint: 'Critical stock', icon: PackageMinus, tone: 'rose' },
        { label: 'Stores', value: stores.length, hint: 'Stock locations', icon: Store, tone: 'violet' },
        { label: 'Movements', value: movements.length, hint: 'Ledger rows', icon: Repeat2, tone: 'cyan' },
        { label: 'Today Moves', value: movements.filter(item => item.createdAt?.slice(0, 10) === today).length, hint: 'Current date', icon: PackagePlus, tone: 'emerald' }
      ])

      setActivity(movements.slice(0, 5).map(move => ({
        label: move.type || 'Stock Movement',
        detail: `${move.itemName || move.product?.name || 'Item'} - ${move.quantity || 0}`,
        tone: ['IN', 'GRN'].includes(move.type) ? 'emerald' : 'amber'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Inventory Command Center"
      subtitle="Stock control, stores, item masters, ledger movement, and reorder visibility."
      eyebrow="Supply Chain"
      icon={Package}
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
