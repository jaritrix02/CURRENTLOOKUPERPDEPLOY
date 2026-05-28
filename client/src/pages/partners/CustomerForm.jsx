import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { LocationFields, SearchableSelect } from '../../components/ui';
import api from '../../services/api';

const tabsConfig = [
  { id: 'company', label: 'Company Information' },
  { id: 'address', label: 'Location Address' },
  { id: 'statutory', label: 'Statutory Details' },
  { id: 'financial', label: 'Financial Details' },
  { id: 'bank', label: 'Bank Details' },
  { id: 'other', label: 'Other Information' }
];

const blankCustomerForm = {
  customerCode: '',
  companyName: '',
  type: 'DOMESTIC',
  printName: '',
  groupName: '',
  contactPerson: '',
  mobile: '',
  phone: '',
  email: '',
  website: '',
  isActive: true,
  address: '',
  address2: '',
  address3: '',
  countryId: '',
  country: '',
  stateId: '',
  state: '',
  cityId: '',
  city: '',
  pinCode: '',
  fax: '',
  gstNo: '',
  gstNumber: '',
  panNumber: '',
  paymentTerms: '',
  creditLimit: '',
  openingBalance: '',
  currency: 'INR',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  branch: '',
  salesExecutive: '',
  creditDays: ''
};

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).toUpperCase();
const pickLocationName = (record, key, fallback = '') => {
  const direct = record?.[key];
  if (direct && typeof direct === 'object') {
    return clean(direct.name || direct.label || direct.code || fallback);
  }
  return clean(record?.[`${key}Name`] || direct || fallback);
};
const pickLocationId = (record, key) => clean(record?.[`${key}Id`] || record?.[key]?.id);

const normalizeCustomerForForm = (record = {}) => ({
  ...blankCustomerForm,
  ...record,
  customerCode: record.customerCode || record.code || '',
  companyName: record.companyName || record.customerName || record.name || '',
  type: record.type || record.partyType || record.customerType || 'DOMESTIC',
  contactPerson: record.contactPerson || record.contactName || '',
  mobile: record.mobile || record.phone || '',
  phone: record.phone || record.mobile || '',
  gstNo: record.gstNo || record.gstNumber || '',
  gstNumber: record.gstNumber || record.gstNo || '',
  countryId: pickLocationId(record, 'country'),
  country: pickLocationName(record, 'country'),
  stateId: pickLocationId(record, 'state'),
  state: pickLocationName(record, 'state'),
  cityId: pickLocationId(record, 'city'),
  city: pickLocationName(record, 'city'),
  pinCode: clean(record.pinCode || record.pincode || record.city?.pinCode)
});

const buildCustomerPayload = (form) => {
  const partyName = clean(form.companyName);
  const gstNo = upper(form.gstNo || form.gstNumber);
  return {
    ...form,
    companyName: upper(partyName),
    customerName: upper(partyName),
    code: upper(form.customerCode),
    customerCode: upper(form.customerCode),
    type: form.type || 'DOMESTIC',
    partyType: form.type || 'DOMESTIC',
    printName: upper(form.printName),
    groupName: clean(form.groupName),
    contactPerson: upper(form.contactPerson),
    email: clean(form.email).toLowerCase(),
    mobile: clean(form.mobile),
    phone: clean(form.phone || form.mobile),
    website: clean(form.website),
    address: upper(form.address),
    address2: upper(form.address2),
    address3: upper(form.address3),
    countryId: clean(form.countryId),
    country: upper(form.country),
    stateId: clean(form.stateId),
    state: upper(form.state),
    cityId: clean(form.cityId),
    city: upper(form.city),
    pinCode: clean(form.pinCode),
    fax: clean(form.fax),
    gstNo,
    gstNumber: gstNo,
    panNumber: upper(form.panNumber),
    paymentTerms: clean(form.paymentTerms),
    creditLimit: clean(form.creditLimit),
    openingBalance: clean(form.openingBalance),
    currency: upper(form.currency || 'INR'),
    bankName: upper(form.bankName),
    accountNumber: clean(form.accountNumber),
    ifscCode: upper(form.ifscCode),
    branch: upper(form.branch),
    salesExecutive: upper(form.salesExecutive),
    creditDays: clean(form.creditDays),
    isActive: form.isActive !== false
  };
};

const isComboboxGuardActive = () => {
  if (typeof window === 'undefined') return false;
  return Date.now() < (window.__nexusComboboxGuardUntil || 0);
};

const Field = ({ label, required, children }) => (
  <div className="flex flex-col space-y-1">
    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    {children}
  </div>
);

export { blankCustomerForm, buildCustomerPayload, normalizeCustomerForForm };

export default function CustomerForm({ isOpen, onClose, customer = null, onSuccess }) {
  const [activeTab, setActiveTab] = useState('company');
  const [form, setForm] = useState(blankCustomerForm);
  const [groups, setGroups] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('company');
    setForm(customer ? normalizeCustomerForForm(customer) : blankCustomerForm);
    api.get('/groups')
      .then(res => setGroups(res.data.data || []))
      .catch(() => setGroups([]));
  }, [customer, isOpen]);

  const groupOptions = useMemo(() => {
    const rows = [];
    const walk = (items = [], depth = 0) => {
      items.forEach(item => {
        const name = clean(item.groupName || item.name);
        if (name) {
          rows.push({
            label: `${depth ? `${'--'.repeat(depth)} ` : ''}${name}`,
            value: name,
            subLabel: depth ? 'Corporate hierarchy branch' : 'Corporate hierarchy root'
          });
        }
        if (Array.isArray(item.children)) walk(item.children, depth + 1);
      });
    };
    walk(groups);
    return [{ label: 'No Corporate Group', value: '' }, ...rows];
  }, [groups]);

  const patchForm = (patch) => setForm(prev => ({ ...prev, ...patch }));

  const requestClose = (event) => {
    if (isComboboxGuardActive()) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      return;
    }
    onClose?.();
  };

  const requestReset = (event) => {
    if (isComboboxGuardActive()) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      return;
    }
    setForm(customer ? normalizeCustomerForForm(customer) : blankCustomerForm);
  };

  const saveCustomer = async (event) => {
    event.preventDefault();
    if (isComboboxGuardActive()) return;
    if (!form.companyName?.trim()) {
      toast.error('Party name required hai.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = buildCustomerPayload(form);
      if (customer?.id) {
        await api.put(`/customers/${customer.id}`, payload);
        toast.success('Customer profile updated successfully');
      } else {
        await api.post('/customers', payload);
        toast.success('Customer successfully onboarded');
      }
      onSuccess?.();
      onClose?.();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save customer');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden bg-slate-950/70 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8 lg:px-8 lg:py-10">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        transition={{ type: 'spring', duration: 0.45, bounce: 0 }}
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-[#121827] sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-100 via-white to-blue-50 px-6 py-4 backdrop-blur-md dark:border-white/10 dark:from-[#0f172a] dark:via-[#111827] dark:to-[#0b2440]">
          <div>
            <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
              {customer?.id ? 'Revise Customer Profile' : 'Onboard New Customer'}
            </h2>
            <p className="mt-0.5 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-300">
              SAP Customer Data Layout
            </p>
          </div>
          <button type="button" onClick={requestClose} className="rounded-full bg-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-300 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <form onSubmit={saveCustomer} className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/90 p-6 dark:border-white/10 dark:bg-[#172033]">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-4">
              <Field label="Customer Code">
                <input className="input-field font-black uppercase text-blue-700 dark:text-cyan-300" placeholder="AUTO-GEN" value={form.customerCode} onChange={e => patchForm({ customerCode: e.target.value.toUpperCase() })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Party Name" required>
                  <input className="input-field text-lg font-black uppercase text-blue-700 dark:text-cyan-300" placeholder="Full Legal / Party Name" value={form.companyName} onChange={e => patchForm({ companyName: e.target.value.toUpperCase() })} required />
                </Field>
              </div>
              <Field label="Customer Type">
                <SearchableSelect
                  options={[{ label: 'Domestic', value: 'DOMESTIC' }, { label: 'Export', value: 'EXPORT' }]}
                  value={form.type || 'DOMESTIC'}
                  onChange={value => patchForm({ type: value || 'DOMESTIC' })}
                  placeholder="Select type..."
                />
              </Field>
              <Field label="Print Name">
                <input className="input-field font-bold uppercase" placeholder="As seen on invoices/docs" value={form.printName} onChange={e => patchForm({ printName: e.target.value.toUpperCase() })} />
              </Field>
              <Field label="Group Name">
                <SearchableSelect
                  options={groupOptions}
                  value={form.groupName || ''}
                  onChange={value => patchForm({ groupName: value || '' })}
                  placeholder="Select corporate group..."
                />
              </Field>
            </div>
          </div>

          <div className="flex overflow-x-auto border-b border-slate-200 px-4 pt-2 dark:border-white/10">
            {tabsConfig.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap border-b-2 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors ${activeTab === tab.id ? 'border-blue-500 text-blue-600 dark:text-cyan-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto bg-white p-4 dark:bg-[#101722] sm:p-6">
            {activeTab === 'company' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                <Field label="Contact Person"><input className="input-field uppercase" value={form.contactPerson} onChange={e => patchForm({ contactPerson: e.target.value.toUpperCase() })} /></Field>
                <Field label="Mobile Number"><input className="input-field" value={form.mobile} onChange={e => patchForm({ mobile: e.target.value })} /></Field>
                <Field label="Phone Number"><input className="input-field" value={form.phone} onChange={e => patchForm({ phone: e.target.value })} /></Field>
                <Field label="Email Address"><input className="input-field" type="email" value={form.email} onChange={e => patchForm({ email: e.target.value })} /></Field>
                <Field label="Website"><input className="input-field" value={form.website} onChange={e => patchForm({ website: e.target.value })} /></Field>
                <Field label="Status">
                  <SearchableSelect
                    options={[{ label: 'Active', value: 'ACTIVE' }, { label: 'Inactive', value: 'INACTIVE' }]}
                    value={form.isActive === false ? 'INACTIVE' : 'ACTIVE'}
                    onChange={value => patchForm({ isActive: value !== 'INACTIVE' })}
                  />
                </Field>
              </div>
            )}

            {activeTab === 'address' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <Field label="Address Line 1" required><input className="input-field uppercase" value={form.address} onChange={e => patchForm({ address: e.target.value.toUpperCase() })} /></Field>
                  <Field label="Address Line 2"><input className="input-field uppercase" value={form.address2} onChange={e => patchForm({ address2: e.target.value.toUpperCase() })} /></Field>
                  <Field label="Address Line 3"><input className="input-field uppercase" value={form.address3} onChange={e => patchForm({ address3: e.target.value.toUpperCase() })} /></Field>
                  <Field label="Fax Number"><input className="input-field" value={form.fax} onChange={e => patchForm({ fax: e.target.value })} /></Field>
                </div>
                <LocationFields value={form} onChange={patchForm} requiredCountry requiredState requiredCity />
              </div>
            )}

            {activeTab === 'statutory' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="GST Number"><input className="input-field font-bold uppercase" value={form.gstNo || form.gstNumber} onChange={e => patchForm({ gstNo: e.target.value.toUpperCase(), gstNumber: e.target.value.toUpperCase() })} /></Field>
                <Field label="PAN Number"><input className="input-field font-bold uppercase" value={form.panNumber} onChange={e => patchForm({ panNumber: e.target.value.toUpperCase() })} /></Field>
              </div>
            )}

            {activeTab === 'financial' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
                <Field label="Payment Terms"><input className="input-field uppercase" value={form.paymentTerms} onChange={e => patchForm({ paymentTerms: e.target.value.toUpperCase() })} /></Field>
                <Field label="Credit Limit"><input className="input-field" value={form.creditLimit} onChange={e => patchForm({ creditLimit: e.target.value })} /></Field>
                <Field label="Opening Balance"><input className="input-field" value={form.openingBalance} onChange={e => patchForm({ openingBalance: e.target.value })} /></Field>
                <Field label="Currency"><input className="input-field font-bold uppercase" value={form.currency} onChange={e => patchForm({ currency: e.target.value.toUpperCase() })} /></Field>
              </div>
            )}

            {activeTab === 'bank' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Bank Name"><input className="input-field uppercase" value={form.bankName} onChange={e => patchForm({ bankName: e.target.value.toUpperCase() })} /></Field>
                <Field label="Account Number"><input className="input-field" value={form.accountNumber} onChange={e => patchForm({ accountNumber: e.target.value })} /></Field>
                <Field label="IFSC Code"><input className="input-field uppercase" value={form.ifscCode} onChange={e => patchForm({ ifscCode: e.target.value.toUpperCase() })} /></Field>
                <Field label="Branch"><input className="input-field uppercase" value={form.branch} onChange={e => patchForm({ branch: e.target.value.toUpperCase() })} /></Field>
              </div>
            )}

            {activeTab === 'other' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Sales Executive"><input className="input-field uppercase" value={form.salesExecutive} onChange={e => patchForm({ salesExecutive: e.target.value.toUpperCase() })} /></Field>
                <Field label="Credit Days"><input className="input-field" value={form.creditDays} onChange={e => patchForm({ creditDays: e.target.value })} /></Field>
              </div>
            )}
          </div>

          <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-slate-50/90 px-6 py-4 backdrop-blur-md dark:border-white/10 dark:bg-[#0f172a]/95">
            <button type="button" onClick={requestReset} className="btn-secondary px-6 font-bold shadow-sm">Reset</button>
            <button type="button" onClick={requestClose} className="btn-secondary px-6 font-bold shadow-sm">Cancel</button>
            <button type="submit" disabled={isSaving} className="btn-primary flex items-center gap-2 px-10 font-bold shadow-lg">
              {isSaving ? 'Saving...' : customer?.id ? 'Save Changes' : 'Save Customer'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
