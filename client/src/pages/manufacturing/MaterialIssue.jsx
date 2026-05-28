import React, { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import {
  PageHeader,
  Spinner,
  Empty,
  Modal,
  ExcelFilter,
  RecordSearchFilter,
  RecordPagination,
  useRecordPagination,
  printHtmlDocument
} from '../../components/ui';
import { Eye, Printer, RotateCcw } from 'lucide-react';

const formatQty = (value) => Number(value || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3
});

const safeDate = (value) => value ? String(value).split('T')[0] : '-';

const MaterialIssue = () => {
  const [issues, setIssues] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [floorFilterIds, setFloorFilterIds] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');

  const storeById = useMemo(() => new Map(stores.map(store => [store.id, store])), [stores]);
  const getStoreName = (id) => storeById.get(id)?.storeName || '-';
  const getStoreCode = (id) => storeById.get(id)?.storeCode || '';
  const issueTotal = (issue) => (issue.items || []).reduce((sum, item) => sum + Number(item.issueQty || 0), 0);

  const load = async () => {
    setLoading(true);
    try {
      const [issueRes, storeRes] = await Promise.all([
        api.get('/manufacturing/issue'),
        api.get('/stores')
      ]);
      setIssues(issueRes.data.data || []);
      setStores(storeRes.data.data || []);
    } catch (err) {
      toast.error('Material issue records load nahi huye');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const floorOptions = useMemo(() => {
    const ids = Array.from(new Set(issues.map(issue => issue.toStoreId).filter(Boolean)));
    return ids.map(id => ({ value: id, label: getStoreName(id), subLabel: getStoreCode(id) }));
  }, [issues, storeById]);

  const filteredIssues = useMemo(() => {
    return issues.filter(issue => {
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(issue.id);
      const matchesFloor = floorFilterIds === null || floorFilterIds.includes(issue.toStoreId);
      const matchesStatus = !statusFilter || issue.status === statusFilter;
      return matchesExcel && matchesFloor && matchesStatus;
    });
  }, [issues, recordFilterIds, floorFilterIds, statusFilter]);

  const pagination = useRecordPagination(filteredIssues, {
    resetKey: JSON.stringify({ recordFilterIds, floorFilterIds, statusFilter })
  });

  const stats = useMemo(() => {
    const floorCount = new Set(issues.map(issue => issue.toStoreId).filter(Boolean)).size;
    return [
      { label: 'Total Issue Slips', value: issues.length, tone: 'blue' },
      { label: 'Floor Locations', value: floorCount, tone: 'emerald' },
      { label: 'Materials Issued', value: issues.reduce((sum, issue) => sum + (issue.items?.length || 0), 0), tone: 'cyan' },
      { label: 'Approved', value: issues.filter(issue => issue.status === 'APPROVED').length, tone: 'amber' }
    ];
  }, [issues]);

  const printIssue = (issue) => {
    const floorName = getStoreName(issue.toStoreId);
    const total = issueTotal(issue);
    const rows = (issue.items || []).map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td><strong>${item.item?.itemCode || ''}</strong><br/>${item.item?.itemName || '-'}</td>
        <td>${getStoreName(item.fromStoreId)}</td>
        <td class="num">${formatQty(item.issueQty)}</td>
        <td>${item.item?.unit?.unitCode || 'UNIT'}</td>
      </tr>
    `).join('');

    printHtmlDocument({
      title: `Material Issue Slip - ${issue.issueNo}`,
      subtitle: `WO: ${issue.workOrder?.woNo || '-'} | Floor: ${floorName}`,
      bodyHtml: `
        <div>
          <div class="meta-grid">
            <div><span>Issue Slip</span><strong>${issue.issueNo || '-'}</strong></div>
            <div><span>Job Route Card / WO</span><strong>${issue.workOrder?.woNo || '-'}</strong></div>
            <div><span>Production Demand</span><strong>${issue.indent?.indentNo || '-'}</strong></div>
            <div><span>Floor Store</span><strong>${floorName}</strong></div>
            <div><span>Product</span><strong>${issue.workOrder?.bom?.productName || '-'}</strong></div>
            <div><span>Date</span><strong>${safeDate(issue.date)}</strong></div>
          </div>
          <table>
            <thead><tr><th>#</th><th>Material</th><th>Source Store</th><th>Issue Qty</th><th>Unit</th></tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr><td colspan="3"><strong>Total Issue Qty</strong></td><td class="num"><strong>${formatQty(total)}</strong></td><td></td></tr></tfoot>
          </table>
          <div class="signature-row">
            <div>Store Keeper Signature</div>
            <div>Floor Supervisor Signature</div>
            <div>Production Incharge Signature</div>
          </div>
        </div>
        <style>
          .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
          .meta-grid div { border: 1px solid #222; padding: 8px; }
          .meta-grid span { display: block; font-size: 10px; text-transform: uppercase; color: #555; }
          .meta-grid strong { display: block; margin-top: 3px; font-size: 12px; text-transform: uppercase; }
          .num { text-align: right; }
          .signature-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 50px; }
          .signature-row div { border-top: 1px solid #111; padding-top: 8px; text-align: center; font-size: 11px; font-weight: 700; }
        </style>
      `
    });
  };

  return (
    <div className="record-page-shell pb-4">
      <PageHeader
        title="Material Issue (Store to Floor)"
        subtitle="Stock OUT se issue hue material slips floor-wise yaha track honge."
        actions={<button className="btn-secondary" onClick={load}><RotateCcw size={16} /> Refresh</button>}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {stats.map(card => (
          <div key={card.label} className={`rounded-lg border px-4 py-3 ${
            card.tone === 'blue' ? 'border-blue-500/30 bg-blue-500/15 text-blue-100' :
            card.tone === 'emerald' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' :
            card.tone === 'cyan' ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100' :
            'border-amber-500/30 bg-amber-500/10 text-amber-100'
          }`}>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-300">{card.label}</p>
            <p className="mt-2 text-xl font-black">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="record-filter-card card p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(220px,0.5fr)_minmax(180px,0.35fr)_auto] lg:items-end">
          <RecordSearchFilter
            label="Issue Slip Search"
            records={issues}
            getLabel={issue => `${issue.issueNo || ''} - ${issue.workOrder?.woNo || ''} - ${issue.indent?.indentNo || ''} - ${getStoreName(issue.toStoreId)}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Issue Slips"
          />
          <ExcelFilter label="Floor Store" options={floorOptions} value={floorFilterIds} onChange={setFloorFilterIds} placeholder="All Floor Stores" />
          <ExcelFilter
            label="Status"
            options={Array.from(new Set(issues.map(issue => issue.status).filter(Boolean))).map(status => ({ label: status, value: status }))}
            value={statusFilter}
            onChange={value => setStatusFilter(value || '')}
            placeholder="All Status"
            multiple={false}
          />
          <button type="button" onClick={() => { setRecordFilterIds(null); setFloorFilterIds(null); setStatusFilter(''); }} className="btn-secondary h-[42px] w-full"><RotateCcw size={14} /> Reset</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1100px]">
              <thead className="table-head">
                <tr>{['Issue Slip', 'Floor Store', 'Job Route Card / WO', 'Production Demand', 'Materials', 'Total Qty', 'Date', 'Status', 'Actions'].map(head => <th key={head} className="table-th">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredIssues.length === 0 ? (
                  <tr><td colSpan={9}><Empty message="Stock OUT se issue karne ke baad floor-wise material issue yaha show hoga." /></td></tr>
                ) : pagination.pageRecords.map(issue => (
                  <tr key={issue.id} data-record-id={issue.id} className="hover:bg-muted/50">
                    <td className="table-td font-mono text-xs font-black text-primary-500">{issue.issueNo}</td>
                    <td className="table-td">
                      <div className="font-black uppercase text-foreground">{getStoreName(issue.toStoreId)}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{getStoreCode(issue.toStoreId)}</div>
                    </td>
                    <td className="table-td">
                      <div className="font-mono text-xs font-black text-blue-400">{issue.workOrder?.woNo || '-'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{issue.workOrder?.bom?.productName || '-'}</div>
                    </td>
                    <td className="table-td font-mono text-xs font-black text-cyan-400">{issue.indent?.indentNo || '-'}</td>
                    <td className="table-td font-black">{issue.items?.length || 0} Items</td>
                    <td className="table-td font-black">{formatQty(issueTotal(issue))}</td>
                    <td className="table-td text-xs text-muted-foreground">{safeDate(issue.date)}</td>
                    <td className="table-td"><span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase text-emerald-400">{issue.status}</span></td>
                    <td className="table-td">
                      <div className="flex justify-end gap-2">
                        <button type="button" className="icon-action" title="View" onClick={() => { setSelectedIssue(issue); setShowModal(true); }}><Eye size={15} /></button>
                        <button type="button" className="icon-action" title="Print" onClick={() => printIssue(issue)}><Printer size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="material issues" />
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title={`Issue Slip: ${selectedIssue?.issueNo || ''}`} size="xl">
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.05] p-4 md:grid-cols-3">
            <div><p className="label">Floor Store</p><p className="font-black uppercase">{getStoreName(selectedIssue?.toStoreId)}</p></div>
            <div><p className="label">Job Route Card / WO</p><p className="font-black uppercase">{selectedIssue?.workOrder?.woNo || '-'}</p></div>
            <div><p className="label">Production Demand</p><p className="font-black uppercase">{selectedIssue?.indent?.indentNo || '-'}</p></div>
            <div><p className="label">Production Item</p><p className="font-black uppercase">{selectedIssue?.workOrder?.bom?.productName || '-'}</p></div>
            <div><p className="label">Issued By</p><p className="font-black uppercase">{selectedIssue?.issuedBy?.name || '-'}</p></div>
            <div><p className="label">Date</p><p className="font-black uppercase">{safeDate(selectedIssue?.date)}</p></div>
          </div>

          <div className="overflow-x-auto custom-scrollbar rounded-2xl border border-border">
            <table className="w-full min-w-[760px]">
              <thead className="table-head">
                <tr>{['#', 'Material', 'Source Store', 'Issue Qty', 'Unit'].map(head => <th key={head} className="table-th">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(selectedIssue?.items || []).map((item, index) => (
                  <tr key={item.id}>
                    <td className="table-td font-mono text-xs">{index + 1}</td>
                    <td className="table-td">
                      <div className="font-black uppercase text-foreground">{item.item?.itemName || '-'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{item.item?.itemCode || '-'}</div>
                    </td>
                    <td className="table-td font-black uppercase">{getStoreName(item.fromStoreId)}</td>
                    <td className="table-td font-black">{formatQty(item.issueQty)}</td>
                    <td className="table-td text-xs font-black uppercase text-muted-foreground">{item.item?.unit?.unitCode || 'UNIT'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-3 border-t border-border pt-5">
            <button type="button" className="btn-secondary px-8" onClick={() => setShowModal(false)}>Close</button>
            <button type="button" className="btn-primary px-10" onClick={() => printIssue(selectedIssue)}><Printer size={16} /> Print Preview</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MaterialIssue;
