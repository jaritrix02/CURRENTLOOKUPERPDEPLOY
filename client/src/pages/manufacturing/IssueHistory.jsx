import React, { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { PageHeader, Spinner, Empty, Modal, RecordSearchFilter, RecordPagination, useRecordPagination } from '../../components/ui';
import { RotateCcw } from 'lucide-react';

const formatQty = (value) => Number(value || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3
});

const IssueHistory = () => {
  const [list, setList] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const printRef = useRef();

  const storeById = useMemo(() => new Map(stores.map(store => [store.id, store])), [stores]);
  const getStoreName = (id) => storeById.get(id)?.storeName || '-';
  const issueTotal = (issue) => (issue.items || []).reduce((sum, item) => sum + Number(item.issueQty || 0), 0);

  useEffect(() => { fetchHistory(); }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const [issueRes, storeRes] = await Promise.all([
        api.get('/manufacturing/issue'),
        api.get('/stores')
      ]);
      setList(issueRes.data.data || []);
      setStores(storeRes.data.data || []);
    } catch (err) { toast.error('Failed to fetch history'); }
    finally { setLoading(false); }
  };

  const handlePrint = () => {
    const content = printRef.current.innerHTML;
    const win = window.open('', '_blank');
    win.document.write(`
      <html>
        <head>
          <title>Material Issue Slip - ${selectedIssue?.issueNo}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #111; }
            .header { border-bottom: 2px solid #000; padding-bottom: 20px; margin-bottom: 20px; }
            .flex { display: flex; justify-content: space-between; gap: 24px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #333; padding: 10px; text-align: left; font-size: 12px; }
            th { background: #f2f2f2; text-transform: uppercase; font-size: 10px; }
            .footer { margin-top: 50px; display: flex; justify-content: space-between; }
            .sign-box { border-top: 1px solid #000; width: 200px; text-align: center; padding-top: 10px; font-size: 11px; font-weight: 700; }
            .logo { font-size: 24px; font-weight: bold; }
          </style>
        </head>
        <body>${content}</body>
      </html>
    `);
    win.document.close();
    win.print();
  };

  const filteredIssues = useMemo(() => {
    const s = search.toLowerCase();
    return list.filter(iss => {
      const matchesSearch = !s ||
        iss.issueNo?.toLowerCase().includes(s) ||
        iss.workOrder?.woNo?.toLowerCase().includes(s) ||
        iss.workOrder?.bom?.productName?.toLowerCase().includes(s) ||
        iss.indent?.indentNo?.toLowerCase().includes(s) ||
        getStoreName(iss.toStoreId).toLowerCase().includes(s) ||
        iss.issuedBy?.name?.toLowerCase().includes(s);
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(iss.id);
      return matchesSearch && matchesExcel;
    });
  }, [list, search, recordFilterIds, storeById]);

  const pagination = useRecordPagination(filteredIssues, {
    resetKey: JSON.stringify({ search, recordFilterIds })
  });

  return (
    <div className="pb-10">
      <PageHeader title="Material Issue History" subtitle="Job Route Card / Work Order wise store-to-floor issue archive." />

      <div className="record-filter-card card p-4 mb-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div className="lg:col-span-5">
            <RecordSearchFilter
              label="Issue Search"
              options={list.map(iss => ({
                label: `${iss.issueNo || ''} - ${iss.workOrder?.woNo || ''} - ${iss.indent?.indentNo || ''} - ${getStoreName(iss.toStoreId)}`,
                value: iss.id
              }))}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Issue Slips"
            />
          </div>
          <button type="button" onClick={() => { setSearch(''); setRecordFilterIds(null); }} className="btn-secondary h-[42px] w-full"><RotateCcw size={14} /> Reset</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="table-head">
                <tr>{['Slip No','Job Route Card / WO','Demand','Floor Store','Production Item','Issued By','Qty','Action'].map(h => <th key={h} className="table-th">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredIssues.length === 0 ? <tr><td colSpan={8}><Empty /></td></tr> : pagination.pageRecords.map(iss => (
                  <tr key={iss.id} data-record-id={iss.id} className="hover:bg-muted/50 transition-colors">
                    <td className="table-td font-mono text-xs font-black text-primary-500">{iss.issueNo}</td>
                    <td className="table-td font-mono text-xs font-black text-blue-500">{iss.workOrder?.woNo || '-'}</td>
                    <td className="table-td font-mono text-xs font-black text-cyan-500">{iss.indent?.indentNo || '-'}</td>
                    <td className="table-td text-[10px] font-bold uppercase text-muted-foreground">{getStoreName(iss.toStoreId)}</td>
                    <td className="table-td font-black uppercase text-xs text-foreground">{iss.workOrder?.bom?.productName || '-'}</td>
                    <td className="table-td text-[10px] font-bold uppercase text-muted-foreground">{iss.issuedBy?.name || '-'}</td>
                    <td className="table-td font-black text-xs">{iss.items?.length || 0} / {formatQty(issueTotal(iss))}</td>
                    <td className="table-td">
                      <button className="btn-secondary py-1 px-4 text-[10px]" onClick={() => { setSelectedIssue(iss); setShowModal(true); }}>View / Print</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="issue slips" />
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Issue Slip Details" size="xl">
        <div className="space-y-6">
          <div ref={printRef} className="bg-white dark:bg-transparent p-2 text-black dark:text-white">
            <div className="header flex">
              <div className="logo text-primary-600">
                <div>NU-CORK PRODUCTS (P) LTD.</div>
                <div className="text-xs font-bold text-slate-500">Material Issue Slip</div>
              </div>
              <div className="text-right">
                <h2 className="text-xl font-bold uppercase">Store to Floor Issue</h2>
                <p className="text-xs font-bold text-slate-400">SLIP NO: {selectedIssue?.issueNo}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-10 mb-8 border-b border-slate-100 dark:border-white/5 pb-6">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Production Details</p>
                <p className="text-sm font-bold uppercase">WO: {selectedIssue?.workOrder?.woNo || '-'}</p>
                <p className="text-sm font-bold uppercase">Demand: {selectedIssue?.indent?.indentNo || '-'}</p>
                <p className="text-sm font-bold uppercase">Floor: {getStoreName(selectedIssue?.toStoreId)}</p>
                <p className="text-sm font-bold uppercase">Item: {selectedIssue?.workOrder?.bom?.productName || '-'}</p>
              </div>
              <div className="text-right space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Issuance Info</p>
                <p className="text-sm font-bold uppercase">Date: {selectedIssue?.date?.split('T')[0] || '-'}</p>
                <p className="text-sm font-bold uppercase">Issued By: {selectedIssue?.issuedBy?.name || '-'}</p>
                <p className="text-sm font-bold uppercase">Total Qty: {formatQty(issueTotal(selectedIssue || {}))}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Material Description</th>
                  <th>Source Store</th>
                  <th>Issue Quantity</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {selectedIssue?.items?.map((it, idx) => (
                  <tr key={it.id} data-record-id={it.id}>
                    <td>{idx + 1}</td>
                    <td className="font-bold uppercase text-xs">{it.item?.itemCode || ''} - {it.item?.itemName || '-'}</td>
                    <td className="font-bold uppercase text-xs">{getStoreName(it.fromStoreId)}</td>
                    <td className="font-bold text-sm">{formatQty(it.issueQty)}</td>
                    <td className="text-xs font-bold text-slate-400 uppercase">{it.item?.unit?.unitCode || 'UNIT'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="footer">
              <div className="sign-box">Store Keeper Signature</div>
              <div className="sign-box">Floor Supervisor Signature</div>
              <div className="sign-box">Production Incharge Signature</div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-slate-100 dark:border-white/5">
            <button className="btn-secondary px-8" onClick={() => setShowModal(false)}>Close</button>
            <button className="btn-primary px-12" onClick={handlePrint}>Print Slip</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default IssueHistory;
