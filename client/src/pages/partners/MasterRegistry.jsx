import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Database, Search, Download, Filter, Package, 
  Layers, Settings, ShieldCheck, Activity, 
  Archive, FileText, ChevronRight, Edit3, RotateCcw, Trash2
} from 'lucide-react';
import { PageHeader, StatCard, Spinner, Empty, Badge, ExcelFilter, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { exportToCSV } from '../../utils/exportUtils';

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).toUpperCase();
const buildUniqueOptions = (records, key) => {
  const map = new Map();
  records.forEach(record => {
    const label = clean(record[key]);
    const value = upper(label);
    if (!value || map.has(value)) return;
    map.set(value, { label: label.toUpperCase(), value });
  });
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
};

export default function MasterRegistry() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [itemCodeFilter, setItemCodeFilter] = useState(null);
  const [itemNameFilter, setItemNameFilter] = useState(null);
  const [recordFilterIds, setRecordFilterIds] = useState(null);

  const loadItems = async () => {
    setLoading(true);
    try {
      const res = await api.get('/items');
      setItems(res.data.data || []);
    } catch (e) { toast.error('Failed to load item master'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadItems(); }, []);

  const typeOptions = useMemo(() => [
    { label: 'Raw Material', value: 'RAW_MATERIAL' },
    { label: 'Finished Good', value: 'FINISHED_GOOD' },
    { label: 'Semi-Finished', value: 'SEMI_FINISHED' }
  ], []);
  const itemCodeOptions = useMemo(() => buildUniqueOptions(items, 'itemCode'), [items]);
  const itemNameOptions = useMemo(() => buildUniqueOptions(items, 'itemName'), [items]);

  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const s = search.toLowerCase();
      const matchesSearch = !s || i.itemCode?.toLowerCase().includes(s) || i.itemName?.toLowerCase().includes(s);
      const matchesType = typeFilter === 'ALL' || i.itemType === typeFilter;
      const matchesCode = itemCodeFilter === null || itemCodeFilter.includes(upper(i.itemCode));
      const matchesName = itemNameFilter === null || itemNameFilter.includes(upper(i.itemName));
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(i.id);
      return matchesSearch && matchesType && matchesCode && matchesName && matchesExcel;
    });
  }, [items, search, typeFilter, itemCodeFilter, itemNameFilter, recordFilterIds]);
  const itemPagination = useRecordPagination(filteredItems, {
    resetKey: JSON.stringify({ search, typeFilter, itemCodeFilter, itemNameFilter, recordFilterIds })
  });

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setItemCodeFilter(null);
    setItemNameFilter(null);
    setRecordFilterIds(null);
  };

  const handleExport = () => {
    const headers = [
      { label: 'CODE', key: 'itemCode' },
      { label: 'NAME', key: 'itemName' },
      { label: 'TYPE', key: 'itemType' },
      { label: 'UNIT', key: 'uom' },
      { label: 'HSN', key: 'hsnCode' }
    ];
    exportToCSV(filteredItems, 'Master_Item_Registry', headers);
    toast.success('Item registry exported');
  };

  const removeItem = async (item) => {
    if (!window.confirm(`Delete ${item.itemName || 'this item'}?`)) return;
    try {
      await api.delete(`/items/${item.id}`);
      toast.success('Item deleted');
      loadItems();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete item');
    }
  };

  return (
    <div className="space-y-8 pb-20">
      <PageHeader 
        title="Item Master Registry" 
        subtitle="Consolidated database of all raw materials, semi-finished goods, and finished products."
        icon={<Database size={24} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
        </>}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Total Items" value={items.length} icon={<Layers size={20}/>} color="blue" />
        <StatCard label="Raw Materials" value={items.filter(i => i.itemType === 'RAW_MATERIAL').length} icon={<ShieldCheck size={20}/>} color="amber" />
        <StatCard label="Finished Products" value={items.filter(i => i.itemType === 'FINISHED_GOOD').length} icon={<Package size={20}/>} color="emerald" />
        <StatCard label="Data Status" value="Optimized" icon={<Activity size={20}/>} color="purple" />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Item Search"
              records={items}
              getLabel={i => `${i.itemCode || ''} - ${i.itemName || 'Item'} - ${i.itemType || ''} - ${i.hsnCode || ''}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Items"
            />
          </div>
          <ExcelFilter
            label="Item Type"
            placeholder="All Item Type"
            options={typeOptions}
            value={typeFilter === 'ALL' ? '' : typeFilter}
            onChange={value => setTypeFilter(value || 'ALL')}
            multiple={false}
          />
          <ExcelFilter label="Item Code" placeholder="All Item Code" options={itemCodeOptions} value={itemCodeFilter} onChange={setItemCodeFilter} />
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <ExcelFilter label="Item Name" placeholder="All Item Name" options={itemNameOptions} value={itemNameFilter} onChange={setItemNameFilter} />
            <button type="button" onClick={resetFilters} className="btn-secondary mt-auto h-[42px] px-4" title="Reset Filters">
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
           <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full min-w-[1120px] text-left">
                 <thead className="table-head">
                    <tr>
                       {['Item Details','Type','UOM / HSN','Specifications','Created On','Actions'].map(h => (
                         <th key={h} className={`table-th ${h === 'Actions' ? 'sticky right-0 z-30 min-w-[120px] text-right' : ''}`}>{h}</th>
                       ))}
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                    {filteredItems.length === 0 ? (
                      <tr><td colSpan={6}><Empty /></td></tr>
                    ) : itemPagination.pageRecords.map((item) => (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-6 py-4">
                           <div className="flex flex-col">
                              <span className="text-xs font-bold text-blue-600 tracking-wider">{item.itemCode}</span>
                              <span className="text-xs font-bold text-gray-900 dark:text-white uppercase mt-1">{item.itemName}</span>
                           </div>
                        </td>
                        <td className="px-6 py-4">
                           <Badge variant={item.itemType === 'RAW_MATERIAL' ? 'amber' : item.itemType === 'FINISHED_GOOD' ? 'emerald' : 'blue'}>
                              {item.itemType?.replace('_', ' ')}
                           </Badge>
                        </td>
                        <td className="px-6 py-4">
                           <div className="flex flex-col">
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-400">UOM: {item.uom || 'PCS'}</span>
                              <span className="text-[10px] font-bold text-gray-400 mt-0.5 uppercase tracking-wide">HSN: {item.hsnCode || '-'}</span>
                           </div>
                        </td>
                        <td className="px-6 py-4">
                           <div className="flex gap-2">
                              {item.size && <div className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">{item.size}</div>}
                              {item.color && <div className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">{item.color}</div>}
                           </div>
                        </td>
                        <td className="px-6 py-4 text-xs font-medium text-gray-500 dark:text-gray-400">
                           {item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-GB') : 'N/A'}
                        </td>
                         <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                className="btn-secondary !h-9 !w-9 !p-0"
                                title="Edit Item"
                                aria-label={`Edit ${item.itemName || 'item'}`}
                                onClick={() => navigate(`/masters/items?edit=${item.id}`)}
                              >
                                <Edit3 size={14}/>
                              </button>
                              <button
                                type="button"
                                className="btn-danger-icon"
                                title="Delete Item"
                                aria-label={`Delete ${item.itemName || 'item'}`}
                                onClick={() => removeItem(item)}
                              >
                                <Trash2 size={14}/>
                              </button>
                            </div>
                         </td>
                      </tr>
                    ))}
                 </tbody>
              </table>
           </div>
           <RecordPagination
             page={itemPagination.page}
             totalRecords={itemPagination.totalRecords}
             pageSize={itemPagination.pageSize}
             onPageChange={itemPagination.setPage}
             label="items"
           />
        </div>
      )}
    </div>
  );
}

