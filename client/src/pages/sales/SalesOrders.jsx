import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ShoppingBag, Plus, Search, RotateCcw, 
  TrendingUp, Package, Clock, ShieldCheck, 
  Eye, Edit3, Trash2, ChevronRight, 
  X, Info, Download, Zap, DollarSign, User,
  Calendar, CheckCircle2, XCircle, AlertTriangle, MoreVertical, Printer
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { Modal, Badge, PageHeader, Spinner, Empty, SearchableSelect, ExcelFilter, FormRow, CalendarPicker, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter, LockedTodayField } from '../../components/ui'
import { socket } from '../../services/socket'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV } from '../../utils/exportUtils'

const STATUS_OPTIONS = ['OPEN', 'CONFIRMED', 'IN_PRODUCTION', 'READY_TO_DISPATCH', 'DISPATCHED', 'CLOSED', 'ON_HOLD']
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const CHANNEL_OPTIONS = ['DIRECT', 'DEALER', 'EXPORT', 'ONLINE']

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const formatCurrency = (value) => currency.format(Number(value || 0))
const formatDate = (value) => {
  if (!value) return '-'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

const todayValue = () => new Date().toISOString().slice(0, 10)

const blankForm = () => ({
  customerId: '',
  productId: '',
  customerName: '',
  customerCode: '',
  productName: '',
  quantity: 1,
  unitPrice: 0,
  orderDate: todayValue(),
  dueDate: '',
  status: 'OPEN',
  priority: 'MEDIUM',
  channel: 'DIRECT',
  assignedTo: '',
  remarks: '',
})

export default function SalesOrders() {
  const { canWrite, canExecute } = usePermissions('sales_orders')
  const [orders, setOrders] = useState([])
  const [customers, setCustomers] = useState([])
  const [saleItems, setSaleItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm())

  const loadOrders = async () => {
    setLoading(true)
    try {
      const res = await api.get('/sales-orders')
      setOrders(res.data.data || [])
    } catch (error) {
      toast.error('Sales Ledger Sync Failure')
    } finally {
      setLoading(false)
    }
  }

  const loadReferences = async () => {
    const [customerRes, itemRes] = await Promise.allSettled([
      api.get('/customers'),
      api.get('/items', { params: { type: 'FINISHED' } })
    ])
    setCustomers(customerRes.status === 'fulfilled' ? (customerRes.value.data.data || []) : [])
    setSaleItems(itemRes.status === 'fulfilled' ? (itemRes.value.data.data || []) : [])
  }

  useEffect(() => {
    loadOrders()
    loadReferences()
    socket.on('sales:updated', loadOrders)
    return () => socket.off('sales:updated', loadOrders)
  }, [])

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const s = search.toLowerCase();
      const matchesSearch = !s || order.orderNo?.toLowerCase().includes(s) || order.customerName?.toLowerCase().includes(s) || order.productName?.toLowerCase().includes(s)
      const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(order.id)
      return matchesSearch && matchesStatus && matchesExcel
    })
  }, [orders, search, statusFilter, recordFilterIds])
  const orderPagination = useRecordPagination(filteredOrders, {
    resetKey: JSON.stringify({ search, statusFilter, recordFilterIds })
  })

  const summary = useMemo(() => {
    return filteredOrders.reduce((acc, order) => {
      acc.total += 1
      acc.value += Number(order.totalAmount || 0)
      if (order.status === 'READY_TO_DISPATCH') acc.ready += 1
      if (order.status === 'ON_HOLD') acc.hold += 1
      return acc
    }, { total: 0, value: 0, ready: 0, hold: 0 })
  }, [filteredOrders])

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const customerOptions = useMemo(() => customers.map((customer) => ({
    label: customer.companyName || customer.customerName || 'Unnamed Customer',
    value: customer.id,
    subLabel: [
      customer.customerCode || customer.code || customer.id?.slice(0, 8),
      customer.city,
      customer.state,
      customer.type
    ].filter(Boolean).join(' / ')
  })), [customers])

  const productOptions = useMemo(() => saleItems.map((item) => ({
    label: `${item.itemCode || ''} - ${item.itemName || item.productName || ''}`.trim(),
    value: item.id,
    subLabel: [item.itemType?.replace(/_/g, ' '), item.unit?.unitCode, item.gst?.hsnCode].filter(Boolean).join(' / ')
  })), [saleItems])

  const selectCustomer = (customerId) => {
    const customer = customers.find(entry => entry.id === customerId)
    setForm(prev => ({
      ...prev,
      customerId,
      customerName: (customer?.companyName || customer?.customerName || '').toUpperCase(),
      customerCode: (customer?.customerCode || customer?.code || customer?.id?.slice(0, 8) || '').toUpperCase()
    }))
  }

  const selectProduct = (productId) => {
    const item = saleItems.find(entry => entry.id === productId)
    setForm(prev => ({
      ...prev,
      productId,
      productName: (item?.itemName || item?.productName || '').toUpperCase()
    }))
  }

  const handleExport = () => {
    const headers = [
      { label: 'ORDER NO', key: 'orderNo' },
      { label: 'CUSTOMER', key: 'customerName' },
      { label: 'PRODUCT', key: 'productName' },
      { label: 'QUANTITY', key: 'quantity' },
      { label: 'TOTAL AMOUNT', key: 'totalAmount' },
      { label: 'STATUS', key: 'status' }
    ]
    exportToCSV(filteredOrders, 'Sales_Portfolio_Archive', headers)
    toast.success('Sales Ledger Exported')
  }

  const saveOrder = async () => {
    const tid = toast.loading('Synchronizing Transaction...')
    try {
      const payload = { ...form, quantity: Number(form.quantity), unitPrice: Number(form.unitPrice) }
      if (editingId) await api.put(`/sales-orders/${editingId}`, payload)
      else await api.post('/sales-orders', payload)
      toast.success('Sales Ledger Updated', { id: tid }); setModal(false); loadOrders()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Transaction Failure', { id: tid })
    }
  }

  return (
    <div className="animate-fade-in space-y-10 pb-20 h-full overflow-y-auto custom-scrollbar">
      <PageHeader 
        title="Sales Orders Portfolio" 
        subtitle="Manage customer acquisition, revenue fulfillment, and strategic dispatch pipelines."
        icon={<ShoppingBag size={28} className="text-blue-600" />}
        actions={<>
          <div className="w-64">
            <ExcelFilter
              placeholder="All Lifecycle States"
              options={STATUS_OPTIONS.map(s => ({ label: s.replace(/_/g, ' '), value: s }))}
              value={statusFilter === 'ALL' ? '' : statusFilter}
              onChange={v => setStatusFilter(v || 'ALL')}
              multiple={false}
            />
          </div>
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={() => { setEditingId(null); setForm(blankForm()); setModal(true); }}><Plus size={16} /> Raise sales order</button>}
        </>} 
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {[
          { l: 'Open Portfolio', v: summary.total, i: <ShoppingBag size={20}/>, c: 'blue' },
          { l: 'Ledger Value', v: formatCurrency(summary.value), i: <TrendingUp size={20}/>, c: 'indigo' },
          { l: 'Ready Dispatch', v: summary.ready, i: <Package size={20}/>, c: 'emerald' },
          { l: 'Pipeline Holds', v: summary.hold, i: <Clock size={20}/>, c: 'rose' }
        ].map((stat, i) => (
          <motion.div key={i} initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay: i * 0.1 }}
            className="card p-8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl relative overflow-hidden group"
          >
            <div className={`absolute -right-4 -bottom-4 w-32 h-32 bg-${stat.c}-500/10 rounded-full blur-3xl`} />
            <div className="flex justify-between items-start relative z-10">
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">{stat.l}</p>
              <div className={`p-3 rounded-2xl bg-${stat.c}-600/10 text-${stat.c}-600 shadow-sm`}>{stat.i}</div>
            </div>
            <p className="mt-6 text-4xl font-black text-slate-900 dark:text-white relative z-10 tracking-tighter">{stat.v}</p>
          </motion.div>
        ))}
      </div>

      <div className="card p-6 flex flex-col md:flex-row gap-6 items-end bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl">
        <div className="flex-1">
          <RecordSearchFilter
            label="Sales Order Search"
            records={orders}
            getLabel={order => `${order.orderNo || ''} - ${order.customerName || ''} - ${order.productName || ''} - ${order.status || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Orders"
          />
        </div>
        <button onClick={() => {setSearch(''); setStatusFilter('ALL'); setRecordFilterIds(null);}} className="btn-secondary py-3.5 px-8 transition-all hover:bg-slate-100"><RotateCcw size={16}/></button>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="table-head">
                <tr>
                  {['Identity','Acquisition Detail','Commodity','Timeline','Pricing','Priority','Lifecycle','Actions'].map(h => (
                    <th key={h} className="table-th text-white uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <AnimatePresence>
                  {filteredOrders.length === 0 ? (
                    <tr><td colSpan={8}><Empty /></td></tr>
                  ) : orderPagination.pageRecords.map((order, idx) => (
                    <motion.tr 
                      key={order.id} 
                      data-record-id={order.id}
                      initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }} transition={{ delay: idx * 0.02 }}
                      className="group hover:bg-blue-50/40 dark:hover:bg-blue-600/5 transition-all duration-300"
                    >
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className="text-[12px] font-black text-blue-600 tracking-widest leading-none">{order.orderNo}</span>
                          <span className="text-[9px] font-black text-slate-400 uppercase mt-2 tracking-[0.2em]">{order.channel || 'DIRECT'}</span>
                        </div>
                      </td>
                      <td className="py-6">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-black text-slate-900 dark:text-white uppercase leading-none">{order.customerName}</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase mt-2 tracking-tighter">ID: {order.customerCode || 'UNCODED'}</span>
                        </div>
                      </td>
                      <td className="py-6">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase leading-none">{order.productName}</span>
                          <span className="text-[9px] font-black text-blue-600 uppercase mt-2 tracking-widest">{order.quantity} UNITS</span>
                        </div>
                      </td>
                      <td className="py-6">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black text-slate-900 dark:text-white uppercase leading-none tracking-tighter flex items-center gap-2"><Clock size={10} className="text-amber-500"/> {formatDate(order.dueDate)}</span>
                          <span className="text-[8px] font-bold text-slate-400 uppercase mt-2 tracking-widest">{formatDate(order.orderDate)}</span>
                        </div>
                      </td>
                      <td className="py-6 font-black text-slate-900 dark:text-white text-xs tracking-tighter">{formatCurrency(order.totalAmount)}</td>
                      <td className="py-6">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border shadow-sm ${order.priority === 'CRITICAL' ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' : 'bg-slate-100 dark:bg-white/5 text-slate-500 border-slate-200 dark:border-white/10'}`}>
                          {order.priority}
                        </span>
                      </td>
                      <td className="py-6 text-center"><Badge status={order.status} /></td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex justify-end gap-3">
                          {canWrite && <button onClick={() => {
                            const matchedCustomer = customers.find(customer =>
                              (order.customerCode && String(customer.customerCode || customer.code || '').toUpperCase() === String(order.customerCode).toUpperCase()) ||
                              String(customer.companyName || customer.customerName || '').toUpperCase() === String(order.customerName || '').toUpperCase()
                            )
                            const matchedItem = saleItems.find(item => String(item.itemName || '').toUpperCase() === String(order.productName || '').toUpperCase())
                            setEditingId(order.id);
                            setForm({
                              ...blankForm(),
                              ...order,
                              customerId: matchedCustomer?.id || '',
                              productId: matchedItem?.id || '',
                              orderDate: order.orderDate ? String(order.orderDate).slice(0, 10) : todayValue(),
                              dueDate: order.dueDate ? String(order.dueDate).slice(0, 10) : ''
                            });
                            setModal(true);
                          }} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Edit3 size={14}/></button>}
                          <button className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Printer size={14}/></button>
                          {canExecute && <button onClick={() => { if(confirm('Authorize permanent deletion?')) api.delete(`/sales-orders/${order.id}`).then(loadOrders) }} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-rose-600 hover:text-white transition-all shadow-sm"><Trash2 size={14}/></button>}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={orderPagination.page}
            totalRecords={orderPagination.totalRecords}
            pageSize={orderPagination.pageSize}
            onPageChange={orderPagination.setPage}
            label="sales orders"
          />
        </div>
      )}

      {/* SALES ORDER MODAL */}
      <Modal open={modal} onClose={() => setModal(false)} title={editingId ? 'Refine Sales Artifact' : 'Raise New Sales Artifact'} size="2xl">
        <div className="flex max-h-[calc(100vh-10rem)] min-h-0 flex-col">
          <div className="flex-1 overflow-y-auto custom-scrollbar pr-4 space-y-10">
            <div className="p-10 bg-blue-600/5 rounded-[2.5rem] border border-blue-500/10 shadow-inner">
              <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] mb-8 flex items-center gap-3"><User size={16}/> Customer Portfolio</p>
              <FormRow cols={2}>
                <SearchableSelect
                  label="Customer Name *"
                  options={[{ label: 'Select Customer', value: '', subLabel: 'Customer Directory se choose karein' }, ...customerOptions]}
                  value={form.customerId}
                  onChange={selectCustomer}
                  placeholder="Select customer..."
                />
                <div><label className="label">System Identity Code</label><input className="input-field font-black uppercase tracking-widest" value={form.customerCode} onChange={(e) => setField('customerCode', e.target.value.toUpperCase())} /></div>
              </FormRow>
              <div className="mt-4">
                <label className="label">Manual Customer Name</label>
                <input className="input-field font-black uppercase" value={form.customerName} onChange={(e) => setField('customerName', e.target.value.toUpperCase())} placeholder="Customer Directory me nahi hai to naam yaha type karein" />
              </div>
              {form.customerId && (
                <div className="mt-5 grid grid-cols-1 gap-3 rounded-3xl border border-blue-500/10 bg-white/70 p-4 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-950/40 md:grid-cols-3">
                  {(() => {
                    const customer = customers.find(entry => entry.id === form.customerId) || {}
                    return (
                      <>
                        <div><span className="block text-slate-400">Contact</span><span className="text-slate-900 dark:text-white">{customer.contactPerson || '-'}</span></div>
                        <div><span className="block text-slate-400">GST</span><span className="text-slate-900 dark:text-white">{customer.gstNo || customer.gstNumber || '-'}</span></div>
                        <div><span className="block text-slate-400">Location</span><span className="text-slate-900 dark:text-white">{[customer.city, customer.state].filter(Boolean).join(', ') || '-'}</span></div>
                      </>
                    )
                  })()}
                </div>
              )}
            </div>

            <div className="space-y-8">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-3"><Package size={16}/> Commodity Matrix</p>
              <FormRow cols={2}>
                <SearchableSelect
                  label="Product / Service Specification *"
                  options={[{ label: 'Select Finished Good', value: '', subLabel: 'Finished Goods Master se choose karein' }, ...productOptions]}
                  value={form.productId}
                  onChange={selectProduct}
                  placeholder="Select finished good..."
                />
                <div><label className="label">Engagement Handler</label><input className="input-field font-black uppercase" value={form.assignedTo} onChange={(e) => setField('assignedTo', e.target.value.toUpperCase())} /></div>
              </FormRow>
              <div>
                <label className="label">Manual Product / Service</label>
                <input className="input-field font-black uppercase" value={form.productName} onChange={(e) => setField('productName', e.target.value.toUpperCase())} placeholder="Product list me nahi hai to yaha type karein" />
              </div>
              <FormRow cols={3}>
                <LockedTodayField label="Order Date" value={editingId ? form.orderDate : todayValue()} hint="Creation date locked rahegi." />
                <CalendarPicker label="Fulfillment Deadline" value={form.dueDate} onChange={v => setField('dueDate', v)} />
                <SearchableSelect label="Distribution Vector" options={CHANNEL_OPTIONS.map(c => ({ label: c, value: c }))} value={form.channel} onChange={v => setField('channel', v)} />
              </FormRow>
            </div>

            <div className="p-10 bg-slate-50 dark:bg-white/5 rounded-[2.5rem] border border-slate-200 dark:border-white/10 shadow-inner">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-10 flex items-center gap-3"><DollarSign size={16}/> Transactional Valuation</p>
               <FormRow cols={3}>
                 <div><label className="label">Volume Unit *</label><input type="number" className="input-field font-black" value={form.quantity} onChange={(e) => setField('quantity', e.target.value)} /></div>
                 <div><label className="label">Unit Valuation (₹) *</label><div className="relative"><span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 font-black">₹</span><input type="number" className="input-field pl-10 font-black" value={form.unitPrice} onChange={(e) => setField('unitPrice', e.target.value)} /></div></div>
                 <div className="bg-white dark:bg-slate-900 rounded-[1.5rem] p-6 border border-slate-200 dark:border-white/5 flex flex-col justify-center shadow-sm">
                    <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">Synthesis Total</p>
                    <p className="text-2xl font-black text-blue-600 leading-none">{formatCurrency(Number(form.quantity || 0) * Number(form.unitPrice || 0))}</p>
                 </div>
               </FormRow>
            </div>

            <FormRow cols={2}>
              <SearchableSelect label="Lifecycle Maturity" options={STATUS_OPTIONS.map(s => ({ label: s.replace(/_/g, ' '), value: s }))} value={form.status} onChange={v => setField('status', v)} />
              <SearchableSelect label="Strategic Priority" options={PRIORITY_OPTIONS.map(p => ({ label: p, value: p }))} value={form.priority} onChange={v => setField('priority', v)} />
            </FormRow>

            <div>
              <label className="label">Stakeholder Annotations</label>
              <textarea className="input-field min-h-[120px]" rows={4} value={form.remarks} onChange={(e) => setField('remarks', e.target.value)} placeholder="Special logistics, packaging specifications, or engagement constraints..." />
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-4 pt-10 border-t dark:border-white/5 mt-auto">
            <button className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-10" onClick={() => setModal(false)}>Discard</button>
            <button className="btn-primary min-w-[240px] shadow-blue-500/30" onClick={saveOrder}>{editingId ? 'ARCHIVE REFINEMENTS' : 'AUTHORIZE ARTIFACT'}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
