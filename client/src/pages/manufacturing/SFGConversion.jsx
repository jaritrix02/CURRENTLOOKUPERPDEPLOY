import React, { useState, useEffect, useMemo } from 'react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { Empty, RecordSearchFilter, RecordPagination, SearchableSelect, useRecordPagination } from '../../components/ui';
import { Search, RotateCcw } from 'lucide-react';

const SFGConversion = () => {
  const [sfgProducts, setSfgProducts] = useState([]);
  const [fgItems, setFgItems] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [form, setForm] = useState({
    sourceProductId: '',
    targetItemId: '',
    targetStoreId: '',
    sourceQty: 1,
    targetQty: 15,
    batchNo: ''
  });

  useEffect(() => {
    fetchSfgProducts();
    fetchFgItems();
    fetchStores();
  }, []);

  const fetchSfgProducts = async () => {
    try {
      const res = await api.get('/products');
      setSfgProducts((res.data.data || []).filter(p => p.item?.itemType === 'SEMI_FINISHED' && p.quantity > 0));
    } catch (err) { toast.error('Failed to fetch SFG stock'); }
  };

  const fetchFgItems = async () => {
    try {
      const res = await api.get('/items');
      setFgItems((res.data.data || []).filter(i => i.itemType === 'FINISHED'));
    } catch (err) { toast.error('Failed to fetch items'); }
  };

  const fetchStores = async () => {
    try {
      const res = await api.get('/stores');
      setStores((res.data.data || []).filter(s => s.storeType === 'FINISHED'));
    } catch (err) { toast.error('Failed to fetch stores'); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.sourceProductId || !form.targetItemId || !form.targetStoreId) {
      toast.error('Select source block, target item and store');
      return;
    }
    setLoading(true);
    try {
      await api.post('/manufacturing/convert', form);
      toast.success('Conversion Successful!');
      setShowModal(false);
      fetchSfgProducts();
    } catch (err) { toast.error(err.response?.data?.message || 'Conversion failed'); }
    setLoading(false);
  };

  const filteredSfgProducts = useMemo(() => {
    const s = search.toLowerCase();
    return sfgProducts.filter(p => {
      const matchesSearch = !s ||
        p.barcode?.toLowerCase().includes(s) ||
        p.item?.itemName?.toLowerCase().includes(s) ||
        p.batchNo?.toLowerCase().includes(s);
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(p.id);
      return matchesSearch && matchesExcel;
    });
  }, [sfgProducts, search, recordFilterIds]);
  const pagination = useRecordPagination(filteredSfgProducts, {
    resetKey: JSON.stringify({ search, recordFilterIds })
  });

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-black text-slate-800 dark:text-white uppercase tracking-tight">Block to Sheet Conversion</h1>
        <button onClick={() => setShowModal(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl font-bold text-sm transition-all shadow-lg shadow-indigo-500/20">Process Conversion</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="card p-6 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white rounded-3xl shadow-xl shadow-indigo-500/20">
          <h3 className="font-black uppercase text-xs tracking-widest opacity-80 mb-1">Stock in Hand (Blocks)</h3>
          <p className="text-3xl font-black">{sfgProducts.reduce((acc, p) => acc + p.quantity, 0)} PCS</p>
        </div>
        <div className="card p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm">
          <h3 className="font-black uppercase text-xs tracking-widest text-slate-400 mb-1">Active Batches</h3>
          <p className="text-3xl font-black text-slate-800 dark:text-white">{sfgProducts.length}</p>
        </div>
      </div>

      <div className="record-filter-card card p-4 mb-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div className="lg:col-span-5">
            <RecordSearchFilter label="SFG Stock Search" records={sfgProducts} getLabel={p => `${p.barcode || ''} - ${p.item?.itemName || ''} - ${p.batchNo || ''}`} value={recordFilterIds} onChange={setRecordFilterIds} placeholder="All SFG Stock" />
          </div>
          <button type="button" onClick={() => { setSearch(''); setRecordFilterIds(null); }} className="btn-secondary h-[42px] w-full"><RotateCcw size={14} /> Reset</button>
        </div>
      </div>

      <div className="record-table-card card overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/50">
              <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest">Barcode</th>
              <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest">Block Type</th>
              <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest">Batch No</th>
              <th className="px-6 py-4 font-black text-slate-400 uppercase tracking-widest text-right">Available Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSfgProducts.length === 0 ? (
              <tr><td colSpan={4}><Empty /></td></tr>
            ) : pagination.pageRecords.map(p => (
                      <tr key={p.id} data-record-id={p.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="px-6 py-4 font-bold text-primary-600">{p.barcode}</td>
                <td className="px-6 py-4 font-black text-slate-700 dark:text-slate-300 uppercase">{p.item.itemName}</td>
                <td className="px-6 py-4 font-bold text-slate-500 uppercase tracking-tighter">{p.batchNo}</td>
                <td className="px-6 py-4 text-right font-black text-slate-800 dark:text-white">{p.quantity} PCS</td>
              </tr>
            ))}
          </tbody>
        </table>
        <RecordPagination page={pagination.page} totalRecords={pagination.totalRecords} pageSize={pagination.pageSize} onPageChange={pagination.setPage} label="sfg stock" />
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden bg-slate-900/60 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <div className="max-h-[calc(100vh-3rem)] w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
              <h2 className="text-lg font-black text-slate-800 dark:text-white uppercase tracking-tight">SFG to FG Conversion</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <form onSubmit={handleSubmit} className="custom-scrollbar max-h-[calc(100vh-8rem)] space-y-4 overflow-y-auto p-6 sm:max-h-[calc(100vh-9rem)] lg:max-h-[calc(100vh-10rem)]">
              <div>
                <label className="label text-[10px] font-black uppercase text-slate-400 mb-1.5">Select Source Block (SFG)</label>
                <SearchableSelect
                  options={sfgProducts.map(product => ({ label: `${product.item?.itemName || ''} (${product.batchNo || '-'}) - Qty: ${product.quantity}`, value: product.id }))}
                  value={form.sourceProductId}
                  onChange={sourceProductId => setForm({ ...form, sourceProductId })}
                  placeholder="Select Block from Stock"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800/30 p-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                  <h4 className="text-[10px] font-black uppercase text-slate-400 mb-2">Source (Consume)</h4>
                  <div className="flex items-center gap-2">
                    <input type="number" required className="input-field font-black w-24 text-center" value={form.sourceQty} onChange={e=>setForm({...form, sourceQty: e.target.value})} />
                    <span className="font-black text-[10px] text-slate-500">BLOCKS</span>
                  </div>
                </div>
                <div className="bg-primary-50/30 dark:bg-primary-900/10 p-4 rounded-2xl border border-dashed border-primary-200 dark:border-primary-900/50">
                  <h4 className="text-[10px] font-black uppercase text-primary-500 mb-2">Output (Produce)</h4>
                  <div className="flex items-center gap-2">
                    <input type="number" required className="input-field font-black w-24 text-center border-primary-300" value={form.targetQty} onChange={e=>setForm({...form, targetQty: e.target.value})} />
                    <span className="font-black text-[10px] text-primary-600">SHEETS</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label text-[10px] font-black uppercase text-slate-400 mb-1.5">Target Item (Sheet)</label>
                  <SearchableSelect
                    options={fgItems.map(item => ({ label: item.itemName, value: item.id }))}
                    value={form.targetItemId}
                    onChange={targetItemId => setForm({ ...form, targetItemId })}
                    placeholder="Select Finished Item"
                  />
                </div>
                <div>
                  <label className="label text-[10px] font-black uppercase text-slate-400 mb-1.5">Finished Store</label>
                  <SearchableSelect
                    options={stores.map(store => ({ label: store.storeName, value: store.id }))}
                    value={form.targetStoreId}
                    onChange={targetStoreId => setForm({ ...form, targetStoreId })}
                    placeholder="Select Store"
                  />
                </div>
              </div>

              <div>
                <label className="label text-[10px] font-black uppercase text-slate-400 mb-1.5">New FG Batch Number</label>
                <input required className="input-field font-bold" placeholder="BATCH-FG-001" value={form.batchNo} onChange={e=>setForm({...form, batchNo: e.target.value})} />
              </div>

              <div className="pt-4 flex gap-3">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400 border border-slate-200 dark:border-slate-800">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-lg disabled:opacity-50">
                  {loading ? 'Processing...' : 'Run Conversion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SFGConversion;
