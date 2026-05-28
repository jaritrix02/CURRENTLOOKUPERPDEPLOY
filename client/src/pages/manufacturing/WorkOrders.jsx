import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { ExcelFilter, PageHeader, RECORDS_MUTATED_EVENT, RecordPagination, RecordSearchFilter, SearchableSelect, useRecordPagination } from '../../components/ui';
import { socket } from '../../services/socket';
import { motion } from 'framer-motion';
import { SearchX, AlertCircle, X, Plus, RotateCcw, FlaskConical, CheckCircle2, XCircle, History, Printer } from 'lucide-react';

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" } }
};

const scaleIn = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.2, ease: "easeOut" } }
};

const formatRevisionDate = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(parsed);
};

const getBomRevision = (bom) => bom?.version || (bom?.revision ? `REV ${bom.revision}` : 'REV 1');
const formatQty3 = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};
const isThreeDigitQty = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return true;
  if (!/^\d{0,3}(\.\d{0,3})?$/.test(raw)) return false;
  return Number(raw) <= 999.999;
};
const printApprovedFormula = (wo = {}) => {
  const review = wo.formulaReviews?.[0];
  const source = review?.approvedSnapshot || wo.bom || {};
  const lines = source.items || [];
  const approvedAt = wo.labApprovedAt || review?.createdAt;
  const printWindow = window.open('', '_blank', 'width=980,height=1200');
  if (!printWindow) {
    toast.error('Print window open nahi ho paayi');
    return;
  }
  const rows = lines.map((line, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${line.item?.itemCode || line.itemCode || '-'}</td>
      <td>${line.item?.itemName || line.itemName || '-'}</td>
      <td class="right">${formatQty3(line.qty)}</td>
      <td>${line.unit || line.item?.unit?.unitCode || ''}</td>
    </tr>
  `).join('');
  printWindow.document.write(`<!doctype html>
    <html>
      <head>
        <title>${wo.woNo || 'Approved Formula'}</title>
        <style>
          body{font-family:Arial,sans-serif;margin:0;background:#fff;color:#111}
          .sheet{max-width:920px;margin:0 auto;padding:28px}
          .company{border:2px solid #111;text-align:center;padding:12px 14px;margin-bottom:10px}
          .company h1{font-family:Georgia,serif;font-size:30px;line-height:1;margin:0;text-transform:uppercase;letter-spacing:.03em}
          .company p{margin:7px 0 0;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.12em}
          .title{border:1px solid #111;border-top:0;text-align:center;padding:8px 10px;margin-bottom:14px;font-size:20px;font-weight:900;text-transform:uppercase;color:#059669}
          h2{font-size:18px;margin:0 0 6px;text-transform:uppercase}
          .sub{font-size:12px;color:#64748b;font-weight:700;text-transform:uppercase}
          .meta{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}
          .box{border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px}
          .box strong{display:block;margin-top:4px;font-size:14px}
          .label{display:block;color:#64748b;font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.08em}
          .approval{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 16px}
          .approved{border-color:#10b981;background:#ecfdf5;color:#047857;font-weight:900;text-transform:uppercase}
          table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}
          th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}
          th{background:#ecfdf5;font-size:10px;text-transform:uppercase;letter-spacing:.08em}
          .right{text-align:right;font-weight:800}
          .toolbar{position:sticky;top:0;z-index:2;display:flex;justify-content:flex-end;gap:10px;padding:14px 28px;background:#0f172a;border-bottom:1px solid #1e293b}
          .toolbar button{border:0;border-radius:10px;padding:10px 18px;font-size:12px;font-weight:800;text-transform:uppercase;cursor:pointer}
          .print-btn{background:#2563eb;color:#fff}
          .close-btn{background:#e2e8f0;color:#0f172a}
          @media print{.toolbar{display:none}.sheet{max-width:none;padding:0}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
        </style>
      </head>
      <body>
        <div class="toolbar">
          <button class="close-btn" onclick="window.close()">Close</button>
          <button class="print-btn" onclick="window.print()">Print Approved Formula</button>
        </div>
        <div class="sheet">
          <div class="company">
            <h1>NU-CORK PRODUCTS (P) LTD.</h1>
            <p>Manufacturing Formula / Lab Approved Copy</p>
          </div>
          <div class="title">Approved Production Formula Preview</div>
          <h2>Approved Production Formula</h2>
          <div class="sub">${wo.woNo || '-'} / ${source.productName || wo.bom?.productName || '-'}</div>
          <div class="meta">
            <div class="box"><span class="label">Formula Code</span>${source.bomCode || wo.bom?.bomCode || '-'}</div>
            <div class="box"><span class="label">Revision</span>${source.version || wo.bom?.version || '-'}</div>
            <div class="box"><span class="label">Planned Qty</span>${wo.plannedQty || 0}</div>
            <div class="box approved"><span class="label">Lab Status</span><strong>Approved</strong></div>
          </div>
          <div class="approval">
            <div class="box"><span class="label">Lab Approved By</span>${review?.reviewedByName || wo.labApprovedBy?.name || '-'}</div>
            <div class="box"><span class="label">Approved Date</span>${formatRevisionDate(approvedAt)}</div>
            <div class="box"><span class="label">Lab Remark</span>${review?.remark || wo.labRemark || '-'}</div>
          </div>
          <table>
            <thead><tr><th>#</th><th>Item Code</th><th>Material</th><th>Qty</th><th>Unit</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5">No approved formula lines</td></tr>'}</tbody>
          </table>
        </div>
      </body>
    </html>`);
  printWindow.document.close();
};

const WorkOrders = () => {
  const navigate = useNavigate();
  const [workOrders, setWorkOrders] = useState([]);
  const [boms, setBoms] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [items, setItems] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);
  const [selectedWO, setSelectedWO] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [form, setForm] = useState({ bomId: '', requestedById: '', plannedQty: '', startDate: new Date().toISOString().split('T')[0] });
  const [labForm, setLabForm] = useState({ bomId: '', reviewedById: '', labRemark: '', formulaItems: [] });

  useEffect(() => {
    fetchData();

    socket.on('workorder:updated', () => {
        fetchWorkOrders();
    });

    const handleRecordsMutated = (event) => {
      const endpoint = String(event.detail?.endpoint || event.detail?.readEndpoint || event.detail?.url || event.detail?.path || '');
      if (!endpoint.includes('/manufacturing')) return;
      event.preventDefault();
      fetchWorkOrders();
    };
    window.addEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated);
    window.addEventListener('nexuserp:mutation', handleRecordsMutated);

    return () => {
        socket.off('workorder:updated');
        window.removeEventListener(RECORDS_MUTATED_EVENT, handleRecordsMutated);
        window.removeEventListener('nexuserp:mutation', handleRecordsMutated);
    }
  }, []);

  const fetchData = async () => {
    setInitialLoading(true);
    setError(null);
    try {
      await Promise.all([fetchWorkOrders(), fetchBoms(), fetchProducts(), fetchStockRows(), fetchItems(), fetchEmployees()]);
    } catch (err) {
      setError(err);
    }
    setInitialLoading(false);
  };

  const fetchWorkOrders = async () => {
    try {
      const res = await api.get('/manufacturing');
      setWorkOrders(res.data.data);
    } catch (err) { toast.error('Failed to fetch Work Orders'); throw err; }
  };

  const fetchBoms = async () => {
    try {
      const res = await api.get('/bom');
      setBoms(res.data.data);
    } catch (err) { toast.error('Failed to fetch BOMs'); throw err; }
  };

  const fetchProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data.data || []);
    } catch (err) {
      setProducts([]);
    }
  };

  const fetchStockRows = async () => {
    try {
      const responses = await Promise.allSettled([
        api.get('/stock-summary/raw-material'),
        api.get('/stock-summary/semi-finished')
      ]);
      const rows = responses.flatMap(result => (
        result.status === 'fulfilled' ? (result.value.data?.data || []) : []
      ));
      setStockRows(rows);
    } catch (err) {
      setStockRows([]);
    }
  };

  const fetchItems = async () => {
    try {
      const res = await api.get('/items');
      setItems((res.data.data || []).filter(item => ['RAW_MATERIAL', 'SEMI_FINISHED'].includes(item.itemType)));
    } catch (err) {
      setItems([]);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/employees?minimal=true');
      setEmployees(res.data.data || []);
    } catch (err) {
      setEmployees([]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.requestedById) return toast.error('Request dene wala employee select karein');
    if (!form.bomId) return toast.error('Formula select karein');
    setLoading(true);
    try {
      await api.post('/manufacturing', form);
      toast.success('Production request Lab HOD ko bhej di gayi!');
      setShowModal(false);
      fetchWorkOrders();
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to create WO'); }
    setLoading(false);
  };

  const filteredWorkOrders = useMemo(() => {
    const s = search.toLowerCase();
    return workOrders.filter(wo => {
      const matchesSearch = !s ||
        wo.woNo?.toLowerCase().includes(s) ||
        wo.bom?.productName?.toLowerCase().includes(s) ||
        wo.bom?.bomCode?.toLowerCase().includes(s);
      const matchesStatus = !statusFilter || wo.status === statusFilter;
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(wo.id);
      return matchesSearch && matchesStatus && matchesExcel;
    });
  }, [workOrders, search, statusFilter, recordFilterIds]);

  const pagination = useRecordPagination(filteredWorkOrders, {
    resetKey: JSON.stringify({ search, statusFilter, recordFilterIds })
  });

  const stockByItemId = useMemo(() => {
    const map = new Map();
    if (stockRows.length) {
      stockRows.forEach(row => {
        if (!row.itemId) return;
        map.set(row.itemId, (map.get(row.itemId) || 0) + Number(row.currentQty || 0));
      });
      return map;
    }
    products.forEach(product => {
      if (!product.itemId) return;
      map.set(product.itemId, (map.get(product.itemId) || 0) + Number(product.quantity || 0));
    });
    return map;
  }, [products, stockRows]);

  const getStockForItem = (itemId) => Number(stockByItemId.get(itemId) || 0);

  const resolveItemUnit = (itemId, fallback = 'KG') =>
    items.find(item => item.id === itemId)?.unit?.unitCode || fallback || 'KG';

  const toFormulaLines = (bom) => (bom?.items || []).map(line => ({
    key: line.id || `${line.itemId}-${Math.random().toString(16).slice(2)}`,
    itemId: line.itemId,
    qty: formatQty3(line.qty || 1),
    unit: line.unit || line.item?.unit?.unitCode || resolveItemUnit(line.itemId),
    level: Number(line.level || 1)
  }));

  const formulaSignature = (lines = []) => lines
    .filter(line => line.itemId)
    .map(line => `${line.itemId}:${Number(line.qty || 0)}:${line.unit || ''}:${Number(line.level || 1)}`)
    .sort()
    .join('|');

  const getIssued = (wo) => (wo.issues || []).some(issue => issue.status === 'APPROVED' || (issue.items || []).length > 0);
  const getDemandLabel = (wo) => {
    if (getIssued(wo)) return 'ISSUED TO FLOOR';
    if (wo.productionDemand && !wo.productionDemand.isClosed) return 'STORE DEMAND';
    if (wo.labStatus === 'APPROVED') return 'READY FOR DEMAND';
    return 'WAITING LAB';
  };

  const openLabReview = (wo) => {
    setSelectedWO(wo);
    setLabForm({
      bomId: wo.bomId,
      reviewedById: wo.labApprovedById || wo.formulaReviews?.[0]?.reviewedById || '',
      labRemark: wo.labRemark || wo.formulaReviews?.[0]?.remark || '',
      formulaItems: toFormulaLines(wo.bom)
    });
    setShowLabModal(true);
  };

  const handleLabReview = async (status) => {
    if (!selectedWO) return;
    if (selectedWO.labStatus === 'APPROVED') return toast.error('Approved formula lock ho chuka hai');
    if (status === 'APPROVED' && !labForm.bomId) return toast.error('Formula select karein');
    if (status === 'APPROVED' && !labForm.reviewedById) return toast.error('Lab reviewer employee select karein');
    setLoading(true);
    try {
      await api.put(`/manufacturing/${selectedWO.id}/lab-approval`, {
        status,
        bomId: labForm.bomId,
        reviewedById: labForm.reviewedById,
        labRemark: labForm.labRemark,
        formulaItems: labForm.formulaItems
          .filter(line => line.itemId)
          .map(line => ({
            itemId: line.itemId,
            qty: Number(line.qty || 0),
            unit: line.unit || resolveItemUnit(line.itemId),
            level: Number(line.level || 1)
          }))
      });
      toast.success(status === 'APPROVED' ? 'Formula approved, production demand raised!' : 'Formula rejected');
      setShowLabModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lab review failed');
    }
    setLoading(false);
  };

  const selectedLabBom = boms.find(bom => bom.id === labForm.bomId) || selectedWO?.bom;
  const createPreviewBom = boms.find(bom => bom.id === form.bomId);
  const createStockLines = useMemo(() => (createPreviewBom?.items || []).map(item => {
    const stock = getStockForItem(item.itemId);
    const demand = Number(item.qty || 0) * Number(form.plannedQty || 0);
    return { ...item, stock, demand, shortQty: Math.max(demand - stock, 0), hasStock: stock >= demand };
  }), [createPreviewBom, form.plannedQty, stockByItemId]);
  const availableStockLines = createStockLines.filter(line => line.hasStock);
  const shortageStockLines = createStockLines.filter(line => !line.hasStock);
  const totalShortageQty = shortageStockLines.reduce((total, line) => total + Number(line.shortQty || 0), 0);
  const latestReview = selectedWO?.formulaReviews?.[0];
  const labLocked = selectedWO?.labStatus === 'APPROVED';
  const revisionBefore = Number(latestReview?.revisionBefore || selectedWO?.formulaRevision || 1);
  const labFormulaChanged = selectedWO
    ? (labForm.bomId !== selectedWO.bomId || formulaSignature(labForm.formulaItems) !== formulaSignature(toFormulaLines(selectedWO.bom)))
    : false;
  const revisionAfter = labLocked
    ? Number(latestReview?.revisionAfter || selectedWO?.formulaRevision || 1)
    : (labFormulaChanged ? revisionBefore + 1 : revisionBefore);
  const previousFormulaSource = latestReview?.previousSnapshot || selectedWO?.bom;
  const newFormulaSource = labLocked && latestReview?.approvedSnapshot ? latestReview.approvedSnapshot : {
    ...selectedLabBom,
    items: labForm.formulaItems.map((line, index) => {
      const item = items.find(master => master.id === line.itemId);
      return {
        id: line.key || `${line.itemId}-${index}`,
        itemId: line.itemId,
        item,
        itemCode: item?.itemCode,
        itemName: item?.itemName,
        qty: Number(line.qty || 0),
        unit: line.unit || item?.unit?.unitCode || ''
      };
    })
  };
  const normalizeFormulaItems = (source) => (source?.items || []).map((item, index) => ({
    id: item.id || item.itemId || `${item.itemCode || 'item'}-${index}`,
    itemId: item.itemId || item.item?.id || '',
    name: item.itemName || item.item?.itemName || '-',
    code: item.itemCode || item.item?.itemCode || '-',
    qty: Number(item.qty || 0),
    unit: item.unit || item.item?.unit?.unitCode || ''
  }));

  const handleFormulaBomChange = (bomId) => {
    const bom = boms.find(entry => entry.id === bomId);
    setLabForm(prev => ({
      ...prev,
      bomId,
      formulaItems: toFormulaLines(bom)
    }));
  };

  const updateFormulaLine = (index, patch) => {
    setLabForm(prev => {
      const next = [...prev.formulaItems];
      const current = next[index] || {};
      const updated = { ...current, ...patch };
      if (patch.itemId) updated.unit = resolveItemUnit(patch.itemId, updated.unit);
      next[index] = updated;
      return { ...prev, formulaItems: next };
    });
  };

  const updateFormulaQty = (index, value) => {
    if (!isThreeDigitQty(value)) {
      toast.error('Quantity max 3 digits aur 3 decimal tak allowed hai');
      return;
    }
    updateFormulaLine(index, { qty: value });
  };

  const formatFormulaQtyOnBlur = (index, value) => {
    if (String(value ?? '').trim() === '') return;
    updateFormulaLine(index, { qty: formatQty3(value) });
  };

  const addFormulaLine = () => {
    setLabForm(prev => ({
      ...prev,
      formulaItems: [
        ...prev.formulaItems,
        { key: `new-${Date.now()}`, itemId: '', qty: '', unit: 'KG', level: 1 }
      ]
    }));
  };

  const removeFormulaLine = (index) => {
    setLabForm(prev => ({
      ...prev,
      formulaItems: prev.formulaItems.length > 1
        ? prev.formulaItems.filter((_, lineIndex) => lineIndex !== index)
        : prev.formulaItems
    }));
  };

  if (initialLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-xl bg-muted shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-32 rounded-full bg-muted" />
              <div className="h-3 w-20 rounded-full bg-muted" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="h-16 rounded-xl bg-muted" />
            <div className="h-16 rounded-xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="size-14 rounded-2xl bg-destructive/10 flex items-center justify-center mb-4">
            <AlertCircle className="size-6 text-destructive" />
          </div>
          <p className="text-sm font-semibold text-foreground mb-1">Something went wrong</p>
          <p className="text-xs text-muted-foreground">{error?.message || 'Failed to load data.'}</p>
          <button onClick={fetchData} className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium
            rounded-xl bg-primary text-white hover:bg-primary/90
            focus:outline-none focus:ring-2 focus:ring-primary/50
            transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="visible" className="p-6 md:p-6 p-4">
      <PageHeader
        title="Production Work Orders"
        subtitle="HOD production request, Lab formula approval, store demand, and floor execution control."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => navigate('/manufacturing/formula-reviews')}
              className="inline-flex h-[42px] items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground transition-all duration-200 hover:border-cyan-400 hover:text-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30">
              <History className="size-4" /> Formula Reviews
            </button>
            <button onClick={() => setShowModal(true)}
              className="inline-flex h-[42px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-white transition-all duration-200 hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:pointer-events-none disabled:opacity-50">
              <Plus className="size-4" /> Raise Request
            </button>
          </div>
        )}
      />

      <div className="record-filter-card card p-4 mb-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-8 lg:items-end">
          <div className="lg:col-span-5">
            <RecordSearchFilter
              label="Work Order Search"
              options={workOrders.map(wo => ({ label: `${wo.woNo || ''} - ${wo.bom?.productName || ''}`, value: wo.id }))}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Work Orders"
            />
          </div>
          <div className="lg:col-span-2">
            <ExcelFilter
              label="Status"
              options={Array.from(new Set(workOrders.map(wo => wo.status).filter(Boolean))).map(status => ({ label: status, value: status }))}
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder="All Status"
              multiple={false}
            />
          </div>
          <button
            type="button"
            onClick={() => { setSearch(''); setStatusFilter(''); setRecordFilterIds(null); }}
            className="btn-secondary h-[42px] w-full"
          >
            <RotateCcw className="size-4" /> Reset
          </button>
        </div>
      </div>

      <div className="record-table-card bg-card border border-border rounded-2xl overflow-hidden hover:shadow-md transition-shadow duration-200">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[980px]">
            <thead>
              <tr className="bg-muted/50 border-b border-border">
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground">WO Number</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground">Formula / Product</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground">Requested By</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground">Planned Qty</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground text-center">Lab Formula</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground text-center">Demand / Issue</th>
                <th className="px-6 py-4 text-xs font-medium text-muted-foreground text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredWorkOrders.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <div className="size-14 rounded-2xl bg-muted flex items-center justify-center mb-4">
                        <SearchX className="size-6 text-muted-foreground/60" />
                      </div>
                      <p className="text-sm font-semibold text-foreground mb-1">No results found</p>
                      <p className="text-xs text-muted-foreground max-w-xs">
                        No work orders exist yet.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagination.pageRecords.map(wo => (
                      <tr key={wo.id} data-record-id={wo.id} className="hover:bg-muted/50 transition-colors cursor-pointer">
                    <td className="px-6 py-4 text-sm font-medium text-primary">{wo.woNo}</td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-foreground">{wo.bom.productName}</div>
                      <div className="text-xs text-muted-foreground">{wo.bom.bomCode}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs font-black uppercase text-foreground">{wo.requestedBy?.name || wo.requestedByName || 'SYSTEM'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{wo.requestDepartment || wo.requestedBy?.department || 'GENERAL'}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-foreground">{wo.plannedQty} PCS</td>
                    <td className="px-6 py-4 text-center">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        wo.labStatus === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-500' : wo.labStatus === 'REJECTED' ? 'bg-rose-500/10 text-rose-500' : 'bg-amber-500/10 text-amber-500'
                      }`}>
                        {wo.labStatus || wo.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-black uppercase text-muted-foreground">{getDemandLabel(wo)}</span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => openLabReview(wo)}
                          title={wo.labStatus === 'APPROVED' ? 'View Review' : 'Lab Review'}
                          aria-label={wo.labStatus === 'APPROVED' ? 'View Review' : 'Lab Review'}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background transition hover:border-cyan-400 hover:text-cyan-400 ${wo.labStatus === 'APPROVED' ? 'text-emerald-500' : 'text-foreground'}`}
                        >
                          <FlaskConical className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => printApprovedFormula(wo)}
                          title="Print Approved Formula"
                          aria-label="Print Approved Formula"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground transition hover:border-indigo-400 hover:text-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
                          disabled={wo.labStatus !== 'APPROVED'}
                        >
                          <Printer className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <RecordPagination
          page={pagination.page}
          totalRecords={pagination.totalRecords}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
          label="work orders"
        />
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto overscroll-contain bg-background/80 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <motion.div variants={scaleIn} initial="hidden" animate="visible" 
            className="flex max-h-[calc(100vh-3rem)] w-full max-w-[min(1040px,96vw)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]">
            <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-muted/50">
              <h2 className="text-lg font-semibold text-foreground">Raise Production Request</h2>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="size-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-6">
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1.5">Requested By (Employee Master) *</label>
                <SearchableSelect
                  options={employees.map(emp => ({
                    label: `${emp.employeeCode || ''} - ${emp.name}`,
                    value: emp.id,
                    subLabel: emp.department || emp.designation || ''
                  }))}
                  value={form.requestedById}
                  onChange={val => setForm({...form, requestedById: val})}
                  placeholder="Select requester..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1.5">Select Formula (BOM)</label>
                <SearchableSelect
                  options={[
                    { label: 'Select Formula', value: '', subLabel: 'Choose approved BOM / formula' },
                    ...boms.map(b => ({
                      label: `${b.productName} (${b.bomCode})`,
                      value: b.id,
                      subLabel: `${getBomRevision(b)} / ${formatRevisionDate(b.updatedAt || b.createdAt)}`
                    }))
                  ]}
                  value={form.bomId}
                  onChange={val => setForm({...form, bomId: val})}
                  placeholder="Select Formula..."
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-1.5">Revision</label>
                  <input
                    readOnly
                    value={createPreviewBom ? getBomRevision(createPreviewBom) : '-'}
                    className="w-full cursor-not-allowed rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm font-black uppercase text-foreground outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-1.5">Revision Date</label>
                  <input
                    readOnly
                    value={createPreviewBom ? formatRevisionDate(createPreviewBom.updatedAt || createPreviewBom.createdAt) : '-'}
                    className="w-full cursor-not-allowed rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm font-black uppercase text-foreground outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-1.5">Target Quantity</label>
                  <input type="number" required 
                    className="w-full px-3 py-2 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all duration-200" 
                    value={form.plannedQty} onChange={e=>setForm({...form, plannedQty: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-1.5">Start Date</label>
                  <input type="date" required 
                    className="w-full px-3 py-2 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all duration-200" 
                    value={form.startDate} onChange={e=>setForm({...form, startDate: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-1.5">Material Shortage</label>
                  <input
                    readOnly
                    value={createPreviewBom ? `${shortageStockLines.length} ITEMS / ${formatQty3(totalShortageQty)} SHORT` : '-'}
                    className={`w-full cursor-not-allowed rounded-xl border px-3 py-2 text-sm font-black uppercase outline-none ${
                      shortageStockLines.length
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                        : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-500'
                    }`}
                  />
                </div>
              </div>
              {createPreviewBom?.items?.length ? (
                <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                  <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-cyan-500">Formula stock snapshot</p>
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2">
                      <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-emerald-500">In Stock</p>
                      <div className="custom-scrollbar max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-1">
                        {availableStockLines.length === 0 ? <p className="px-2 py-4 text-center text-[10px] font-bold uppercase text-muted-foreground">No available lines</p> : availableStockLines.map(item => (
                          <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-2 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-black uppercase text-foreground">{item.item?.itemName}</p>
                              <p className="text-[9px] font-bold uppercase text-muted-foreground">Need {formatQty3(item.demand)}</p>
                            </div>
                            <p className="text-right text-[11px] font-black text-emerald-500">{formatQty3(item.stock)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-2">
                      <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-amber-500">Short / Kam Stock</p>
                      <div className="custom-scrollbar max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-1">
                        {shortageStockLines.length === 0 ? <p className="px-2 py-4 text-center text-[10px] font-bold uppercase text-muted-foreground">No shortage</p> : shortageStockLines.map(item => (
                          <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-2 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-black uppercase text-foreground">{item.item?.itemName}</p>
                              <p className="text-[9px] font-bold uppercase text-muted-foreground">Need {formatQty3(item.demand)} / Short {formatQty3(item.shortQty)}</p>
                            </div>
                            <p className="text-right text-[11px] font-black text-amber-500">{formatQty3(item.stock)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={()=>setShowModal(false)} 
                  className="flex-1 inline-flex justify-center items-center gap-2 px-4 py-2 text-sm font-medium
                    rounded-xl text-foreground hover:bg-muted
                    focus:outline-none focus:ring-2 focus:ring-border
                    transition-all duration-200">
                  Cancel
                </button>
                <button type="submit" disabled={loading} 
                  className="flex-1 inline-flex justify-center items-center gap-2 px-4 py-2 text-sm font-medium
                    rounded-xl bg-primary text-white hover:bg-primary/90
                    focus:outline-none focus:ring-2 focus:ring-primary/50
                    transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none">
                  {loading ? 'Sending...' : 'Send to Lab HOD'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {showLabModal && (
        <div className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto overscroll-contain bg-background/80 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <motion.div variants={scaleIn} initial="hidden" animate="visible"
            className="flex max-h-[calc(100vh-3rem)] w-full max-w-[min(1320px,96vw)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]">
            <div className="flex items-center justify-between border-b border-border bg-muted/50 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Lab Formula Review</h2>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{selectedWO?.woNo} / {selectedWO?.requestDepartment || 'Production'}</p>
              </div>
              <button onClick={() => setShowLabModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="size-5" />
              </button>
            </div>
            <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Requested Qty</p>
                  <p className="mt-2 text-2xl font-black text-foreground">{selectedWO?.plannedQty || 0}</p>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Current Lab Status</p>
                  <p className="mt-2 text-sm font-black uppercase text-amber-500">{selectedWO?.labStatus || selectedWO?.status}</p>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Store Demand</p>
                  <p className="mt-2 text-sm font-black uppercase text-cyan-500">{selectedWO ? getDemandLabel(selectedWO) : '-'}</p>
                </div>
              </div>

              {labLocked && (
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-xs font-bold text-emerald-500">
                  Formula approved ho chuka hai. Approval ke baad formula edit lock rahega.
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1.5">Formula / BOM Confirm or Change *</label>
                <SearchableSelect
                  options={boms.map(b => ({ label: `${b.productName} (${b.bomCode})`, value: b.id, subLabel: `${b.items?.length || 0} RM lines` }))}
                  value={labForm.bomId}
                  onChange={handleFormulaBomChange}
                  placeholder="Select formula"
                  disabled={labLocked}
                />
                {!labLocked && (
                  <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Formula select karne ke baad niche Edit Formula Lines me raw material add, remove, ya qty edit kar sakte hain.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1.5">Lab Checked By (Employee Master) *</label>
                <SearchableSelect
                  options={employees.map(emp => ({
                    label: `${emp.employeeCode || ''} - ${emp.name}`,
                    value: emp.id,
                    subLabel: emp.department || emp.designation || ''
                  }))}
                  value={labForm.reviewedById}
                  onChange={reviewedById => setLabForm(prev => ({ ...prev, reviewedById }))}
                  placeholder="Select lab reviewer..."
                  disabled={labLocked}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-border bg-background p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Previous Formula</p>
                    <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-black uppercase text-muted-foreground">REV {revisionBefore}</span>
                  </div>
                  <div className="custom-scrollbar max-h-64 overflow-y-auto overscroll-contain pr-1">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          <th className="py-3">Raw Material</th>
                          <th className="py-3 text-right">Per Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {normalizeFormulaItems(previousFormulaSource).map(item => (
                          <tr key={item.id}>
                            <td className="py-3 pr-3">
                              <p className="text-xs font-black uppercase text-foreground">{item.name}</p>
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{item.code}</p>
                            </td>
                            <td className="py-3 text-right text-xs font-black text-muted-foreground">{formatQty3(item.qty)} {item.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className={`rounded-2xl border p-4 ${revisionAfter !== revisionBefore ? 'border-amber-500/30 bg-amber-500/5' : 'border-border bg-background'}`}>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[10px] font-black uppercase tracking-widest text-cyan-500">Edit Formula Lines</p>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase ${revisionAfter !== revisionBefore ? 'bg-amber-500/15 text-amber-500' : 'bg-muted text-muted-foreground'}`}>REV {revisionAfter}</span>
                  </div>
                  {!labLocked && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{labForm.formulaItems.length} material lines</p>
                        <button type="button" onClick={addFormulaLine} className="inline-flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-[10px] font-black uppercase text-primary transition hover:bg-primary hover:text-white">
                          <Plus className="size-3.5" /> Add RM
                        </button>
                      </div>
                      <div className="custom-scrollbar max-h-72 space-y-2 overflow-y-auto overscroll-contain pr-1">
                        {labForm.formulaItems.map((line, index) => (
                          <div key={line.key || `${line.itemId}-${index}`} className="grid grid-cols-1 gap-2 rounded-2xl border border-border bg-card/60 p-3 md:grid-cols-[1fr_90px_74px_36px]">
                            <SearchableSelect
                              options={items.map(item => ({
                                label: `${item.itemCode} - ${item.itemName}`,
                                value: item.id,
                                subLabel: `${item.itemType?.replace('_', ' ')} / ${item.unit?.unitCode || 'NOS'}`
                              }))}
                              value={line.itemId}
                              onChange={itemId => updateFormulaLine(index, { itemId })}
                              placeholder="Select raw material..."
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={line.qty}
                              onChange={e => updateFormulaQty(index, e.target.value)}
                              onBlur={e => formatFormulaQtyOnBlur(index, e.target.value)}
                              className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-black text-foreground outline-none focus:border-primary"
                              placeholder="Qty"
                            />
                            <input
                              value={line.unit || resolveItemUnit(line.itemId)}
                              onChange={e => updateFormulaLine(index, { unit: e.target.value.toUpperCase() })}
                              className="h-11 rounded-xl border border-border bg-background px-3 text-xs font-black uppercase text-muted-foreground outline-none focus:border-primary"
                              placeholder="Unit"
                            />
                            <button
                              type="button"
                              onClick={() => removeFormulaLine(index)}
                              disabled={labForm.formulaItems.length <= 1}
                              className="inline-flex h-11 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 transition hover:bg-rose-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                              title="Remove material line"
                            >
                              <X className="size-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {labLocked && (
                    <div className="custom-scrollbar max-h-72 overflow-y-auto overscroll-contain pr-1">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                            <th className="py-3">Raw Material</th>
                            <th className="py-3 text-right">Per Qty</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {normalizeFormulaItems(newFormulaSource).map(item => (
                            <tr key={item.id}>
                              <td className="py-3 pr-3">
                                <p className="text-xs font-black uppercase text-foreground">{item.name}</p>
                                <p className="text-[10px] font-bold uppercase text-muted-foreground">{item.code}</p>
                              </td>
                              <td className="py-3 text-right text-xs font-black text-foreground">{formatQty3(item.qty)} {item.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-cyan-500">Formula material vs current stock</p>
                  <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-black uppercase text-muted-foreground">{normalizeFormulaItems(newFormulaSource).length || 0} lines</span>
                </div>
                <div className="custom-scrollbar max-h-72 overflow-auto overscroll-contain pr-1">
                  <table className="w-full min-w-[560px] text-left">
                    <thead>
                      <tr className="border-b border-border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                        <th className="py-3">Raw Material</th>
                        <th className="py-3 text-right">Per Qty</th>
                        <th className="py-3 text-right">Required</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {normalizeFormulaItems(newFormulaSource).map(item => {
                        const requiredQty = Number(item.qty || 0) * Number(selectedWO?.plannedQty || 0);
                        const stock = getStockForItem(item.itemId);
                        return (
                          <tr key={item.id}>
                            <td className="py-3 pr-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-black uppercase text-foreground">{item.name}</p>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${stock >= requiredQty ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                                  Stock {formatQty3(stock)}
                                </span>
                              </div>
                              <p className="text-[10px] font-bold uppercase text-muted-foreground">{item.code}</p>
                            </td>
                            <td className="py-3 text-right text-xs font-bold text-muted-foreground">{formatQty3(item.qty)} {item.unit}</td>
                            <td className="py-3 text-right text-xs font-black text-foreground">{formatQty3(requiredQty)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1.5">Lab Remark</label>
                <textarea
                  className="w-full min-h-[96px] rounded-xl border border-border bg-background px-3 py-2 text-sm font-bold text-foreground focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  value={labForm.labRemark}
                  onChange={e => setLabForm(prev => ({ ...prev, labRemark: e.target.value }))}
                  placeholder="Formula confirmed, changed reason, test note..."
                  disabled={labLocked}
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setShowLabModal(false)} className="btn-secondary px-6">Cancel</button>
                <button type="button" disabled={loading || labLocked} onClick={() => handleLabReview('REJECTED')} className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-6 py-2 text-sm font-black uppercase text-rose-500 transition hover:bg-rose-500/15 disabled:opacity-50">
                  <XCircle className="size-4" /> Reject
                </button>
                <button type="button" disabled={loading || labLocked} onClick={() => handleLabReview('APPROVED')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-sm font-black uppercase text-white transition hover:bg-emerald-700 disabled:opacity-50">
                  <CheckCircle2 className="size-4" /> Confirm Formula
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};

export default WorkOrders;
