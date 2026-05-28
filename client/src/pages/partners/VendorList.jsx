import React, { useState, useEffect, useMemo } from 'react';
import { 
  Truck, Search, Plus, Filter, Download, MoreHorizontal, 
  MapPin, Phone, Mail, Globe, ShieldCheck, Clock, 
  ChevronRight, ArrowUpRight, Building2, UserCircle2, ClipboardList, Activity, Package, Edit3, Trash2, RotateCcw
} from 'lucide-react';
import { PageHeader, StatCard, SearchableSelect, ExcelFilter, Spinner, Empty, Badge, Modal, FormRow, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { exportToCSV } from '../../utils/exportUtils';
import VendorForm from '../masters/vendor/VendorForm';

const formatLocation = (record = {}) => {
  const place = [
    getLocationText(record, 'city'),
    getLocationText(record, 'state'),
    getLocationText(record, 'country')
  ].filter(Boolean).join(', ');
  return [place, record.pinCode].filter(Boolean).join(' - ') || record.address || 'LOCATION NOT SET';
};

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).toUpperCase();
const getLocationText = (record = {}, key, fallback = '') => {
  const direct = record?.[key];
  if (direct && typeof direct === 'object') {
    return clean(direct.name || direct.label || direct.code || fallback);
  }
  return clean(record?.[`${key}Name`] || direct || fallback);
};
const getLocationKey = (record = {}, key) => upper(getLocationText(record, key));

const getPartyScope = (record = {}) => {
  const explicit = upper(record.partyType || record.type || record.vendorType);
  if (explicit.includes('EXPORT') || explicit.includes('INTERNATIONAL')) return 'EXPORT';
  if (explicit.includes('DOMESTIC') || explicit.includes('LOCAL')) return 'DOMESTIC';
  const country = getLocationKey(record, 'country');
  return !country || country === 'INDIA' || country === 'IN' ? 'DOMESTIC' : 'EXPORT';
};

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

const buildLocationOptions = (records, key) => {
  const map = new Map();
  records.forEach(record => {
    const label = getLocationText(record, key);
    const value = upper(label);
    if (!value || map.has(value)) return;
    map.set(value, { label: label.toUpperCase(), value });
  });
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
};

function CompactStatCard({ label, value, icon: Icon, tone = 'blue' }) {
  const toneClass = {
    blue: 'text-blue-600 dark:text-cyan-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
    amber: 'text-amber-600 dark:text-amber-300',
    purple: 'text-violet-600 dark:text-violet-300'
  }[tone] || 'text-blue-600 dark:text-cyan-300';

  return (
    <div className="rounded-[20px] border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-[#141922]/90">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1 text-2xl font-black text-slate-950 dark:text-white">{value}</p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm dark:border-white/10 dark:bg-white/5">
          <Icon size={18} className={toneClass} />
        </div>
      </div>
    </div>
  );
}

export default function VendorList() {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [partyTypeFilter, setPartyTypeFilter] = useState('ALL');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [stateFilter, setStateFilter] = useState(null);
  const [cityFilter, setCityFilter] = useState(null);
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const loadVendors = async () => {
    setLoading(true);
    try {
      const res = await api.get('/vendors');
      setVendors(res.data.data || []);
    } catch (e) { toast.error('Failed to load vendors'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadVendors(); }, []);

  const scopedForState = useMemo(() => {
    if (!countryFilter?.length) return vendors;
    const selected = new Set(countryFilter);
    return vendors.filter(vendor => selected.has(getLocationKey(vendor, 'country')));
  }, [vendors, countryFilter]);

  const scopedForCity = useMemo(() => {
    return scopedForState.filter(vendor => {
      if (!stateFilter?.length) return true;
      return stateFilter.includes(getLocationKey(vendor, 'state'));
    });
  }, [scopedForState, stateFilter]);

  const categoryOptions = useMemo(() => buildUniqueOptions(vendors, 'category'), [vendors]);
  const countryOptions = useMemo(() => buildLocationOptions(vendors, 'country'), [vendors]);
  const stateOptions = useMemo(() => buildLocationOptions(scopedForState, 'state'), [scopedForState]);
  const cityOptions = useMemo(() => buildLocationOptions(scopedForCity, 'city'), [scopedForCity]);

  const filteredVendors = useMemo(() => {
    return vendors.filter(v => {
      const s = search.toLowerCase();
      const contactNumber = v.mobile || v.phone;
      const locationText = `${getLocationText(v, 'city')} ${getLocationText(v, 'state')} ${getLocationText(v, 'country')}`.toLowerCase();
      const matchesSearch = !s || v.companyName?.toLowerCase().includes(s) || v.contactPerson?.toLowerCase().includes(s) || v.email?.toLowerCase().includes(s) || contactNumber?.toLowerCase().includes(s) || locationText.includes(s);
      const matchesCat = categoryFilter === 'ALL' || v.category === categoryFilter;
      const matchesPartyType = partyTypeFilter === 'ALL' || getPartyScope(v) === partyTypeFilter;
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(v.id);
      const matchesCountry = countryFilter === null || countryFilter.includes(getLocationKey(v, 'country'));
      const matchesState = stateFilter === null || stateFilter.includes(getLocationKey(v, 'state'));
      const matchesCity = cityFilter === null || cityFilter.includes(getLocationKey(v, 'city'));
      return matchesSearch && matchesCat && matchesPartyType && matchesExcel && matchesCountry && matchesState && matchesCity;
    });
  }, [vendors, search, categoryFilter, partyTypeFilter, recordFilterIds, countryFilter, stateFilter, cityFilter]);
  const vendorPagination = useRecordPagination(filteredVendors, {
    resetKey: JSON.stringify({ search, categoryFilter, partyTypeFilter, recordFilterIds, countryFilter, stateFilter, cityFilter })
  });

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setPartyTypeFilter('ALL');
    setRecordFilterIds(null);
    setCountryFilter(null);
    setStateFilter(null);
    setCityFilter(null);
  };

  const handleExport = () => {
    const headers = [
      { label: 'COMPANY', key: 'companyName' },
      { label: 'CONTACT', key: 'contactPerson' },
      { label: 'EMAIL', key: 'email' },
      { label: 'MOBILE', key: 'mobile' },
      { label: 'PHONE', key: 'phone' },
      { label: 'GST', key: 'gstNumber' },
      { label: 'CATEGORY', key: 'category' },
      { label: 'COUNTRY', key: 'country' },
      { label: 'STATE', key: 'state' },
      { label: 'CITY', key: 'city' },
      { label: 'CITY PIN CODE', key: 'pinCode' }
    ];
    exportToCSV(filteredVendors, 'Vendors_Registry', headers);
    toast.success('Vendors exported successfully');
  };

  const removeVendor = async (vendor) => {
    if (!confirm(`Delete ${vendor.companyName || 'vendor'}?`)) return;
    try {
      await api.delete(`/vendors/${vendor.id}`);
      toast.success('Vendor deleted');
      loadVendors();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete vendor');
    }
  };

  return (
    <div className="record-page-shell pb-20">
      <PageHeader 
        title="Vendor Directory" 
        subtitle="Manage and track your supply chain partners and raw material providers."
        icon={<Truck size={24} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <button className="btn-primary" onClick={() => { setEditingId(null); setModal(true); }}>
            <Plus size={16} /> Add Vendor
          </button>
        </>}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <CompactStatCard label="Total Vendors" value={vendors.length} icon={Building2} tone="blue" />
        <CompactStatCard label="Domestic" value={vendors.filter(v => getPartyScope(v) === 'DOMESTIC').length} icon={ShieldCheck} tone="emerald" />
        <CompactStatCard label="Export" value={vendors.filter(v => getPartyScope(v) === 'EXPORT').length} icon={Globe} tone="purple" />
        <CompactStatCard label="Raw Material" value={vendors.filter(v => v.category === 'RAW MATERIAL').length} icon={Package} tone="amber" />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-7">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Vendor Search"
              records={vendors}
              getLabel={v => `${v.companyName || 'Vendor'} - ${v.contactPerson || ''} - ${getLocationText(v, 'city')} - ${v.category || ''}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Vendors"
            />
          </div>
          <ExcelFilter
            label="Party Type"
            placeholder="All Party Type"
            options={[{ label: 'Domestic', value: 'DOMESTIC' }, { label: 'Export', value: 'EXPORT' }]}
            value={partyTypeFilter === 'ALL' ? '' : partyTypeFilter}
            onChange={v => setPartyTypeFilter(v || 'ALL')}
            multiple={false}
          />
          <ExcelFilter
            label="Category"
            placeholder="All Category"
            options={categoryOptions}
            value={categoryFilter === 'ALL' ? '' : categoryFilter}
            onChange={v => setCategoryFilter(v || 'ALL')}
            multiple={false}
          />
          <ExcelFilter label="Country" placeholder="All Country" options={countryOptions} value={countryFilter} onChange={values => { setCountryFilter(values); setStateFilter(null); setCityFilter(null); }} />
          <ExcelFilter label="State" placeholder="All State" options={stateOptions} value={stateFilter} onChange={values => { setStateFilter(values); setCityFilter(null); }} />
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <ExcelFilter label="City" placeholder="All City" options={cityOptions} value={cityFilter} onChange={setCityFilter} />
            <button type="button" onClick={resetFilters} className="btn-secondary mt-auto h-[42px] px-4" title="Reset Filters">
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1240px] text-left">
              <thead className="table-head">
                <tr>
                  {['Vendor Details', 'Party Type', 'Category', 'Contact', 'Location', 'GST Number', 'Status', 'Actions'].map(h => (
                    <th key={h} className={`table-th ${h === 'Actions' ? 'sticky right-0 z-30 min-w-[120px] text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-700 dark:bg-gray-800">
                {filteredVendors.length === 0 ? (
                  <tr><td colSpan={8}><Empty /></td></tr>
                ) : vendorPagination.pageRecords.map((vendor) => (
                  <tr key={vendor.id} data-record-id={vendor.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-50 text-blue-600 dark:bg-blue-500/10">
                          <Building2 size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black uppercase tracking-tight text-gray-900 dark:text-white">{vendor.companyName || 'Unnamed Vendor'}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">ID: {vendor.id?.slice(0, 8) || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge variant={getPartyScope(vendor) === 'EXPORT' ? 'purple' : 'blue'}>{getPartyScope(vendor)}</Badge></td>
                    <td className="px-6 py-4"><Badge variant={vendor.category === 'RAW MATERIAL' ? 'emerald' : vendor.category === 'SERVICES' ? 'purple' : 'blue'}>{vendor.category || 'STANDARD'}</Badge></td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase text-gray-800 dark:text-gray-200">{vendor.contactPerson || 'NO CONTACT'}</span>
                        <span className="text-[10px] font-medium text-gray-400">{vendor.email || 'NO EMAIL'}</span>
                        <span className="text-[10px] font-medium text-gray-400">{vendor.mobile || vendor.phone || 'NO MOBILE'}</span>
                      </div>
                    </td>
                    <td className="max-w-[280px] px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-medium uppercase leading-snug text-gray-500 dark:text-gray-400">
                        <MapPin size={12} className="shrink-0 text-blue-500" />
                        <span className="line-clamp-2">{formatLocation(vendor)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">{vendor.gstNumber || 'UNREGISTERED'}</td>
                    <td className="px-6 py-4"><Badge status={vendor.isActive === false ? 'INACTIVE' : 'ACTIVE'} /></td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => { setEditingId(vendor.id); setModal(true); }} className="btn-secondary" title="Edit Vendor" aria-label={`Edit ${vendor.companyName || 'vendor'}`}><Edit3 size={14}/></button>
                        <button onClick={() => removeVendor(vendor)} className="btn-danger-icon" title="Delete Vendor" aria-label={`Delete ${vendor.companyName || 'vendor'}`}><Trash2 size={14}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={vendorPagination.page}
            totalRecords={vendorPagination.totalRecords}
            pageSize={vendorPagination.pageSize}
            onPageChange={vendorPagination.setPage}
            label="vendors"
          />
        </div>
      )}

      <VendorForm 
        isOpen={modal} 
        onClose={() => setModal(false)} 
        vendorId={editingId} 
        onSuccess={loadVendors} 
      />
    </div>
  );
}
