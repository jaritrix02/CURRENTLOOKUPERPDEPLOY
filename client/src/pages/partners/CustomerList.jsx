import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Plus,
  MapPin,
  Globe,
  ShieldCheck,
  Building2,
  TrendingUp,
  Edit3,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { PageHeader, StatCard, ExcelFilter, Spinner, Empty, Badge, ExportButton, RecordPagination, useRecordPagination, RecordSearchFilter } from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { exportToCSV } from '../../utils/exportUtils';
import CustomerForm from './CustomerForm';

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
  const explicit = upper(record.type || record.partyType || record.customerType);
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

export default function CustomerList() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [stateFilter, setStateFilter] = useState(null);
  const [cityFilter, setCityFilter] = useState(null);
  const [modal, setModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/customers');
      setCustomers(res.data.data || []);
    } catch (e) { toast.error('Failed to load customers'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadCustomers(); }, []);

  const scopedForState = useMemo(() => {
    if (!countryFilter?.length) return customers;
    const selected = new Set(countryFilter);
    return customers.filter(customer => selected.has(getLocationKey(customer, 'country')));
  }, [customers, countryFilter]);

  const scopedForCity = useMemo(() => {
    return scopedForState.filter(customer => {
      if (!stateFilter?.length) return true;
      return stateFilter.includes(getLocationKey(customer, 'state'));
    });
  }, [scopedForState, stateFilter]);

  const countryOptions = useMemo(() => buildLocationOptions(customers, 'country'), [customers]);
  const stateOptions = useMemo(() => buildLocationOptions(scopedForState, 'state'), [scopedForState]);
  const cityOptions = useMemo(() => buildLocationOptions(scopedForCity, 'city'), [scopedForCity]);

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const s = search.toLowerCase();
      const contactNumber = c.mobile || c.phone;
      const locationText = `${getLocationText(c, 'city')} ${getLocationText(c, 'state')} ${getLocationText(c, 'country')}`.toLowerCase();
      const matchesSearch = !s || c.companyName?.toLowerCase().includes(s) || c.contactPerson?.toLowerCase().includes(s) || c.email?.toLowerCase().includes(s) || contactNumber?.toLowerCase().includes(s) || locationText.includes(s);
      const matchesType = typeFilter === 'ALL' || getPartyScope(c) === typeFilter;
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(c.id);
      const matchesCountry = countryFilter === null || countryFilter.includes(getLocationKey(c, 'country'));
      const matchesState = stateFilter === null || stateFilter.includes(getLocationKey(c, 'state'));
      const matchesCity = cityFilter === null || cityFilter.includes(getLocationKey(c, 'city'));
      return matchesSearch && matchesType && matchesExcel && matchesCountry && matchesState && matchesCity;
    });
  }, [customers, search, typeFilter, recordFilterIds, countryFilter, stateFilter, cityFilter]);
  const customerPagination = useRecordPagination(filteredCustomers, {
    resetKey: JSON.stringify({ search, typeFilter, recordFilterIds, countryFilter, stateFilter, cityFilter })
  });

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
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
      { label: 'GST', key: 'gstNo' },
      { label: 'GST NUMBER', key: 'gstNumber' },
      { label: 'TYPE', key: 'type' },
      { label: 'COUNTRY', key: 'country' },
      { label: 'STATE', key: 'state' },
      { label: 'CITY', key: 'city' },
      { label: 'CITY PIN CODE', key: 'pinCode' }
    ];
    exportToCSV(filteredCustomers, 'Customers_Directory', headers);
    toast.success('Customers exported successfully');
  };

  const openCreate = () => {
    setEditingCustomer(null);
    setModal(true);
  };

  const openEdit = (customer) => {
    setEditingCustomer(customer);
    setModal(true);
  };

  const closeForm = () => {
    setModal(false);
    setEditingCustomer(null);
  };

  const removeCustomer = async (customer) => {
    const label = customer.companyName || customer.customerName || customer.name || 'this customer';
    if (!window.confirm(`Delete ${label}?`)) return;
    try {
      await api.delete(`/customers/${customer.id}`);
      toast.success('Customer deleted successfully');
      loadCustomers();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Error deleting customer');
    }
  };

  return (
    <div className="record-page-shell pb-20">
      <PageHeader 
        title="Customer Directory" 
        subtitle="Manage your revenue partners, distributors, and direct clients."
        icon={<Users size={24} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Customer
          </button>
        </>}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard label="Total Customers" value={customers.length} icon={<Building2 size={20}/>} color="blue" />
        <StatCard label="Domestic" value={customers.filter(c => getPartyScope(c) === 'DOMESTIC').length} icon={<TrendingUp size={20}/>} color="emerald" />
        <StatCard label="Export" value={customers.filter(c => getPartyScope(c) === 'EXPORT').length} icon={<Globe size={20}/>} color="purple" />
        <StatCard label="Active Accounts" value={customers.length} icon={<ShieldCheck size={20}/>} color="amber" />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Customer Search"
              records={customers}
              getLabel={c => `${c.companyName || 'Customer'} - ${c.contactPerson || ''} - ${getLocationText(c, 'city')} - ${c.type || ''}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Customers"
            />
          </div>
          <ExcelFilter
            label="Party Type"
            placeholder="All Party Type"
            options={[{ label: 'Domestic', value: 'DOMESTIC' }, { label: 'Export', value: 'EXPORT' }]}
            value={typeFilter === 'ALL' ? '' : typeFilter}
            onChange={v => setTypeFilter(v || 'ALL')}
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
            <table className="w-full min-w-[1120px] text-left">
              <thead className="table-head">
                <tr>
                  {['Customer Details', 'Type', 'Contact', 'Location', 'GST Number', 'Status'].map(h => (
                    <th key={h} className="table-th">{h}</th>
                  ))}
                  <th className="table-th sticky right-0 z-30 min-w-[130px] text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-700 dark:bg-gray-800">
                {filteredCustomers.length === 0 ? (
                  <tr><td colSpan={7}><Empty /></td></tr>
                ) : customerPagination.pageRecords.map((customer) => (
                  <tr key={customer.id} data-record-id={customer.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10">
                          <Users size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black uppercase tracking-tight text-gray-900 dark:text-white">{customer.companyName || 'Unnamed Customer'}</p>
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">ID: {customer.id?.slice(0, 8) || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge variant={getPartyScope(customer) === 'EXPORT' ? 'purple' : 'blue'}>{getPartyScope(customer)}</Badge></td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-bold uppercase text-gray-800 dark:text-gray-200">{customer.contactPerson || 'NO CONTACT'}</span>
                        <span className="text-[10px] font-medium text-gray-400">{customer.email || 'NO EMAIL'}</span>
                        <span className="text-[10px] font-medium text-gray-400">{customer.mobile || customer.phone || 'NO PHONE'}</span>
                      </div>
                    </td>
                    <td className="max-w-[280px] px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-medium uppercase leading-snug text-gray-500 dark:text-gray-400">
                        <MapPin size={12} className="shrink-0 text-indigo-500" />
                        <span className="line-clamp-2">{formatLocation(customer)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300">{customer.gstNo || customer.gstNumber || 'NOT REGISTERED'}</td>
                    <td className="px-6 py-4"><Badge status="ACTIVE" /></td>
                    <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(customer)}
                          className="btn-secondary !h-9 !w-9 !p-0"
                          title="Edit Customer"
                          aria-label={`Edit ${customer.companyName || customer.customerName || 'customer'}`}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCustomer(customer)}
                          className="btn-danger-icon"
                          title="Delete Customer"
                          aria-label={`Delete ${customer.companyName || customer.customerName || 'customer'}`}
                        >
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
            page={customerPagination.page}
            totalRecords={customerPagination.totalRecords}
            pageSize={customerPagination.pageSize}
            onPageChange={customerPagination.setPage}
            label="customers"
          />
        </div>
      )}

      <CustomerForm
        isOpen={modal}
        onClose={closeForm}
        customer={editingCustomer}
        onSuccess={loadCustomers}
      />
    </div>
  );
}

