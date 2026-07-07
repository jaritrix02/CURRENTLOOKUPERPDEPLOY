import { useEffect, useState } from 'react'
import { BadgeIndianRupee, CalendarDays, CheckCircle2, ClipboardList, Clock, PackageCheck, Printer, ShoppingBag, Tag, TrendingUp, Truck, UsersRound } from 'lucide-react'
import api from '../../services/api'
import { ModuleCommandDashboard } from '../../components/ui'
import { socket } from '../../services/socket'

const money = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`

const links = [
  { to: '/sales/orders', label: 'Order Register', description: 'Customer sales order entry and order book', group: 'Order Desk', icon: ShoppingBag, tone: 'emerald', progress: 84 },
  { to: '/sales/approval', label: 'Order Approval', description: 'Approve or hold open sales orders', group: 'Order Desk', icon: CheckCircle2, tone: 'blue', progress: 78 },
  { to: '/sales/scheduling', label: 'Order Scheduling', description: 'Production start, due date, and dispatch plan', group: 'Planning', icon: CalendarDays, tone: 'cyan', progress: 72 },
  { to: '/sales/print', label: 'SO Print Center', description: 'Sales order level print output', group: 'Documents', icon: Printer, tone: 'violet', progress: 68 },
  { to: '/sales/packing', label: 'Packing List', description: 'Packing detail and packing list print', group: 'Dispatch', icon: PackageCheck, tone: 'emerald', progress: 70 },
  { to: '/sales/labels', label: 'Dispatch Labels', description: 'Label copy, size, and print center', group: 'Dispatch', icon: Tag, tone: 'amber', progress: 64 },
  { to: '/sales/dispatch', label: 'Dispatch Desk', description: 'Transport, vehicle, e-way bill, and dispatch close', group: 'Dispatch', icon: Truck, tone: 'blue', progress: 62 },
  { to: '/partners/customers', label: 'Customer Registry', description: 'Customer master and business profile', group: 'Partners', icon: UsersRound, tone: 'blue', progress: 76 },
  { to: '/inventory/products', label: 'Ready Stock', description: 'Stock availability before dispatch commitment', group: 'Fulfillment', icon: PackageCheck, tone: 'cyan', progress: 72 },
  { to: '/sales/tracking', label: 'Sales Tracking', description: 'Pipeline, customer, and order analysis', group: 'Reports', icon: ClipboardList, tone: 'violet', progress: 66 }
]

export default function SalesDashboard({ hideHeader = false }) {
  const [stats, setStats] = useState([])
  const [activity, setActivity] = useState([])
  const [loading, setLoading] = useState(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await api.get('/dashboard/sales')
      const data = res.data.data || {}
      const overview = data.overview || {}
      const recentOrders = data.lists?.recentOrders || []

      setStats([
        { label: 'Total Orders', value: overview.totalOrders || 0, hint: 'Order book', icon: ShoppingBag, tone: 'emerald' },
        { label: 'Open Pipeline', value: overview.openOrders || 0, hint: 'In process', icon: TrendingUp, tone: 'blue' },
        { label: 'Ready Dispatch', value: overview.readyToDispatch || 0, hint: 'Can move', icon: PackageCheck, tone: 'cyan' },
        { label: 'Overdue', value: overview.overdueOrders || 0, hint: 'Needs follow-up', icon: Clock, tone: 'rose' },
        { label: 'Fulfillment', value: `${overview.fulfillmentRate || 0}%`, hint: 'Closed/dispatch', icon: CheckCircle2, tone: 'emerald' },
        { label: 'Booked Value', value: money(overview.bookedValue), hint: 'Sales value', icon: BadgeIndianRupee, tone: 'amber' }
      ])

      setActivity(recentOrders.slice(0, 5).map(order => ({
        label: order.orderNo || 'Sales Order',
        detail: `${order.status || 'OPEN'} - ${order.customerName || 'Customer'}`,
        tone: ['DISPATCHED', 'CLOSED', 'READY_TO_DISPATCH'].includes(order.status) ? 'emerald' : order.status === 'ON_HOLD' ? 'rose' : 'blue'
      })))
    } catch (error) {
      setStats([])
      setActivity([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    socket.on('sales:updated', loadData)
    return () => socket.off('sales:updated', loadData)
  }, [])

  return (
    <ModuleCommandDashboard
      title="Sales Command Center"
      subtitle="Order pipeline, dispatch readiness, customer registry, and sales performance."
      eyebrow="Sales"
      icon={TrendingUp}
      accent="emerald"
      stats={stats}
      links={links}
      activity={activity}
      loading={loading}
      hideHeader={hideHeader}
      showRail={false}
    />
  )
}
