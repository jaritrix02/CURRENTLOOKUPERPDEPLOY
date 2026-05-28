import { useEffect, useState } from 'react'
import { ClipboardList, FileCheck2, FileText, GitCompareArrows, ReceiptText, RotateCcw, ShoppingCart, Truck, UsersRound } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'

const links = [
  { to: '/purchase/indent', label: 'Material Acquisition', description: 'Raise and approve material demand', group: 'Demand', icon: FileText, tone: 'blue', progress: 78 },
  { to: '/purchase/indent/approvals', label: 'Indent Approval Desk', description: 'Approve, reject, reopen, and delete pending material indents', group: 'Demand', icon: FileCheck2, tone: 'emerald', progress: 80 },
  { to: '/purchase/orders', label: 'Purchase Order Registry', description: 'PO creation, approval, and vendor commitment', group: 'Procurement', icon: ShoppingCart, tone: 'violet', progress: 82 },
  { to: '/purchase/quotation-comparison', label: 'Quotation Comparison', description: 'Compare vendor quotations item-wise before approval', group: 'Procurement', icon: GitCompareArrows, tone: 'amber', progress: 70 },
  { to: '/purchase/tracking', label: 'PO Tracker', description: 'Track purchase order status and follow-up', group: 'Procurement', icon: Truck, tone: 'cyan', progress: 74 },
  { to: '/purchase/gate-pass', label: 'Purchase Gate Pass', description: 'Material gate entry against approved purchase orders', group: 'Receiving', icon: Truck, tone: 'amber', progress: 76 },
  { to: '/purchase/grn', label: 'GRN', description: 'Gate pass ke baad item-wise goods receipt verification', group: 'Receiving', icon: ClipboardList, tone: 'cyan', progress: 78 },
  { to: '/purchase/bills', label: 'Vendor Bills', description: 'Supplier invoice and payment readiness', group: 'Finance', icon: ReceiptText, tone: 'amber', progress: 66 },
  { to: '/purchase/returns', label: 'Purchase Returns', description: 'Return rejected or excess material', group: 'Finance', icon: RotateCcw, tone: 'rose', progress: 58 },
  { to: '/partners/vendors', label: 'Vendor Directory', description: 'Supplier records and compliance details', group: 'Masters', icon: UsersRound, tone: 'cyan', progress: 80 }
]

export default function PurchaseModuleDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/indents').catch(() => ({ data: { data: [] } })),
      api.get('/purchase-orders').catch(() => ({ data: { data: [] } })),
      api.get('/vendors').catch(() => ({ data: { data: [] } })),
      api.get('/grn').catch(() => ({ data: { data: [] } }))
    ]).then(([indRes, poRes, vendorRes, grnRes]) => {
      const indents = indRes.data.data || []
      const purchaseOrders = poRes.data.data || []
      const grns = grnRes.data.data || []
      const approvedValue = purchaseOrders
        .filter(po => po.status === 'APPROVED')
        .reduce((sum, po) => sum + Number(po.totalAmount || 0), 0)

      setStats([
        { label: 'Total Indents', value: indents.length, hint: 'Material requests', icon: FileText, tone: 'blue' },
        { label: 'Pending Indents', value: indents.filter(item => item.status === 'PENDING').length, hint: 'Needs approval', icon: FileCheck2, tone: 'amber' },
        { label: 'Total POs', value: purchaseOrders.length, hint: 'Purchase orders', icon: ShoppingCart, tone: 'violet' },
        { label: 'Approved POs', value: purchaseOrders.filter(po => po.status === 'APPROVED').length, hint: 'Committed orders', icon: FileCheck2, tone: 'emerald' },
        { label: 'GRNs', value: grns.length, hint: 'Goods receipts', icon: ClipboardList, tone: 'cyan' },
        { label: 'Vendors', value: vendorRes.data.data?.length || 0, hint: 'Supplier master', icon: UsersRound, tone: 'cyan' },
        { label: 'Approved Spend', value: `Rs. ${(approvedValue / 100000).toFixed(1)}L`, hint: 'PO value', icon: ReceiptText, tone: 'amber' }
      ])

      setActivity(purchaseOrders.slice(0, 5).map(po => ({
        label: po.poNumber || po.orderNo || 'Purchase Order',
        detail: `${po.status || 'OPEN'} - ${po.vendorName || po.vendor?.name || 'Vendor'}`,
        tone: po.status === 'APPROVED' ? 'emerald' : po.status === 'PENDING' ? 'amber' : 'blue'
      })))
    }).finally(() => setLoading(false))
  }, [])

  return (
    <ModuleCommandDashboard
      title="Procurement Control"
      subtitle="Material indents, purchase orders, goods receipts, vendor bills, and procurement tracking."
      eyebrow="Supply Chain"
      icon={ShoppingCart}
      accent="amber"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
