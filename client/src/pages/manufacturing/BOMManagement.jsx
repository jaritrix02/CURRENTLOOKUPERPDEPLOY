import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FlaskConical, Plus, Search, RotateCcw, 
  Layers, Beaker, ClipboardList, Activity, 
  Trash2, Edit3, ChevronRight, Download, 
  Zap, X, Info, Filter, LayoutGrid, 
  Printer, Archive, Database, Droplets, Target
} from 'lucide-react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { 
  Modal, Badge, PageHeader, Spinner, Empty, FormRow, 
  SearchableSelect, ExportButton, RecordSearchFilter, RecordPagination, useRecordPagination
} from '../../components/ui';
import { exportToCSV } from '../../utils/exportUtils';

const FORMULA_STATUS_CARDS = [
  { key: 'FORMULAS', label: 'Active Formulas', active: 'bg-blue-600 text-white shadow-md shadow-blue-500/15', idle: 'bg-blue-500/10 text-blue-700 dark:text-blue-300' },
  { key: 'INGREDIENTS', label: 'Material Ingredients', active: 'bg-cyan-600 text-white shadow-md shadow-cyan-500/15', idle: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
  { key: 'VERTICALS', label: 'Product Verticals', active: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15', idle: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { key: 'REVISIONS', label: 'Recipe Iterations', active: 'bg-amber-500 text-white shadow-md shadow-amber-500/15', idle: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' }
];

const STAGE_OPTIONS = [
  { label: 'Kneader 1', value: 1, short: 'K1' },
  { label: 'Kneader 2', value: 2, short: 'K2' },
  { label: 'Final Addition', value: 3, short: 'FIN' }
];

const INGREDIENT_TYPE_OPTIONS = [
  { label: 'All Materials', value: 'ALL' },
  { label: 'Raw Material', value: 'RAW_MATERIAL' },
  { label: 'Semi Finished', value: 'SEMI_FINISHED' }
];

const getStageLabel = (level) => STAGE_OPTIONS.find(option => option.value === Number(level || 1))?.label || 'Kneader 1';
const getStageShort = (level) => STAGE_OPTIONS.find(option => option.value === Number(level || 1))?.short || 'K1';
const normalizeUnit = (unit) => String(unit || '').trim().toUpperCase();
const toKg = (qty, unit) => {
  const amount = Number(qty || 0);
  if (!Number.isFinite(amount)) return 0;
  const normalized = normalizeUnit(unit);
  if (normalized === 'KG') return amount;
  if (['GM', 'G', 'GRAM', 'GRAMS'].includes(normalized)) return amount / 1000;
  return 0;
};
const formatQty3 = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};
const formatKg = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const isThreeDigitQty = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return true;
  if (!/^\d{0,3}(\.\d{0,3})?$/.test(raw)) return false;
  return Number(raw) <= 999.999;
};
const printFormula = (bom = {}) => {
  const lines = [...(bom.items || [])].sort((a, b) => Number(a.level || 1) - Number(b.level || 1));
  const formatQty = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const sumByLevel = (level) => lines
    .filter(line => Number(line.level || 1) === level)
    .reduce((total, line) => total + toKg(line.qty, line.unit || line.item?.unit?.unitCode), 0);
  const kneader1TotalKg = sumByLevel(1);
  const kneader2AdditionKg = sumByLevel(2);
  const transferQty = Number(bom.kneader1TransferQty || 0);
  const transferUnit = bom.kneader1TransferUnit || 'KG';
  const transferKg = toKg(transferQty, transferUnit);
  const kneader2TotalKg = transferKg + kneader2AdditionKg;
  const formulaTotalKg = kneader1TotalKg + kneader2AdditionKg;
  const printWindow = window.open('', '_blank', 'width=980,height=1200');
  if (!printWindow) {
    toast.error('Print window open nahi ho paayi');
    return;
  }
  let previousLevel = null;
  const transferLine = transferQty > 0 ? `
    <tr class="transfer-row">
      <td>→</td>
      <td>Kneader 2</td>
      <td>K1 OUTPUT</td>
      <td>Material - ${formatQty(transferQty)} ${transferUnit} from Kneader -1</td>
      <td class="right">${formatQty(transferQty)}</td>
      <td>${transferUnit}</td>
    </tr>
  ` : '';
  let insertedKneader2Transfer = false;
  const rows = lines.map((line, index) => {
    const level = Number(line.level || 1);
    const shouldInsertTransfer = level === 2 && !insertedKneader2Transfer;
    if (shouldInsertTransfer) insertedKneader2Transfer = true;
    const stageHeader = level !== previousLevel ? `
      <tr class="stage-row">
        <td colspan="6">${getStageLabel(level)}</td>
      </tr>
      ${shouldInsertTransfer ? transferLine : ''}
    ` : '';
    previousLevel = level;
    return `
      ${stageHeader}
      <tr>
        <td>${index + 1}</td>
        <td>${getStageLabel(level)}</td>
        <td>${line.item?.itemCode || '-'}</td>
        <td>${line.item?.itemName || '-'}</td>
        <td class="right">${formatQty(line.qty)}</td>
        <td>${line.unit || line.item?.unit?.unitCode || ''}</td>
      </tr>
    `;
  }).join('') || (transferLine ? `
    <tr class="stage-row">
      <td colspan="6">Kneader 2</td>
    </tr>
    ${transferLine}
  ` : '');
  const groupedRows = (() => {
    let rowNumber = 0;
    const materialRow = (line) => {
      const level = Number(line.level || 1);
      rowNumber += 1;
      return `
        <tr>
          <td>${rowNumber}</td>
          <td>${getStageLabel(level)}</td>
          <td>${line.item?.itemCode || '-'}</td>
          <td>${line.item?.itemName || '-'}</td>
          <td class="right">${formatQty(line.qty)}</td>
          <td>${line.unit || line.item?.unit?.unitCode || ''}</td>
        </tr>
      `;
    };
    const section = (level, sectionLines, totalLabel, totalQty, extraTopRow = '') => {
      if (!sectionLines.length && !extraTopRow) return '';
      return `
        <tr class="stage-row">
          <td colspan="6">${getStageLabel(level)}</td>
        </tr>
        ${extraTopRow}
        ${sectionLines.map(materialRow).join('')}
        <tr class="section-total-row">
          <td colspan="4">${totalLabel}</td>
          <td class="right">${formatQty(totalQty)}</td>
          <td>KG</td>
        </tr>
      `;
    };
    const kneader1Lines = lines.filter(line => Number(line.level || 1) === 1);
    const kneader2Lines = lines.filter(line => Number(line.level || 1) === 2);
    const otherLines = lines.filter(line => ![1, 2].includes(Number(line.level || 1)));
    return [
      section(1, kneader1Lines, 'Kneader 1 Total Weight', kneader1TotalKg),
      section(2, kneader2Lines, 'Kneader 2 Total Weight', kneader2TotalKg, transferLine),
      otherLines.map(materialRow).join('')
    ].join('') || '<tr><td colspan="6">No material lines</td></tr>';
  })();
  printWindow.document.write(`<!doctype html>
    <html>
      <head>
        <title>${bom.bomCode || 'Formula'}</title>
        <style>
          body{font-family:Arial,sans-serif;margin:0;background:#fff;color:#111}
          .sheet{max-width:920px;margin:0 auto;padding:28px}
          .company{border:2px solid #111;text-align:center;padding:12px 14px;margin-bottom:10px}
          .company h1{font-family:Georgia,serif;font-size:30px;line-height:1;margin:0;text-transform:uppercase;letter-spacing:.03em}
          .company p{margin:7px 0 0;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.12em}
          .title{border:1px solid #111;border-top:0;text-align:center;padding:8px 10px;margin-bottom:14px;font-size:20px;font-weight:900;text-transform:uppercase;color:#dc2626}
          h2{font-size:18px;margin:0 0 6px;text-transform:uppercase}
          .meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}
          .box{border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px}
          .box strong{display:block;margin-top:4px;font-size:15px}
          .label{display:block;color:#64748b;font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.08em}
          table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}
          th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}
          th{background:#eef2ff;font-size:10px;text-transform:uppercase;letter-spacing:.08em}
          .stage-row td{background:#111827;color:#fff;font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.08em}
          .transfer-row td{background:#fff7ed;font-weight:900;text-transform:uppercase}
          .section-total-row td{background:#ecfeff;font-weight:900;text-transform:uppercase}
          tfoot td{background:#f8fafc;font-weight:900;text-transform:uppercase}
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
          <button class="print-btn" onclick="window.print()">Print Formula</button>
        </div>
        <div class="sheet">
          <div class="company">
            <h1>NU-CORK PRODUCTS (P) LTD.</h1>
            <p>Manufacturing Formula / Bill of Material</p>
          </div>
          <div class="title">Formula Preview</div>
          <h2>${bom.productName || 'Manufacturing Formula'}</h2>
          <div class="meta">
            <div class="box"><span class="label">Formula Code</span>${bom.bomCode || '-'}</div>
            <div class="box"><span class="label">Product</span>${bom.productName || '-'}</div>
            <div class="box"><span class="label">Version</span>${bom.version || '-'}</div>
          </div>
          <table>
            <thead><tr><th>#</th><th>Stage</th><th>Item Code</th><th>Material</th><th>Qty</th><th>Unit</th></tr></thead>
            <tbody>${groupedRows}</tbody>
            <tfoot>
              <tr><td colspan="4">Formula Material Total (excluding transfer duplication)</td><td class="right">${formatQty(formulaTotalKg)}</td><td>KG</td></tr>
              <tr><td colspan="4">Kneader 2 Batch Total (including transfer)</td><td class="right">${formatQty(kneader2TotalKg)}</td><td>KG</td></tr>
            </tfoot>
          </table>
        </div>
      </body>
    </html>`);
  printWindow.document.close();
};

const BOMManagement = () => {
  const [boms, setBoms] = useState([]);
  const [items, setItems] = useState([]);
  const [stockByItem, setStockByItem] = useState({});
  const [stockLoading, setStockLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formulaStep, setFormulaStep] = useState(1);
  const [form, setForm] = useState({
    productName: '',
    version: 'V1.0',
    kneader1TransferQty: '',
    kneader1TransferUnit: 'KG',
    bomItems: [{ itemId: '', qty: '', unit: 'KG', level: 1 }]
  });
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [ingredientTypeFilter, setIngredientTypeFilter] = useState('ALL');
  const materialInputRefs = useRef({});
  const qtyInputRefs = useRef({});

  const refreshStock = async () => {
    setStockLoading(true);
    try {
      // Fetch directly from /products to match the Products.jsx records (no Purchase Bills)
      const productRes = await api.get('/products').catch(() => ({ data: { data: [] } }));
      const stockMap = (productRes.data.data || []).reduce((acc, product) => {
        if (product.itemId) {
          acc[product.itemId] = (acc[product.itemId] || 0) + Number(product.quantity || 0);
        }
        return acc;
      }, {});
      setStockByItem(stockMap);
    } catch (err) {
      // fallback: keep existing data
    }
    setStockLoading(false);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [bomRes, itemRes] = await Promise.all([
        api.get('/bom'),
        api.get('/items')
      ]);
      setBoms(bomRes.data.data || []);
      setItems(itemRes.data.data?.filter(i => ['RAW_MATERIAL', 'SEMI_FINISHED'].includes(i.itemType)) || []);
      await refreshStock();
    } catch (err) { toast.error('Recipe Archive Sync Failure'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  // Refresh stock every time the formula modal opens
  useEffect(() => {
    if (showModal) refreshStock();
  }, [showModal]);

  const filteredBoms = useMemo(() => {
    return boms.filter(b => {
      const s = search.toLowerCase();
      const matchesSearch = !s || b.productName?.toLowerCase().includes(s) || b.bomCode?.toLowerCase().includes(s);
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(b.id);
      return matchesSearch && matchesExcel;
    });
  }, [boms, search, recordFilterIds]);
  const pagination = useRecordPagination(filteredBoms, {
    resetKey: JSON.stringify({ search, recordFilterIds })
  });

  const handleExport = () => {
    const headers = [
      { label: 'BOM CODE', key: 'bomCode' },
      { label: 'PRODUCT', key: 'productName' },
      { label: 'VERSION', key: 'version' },
      { label: 'INGREDIENTS', key: 'items.length' }
    ];
    exportToCSV(filteredBoms, 'Manufacturing_Recipes', headers);
    toast.success('Formula Ledger Exported');
  };

  const focusMaterialRow = (index) => window.setTimeout(() => materialInputRefs.current[index]?.focus(), 0);
  const focusQtyRow = (index) => window.setTimeout(() => qtyInputRefs.current[index]?.focus(), 0);
  const handleAddItem = (level = 1, focusNew = false) => {
    const nextIndex = form.bomItems.length;
    setForm({ ...form, bomItems: [...form.bomItems, { itemId: '', qty: '', unit: 'KG', level }] });
    if (focusNew) focusMaterialRow(nextIndex);
  };
  const handleRemoveItem = (index) => setForm({ ...form, bomItems: form.bomItems.length > 1 ? form.bomItems.filter((_, i) => i !== index) : form.bomItems });
  const handleUpdateItem = (index, patch) => {
    const newItems = [...form.bomItems];
    newItems[index] = { ...newItems[index], ...patch };
    setForm({ ...form, bomItems: newItems });
  };
  const handleSelectItem = (index, value) => {
    const currentLevel = Number(form.bomItems[index]?.level || 1);
    const duplicate = form.bomItems.some((item, itemIndex) => (
      itemIndex !== index &&
      Number(item.level || 1) === currentLevel &&
      (item.itemId || item.item?.id) === value
    ));
    if (duplicate) {
      toast.error('Same material is already added in this kneader');
      return;
    }
    handleUpdateItem(index, { itemId: value, unit: resolveUnit(value, form.bomItems[index]?.unit) });
    focusQtyRow(index);
  };
  const handleQtyChange = (index, value) => {
    if (!isThreeDigitQty(value)) {
      toast.error('Quantity max 3 digits aur 3 decimal tak allowed hai');
      return;
    }
    handleUpdateItem(index, { qty: value });
  };
  const handleQtyBlur = (index, value) => {
    if (String(value ?? '').trim() === '') return;
    handleUpdateItem(index, { qty: formatQty3(value) });
  };
  const handleTransferQtyChange = (value) => {
    if (!isThreeDigitQty(value)) {
      toast.error('Transfer quantity max 3 digits aur 3 decimal tak allowed hai');
      return;
    }
    setForm({ ...form, kneader1TransferQty: value });
  };
  const handleTransferQtyBlur = (value) => {
    if (String(value ?? '').trim() === '') return;
    setForm(prev => ({ ...prev, kneader1TransferQty: formatQty3(value) }));
  };
  const resolveUnit = (itemId, fallback = 'KG') => items.find(item => item.id === itemId)?.unit?.unitCode || fallback || 'KG';
  const getItemStockText = (itemId) => {
    if (!itemId) return '-';
    const item = items.find(entry => entry.id === itemId);
    return `${Number(stockByItem[itemId] || 0).toLocaleString()} ${item?.unit?.unitCode || ''}`.trim();
  };
  const ingredientOptions = items
    .filter(item => ingredientTypeFilter === 'ALL' || item.itemType === ingredientTypeFilter)
    .map(i => ({
      label: `${i.itemCode} - ${i.itemName}`,
      value: i.id
    }));
  const ingredientTypeSelectOptions = INGREDIENT_TYPE_OPTIONS.map(option => ({
    label: option.label,
    value: option.value,
    subLabel: option.value === 'ALL' ? 'Show raw and semi-finished materials' : 'Filter material registry'
  }));
  const getIngredientOptionsForRow = (rowIndex, level) => {
    const usedIds = new Set(
      form.bomItems
        .filter((item, index) => index !== rowIndex && Number(item.level || 1) === Number(level))
        .map(item => item.itemId || item.item?.id)
        .filter(Boolean)
    );
    return ingredientOptions.filter(option => !usedIds.has(option.value));
  };
  const formulaStats = {
    FORMULAS: boms.length,
    INGREDIENTS: new Set(boms.flatMap(b => b.items.map(i => i.itemId))).size,
    VERTICALS: new Set(boms.map(b => b.productName)).size,
    REVISIONS: `${boms.filter(b => b.version.startsWith('V2')).length} Updates`
  };
  const getItemsByLevel = (level) => form.bomItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => Number(item.level || 1) === level);
  const kneader1TotalKg = form.bomItems
    .filter(item => Number(item.level || 1) === 1)
    .reduce((total, item) => total + toKg(item.qty, item.unit), 0);
  const kneader2AdditionsKg = form.bomItems
    .filter(item => Number(item.level || 1) === 2)
    .reduce((total, item) => total + toKg(item.qty, item.unit), 0);
  const kneader1TransferKg = toKg(form.kneader1TransferQty, form.kneader1TransferUnit);
  const kneader2TotalKg = kneader1TransferKg + kneader2AdditionsKg;
  const activeLevel = formulaStep === 1 ? 1 : 2;
  const activeRows = getItemsByLevel(activeLevel);
  const activeSectionTotal = activeLevel === 1 ? kneader1TotalKg : kneader2AdditionsKg;

  const getAdjacentRowIndex = (index, level, direction) => {
    const rows = getItemsByLevel(level);
    const rowPosition = rows.findIndex(row => row.index === index);
    if (rowPosition === -1) return null;
    return rows[rowPosition + direction]?.index ?? null;
  };
  const focusIngredientCell = (index, cell = 'material') => {
    if (index == null) return;
    if (cell === 'qty') focusQtyRow(index);
    else focusMaterialRow(index);
  };
  const moveIngredientCell = (event, index, level, cell, meta = {}) => {
    const { isDropdownOpen = false } = meta;
    const { key, currentTarget } = event;
    const atStart = typeof currentTarget?.selectionStart === 'number' ? currentTarget.selectionStart === 0 : true;
    const atEnd = typeof currentTarget?.selectionEnd === 'number'
      ? currentTarget.selectionEnd === String(currentTarget.value || '').length
      : true;

    if (cell === 'material' && isDropdownOpen && ['ArrowUp', 'ArrowDown', 'Enter'].includes(key)) return false;

    if (key === 'ArrowDown') {
      event.preventDefault();
      focusIngredientCell(getAdjacentRowIndex(index, level, 1), cell);
      return true;
    }
    if (key === 'ArrowUp') {
      event.preventDefault();
      focusIngredientCell(getAdjacentRowIndex(index, level, -1), cell);
      return true;
    }
    if (key === 'ArrowRight' && cell === 'material') {
      event.preventDefault();
      focusIngredientCell(index, 'qty');
      return true;
    }
    if (key === 'ArrowRight' && cell === 'qty' && atEnd) {
      const nextIndex = getAdjacentRowIndex(index, level, 1);
      if (nextIndex == null) return false;
      event.preventDefault();
      focusIngredientCell(nextIndex, 'material');
      return true;
    }
    if (key === 'ArrowLeft' && cell === 'qty') {
      event.preventDefault();
      focusIngredientCell(index, 'material');
      return true;
    }
    if (key === 'ArrowLeft' && cell === 'material' && atStart) {
      const previousIndex = getAdjacentRowIndex(index, level, -1);
      if (previousIndex == null) return false;
      event.preventDefault();
      focusIngredientCell(previousIndex, 'qty');
      return true;
    }

    return false;
  };
  const handleQtyKeyDown = (event, index, level) => {
    if (moveIngredientCell(event, index, level, 'qty')) return;
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const nextRow = form.bomItems
      .map((item, itemIndex) => ({ item, itemIndex }))
      .find(({ item, itemIndex }) => itemIndex > index && Number(item.level || 1) === Number(level));

    if (nextRow) {
      const targetIndex = nextRow.itemIndex;
      if (nextRow.item.itemId || nextRow.item.item?.id) focusQtyRow(targetIndex);
      else focusMaterialRow(targetIndex);
      return;
    }

    handleAddItem(level, true);
  };
  const handleMaterialGridKeyDown = (event, index, level, state) => (
    moveIngredientCell(event, index, level, 'material', { isDropdownOpen: state.isOpen })
  );
  const handleIngredientTableWheel = (event) => {
    event.currentTarget.scrollTop += event.deltaY;
    event.currentTarget.scrollLeft += event.deltaX;
    event.stopPropagation();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const tid = toast.loading('Synchronizing Production Recipe...');
    setLoading(true);
    try {
      const payloadItems = form.bomItems
        .filter(item => item.itemId || item.item?.id)
        .map(item => ({
          itemId: item.itemId || item.item?.id,
          qty: Number(item.qty || 0),
          level: Number(item.level || 1),
          unit: item.unit || item.item?.unit?.unitCode || resolveUnit(item.itemId || item.item?.id)
        }));
      if (!form.productName.trim()) throw new Error('Product name required');
      if (!payloadItems.length) throw new Error('Select at least one raw or semi-finished material');
      const payload = {
        productName: form.productName,
        version: form.version,
        kneader1TransferQty: Number(form.kneader1TransferQty || 0),
        kneader1TransferUnit: form.kneader1TransferUnit || 'KG',
        items: payloadItems
      };
      if (editingId) await api.put(`/bom/${editingId}`, payload);
      else await api.post('/bom', payload);
      toast.success('Formula Authorized', { id: tid }); setShowModal(false); load();
    } catch (err) { toast.error(err.response?.data?.message || err.message || 'Transaction error', { id: tid }); }
    finally { setLoading(false); }
  };

  return (
    <div className="record-page-shell animate-fade-in space-y-5 pb-4 h-full overflow-y-auto custom-scrollbar">
      <PageHeader 
        title="Manufacturing Formula Registry" 
        subtitle="Master repository for production recipes, material compositions, and bill of materials management."
        icon={<FlaskConical size={28} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <button className="btn-primary" onClick={() => { setEditingId(null); setFormulaStep(1); setIngredientTypeFilter('ALL'); setForm({ productName:'', version:'V1.0', kneader1TransferQty:'', kneader1TransferUnit:'KG', bomItems:[{ itemId:'', qty:'', unit:'KG', level:1 }] }); setShowModal(true); }}><Plus size={16} /> Initialize New Recipe</button>
        </>} 
      />

      <div className="card grid gap-2 p-2 md:grid-cols-4">
        {FORMULA_STATUS_CARDS.map((card, index) => (
          <motion.div
            key={card.key}
            initial={{ opacity:0, y:8 }}
            animate={{ opacity:1, y:0 }}
            transition={{ delay: index * 0.04 }}
            className={`rounded-lg px-3 py-2 transition-all ${index === 0 ? card.active : card.idle}`}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest">{card.label}</span>
              <span className="text-lg font-black">{formulaStats[card.key]}</span>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-[minmax(0,1fr)_44px] md:items-end">
        <RecordSearchFilter
          label="Formula Registry Search"
          records={boms}
          getLabel={b => `${b.bomCode || ''} - ${b.productName || 'Formula'} - ${b.version || ''}`}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Formulas"
          compact
        />
        <button onClick={() => { setSearch(''); setRecordFilterIds(null); }} className="btn-secondary h-9 w-11 px-0 py-0"><RotateCcw size={14}/></button>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar" style={{ minHeight: 'auto', maxHeight: '380px' }}>
            <table className="w-full min-w-[1120px] border-collapse">
              <thead className="bg-slate-50/80 text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                <tr>
                  <th className="w-16 px-6 py-4 text-left">
                    <input type="checkbox" disabled className="h-4 w-4 rounded border-slate-300 accent-blue-600 opacity-40" />
                  </th>
                  {['Formula Code', 'Product / Version', 'Raw Materials', 'Stock State', 'Authority State', 'Actions'].map((header, index) => (
                    <th key={header} className={`px-6 py-4 text-left text-[11px] font-bold tracking-wide ${index === 5 ? 'text-right' : ''}`}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {pagination.pageRecords.length === 0 ? (
                  <tr><td colSpan={7}><Empty message="No production formulas detected in registry" /></td></tr>
                ) : pagination.pageRecords.map((bom) => {
                  const totalLines = bom.items?.length || 0;
                  const coveredLines = (bom.items || []).filter(line => Number(stockByItem[line.itemId] || 0) > 0).length;
                  return (
                    <tr key={bom.id} data-record-id={bom.id} className="group transition-all hover:bg-slate-50/80 dark:hover:bg-white/[0.04]">
                      <td className="px-6 py-4">
                        <input type="checkbox" disabled className="h-4 w-4 rounded border-slate-300 accent-blue-600 opacity-40" />
                      </td>
                      <td className="px-6 py-4 font-mono text-xs font-bold tracking-wide text-blue-600">{bom.bomCode}</td>
                      <td className="px-6 py-4">
                        <div className="text-xs font-black uppercase text-slate-900 dark:text-white">{bom.productName}</div>
                        <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{bom.version}</div>
                      </td>
                      <td className="max-w-[560px] px-6 py-4 align-middle">
                        <div className="flex max-w-[560px] flex-nowrap gap-1.5 overflow-x-auto overflow-y-hidden pr-1 custom-scrollbar">
                          {(bom.items || []).map(line => (
                            <span key={line.id} className="inline-flex h-7 max-w-[210px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-black uppercase text-slate-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-white">
                              <span className="shrink-0 rounded bg-blue-600/10 px-1.5 py-0.5 text-[9px] text-blue-600 dark:text-cyan-300">{getStageShort(line.level)}</span>
                              <span className="min-w-0 truncate leading-none">{line.item?.itemName || '-'}</span>
                              <span className="shrink-0 text-blue-600 dark:text-cyan-300">{formatQty3(line.qty)} {line.unit}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 text-[10px] font-black uppercase text-cyan-500">
                          {coveredLines}/{totalLines} lines
                        </span>
                      </td>
                      <td className="px-6 py-4"><Badge status="ACTIVE" /></td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex min-w-[116px] justify-end gap-2">
                          <button onClick={() => { setEditingId(bom.id); setFormulaStep(1); setIngredientTypeFilter('ALL'); setForm({ productName: bom.productName, version: bom.version, kneader1TransferQty: bom.kneader1TransferQty ? formatQty3(bom.kneader1TransferQty) : '', kneader1TransferUnit: bom.kneader1TransferUnit || 'KG', bomItems: bom.items.map(item => ({ itemId: item.itemId, qty: formatQty3(item.qty), level: item.level || 1, unit: item.unit || item.item?.unit?.unitCode || 'KG' })) }); setShowModal(true); }} className="rounded-lg bg-slate-100 p-2.5 text-slate-600 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/10" title="Edit Formula"><Edit3 size={16}/></button>
                          <button onClick={() => printFormula(bom)} className="rounded-lg bg-slate-100 p-2.5 text-slate-600 transition-all hover:bg-indigo-600 hover:text-white dark:bg-white/10" title="Print Formula"><Printer size={16}/></button>
                          <button onClick={() => { if(confirm('Archive production recipe?')) api.delete(`/bom/${bom.id}`).then(load) }} className="rounded-lg bg-rose-500/10 p-2.5 text-rose-600 transition-all hover:bg-rose-600 hover:text-white" title="Delete Formula"><Trash2 size={16}/></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="formulas" />
        </div>
      )}

      {loading ? <Spinner size="lg" /> : (
        <div className="hidden">
          <AnimatePresence>
            {filteredBoms.length === 0 ? (
              <div className="col-span-full"><Empty message="No production formulas detected in registry" /></div>
            ) : filteredBoms.map((bom, idx) => (
              <motion.div 
                key={bom.id} 
                initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }} transition={{ delay: idx * 0.05 }}
                className="card p-8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border-slate-200 dark:border-white/5 shadow-2xl hover:shadow-blue-500/10 transition-all duration-500 group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-8 text-blue-600/5"><FlaskConical size={120}/></div>
                
                <div className="flex justify-between items-start relative z-10 mb-8">
                   <div className="space-y-1">
                      <h3 className="text-[14px] font-black text-slate-900 dark:text-white uppercase tracking-tight leading-none group-hover:text-blue-600 transition-colors">{bom.productName}</h3>
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em] mt-2 leading-none">{bom.bomCode} • {bom.version}</p>
                   </div>
                   <Badge status="ACTIVE" />
                </div>

                <div className="space-y-3 relative z-10 max-h-[120px] overflow-y-auto custom-scrollbar pr-2">
                   {bom.items.map((bi, i) => (
                      <div key={i} className="flex justify-between items-center p-3 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/10 group-hover:bg-blue-600/5 transition-colors">
                         <div className="flex items-center gap-3">
                            <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"/>
                            <span className="text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-tight line-clamp-1">{bi.item.itemName}</span>
                         </div>
                          <span className="text-[10px] font-black text-blue-600">{formatQty3(bi.qty)} {bi.unit}</span>
                      </div>
                   ))}
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-white/5 flex justify-end gap-3 relative z-10">
                   <button onClick={() => { setEditingId(bom.id); setFormulaStep(1); setForm({ productName: bom.productName, version: bom.version, kneader1TransferQty: bom.kneader1TransferQty ? formatQty3(bom.kneader1TransferQty) : '', kneader1TransferUnit: bom.kneader1TransferUnit || 'KG', bomItems: bom.items.map(item => ({ itemId: item.itemId, qty: formatQty3(item.qty), level: item.level || 1, unit: item.unit || item.item?.unit?.unitCode || 'KG' })) }); setShowModal(true); }} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Edit3 size={14}/></button>
                   <button className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"><Printer size={14}/></button>
                   <button onClick={() => { if(confirm('Archive production recipe?')) api.delete(`/bom/${bom.id}`).then(load) }} className="p-3 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:bg-rose-600 hover:text-white transition-all shadow-sm"><Trash2 size={14}/></button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* BOM MODAL */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={editingId ? 'Refine Production Formula' : 'Recipe Authorization Initialization'} size="xl">
        <div className="flex h-[82vh] flex-col">
          <div className="flex min-h-0 flex-1 flex-col space-y-3 overflow-hidden pr-3">
            <div className="grid grid-cols-1 gap-2 border-b border-slate-200 pb-3 dark:border-white/10 md:grid-cols-[minmax(0,1fr)_180px]">
              <div>
                <label className="label mb-1 text-[10px]">Product Nomenclature *</label>
                <input className="input-field h-9 rounded-lg px-3 text-xs font-black uppercase tracking-tight" placeholder="E.G. AIRCELL BLOCK G4" value={form.productName} onChange={e => setForm({...form, productName: e.target.value.toUpperCase()})} />
              </div>
              <div>
                <label className="label mb-1 text-[10px]">Recipe Version</label>
                <input className="input-field h-9 rounded-lg px-3 text-xs font-black uppercase" placeholder="V1.0" value={form.version} onChange={e => setForm({...form, version: e.target.value.toUpperCase()})} />
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col space-y-3">
               <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400"><Beaker size={14}/> Ingredient Decomposition</p>
               </div>

               <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-white/10 dark:bg-white/[0.03]">
                 {[1, 2].map(step => (
                   <button
                     key={step}
                     onClick={() => setFormulaStep(step)}
                     className={`h-9 flex-1 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${formulaStep === step ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20' : 'text-slate-500 hover:bg-white dark:hover:bg-white/5'}`}
                   >
                     {step === 1 ? '1. Kneader 1' : '2. Kneader 2'}
                   </button>
                 ))}
               </div>

               <AnimatePresence mode="wait">
                 <motion.div
                   key={formulaStep}
                   initial={{ opacity: 0, x: formulaStep === 1 ? -12 : 12 }}
                   animate={{ opacity: 1, x: 0 }}
                   exit={{ opacity: 0, x: formulaStep === 1 ? 12 : -12 }}
                   transition={{ duration: 0.18 }}
                   className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/60 dark:border-white/10 dark:bg-white/[0.02]"
                 >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-800 dark:text-white">{getStageLabel(activeLevel)}</p>
                        <p className="text-[10px] font-bold uppercase text-slate-400">{activeLevel === 1 ? 'Base batch ingredients' : 'Transfer from Kneader 1 plus additional ingredients'}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="w-52">
                          <SearchableSelect
                            minimal
                            options={ingredientTypeSelectOptions}
                            value={ingredientTypeFilter}
                            onChange={setIngredientTypeFilter}
                            placeholder="Material Type..."
                          />
                        </div>
                        <button onClick={() => handleAddItem(activeLevel, true)} className="inline-flex h-8 items-center gap-2 rounded-lg bg-blue-600/5 px-3 text-[10px] font-black uppercase tracking-wider text-blue-600 transition-all hover:bg-blue-600 hover:text-white"><Plus size={13}/> Add Material</button>
                      </div>
                    </div>

                    {activeLevel === 2 && (
                      <div className="grid gap-3 border-b border-slate-200 p-3 dark:border-white/10 md:grid-cols-[minmax(0,1fr)_140px_90px] md:items-end">
                        <div>
                          <label className="label mb-1 text-[10px]">Material From Kneader 1</label>
                          <input className="input-field h-9 rounded-lg px-3 text-xs font-black uppercase" value="KNEADER 1 OUTPUT TRANSFER" readOnly />
                        </div>
                        <div>
                          <label className="label mb-1 text-[10px]">Transfer Qty</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            className="input-field h-9 rounded-lg px-2 text-center text-xs font-black"
                            value={form.kneader1TransferQty}
                            onChange={event => handleTransferQtyChange(event.target.value)}
                            onBlur={event => handleTransferQtyBlur(event.target.value)}
                            placeholder="0"
                          />
                        </div>
                        <div>
                          <label className="label mb-1 text-[10px]">Unit</label>
                          <input className="input-field h-9 rounded-lg bg-slate-100 px-2 text-center text-xs font-black opacity-70 dark:bg-white/5" value={form.kneader1TransferUnit} readOnly />
                        </div>
                      </div>
                    )}

                    <div className="min-h-0 flex-1 overflow-auto overscroll-contain custom-scrollbar" onWheel={handleIngredientTableWheel}>
                      <table className="w-full min-w-[860px] text-left">
                        <thead className="sticky top-0 z-10 bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                          <tr>
                            <th className="w-12 px-3 py-2 text-[10px] font-black uppercase tracking-widest">#</th>
                            <th className="px-3 py-2 text-[10px] font-black uppercase tracking-widest">Material SKU Identity</th>
                            <th className="w-32 px-3 py-2 text-[10px] font-black uppercase tracking-widest">Current Stock</th>
                            <th className="w-28 px-3 py-2 text-[10px] font-black uppercase tracking-widest">Quantity</th>
                            <th className="w-24 px-3 py-2 text-[10px] font-black uppercase tracking-widest">Unit</th>
                            <th className="w-12 px-3 py-2 text-right text-[10px] font-black uppercase tracking-widest"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                          {activeRows.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-3 py-5 text-center text-[10px] font-black uppercase tracking-widest text-slate-400">No material added</td>
                            </tr>
                          ) : activeRows.map(({ item: bi, index }, rowIndex) => (
                            <tr key={index} className="bg-slate-50/70 transition-colors hover:bg-blue-500/5 dark:bg-white/[0.02]">
                              <td className="px-3 py-2 text-xs font-black text-slate-500">{rowIndex + 1}</td>
                              <td className="px-3 py-2">
                                <SearchableSelect
                                  options={getIngredientOptionsForRow(index, activeLevel)}
                                  value={bi.itemId || bi.item?.id}
                                  onChange={val => handleSelectItem(index, val)}
                                  placeholder="Type item code or name..."
                                  focusRef={{ get current() { return materialInputRefs.current[index]; }, set current(node) { materialInputRefs.current[index] = node; } }}
                                  onGridKeyDown={(event, state) => handleMaterialGridKeyDown(event, index, activeLevel, state)}
                                  dense
                                  forceBelow
                                />
                              </td>
                              <td className="px-3 py-2">
                                <span className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-cyan-500/15 bg-cyan-500/10 px-2 text-[10px] font-black uppercase text-cyan-500">
                                  {stockLoading ? (
                                    <svg className="size-3 animate-spin" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                                    </svg>
                                  ) : (
                                    getItemStockText(bi.itemId || bi.item?.id)
                                  )}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  ref={(node) => { qtyInputRefs.current[index] = node; }}
                                  type="text"
                                  inputMode="decimal"
                                  className="input-field h-9 rounded-lg px-2 text-center text-xs font-black"
                                  value={bi.qty}
                                  onChange={event => handleQtyChange(index, event.target.value)}
                                  onBlur={event => handleQtyBlur(index, event.target.value)}
                                  onKeyDown={event => handleQtyKeyDown(event, index, activeLevel)}
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input className="input-field h-9 rounded-lg bg-slate-100 px-2 text-center text-xs font-black opacity-60 dark:bg-white/5" value={bi.unit || bi.item?.unit || 'KG'} readOnly />
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button onClick={() => handleRemoveItem(index)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 transition-all hover:bg-rose-600 hover:text-white"><X size={13}/></button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
                      {activeLevel === 2 && <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Kneader 1 Total: {formatKg(kneader1TotalKg)} KG</span>}
                      {activeLevel === 2 && <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Transfer: {formatKg(kneader1TransferKg)} KG</span>}
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{activeLevel === 2 ? 'Kneader 2 Additions' : 'Kneader 1 Total'}: {formatKg(activeSectionTotal)} KG</span>
                      {activeLevel === 2 && <span className="rounded-lg bg-blue-600 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white">Kneader 2 Total: {formatKg(kneader2TotalKg)} KG</span>}
                    </div>
                 </motion.div>
               </AnimatePresence>
            </div>
          </div>

          <div className="mt-auto flex shrink-0 items-center justify-between gap-3 border-t pt-4 dark:border-white/5">
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Step {formulaStep} of 2
            </div>
            <div className="flex gap-3">
            <button className="btn-secondary px-8" onClick={() => setShowModal(false)}>Discard</button>
            {formulaStep === 2 && <button className="btn-secondary px-8" onClick={() => setFormulaStep(1)}>Back</button>}
            {formulaStep === 1 ? (
              <button className="btn-primary min-w-[180px] shadow-blue-500/30" onClick={() => setFormulaStep(2)}>Next</button>
            ) : (
              <button className="btn-primary min-w-[220px] shadow-blue-500/30" onClick={handleSubmit}>{editingId ? 'AUTHORIZE REFINEMENTS' : 'AUTHORIZE RECIPE INITIALIZATION'}</button>
            )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default BOMManagement;
