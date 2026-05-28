import React, { useState, useEffect, useMemo } from 'react';
import { 
  Truck, Plus, MapPin, Eye, Edit3, Printer, RotateCcw, Trash2
} from 'lucide-react';
import { PageHeader, Spinner, Empty, Badge, Modal, FormRow, SearchableSelect, ExcelFilter, ExportButton, RecordPagination, useRecordPagination, LocationFields, RecordSearchFilter } from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { exportToCSV } from '../../utils/exportUtils';

const blankTransporterForm = {
  transporterName: '',
  contactPerson: '',
  email: '',
  mobile: '',
  address: '',
  vehicleCount: '',
  registrationNo: '',
  countryId: '',
  country: '',
  stateId: '',
  state: '',
  cityId: '',
  city: '',
  pinCode: ''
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
const getLocationId = (record = {}, key) => clean(record?.[`${key}Id`] || record?.[key]?.id);
const getLocationKey = (record = {}, key) => upper(getLocationText(record, key));

const formatLocation = (record = {}) => {
  const place = [
    getLocationText(record, 'city'),
    getLocationText(record, 'state'),
    getLocationText(record, 'country')
  ].filter(Boolean).join(', ');
  return [place, record.pinCode].filter(Boolean).join(' - ') || record.address || 'GLOBAL DISPATCH';
};

const pickName = (value, fallback = '') => {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  return value.name || value.label || value.code || fallback;
};

const normalizeTransporterForm = (record = {}) => ({
  id: record.id || '',
  transporterName: record.transporterName || record.companyName || '',
  contactPerson: record.contactPerson || '',
  email: record.email || '',
  mobile: record.mobile || record.phone || record.driverPhone || '',
  address: record.address || '',
  vehicleCount: record.vehicleCount || '',
  registrationNo: record.registrationNo || '',
  countryId: getLocationId(record, 'country'),
  country: getLocationText(record, 'country'),
  stateId: getLocationId(record, 'state'),
  state: getLocationText(record, 'state'),
  cityId: getLocationId(record, 'city'),
  city: getLocationText(record, 'city'),
  pinCode: record.pinCode || record.pincode || record.city?.pinCode || ''
});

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

const printTransporterProfile = (record = {}) => {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  const rows = [
    ['Transporter Name', record.transporterName],
    ['Contact Person', record.contactPerson],
    ['Mobile', record.mobile || record.phone || record.driverPhone],
    ['Email', record.email],
    ['Registration / Fleet', record.registrationNo],
    ['Fleet Units', record.vehicleCount],
    ['Service Hub', formatLocation(record)],
    ['Office Address', record.address],
    ['Status', 'AUTHORIZED']
  ];
  win.document.write(`
    <html>
      <head>
        <title>Transporter Profile</title>
        <style>
          body{font-family:Arial,sans-serif;margin:32px;color:#111827}
          .sheet{border:1px solid #d1d5db;border-radius:18px;padding:28px;max-width:760px;margin:auto}
          h1{font-size:22px;margin:0 0 4px;text-transform:uppercase}
          .sub{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.16em;margin-bottom:24px}
          table{width:100%;border-collapse:collapse}
          td{padding:12px 10px;border-bottom:1px solid #e5e7eb;font-size:13px}
          td:first-child{width:34%;font-weight:800;text-transform:uppercase;color:#475569;font-size:11px;letter-spacing:.08em}
          .badge{display:inline-block;background:#dcfce7;color:#047857;border-radius:999px;padding:5px 10px;font-size:10px;font-weight:800}
          @media print{body{margin:0}.sheet{border:0;border-radius:0}}
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1>${escape(record.transporterName || 'Transporter Profile')}</h1>
          <div class="sub">Logistics partner detail preview</div>
          <table>
            ${rows.map(([label, value]) => `<tr><td>${escape(label)}</td><td>${label === 'Status' ? '<span class="badge">AUTHORIZED</span>' : escape(value || 'N/A')}</td></tr>`).join('')}
          </table>
        </div>
        <script>setTimeout(() => window.print(), 300);</script>
      </body>
    </html>
  `);
  win.document.close();
};

export default function TransportersMaster() {
  const [transporters, setTransporters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [stateFilter, setStateFilter] = useState(null);
  const [cityFilter, setCityFilter] = useState(null);
  const [modal, setModal] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [form, setForm] = useState(blankTransporterForm);

  const loadTransporters = async () => {
    setLoading(true);
    try {
      const res = await api.get('/transporters');
      setTransporters(res.data.data || []);
    } catch (e) { toast.error('Failed to load transporter data'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadTransporters(); }, []);

  const scopedForState = useMemo(() => {
    if (!countryFilter?.length) return transporters;
    const selected = new Set(countryFilter);
    return transporters.filter(transporter => selected.has(getLocationKey(transporter, 'country')));
  }, [transporters, countryFilter]);

  const scopedForCity = useMemo(() => {
    if (!stateFilter?.length) return scopedForState;
    return scopedForState.filter(transporter => stateFilter.includes(getLocationKey(transporter, 'state')));
  }, [scopedForState, stateFilter]);

  const countryOptions = useMemo(() => buildLocationOptions(transporters, 'country'), [transporters]);
  const stateOptions = useMemo(() => buildLocationOptions(scopedForState, 'state'), [scopedForState]);
  const cityOptions = useMemo(() => buildLocationOptions(scopedForCity, 'city'), [scopedForCity]);

  const filteredTransporters = useMemo(() => {
    return transporters.filter(t => {
      const s = search.toLowerCase();
      const contactNumber = t.mobile || t.phone || t.driverPhone;
      const locationText = `${getLocationText(t, 'city')} ${getLocationText(t, 'state')} ${getLocationText(t, 'country')}`.toLowerCase();
      const matchesSearch = !s || t.transporterName?.toLowerCase().includes(s) || t.contactPerson?.toLowerCase().includes(s) || contactNumber?.toLowerCase().includes(s) || locationText.includes(s);
      const matchesExcel = recordFilterIds === null || recordFilterIds.includes(t.id);
      const matchesCountry = countryFilter === null || countryFilter.includes(getLocationKey(t, 'country'));
      const matchesState = stateFilter === null || stateFilter.includes(getLocationKey(t, 'state'));
      const matchesCity = cityFilter === null || cityFilter.includes(getLocationKey(t, 'city'));
      return matchesSearch && matchesExcel && matchesCountry && matchesState && matchesCity;
    });
  }, [transporters, search, recordFilterIds, countryFilter, stateFilter, cityFilter]);
  const transporterPagination = useRecordPagination(filteredTransporters, {
    resetKey: JSON.stringify({ search, recordFilterIds, countryFilter, stateFilter, cityFilter })
  });

  const resetFilters = () => {
    setSearch('');
    setRecordFilterIds(null);
    setCountryFilter(null);
    setStateFilter(null);
    setCityFilter(null);
  };

  const handleExport = () => {
    const headers = [
      { label: 'TRANSPORTER', key: 'transporterName' },
      { label: 'CONTACT', key: 'contactPerson' },
      { label: 'REGISTRATION', key: 'registrationNo' },
      { label: 'MOBILE', key: 'mobile' },
      { label: 'PHONE', key: 'phone' },
      { label: 'DRIVER PHONE', key: 'driverPhone' },
      { label: 'COUNTRY', key: 'country' },
      { label: 'STATE', key: 'state' },
      { label: 'CITY', key: 'city' },
      { label: 'CITY PIN CODE', key: 'pinCode' }
    ];
    exportToCSV(filteredTransporters, 'Transporters_Directory', headers);
    toast.success('Transporters exported successfully');
  };

  const saveTransporter = async () => {
    try {
      const { id, ...payload } = form;
      if (id) await api.put(`/transporters/${id}`, payload);
      else await api.post('/transporters', payload);
      toast.success(id ? 'Transporter record updated' : 'Transporter record saved');
      setModal(false);
      loadTransporters();
    } catch (e) { toast.error('Error saving transporter record'); }
  };

  const deleteTransporter = async (record) => {
    if (!window.confirm(`Delete ${record.transporterName || 'this transporter'}?`)) return;
    try {
      await api.delete(`/transporters/${record.id}`);
      toast.success('Transporter record deleted');
      loadTransporters();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Transporter delete nahi ho paya');
    }
  };

  const openAdd = () => {
    setModalMode('add');
    setForm(blankTransporterForm);
    setModal(true);
  };

  const openEdit = (record) => {
    setModalMode('edit');
    setForm(normalizeTransporterForm(record));
    setModal(true);
  };

  const openView = (record) => {
    setModalMode('view');
    setForm(normalizeTransporterForm(record));
    setModal(true);
  };

  const isViewMode = modalMode === 'view';

  return (
    <div className="space-y-8 pb-20">
      <PageHeader 
        title="Logistics & Transporters" 
        subtitle="Manage authorized logistical partners and freight carriers for material movement."
        icon={<Truck size={24} className="text-blue-600" />}
        actions={<>
          <ExportButton onClick={handleExport} />
          <button className="btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Transporter
          </button>
        </>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-2">
            <RecordSearchFilter
              label="Transporter Search"
              records={transporters}
              getLabel={t => `${t.transporterName || 'Transporter'} - ${t.registrationNo || ''} - ${t.contactPerson || ''} - ${getLocationText(t, 'city')}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Transporters"
            />
          </div>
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
              <table className="w-full min-w-[1180px] text-left">
                 <thead className="table-head">
                    <tr>
                       {['Transporter Name','Registration / Fleet','Contact Info','Service Hub','Status','Actions'].map(h => (
                         <th key={h} className={`table-th ${h === 'Actions' ? 'sticky right-0 z-30 min-w-[160px] text-right' : ''}`}>{h}</th>
                       ))}
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                    {filteredTransporters.length === 0 ? (
                      <tr><td colSpan={6}><Empty /></td></tr>
                    ) : transporterPagination.pageRecords.map((t) => (
                      <tr key={t.id} data-record-id={t.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-6 py-4">
                           <div className="flex flex-col">
                              <span className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-tight">{t.transporterName}</span>
                              <span className="text-[10px] font-bold text-gray-400 mt-1 uppercase tracking-widest">ID: {t.id?.slice(0,8)}</span>
                           </div>
                        </td>
                        <td className="px-6 py-4">
                           <div className="flex flex-col">
                              <span className="text-xs font-bold text-blue-600 tracking-wider">{t.registrationNo || 'PENDING'}</span>
                              <span className="text-[10px] font-medium text-gray-400 mt-1 uppercase tracking-wide">{t.vehicleCount || '0'} ACTIVE UNITS</span>
                           </div>
                        </td>
                        <td className="px-6 py-4">
                           <div className="flex flex-col">
                              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 uppercase">{t.contactPerson}</span>
                              <span className="text-[10px] font-medium text-gray-400 mt-1">{t.mobile || t.phone || t.driverPhone || 'NO PHONE'}</span>
                           </div>
                        </td>
                        <td className="px-6 py-4 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider max-w-[240px]">
                           <div className="flex items-center gap-2 leading-snug">
                             <MapPin size={12} className="text-blue-500 shrink-0" />
                             <span className="line-clamp-2">{formatLocation(t)}</span>
                           </div>
                        </td>
                        <td className="px-6 py-4">
                           <Badge variant="emerald">AUTHORIZED</Badge>
                        </td>
                        <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                           <div className="flex justify-end gap-2">
                             <button title="View" onClick={() => openView(t)} className="btn-secondary !h-9 !w-9 !p-0"><Eye size={14}/></button>
                             <button title="Edit" onClick={() => openEdit(t)} className="btn-secondary !h-9 !w-9 !p-0"><Edit3 size={14}/></button>
                             <button title="Print Preview" onClick={() => printTransporterProfile(t)} className="btn-secondary !h-9 !w-9 !p-0"><Printer size={14}/></button>
                             <button title="Delete Transporter" onClick={() => deleteTransporter(t)} className="btn-danger-icon"><Trash2 size={14}/></button>
                           </div>
                        </td>
                      </tr>
                    ))}
                 </tbody>
              </table>
           </div>
           <RecordPagination
             page={transporterPagination.page}
             totalRecords={transporterPagination.totalRecords}
             pageSize={transporterPagination.pageSize}
             onPageChange={transporterPagination.setPage}
             label="transporters"
           />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={isViewMode ? 'Transporter Detail' : modalMode === 'edit' ? 'Edit Logistical Partner' : 'Add Logistical Partner'} size="lg">
         <div className="space-y-6 py-4">
            <FormRow cols={2}>
               <div><label className="label">Company Name *</label><input className="input-field" disabled={isViewMode} value={form.transporterName} onChange={e => setForm({...form, transporterName: e.target.value.toUpperCase()})} /></div>
               <div><label className="label">Registration Number</label><input className="input-field font-bold uppercase" disabled={isViewMode} value={form.registrationNo} onChange={e => setForm({...form, registrationNo: e.target.value.toUpperCase()})} /></div>
            </FormRow>
            <FormRow cols={2}>
               <div><label className="label">Contact Person *</label><input className="input-field" disabled={isViewMode} value={form.contactPerson} onChange={e => setForm({...form, contactPerson: e.target.value.toUpperCase()})} /></div>
               <div><label className="label">Mobile Number</label><input className="input-field" disabled={isViewMode} value={form.mobile} onChange={e => setForm({...form, mobile: e.target.value})} /></div>
            </FormRow>
            <FormRow cols={2}>
               <div><label className="label">Email Address</label><input className="input-field" disabled={isViewMode} value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
               <div><label className="label">Active Fleet Units</label><input type="number" className="input-field" disabled={isViewMode} value={form.vehicleCount} onChange={e => setForm({...form, vehicleCount: e.target.value})} /></div>
            </FormRow>
            <div><label className="label">Office Address</label><textarea className="input-field" disabled={isViewMode} rows={3} value={form.address} onChange={e => setForm({...form, address: e.target.value.toUpperCase()})} /></div>
            {isViewMode ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                <p className="label">Service Hub</p>
                <p className="text-sm font-black uppercase text-slate-800 dark:text-white">{formatLocation(form)}</p>
              </div>
            ) : (
              <LocationFields
                value={form}
                onChange={(patch) => setForm(prev => ({ ...prev, ...patch }))}
                requiredCountry
                requiredState
                requiredCity
              />
            )}
            <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-700">
               <button className="px-6 py-2 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors" onClick={() => setModal(false)}>Cancel</button>
               {isViewMode ? (
                 <button className="btn-primary" onClick={() => printTransporterProfile(form)}><Printer size={15} /> Print Preview</button>
               ) : (
                 <button className="btn-primary" onClick={saveTransporter}>{modalMode === 'edit' ? 'Update Transporter' : 'Save Transporter'}</button>
               )}
            </div>
         </div>
      </Modal>
    </div>
  );
}

