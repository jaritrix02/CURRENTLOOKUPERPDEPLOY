import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Globe,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Truck,
  Users
} from 'lucide-react';
import {
  Badge,
  Empty,
  ExcelFilter,
  ExportButton,
  PageHeader,
  RecordPagination,
  RecordSearchFilter,
  Spinner,
  StatCard,
  useRecordPagination
} from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { exportToCSV } from '../../utils/exportUtils';
import VendorForm from '../masters/vendor/VendorForm';
import CustomerForm from './CustomerForm';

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

const formatLocation = (record = {}) => {
  const place = [
    getLocationText(record, 'city'),
    getLocationText(record, 'state'),
    getLocationText(record, 'country')
  ].filter(Boolean).join(', ');
  return [place, record.pinCode].filter(Boolean).join(' - ') || record.address || 'LOCATION NOT SET';
};

const getPartyScope = (record = {}) => {
  const explicit = upper(record.type || record.partyType || record.vendorType || record.customerType);
  if (explicit.includes('EXPORT') || explicit.includes('INTERNATIONAL') || explicit.includes('IMPORT')) return 'EXPORT';
  if (explicit.includes('DOMESTIC') || explicit.includes('LOCAL')) return 'DOMESTIC';
  const country = getLocationKey(record, 'country');
  return !country || country === 'INDIA' || country === 'IN' ? 'DOMESTIC' : 'EXPORT';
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

export default function PartnerConsolidated() {
  const [data, setData] = useState({ vendors: [], customers: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [stateFilter, setStateFilter] = useState(null);
  const [cityFilter, setCityFilter] = useState(null);
  const [vendorModal, setVendorModal] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [customerModal, setCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [v, c] = await Promise.all([api.get('/vendors'), api.get('/customers')]);
      setData({ vendors: v.data.data || [], customers: c.data.data || [] });
    } catch (e) {
      toast.error('Failed to sync consolidated data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const partnerRows = useMemo(() => ([
    ...data.vendors.map(v => ({
      ...v,
      id: `VENDOR-${v.id}`,
      sourceId: v.id,
      partnerRole: 'VENDOR',
      icon: <Truck size={16} />,
      iconClass: 'border-blue-500/20 bg-blue-50 text-blue-600 dark:bg-blue-500/10'
    })),
    ...data.customers.map(c => ({
      ...c,
      id: `CUSTOMER-${c.id}`,
      sourceId: c.id,
      partnerRole: 'CUSTOMER',
      icon: <Users size={16} />,
      iconClass: 'border-indigo-500/20 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10'
    }))
  ]), [data]);

  const scopedForState = useMemo(() => {
    if (!countryFilter?.length) return partnerRows;
    const selected = new Set(countryFilter);
    return partnerRows.filter(row => selected.has(getLocationKey(row, 'country')));
  }, [countryFilter, partnerRows]);

  const scopedForCity = useMemo(() => scopedForState.filter(row => {
    if (!stateFilter?.length) return true;
    return stateFilter.includes(getLocationKey(row, 'state'));
  }), [scopedForState, stateFilter]);

  const countryOptions = useMemo(() => buildLocationOptions(partnerRows, 'country'), [partnerRows]);
  const stateOptions = useMemo(() => buildLocationOptions(scopedForState, 'state'), [scopedForState]);
  const cityOptions = useMemo(() => buildLocationOptions(scopedForCity, 'city'), [scopedForCity]);

  const allPartners = useMemo(() => {
    return partnerRows.filter(p => {
      const text = [
        p.companyName,
        p.customerName,
        p.contactPerson,
        p.email,
        p.mobile,
        p.phone,
        p.gstNo,
        p.gstNumber,
        formatLocation(p)
      ].join(' ').toLowerCase();
      const matchesSearch = !search || text.includes(search.toLowerCase());
      const matchesRole = roleFilter === 'ALL' || p.partnerRole === roleFilter;
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(p.id);
      const matchesCountry = countryFilter === null || countryFilter.includes(getLocationKey(p, 'country'));
      const matchesState = stateFilter === null || stateFilter.includes(getLocationKey(p, 'state'));
      const matchesCity = cityFilter === null || cityFilter.includes(getLocationKey(p, 'city'));
      return matchesSearch && matchesRole && matchesExcel && matchesCountry && matchesState && matchesCity;
    });
  }, [cityFilter, countryFilter, partnerRows, recordFilterIds, roleFilter, search, stateFilter]);

  const pagination = useRecordPagination(allPartners, {
    resetKey: JSON.stringify({ search, roleFilter, recordFilterIds, countryFilter, stateFilter, cityFilter })
  });

  const resetFilters = () => {
    setSearch('');
    setRoleFilter('ALL');
    setRecordFilterIds(null);
    setCountryFilter(null);
    setStateFilter(null);
    setCityFilter(null);
  };

  const handleExport = () => {
    const headers = [
      { label: 'ROLE', key: 'partnerRole' },
      { label: 'COMPANY', key: 'companyName' },
      { label: 'CONTACT', key: 'contactPerson' },
      { label: 'GST', key: 'gstNo' },
      { label: 'GST NUMBER', key: 'gstNumber' },
      { label: 'PARTY TYPE', key: 'type' },
      { label: 'COUNTRY', key: 'country' },
      { label: 'STATE', key: 'state' },
      { label: 'CITY', key: 'city' },
      { label: 'CITY PIN CODE', key: 'pinCode' }
    ];
    exportToCSV(allPartners, 'Unified_Partner_Directory', headers);
    toast.success('Partner directory exported');
  };

  const openCreateVendor = () => {
    setEditingVendorId(null);
    setVendorModal(true);
  };

  const openCreateCustomer = () => {
    setEditingCustomer(null);
    setCustomerModal(true);
  };

  const openEdit = (partner) => {
    if (partner.partnerRole === 'VENDOR') {
      setEditingVendorId(partner.sourceId);
      setVendorModal(true);
      return;
    }
    setEditingCustomer(partner);
    setCustomerModal(true);
  };

  const deletePartner = async (partner) => {
    const label = partner.companyName || partner.customerName || 'partner';
    if (!window.confirm(`Delete ${label}?`)) return;
    try {
      const endpoint = partner.partnerRole === 'VENDOR' ? '/vendors' : '/customers';
      await api.delete(`${endpoint}/${partner.sourceId}`);
      toast.success(`${partner.partnerRole.toLowerCase()} deleted`);
      loadAll();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete partner');
    }
  };

  return (
    <div className="record-page-shell pb-20">
      <PageHeader
        title="Unified Partner Directory"
        subtitle="A consolidated view of all suppliers, vendors, and customers in the enterprise network."
        icon={<Globe size={24} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <button type="button" className="btn-secondary px-4" onClick={openCreateVendor}>
            <Plus size={16} /> Add Vendor
          </button>
          <button type="button" className="btn-primary" onClick={openCreateCustomer}>
            <Plus size={16} /> Add Customer
          </button>
        </>}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Partners" value={partnerRows.length} icon={<Globe size={20} />} color="blue" />
        <StatCard label="Active Vendors" value={data.vendors.length} icon={<Truck size={20} />} color="amber" />
        <StatCard label="Active Customers" value={data.customers.length} icon={<Users size={20} />} color="indigo" />
        <StatCard label="Network Coverage" value="Active" icon={<ShieldCheck size={20} />} color="emerald" />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-7">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Partner Search"
              records={partnerRows}
              getLabel={p => `${p.partnerRole} - ${p.companyName || p.customerName || 'Partner'} - ${formatLocation(p)}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Partners"
            />
          </div>
          <ExcelFilter
            label="Partner Role"
            placeholder="All Partner Role"
            options={[{ label: 'Vendors Only', value: 'VENDOR' }, { label: 'Customers Only', value: 'CUSTOMER' }]}
            value={roleFilter === 'ALL' ? '' : roleFilter}
            onChange={v => setRoleFilter(v || 'ALL')}
            multiple={false}
          />
          <ExcelFilter label="Country" placeholder="All Country" options={countryOptions} value={countryFilter} onChange={values => { setCountryFilter(values); setStateFilter(null); setCityFilter(null); }} />
          <ExcelFilter label="State" placeholder="All State" options={stateOptions} value={stateFilter} onChange={values => { setStateFilter(values); setCityFilter(null); }} />
          <ExcelFilter label="City" placeholder="All City" options={cityOptions} value={cityFilter} onChange={setCityFilter} />
          <button type="button" onClick={resetFilters} className="btn-secondary mt-auto h-[42px] px-4" title="Reset Filters">
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1240px] text-left">
              <thead className="table-head">
                <tr>
                  {['Company Name', 'Partner Role', 'Party Type', 'Contact Person', 'Location', 'GST Number', 'Status'].map(h => (
                    <th key={h} className="table-th">{h}</th>
                  ))}
                  <th className="table-th sticky right-0 z-30 min-w-[130px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-700 dark:bg-gray-800">
                {allPartners.length === 0 ? (
                  <tr><td colSpan={8}><Empty /></td></tr>
                ) : pagination.pageRecords.map((partner) => (
                  <tr key={partner.id} data-record-id={partner.id} className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${partner.iconClass}`}>
                          {partner.icon}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black uppercase tracking-tight text-gray-900 dark:text-white">{partner.companyName || partner.customerName || 'Unnamed Partner'}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">ID: {partner.sourceId?.slice(0, 8) || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={partner.partnerRole === 'VENDOR' ? 'amber' : 'indigo'}>{partner.partnerRole}</Badge>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={getPartyScope(partner) === 'EXPORT' ? 'purple' : 'blue'}>{getPartyScope(partner)}</Badge>
                    </td>
                    <td className="px-6 py-4 text-xs font-bold uppercase text-gray-500 dark:text-gray-400">{partner.contactPerson || 'NO CONTACT'}</td>
                    <td className="max-w-[300px] px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-medium uppercase leading-snug text-gray-500 dark:text-gray-400">
                        <MapPin size={12} className="shrink-0 text-blue-500" />
                        <span className="line-clamp-2">{formatLocation(partner)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">{partner.gstNo || partner.gstNumber || 'NOT REGISTERED'}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-emerald-500">
                        <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Verified
                      </div>
                    </td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => openEdit(partner)} className="btn-secondary !h-9 !w-9 !p-0" title="Edit Partner">
                          <Edit3 size={14} />
                        </button>
                        <button type="button" onClick={() => deletePartner(partner)} className="btn-danger-icon" title="Delete Partner">
                          <Trash2 size={14} />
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
            label="partners"
          />
        </div>
      )}

      <VendorForm
        isOpen={vendorModal}
        onClose={() => { setVendorModal(false); setEditingVendorId(null); }}
        vendorId={editingVendorId}
        onSuccess={loadAll}
      />
      <CustomerForm
        isOpen={customerModal}
        onClose={() => { setCustomerModal(false); setEditingCustomer(null); }}
        customer={editingCustomer}
        onSuccess={loadAll}
      />
    </div>
  );
}
