import React, { useState, useEffect, useMemo } from 'react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { PageHeader, Spinner, Empty, Badge, RecordPagination, RecordSearchFilter, useRecordPagination, Modal, printHtmlDocument } from '../../components/ui';
import { CheckCircle2, Eye, Printer, RotateCcw, Trash2, XCircle } from 'lucide-react';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const ProductionDemand = () => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [viewRecord, setViewRecord] = useState(null);
  const [printRecord, setPrintRecord] = useState(null);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    fetchDemands();
  }, []);

  const fetchDemands = async () => {
    try {
      const res = await api.get('/indents');
      setList((res.data.data || []).filter(demand => {
        const indentType = String(demand.indentType || '').toUpperCase();
        const requestMode = String(demand.requestMode || '').toUpperCase();
        return indentType === 'PRODUCTION' || requestMode === 'INTERNAL_REQUESTED';
      }));
    } catch (err) { toast.error('Failed to fetch demands'); }
    finally { setLoading(false); }
  };

  const filteredList = useMemo(() => {
    if (recordFilterIds === null) return list;
    return list.filter(demand => recordFilterIds.includes(demand.id));
  }, [list, recordFilterIds]);

  const pagination = useRecordPagination(filteredList, {
    resetKey: JSON.stringify({ recordFilterIds })
  });

  const handleDelete = async (indent) => {
    if (!window.confirm(`${indent.indentNo} delete karna hai?`)) return;
    try {
      await api.delete(`/indents/${indent.id}`);
      toast.success('Production demand deleted');
      fetchDemands();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Production demand delete nahi hui');
    }
  };

  const approveDemand = async (indent, status) => {
    const label = status === 'APPROVED' ? 'approve' : 'reject';
    if (!window.confirm(`${indent.indentNo} ${label} karna hai?`)) return;
    setBusyId(indent.id);
    try {
      await api.put(`/indents/${indent.id}/approve`, {
        status,
        approvalRemark: status === 'APPROVED' ? 'Approved from Production Demand' : 'Rejected from Production Demand'
      });
      toast.success(`Demand ${status.toLowerCase()} ho gayi`);
      fetchDemands();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval update nahi hua');
    } finally {
      setBusyId('');
    }
  };

  const reopenDemand = async (indent) => {
    if (!window.confirm(`${indent.indentNo} ko pending approval me reopen karna hai?`)) return;
    setBusyId(indent.id);
    try {
      await api.put(`/indents/${indent.id}/reopen-approval`);
      toast.success('Demand approval reopened');
      fetchDemands();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval reopen nahi hua');
    } finally {
      setBusyId('');
    }
  };

  const formatQty = value => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const unitLabel = item => item?.item?.unit?.unitCode || item?.item?.unit?.unitName || 'UNITS';
  const totalQty = indent => (indent?.items || []).reduce((sum, item) => sum + Number(item.requestQty || 0), 0);
  const totalStock = indent => (indent?.items || []).reduce((sum, item) => sum + Number(item.stockInHand || 0), 0);
  const shortQty = indent => Math.max(0, totalQty(indent) - totalStock(indent));
  const statCards = [
    { label: 'Total Records', value: list.length, tone: 'blue' },
    { label: 'Approved', value: list.filter(item => item.status === 'APPROVED').length, tone: 'emerald' },
    { label: 'Pending', value: list.filter(item => item.status === 'PENDING').length, tone: 'amber' },
    { label: 'Rejected', value: list.filter(item => item.status === 'REJECTED').length, tone: 'rose' }
  ];

  const printDemand = (record) => {
    const meta = [
      ['Demand No', record.indentNo],
      ['Status', record.status],
      ['Fulfillment', record.requestMode?.replace(/_/g, ' ')],
      ['Total Demand', `${formatQty(totalQty(record))} Units`],
      ['Current Stock', `${formatQty(totalStock(record))} Units`],
      ['Shortage', `${formatQty(shortQty(record))} Units`],
      ['Requested By', record.requestedBy?.name || '-'],
      ['Department', record.requestedBy?.department || '-']
    ];
    const rows = (record.items || []).map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(item.item?.itemCode || '-')}</td>
        <td><b>${escapeHtml(item.item?.itemName || '-')}</b></td>
        <td style="text-align:right">${escapeHtml(formatQty(item.stockInHand))}</td>
        <td style="text-align:right">${escapeHtml(formatQty(item.requestQty))}</td>
        <td style="text-align:right">${escapeHtml(formatQty(Math.max(0, Number(item.requestQty || 0) - Number(item.stockInHand || 0))))}</td>
        <td>${escapeHtml(unitLabel(item))}</td>
        <td>${escapeHtml(item.remark || '-')}</td>
      </tr>
    `).join('');
    const bodyHtml = `
      <div class="meta-grid">
        ${meta.map(([label, value]) => `<div class="meta"><b>${escapeHtml(label)}</b><span>${escapeHtml(value)}</span></div>`).join('')}
      </div>
      <table>
        <thead>
          <tr>
            <th>#</th><th>Item Code</th><th>Item Name</th><th>Current Stock</th><th>Demand Qty</th><th>Shortage</th><th>Unit</th><th>Remark</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr class="total-row">
            <td colspan="3">Total</td>
            <td style="text-align:right">${escapeHtml(formatQty(totalStock(record)))}</td>
            <td style="text-align:right">${escapeHtml(formatQty(totalQty(record)))}</td>
            <td style="text-align:right">${escapeHtml(formatQty(shortQty(record)))}</td>
            <td colspan="2">Units</td>
          </tr>
        </tbody>
      </table>
    `;
    printHtmlDocument({
      title: 'Production Demand (Indents)',
      subtitle: record.indentNo || '',
      bodyHtml
    });
  };

  const DemandDetail = ({ record, printMode = false }) => (
    <div className={printMode ? 'bg-white p-8 text-slate-950' : 'space-y-5'}>
      <div className={printMode ? 'mb-5 border-b-2 border-slate-900 pb-3 text-center' : 'rounded-2xl border border-cyan-500/15 bg-cyan-500/[0.04] p-4'}>
        <h2 className={printMode ? 'text-xl font-black uppercase' : 'text-sm font-black uppercase text-white'}>NU-CORK PRODUCTS (P) LTD.</h2>
        <p className={printMode ? 'text-sm font-bold' : 'mt-1 text-xs font-bold text-slate-400'}>Production Demand / Material Indent Approval</p>
      </div>
      <div className={printMode ? 'grid grid-cols-4 gap-2 text-xs' : 'grid grid-cols-2 gap-3 text-xs md:grid-cols-4'}>
        {[
          ['Demand No', record.indentNo],
          ['Status', record.status],
          ['Fulfillment', record.requestMode?.replace(/_/g, ' ')],
          ['Total Qty', `${formatQty(totalQty(record))} Units`],
          ['Requested By', record.requestedBy?.name || '-'],
          ['Department', record.requestedBy?.department || '-'],
          ['Date', record.createdAt?.split('T')[0] || '-'],
          ['Source', record.orderId ? 'Work Order' : 'Direct Indent']
        ].map(([label, value]) => (
          <div key={label} className={printMode ? 'border border-slate-800 p-2' : 'rounded-xl border border-white/10 bg-white/[0.03] p-3'}>
            <p className={printMode ? 'font-bold uppercase text-slate-500' : 'text-[10px] font-black uppercase text-slate-500'}>{label}</p>
            <p className={printMode ? 'mt-1 font-black uppercase' : 'mt-1 font-black uppercase text-white'}>{value}</p>
          </div>
        ))}
      </div>
      <table className={printMode ? 'mt-5 w-full border-collapse text-xs' : 'w-full min-w-[720px] text-left text-xs'}>
        <thead>
          <tr className={printMode ? 'bg-slate-100' : 'text-slate-400'}>
            {['#', 'Item Code', 'Item Name', 'Stock', 'Demand Qty', 'Unit', 'Remark'].map(h => (
              <th key={h} className={printMode ? 'border border-slate-800 p-2 text-left' : 'border-b border-white/10 px-3 py-2 text-left'}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(record.items || []).map((item, index) => (
            <tr key={item.id || index}>
              <td className={printMode ? 'border border-slate-800 p-2' : 'border-b border-white/5 px-3 py-2'}>{index + 1}</td>
              <td className={printMode ? 'border border-slate-800 p-2' : 'border-b border-white/5 px-3 py-2'}>{item.item?.itemCode || '-'}</td>
              <td className={printMode ? 'border border-slate-800 p-2 font-bold' : 'border-b border-white/5 px-3 py-2 font-bold uppercase'}>{item.item?.itemName || '-'}</td>
              <td className={printMode ? 'border border-slate-800 p-2 text-right' : 'border-b border-white/5 px-3 py-2 text-right'}>{formatQty(item.stockInHand)}</td>
              <td className={printMode ? 'border border-slate-800 p-2 text-right font-bold' : 'border-b border-white/5 px-3 py-2 text-right font-bold'}>{formatQty(item.requestQty)}</td>
              <td className={printMode ? 'border border-slate-800 p-2' : 'border-b border-white/5 px-3 py-2'}>{unitLabel(item)}</td>
              <td className={printMode ? 'border border-slate-800 p-2' : 'border-b border-white/5 px-3 py-2'}>{item.remark || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="record-page-shell pb-10">
      <PageHeader title="Production Demand (Indents)" subtitle="Real-time material requirements from the production floor" />

      <div className="record-auto-stats-grid grid gap-2">
        {statCards.map(card => (
          <div key={card.label} data-tone={card.tone} className="record-auto-stat-card card min-h-[54px] rounded-xl px-4 py-2.5">
            <div className="flex h-full items-center justify-between gap-3">
              <span className="min-w-0 truncate text-[10px] font-black uppercase tracking-widest">{card.label}</span>
              <span className="text-lg font-black text-slate-950 dark:text-white">{card.value}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="record-filter-card card p-4 mb-6">
        <RecordSearchFilter
          label="Demand Search"
          options={list.map(demand => ({
            label: `${demand.indentNo} - ${demand.requestedBy?.name || ''}`,
            value: demand.id
          }))}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Production Demand"
        />
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead className="table-head">
                <tr>{['Demand No','Source','Fulfillment','Requested By','Department','Items','Status','Date','Actions'].map(h=><th key={h} className="table-th">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredList.length === 0 ? <tr><td colSpan={9}><Empty /></td></tr> : pagination.pageRecords.map(ind => (
                  <tr key={ind.id} data-record-id={ind.id} className="hover:bg-muted/50 transition-colors">
                    <td className="table-td font-mono text-xs font-bold text-primary tracking-widest">{ind.indentNo}</td>
                    <td className="table-td">
                      <div className="font-bold text-blue-600 text-xs">{ind.orderId ? 'WORK ORDER' : 'DIRECT INDENT'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{ind.indentType?.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="table-td text-[10px] font-black uppercase text-cyan-500">{ind.requestMode?.replace(/_/g, ' ')}</td>
                    <td className="table-td font-bold text-foreground uppercase text-xs">{ind.requestedBy?.name}</td>
                    <td className="table-td text-[10px] font-bold text-muted-foreground uppercase">{ind.requestedBy?.department}</td>
                    <td className="table-td font-bold text-foreground text-xs">{ind.items?.length} Items</td>
                    <td className="table-td">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge status={ind.status} />
                        {ind.isClosed && (
                          <span className="rounded-full bg-slate-500/10 px-3 py-1 text-[10px] font-black uppercase text-slate-400">
                            Closed / Issued
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="table-td text-[10px] font-bold text-muted-foreground uppercase">{ind.createdAt?.split('T')[0]}</td>
                    <td className="table-td">
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setViewRecord(ind)} className="btn-secondary !h-9 !w-9 !p-0 text-blue-600 hover:!bg-blue-600 hover:!text-white" title="View Demand">
                          <Eye className="size-4" />
                        </button>
                        <button type="button" onClick={() => setPrintRecord(ind)} className="btn-secondary !h-9 !w-9 !p-0 text-indigo-600 hover:!bg-indigo-600 hover:!text-white" title="Print Preview">
                          <Printer className="size-4" />
                        </button>
                        {ind.status === 'PENDING' && (
                          <>
                            <button type="button" disabled={busyId === ind.id} onClick={() => approveDemand(ind, 'APPROVED')} className="btn-secondary !h-9 !w-9 !p-0 text-emerald-600 hover:!bg-emerald-600 hover:!text-white" title="Approve Demand">
                              <CheckCircle2 className="size-4" />
                            </button>
                            <button type="button" disabled={busyId === ind.id} onClick={() => approveDemand(ind, 'REJECTED')} className="btn-secondary !h-9 !w-9 !p-0 text-rose-600 hover:!bg-rose-600 hover:!text-white" title="Reject Demand">
                              <XCircle className="size-4" />
                            </button>
                          </>
                        )}
                        {ind.status !== 'PENDING' && (
                          <button type="button" disabled={busyId === ind.id} onClick={() => reopenDemand(ind)} className="btn-secondary !h-9 !w-9 !p-0 text-amber-600 hover:!bg-amber-600 hover:!text-white" title="Reopen Approval">
                            <RotateCcw className="size-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(ind)}
                          className="inline-flex size-9 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 transition hover:bg-rose-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                          title="Approved demand delete nahi hogi. Pehle Material Indent Approval se reopen karein."
                          disabled={ind.status !== 'PENDING'}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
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
            label="production demands"
          />
        </div>
      )}
      <Modal open={Boolean(viewRecord)} onClose={() => setViewRecord(null)} title={`Demand View - ${viewRecord?.indentNo || ''}`} size="xl">
        {viewRecord && <div className="overflow-x-auto"><DemandDetail record={viewRecord} /></div>}
      </Modal>
      <Modal open={Boolean(printRecord)} onClose={() => setPrintRecord(null)} title={`Print Preview - ${printRecord?.indentNo || ''}`} size="xl">
        {printRecord && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => printDemand(printRecord)}><Printer className="size-4" /> Print</button>
            </div>
            <div className="mx-auto max-w-[210mm] overflow-auto rounded-xl bg-white">
              <DemandDetail record={printRecord} printMode />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ProductionDemand;
