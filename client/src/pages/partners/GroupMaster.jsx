import React, { useState, useEffect, useMemo } from 'react';
import { 
  Network, Plus, Building2, MapPin, Mail,
  GitBranch, Edit3, RotateCcw, Trash2
} from 'lucide-react';
import { PageHeader, Spinner, Empty, Badge, Modal, FormRow, SearchableSelect, ExcelFilter, RecordSearchFilter, RecordPagination, useRecordPagination } from '../../components/ui';
import api from '../../services/api';
import toast from 'react-hot-toast';

const clean = (value) => String(value || '').trim();
const upper = (value) => clean(value).toUpperCase();
const buildUniqueOptions = (records, getValue) => {
  const map = new Map();
  records.forEach(record => {
    const raw = getValue(record);
    const label = clean(raw);
    const value = upper(label);
    if (!value || map.has(value)) return;
    map.set(value, { label: label.toUpperCase(), value });
  });
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
};

export default function GroupMaster() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [nodeFilter, setNodeFilter] = useState('ALL');
  const [parentFilter, setParentFilter] = useState('ALL');
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ groupName: '', parentId: '', headOffice: '', email: '', mobile: '' });

  const loadGroups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/groups');
      setGroups(res.data.data || []);
    } catch (e) { toast.error('Failed to load corporate hierarchy'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadGroups(); }, []);

  const flatGroups = useMemo(() => {
    const list = [];
    const walk = (items = []) => {
      items.forEach(item => {
        list.push(item);
        if (item.children?.length) walk(item.children);
      });
    };
    walk(groups);
    return list;
  }, [groups]);
  const parentLookup = useMemo(() => new Map(flatGroups.map(group => [group.id, group.groupName])), [flatGroups]);
  const nodeTypeOptions = useMemo(() => [
    { label: 'Root Entity', value: 'ROOT' },
    { label: 'Branch Entity', value: 'BRANCH' }
  ], []);
  const parentOptions = useMemo(() => {
    const parents = buildUniqueOptions(flatGroups.filter(group => group.parentId), group => parentLookup.get(group.parentId) || 'Root Entity');
    return [{ label: 'Root Entity', value: 'ROOT' }, ...parents];
  }, [flatGroups, parentLookup]);
  const filteredGroups = useMemo(() => {
    return flatGroups.filter(group => {
      const parentName = parentLookup.get(group.parentId) || 'Root Entity';
      const nodeType = group.parentId ? 'BRANCH' : 'ROOT';
      const matchesRecord = recordFilterIds === null || recordFilterIds.includes(group.id);
      const matchesType = nodeFilter === 'ALL' || nodeType === nodeFilter;
      const matchesParent = parentFilter === 'ALL' || upper(parentName) === parentFilter || (parentFilter === 'ROOT' && nodeType === 'ROOT');
      return matchesRecord && matchesType && matchesParent;
    });
  }, [flatGroups, nodeFilter, parentFilter, parentLookup, recordFilterIds]);
  const groupPagination = useRecordPagination(filteredGroups, {
    resetKey: JSON.stringify({ recordFilterIds, nodeFilter, parentFilter, total: flatGroups.length })
  });
  const resetFilters = () => {
    setRecordFilterIds(null);
    setNodeFilter('ALL');
    setParentFilter('ALL');
  };

  const saveGroup = async () => {
    try {
      const payload = { ...form };
      if (editingId) await api.put(`/groups/${editingId}`, payload);
      else await api.post('/groups', payload);
      toast.success(editingId ? 'Group record updated successfully' : 'Group record saved successfully');
      setModal(false);
      setEditingId(null);
      loadGroups();
    } catch (e) { toast.error('Error saving group record'); }
  };

  const openAdd = () => {
    setEditingId(null);
    setForm({ groupName: '', parentId: '', headOffice: '', email: '', mobile: '' });
    setModal(true);
  };

  const openEdit = (group) => {
    setEditingId(group.id);
    setForm({
      groupName: group.groupName || '',
      parentId: group.parentId || '',
      headOffice: group.headOffice || '',
      email: group.email || '',
      mobile: group.mobile || ''
    });
    setModal(true);
  };

  const deleteGroup = async (group) => {
    if (!window.confirm(`Delete ${group.groupName || 'this corporate node'}?`)) return;
    try {
      await api.delete(`/groups/${group.id}`);
      toast.success('Corporate hierarchy record deleted');
      loadGroups();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Group delete nahi ho paya');
    }
  };

  return (
    <div className="space-y-8 pb-20">
      <PageHeader 
        title="Corporate Hierarchy" 
        subtitle="Manage conglomerate structures, holding groups, and subsidiary branches."
        icon={<Network size={24} className="text-blue-600" />}
        actions={<>
          <button className="btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Group/Branch
          </button>
        </>}
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <RecordSearchFilter
            label="Hierarchy Search"
            records={flatGroups}
            getLabel={group => `${group.groupName || 'Corporate Node'} - ${parentLookup.get(group.parentId) || 'Root Entity'} - ${group.headOffice || ''}`}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="All Hierarchy Records"
          />
          <ExcelFilter
            label="Node Type"
            placeholder="All Node Type"
            options={nodeTypeOptions}
            value={nodeFilter === 'ALL' ? '' : nodeFilter}
            onChange={value => setNodeFilter(value || 'ALL')}
            multiple={false}
          />
          <ExcelFilter
            label="Parent Entity"
            placeholder="All Parent Entity"
            options={parentOptions}
            value={parentFilter === 'ALL' ? '' : parentFilter}
            onChange={value => setParentFilter(value || 'ALL')}
            multiple={false}
          />
          <button type="button" onClick={resetFilters} className="btn-secondary mt-auto h-[42px] justify-center">
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {loading ? <Spinner size="lg" /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[1120px] text-left">
              <thead className="table-head">
                <tr>
                  <th className="table-th">Group / Branch Name</th>
                  <th className="table-th">Node Type</th>
                  <th className="table-th">Parent Entity</th>
                  <th className="table-th">Registered Address</th>
                  <th className="table-th">Contact Email</th>
                  <th className="table-th sticky right-0 z-30 min-w-[140px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white dark:divide-gray-700 dark:bg-gray-800">
                {filteredGroups.length === 0 ? (
                  <tr><td colSpan={6}><Empty message="No hierarchy records found" /></td></tr>
                ) : groupPagination.pageRecords.map(group => {
                  const nodeType = group.parentId ? 'Branch Entity' : 'Root Entity';
                  const parentName = parentLookup.get(group.parentId) || 'Root Entity';
                  return (
                    <tr key={group.id} data-record-id={group.id} className="group transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                            {group.parentId ? <GitBranch size={18} /> : <Building2 size={18} />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black uppercase tracking-tight text-slate-800 dark:text-white">{group.groupName || 'Corporate Node'}</p>
                            <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">ID: {group.id?.slice(0, 8) || 'GROUP'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={group.parentId ? 'purple' : 'blue'}>{nodeType}</Badge>
                      </td>
                      <td className="px-6 py-4 text-xs font-bold uppercase text-slate-500 dark:text-slate-300">{parentName}</td>
                      <td className="px-6 py-4">
                        <div className="flex max-w-[320px] items-start gap-2 text-xs font-bold uppercase leading-snug text-slate-500 dark:text-slate-400">
                          <MapPin size={13} className="mt-0.5 shrink-0 text-blue-500" />
                          <span className="line-clamp-2">{group.headOffice || 'No address provided'}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-300">
                          <Mail size={13} className="text-cyan-500" />
                          <span className="truncate">{group.email || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="sticky right-0 z-10 bg-white/95 px-6 py-4 text-right shadow-[-18px_0_30px_rgba(15,23,42,0.08)] dark:bg-[#141922]/95">
                        <div className="flex justify-end gap-2">
                          <button title="Edit Corporate Node" onClick={() => openEdit(group)} className="btn-secondary !h-9 !w-9 !p-0">
                            <Edit3 size={14} />
                          </button>
                          <button title="Delete Corporate Node" onClick={() => deleteGroup(group)} className="btn-danger-icon">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={groupPagination.page}
            totalRecords={groupPagination.totalRecords}
            pageSize={groupPagination.pageSize}
            onPageChange={groupPagination.setPage}
            label="hierarchy records"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => { setModal(false); setEditingId(null); }} title={editingId ? 'Edit Corporate Node' : 'Add Corporate Node'} size="lg">
         <div className="space-y-6 py-4">
            <FormRow cols={2}>
               <div><label className="label">Group/Branch Name *</label><input className="input-field" value={form.groupName} onChange={e => setForm({...form, groupName: e.target.value.toUpperCase()})} /></div>
               <SearchableSelect label="Parent Entity" options={[{ label: 'Root (No Parent)', value: '' }, ...flatGroups.filter(g => g.id !== editingId).map(g => ({ label: g.groupName, value: g.id }))]} value={form.parentId} onChange={v => setForm({...form, parentId: v})} />
            </FormRow>
            <FormRow cols={2}>
               <div><label className="label">Contact Email</label><input className="input-field" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
               <div><label className="label">Phone Number</label><input className="input-field" value={form.mobile} onChange={e => setForm({...form, mobile: e.target.value})} /></div>
            </FormRow>
            <div><label className="label">Registered Address</label><textarea className="input-field" rows={3} value={form.headOffice} onChange={e => setForm({...form, headOffice: e.target.value.toUpperCase()})} /></div>
            <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-700">
               <button className="px-6 py-2 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors" onClick={() => { setModal(false); setEditingId(null); }}>Cancel</button>
               <button className="btn-primary" onClick={saveGroup}>{editingId ? 'Update Group Node' : 'Save Group Node'}</button>
            </div>
         </div>
      </Modal>
    </div>
  );
}

