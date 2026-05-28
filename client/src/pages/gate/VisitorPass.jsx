import { useEffect, useState } from "react";
import api from "../../services/api";
import toast from "react-hot-toast";
import {
  Modal,
  PageHeader,
  Spinner,
  Empty,
  FormRow,
  ExcelFilter,
  RecordSearchFilter,
  Badge,
  RecordPagination,
  useRecordPagination,
} from "../../components/ui";
import { CheckCircle2, RotateCcw, XCircle, Trash2 } from 'lucide-react';

const currentTime = () => new Date().toTimeString().slice(0, 5);
const today = () => new Date().toISOString().split("T")[0];
const blankForm = () => ({
  visitorName: "",
  purpose: "",
  contactNo: "",
  idProof: "",
  whomToMeet: "",
  inTime: currentTime(),
  date: today(),
  status: "PENDING",
});

const formatTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const formatApprovalDate = (value) => {
  const text = String(value || "").trim();
  if (!text) return "-";
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export default function VisitorPass() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/visitor-gate-passes");
      setList((res.data.data || []).map(item => ({ ...item, status: item.status === "REJECTED" ? "DECLINED" : item.status })));
    } catch {
      toast.error("Visitor data load nahi hua");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (!form.visitorName.trim()) return toast.error("Visitor name required");
    if (!form.contactNo.trim()) return toast.error("Mobile number required");
    if (!form.whomToMeet.trim()) return toast.error("Whom to meet required");
    if (!form.purpose.trim()) return toast.error("Purpose required");

    setSaving(true);
    const tid = toast.loading("Saving visitor entry...");
    try {
      const res = await api.post("/visitor-gate-passes", form);
      toast.success(res.data?.message || "Visitor Entry Recorded", { id: tid });
      setModal(false);
      setForm(blankForm());
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Visitor entry save nahi hui", { id: tid });
    } finally {
      setSaving(false);
    }
  };

  const markOut = async (id) => {
    const tid = toast.loading("Recording visitor exit...");
    try {
      const res = await api.put(`/visitor-gate-passes/${id}`, {
        outTime: currentTime(),
        status: "OUT",
      });
      toast.success(res.data?.message || "Visitor exit recorded", { id: tid });
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Exit time save nahi hua", { id: tid });
    }
  };

  const approveVisitor = async (visitor) => {
    if (!confirm("Approve this visitor gate pass?")) return;
    const tid = toast.loading("Approving visitor...");
    try {
      const approvedAt = new Date().toISOString();
      const res = await api.put(`/visitor-gate-passes/${visitor.id}`, {
        status: "IN",
        inTime: visitor.inTime ? undefined : currentTime(),
        approvedAt,
        approvalDate: approvedAt,
      });
      toast.success(res.data?.message || "Visitor approved", { id: tid });
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Visitor approve nahi hua", { id: tid });
    }
  };

  const declineVisitor = async (id) => {
    if (!confirm("Decline this visitor gate pass?")) return;
    const tid = toast.loading("Declining visitor...");
    try {
      const approvedAt = new Date().toISOString();
      const res = await api.put(`/visitor-gate-passes/${id}`, { status: "DECLINED", approvedAt, approvalDate: approvedAt });
      toast.success(res.data?.message || "Visitor declined", { id: tid });
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Visitor decline nahi hua", { id: tid });
    }
  };

  const deleteVisitor = async (id) => {
    if (!confirm("Are you sure you want to delete this visitor record? This action cannot be undone.")) return;
    const tid = toast.loading("Deleting visitor record...");
    try {
      const res = await api.delete(`/visitor-gate-passes/${id}`);
      toast.success(res.data?.message || "Visitor record deleted", { id: tid });
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Delete failed", { id: tid });
    }
  };

  const filtered = list.filter((v) => {
    const matchesSearch = !search ||
      v.visitorName?.toLowerCase().includes(search.toLowerCase()) ||
      v.purpose?.toLowerCase().includes(search.toLowerCase()) ||
      v.contactNo?.toLowerCase().includes(search.toLowerCase()) ||
      v.whomToMeet?.toLowerCase().includes(search.toLowerCase());
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(v.id);
    const matchesStatus = !statusFilter || v.status === statusFilter;
    return matchesSearch && matchesExcel && matchesStatus;
  });
  const pagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ search, recordFilterIds, statusFilter })
  });

  return (
    <div className="space-y-8 pb-12">
      <PageHeader
        title="Visitor Gate Pass"
        subtitle="Industrial-grade monitoring of guests, vendors, and service personnel site mobility."
        actions={
          <button className="btn-primary" onClick={() => { setForm(blankForm()); setModal(true); }}>
             Issue Visitor Badge
          </button>
        }
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-8 gap-4 items-end">
          <div className="lg:col-span-5">
            <RecordSearchFilter
              label="Visitor Search"
              records={list}
              getLabel={v => `${v.visitorName || "Visitor"} - ${v.whomToMeet || ""} - ${v.purpose || ""}`}
              value={recordFilterIds}
              onChange={setRecordFilterIds}
              placeholder="All Visitors"
            />
          </div>
          <div className="lg:col-span-2">
            <ExcelFilter
              label="Status"
              options={[
                { label: "Pending", value: "PENDING" },
                { label: "In", value: "IN" },
                { label: "Out", value: "OUT" },
                { label: "Declined", value: "DECLINED" },
              ]}
              value={statusFilter}
              onChange={setStatusFilter}
              placeholder="All Status"
              multiple={false}
            />
          </div>
          <button
            onClick={() => { setSearch(""); setRecordFilterIds(null); setStatusFilter(""); }}
            className="btn-secondary h-[42px] px-6 w-full"
          >
            <RotateCcw size={14} className="mr-2" />
            Reset Filters
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="record-table-card card overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
                <tr>
                    {[
                    "Visitor Name",
                    "Purpose",
                    "Whom to Meet",
                    "In Time",
                    "Out Time",
                    "Date",
                    "Status",
                    "Approval Date",
                    "Actions",
                    ].map((h) => (
                    <th key={h} className="px-6 py-3 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        {h}
                    </th>
                    ))}
                </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                    <tr>
                    <td colSpan={9}>
                        <Empty />
                    </td>
                    </tr>
                ) : pagination.pageRecords.map((v) => (
                      <tr key={v.id} data-record-id={v.id}
                    className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                    >
                    <td className="px-6 py-4">
                        <div className="flex flex-col">
                        <span className="font-black text-black dark:text-white uppercase text-[11px] tracking-tight">
                            {v.visitorName}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase">
                            {v.contactNo}
                        </span>
                        </div>
                    </td>
                    <td className="px-6 py-4 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-tight">
                        {v.purpose}
                    </td>
                    <td className="px-6 py-4 font-black text-blue-600 dark:text-blue-400 uppercase text-[10px] tracking-tighter">
                        {v.whomToMeet}
                    </td>
                    <td className="px-6 py-4 font-black text-green-600 dark:text-green-400 text-[10px]">
                        {formatTime(v.inTime)}
                    </td>
                    <td className="px-6 py-4 font-black text-red-600 dark:text-red-400 text-[10px]">
                        {formatTime(v.outTime)}
                    </td>
                    <td className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        {formatDate(v.date)}
                    </td>
                    <td className="px-6 py-4">
                        <Badge status={v.status} />
                    </td>
                    <td className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        {formatApprovalDate(v.approvedAt || v.approvalDate)}
                    </td>
                    <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                        {v.status === "PENDING" && (
                            <>
                            <button
                                className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest border-emerald-100 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white"
                                onClick={() => approveVisitor(v)}
                                title="Approve Visitor"
                            >
                                <CheckCircle2 size={14} />
                            </button>
                            <button
                                className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest border-rose-100 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white"
                                onClick={() => declineVisitor(v.id)}
                                title="Decline Visitor"
                            >
                                <XCircle size={14} />
                            </button>
                            </>
                        )}
                        {v.status === "IN" && (
                            <button
                                className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest border-rose-100 text-rose-600 hover:bg-rose-600 hover:text-white"
                                onClick={() => markOut(v.id)}
                            >
                                Mark Out
                            </button>
                        )}
                        {v.status !== "PENDING" && v.status !== "IN" && (
                            <span className="text-[10px] font-black uppercase text-slate-400">
                                {v.status === "DECLINED" ? "Declined" : "Closed"}
                            </span>
                        )}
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
            label="visitors"
          />
        </div>
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="Visitor Registration"
        size="lg"
      >
        <div className="space-y-4 text-black dark:text-white">
          <FormRow cols={2}>
            <div>
              <label className="label">Visitor Full Name *</label>
              <input
                className="input-field font-bold uppercase"
                value={form.visitorName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, visitorName: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="label">Mobile Number *</label>
              <input
                className="input-field font-bold"
                value={form.contactNo}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactNo: e.target.value }))
                }
              />
            </div>
          </FormRow>
          <FormRow cols={2}>
            <div>
              <label className="label">Whom to Meet (Employee/Dept) *</label>
              <input
                className="input-field font-bold uppercase"
                value={form.whomToMeet}
                onChange={(e) =>
                  setForm((p) => ({ ...p, whomToMeet: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="label">ID Proof (Aadhar/PAN/Driving) *</label>
              <input
                className="input-field font-bold uppercase"
                value={form.idProof}
                onChange={(e) =>
                  setForm((p) => ({ ...p, idProof: e.target.value }))
                }
              />
            </div>
          </FormRow>
          <FormRow cols={2}>
            <div>
              <label className="label">Visit Date *</label>
              <input
                type="date"
                className="input-field cursor-not-allowed font-bold"
                value={form.date}
                readOnly
                aria-readonly="true"
              />
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Auto today locked</p>
            </div>
            <div>
              <label className="label">In Time *</label>
              <input
                type="time"
                className="input-field font-bold"
                value={form.inTime}
                onChange={(e) =>
                  setForm((p) => ({ ...p, inTime: e.target.value }))
                }
              />
            </div>
          </FormRow>
          <div>
            <label className="label">Purpose of Visit *</label>
            <textarea
              className="input-field font-bold h-20"
              value={form.purpose}
              onChange={(e) =>
                setForm((p) => ({ ...p, purpose: e.target.value }))
              }
            ></textarea>
          </div>
          <div className="flex justify-end gap-3 pt-6 border-t border-slate-100 dark:border-white/5 mt-4">
            <button
              className="btn-secondary px-8"
              onClick={() => setModal(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button className="btn-primary px-12" onClick={save} disabled={saving}>
              {saving ? "Saving..." : "Issue Visitor Badge"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
