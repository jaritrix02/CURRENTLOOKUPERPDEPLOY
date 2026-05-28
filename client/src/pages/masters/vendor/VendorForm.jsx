import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { vendorSchema } from './VendorValidation';
import { VendorService } from './VendorService';
import VendorTabs from './VendorTabs';
import { SearchableSelect, Spinner } from '../../../components/ui';

const tabsConfig = [
  { id: 'company', label: 'Company Information' },
  { id: 'address', label: 'Location Address' },
  { id: 'statutory', label: 'Statutory Details' },
  { id: 'financial', label: 'Financial Details' },
  { id: 'bank', label: 'Bank Details' },
  { id: 'other', label: 'Other Information' }
];

const clean = (value) => String(value || '').trim();
const pickLocationName = (record, key, fallback = '') => {
  const direct = record?.[key];
  if (direct && typeof direct === 'object') {
    return clean(direct.name || direct.label || direct.code || fallback);
  }
  return clean(record?.[`${key}Name`] || direct || fallback);
};
const pickLocationId = (record, key) => clean(record?.[`${key}Id`] || record?.[key]?.id);
const normalizeVendorForForm = (record = {}) => ({
  ...record,
  countryId: pickLocationId(record, 'country'),
  country: pickLocationName(record, 'country'),
  stateId: pickLocationId(record, 'state'),
  state: pickLocationName(record, 'state'),
  cityId: pickLocationId(record, 'city'),
  city: pickLocationName(record, 'city'),
  pinCode: clean(record.pinCode || record.city?.pinCode)
});

export default function VendorForm({ isOpen, onClose, vendorId = null, onSuccess }) {
  const [activeTab, setActiveTab] = useState('company');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [groups, setGroups] = useState([]);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm({
    resolver: yupResolver(vendorSchema),
    defaultValues: {
      isActive: true,
      countryId: '',
      country: '',
      stateId: '',
      cityId: '',
      currency: 'INR'
    }
  });

  useEffect(() => {
    if (isOpen) {
      VendorService.getGroups()
        .then(setGroups)
        .catch(() => setGroups([]));
      if (vendorId) {
        setIsLoading(true);
        VendorService.getVendors().then(vendors => {
          const v = vendors.find(x => x.id === vendorId);
          if (v) reset(normalizeVendorForForm(v));
        }).finally(() => setIsLoading(false));
      } else {
        reset({ isActive: true, countryId: '', country: '', stateId: '', cityId: '', currency: 'INR' });
        setActiveTab('company');
      }
    }
  }, [isOpen, vendorId, reset]);

  const groupOptions = useMemo(() => {
    const rows = [];
    const walk = (items = [], depth = 0) => {
      items.forEach(item => {
        const name = String(item.groupName || item.name || '').trim();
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

  const isComboboxGuardActive = () => {
    if (typeof window === 'undefined') return false;
    return Date.now() < (window.__nexusComboboxGuardUntil || 0);
  };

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
    reset();
  };

  const onSubmit = async (data) => {
    if (isComboboxGuardActive()) return;
    try {
      setIsSaving(true);
      const payload = { ...data };
      delete payload.gstRegDate;
      if (vendorId) {
        await VendorService.updateVendor(vendorId, payload);
        toast.success('Vendor profile updated successfully');
      } else {
        await VendorService.createVendor(payload);
        toast.success('Vendor successfully onboarded');
      }
      onSuccess();
      onClose();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to save vendor');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden bg-slate-950/70 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8 lg:px-8 lg:py-10">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: "spring", duration: 0.5, bounce: 0 }}
        className="flex max-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-[#121827] sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-100 via-white to-blue-50 px-6 py-4 backdrop-blur-md dark:border-white/10 dark:from-[#0f172a] dark:via-[#111827] dark:to-[#0b2440]">
          <div>
            <h2 className="text-xl font-black text-slate-800 dark:text-white tracking-tight">
              {vendorId ? 'Revise Vendor Profile' : 'Onboard New Vendor'}
            </h2>
            <p className="text-xs text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider mt-0.5">
              SAP Master Data Layout
            </p>
          </div>
          <button type="button" onClick={requestClose} className="rounded-full bg-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-300 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {isLoading ? (
          <div className="flex-1 min-h-[400px] flex items-center justify-center">
             <Spinner />
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex-1 flex flex-col overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/90 p-6 dark:border-white/10 dark:bg-[#172033]">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-6">
                 <div className="flex flex-col space-y-1">
                   <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Vendor Code</label>
                   <input {...register('vendorCode')} className="input-field font-black text-blue-700 dark:text-blue-400 uppercase" placeholder="AUTO-GEN" />
                 </div>
                 <div className="flex flex-col space-y-1 sm:col-span-2">
                   <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Vendor Name <span className="text-red-500">*</span></label>
                   <input {...register('companyName')} className="input-field font-black text-lg text-blue-700 dark:text-blue-400 uppercase" placeholder="Full Legal Name" />
                   {errors.companyName && <span className="text-[10px] font-bold text-red-500">{errors.companyName.message}</span>}
                 </div>
                 <div className="flex flex-col space-y-1">
                   <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Category</label>
                   <input type="hidden" {...register('category')} />
                   <SearchableSelect
                     options={[
                       { label: 'Standard', value: '' },
                       { label: 'Import', value: 'IMPORT' },
                       { label: 'Domestic', value: 'DOMESTIC' },
                       { label: 'Service', value: 'SERVICE' }
                     ]}
                     value={watch('category') || ''}
                     onChange={value => setValue('category', value, { shouldDirty: true, shouldValidate: true })}
                     placeholder="Select category..."
                   />
                 </div>
                 <div className="flex flex-col space-y-1">
                   <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Print Name</label>
                   <input {...register('printName')} className="input-field font-bold uppercase" placeholder="As seen on Cheque/Docs" />
                 </div>
                 <div className="flex flex-col space-y-1">
                   <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Group Name</label>
                   <input type="hidden" {...register('groupName')} />
                   <SearchableSelect
                     options={groupOptions}
                     value={watch('groupName') || ''}
                     onChange={value => setValue('groupName', value, { shouldDirty: true, shouldValidate: true })}
                     placeholder="Select corporate group..."
                   />
                 </div>
              </div>
            </div>

            <div className="flex overflow-x-auto hide-scrollbar border-b border-slate-200 px-4 pt-2 dark:border-white/10">
              {tabsConfig.map(tab => (
                <button 
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-3 font-bold text-xs uppercase tracking-wider whitespace-nowrap transition-colors border-b-2 ${activeTab === tab.id ? 'border-blue-500 text-blue-600 dark:text-blue-400' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto bg-white p-4 dark:bg-[#101722] sm:p-6">
               <VendorTabs activeTab={activeTab} register={register} errors={errors} watch={watch} setValue={setValue} />
            </div>

            <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-slate-50/90 px-6 py-4 backdrop-blur-md dark:border-white/10 dark:bg-[#0f172a]/95">
               <button type="button" onClick={requestReset} className="btn-secondary px-6 font-bold shadow-sm">Reset</button>
               <button type="button" onClick={requestClose} className="btn-secondary px-6 font-bold shadow-sm">Cancel</button>
               <button type="submit" disabled={isSaving} className="btn-primary px-10 font-bold shadow-lg flex items-center gap-2">
                 {isSaving && <Spinner className="w-4 h-4 text-white" />}
                 {vendorId ? 'Save Changes' : 'Save Vendor'}
               </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
