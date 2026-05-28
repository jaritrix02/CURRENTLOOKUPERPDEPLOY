import React from 'react';

const empty = '-';

const formatDate = (value) => {
  if (!value) return empty;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return empty;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatMoney = (value) => {
  const amount = Number(value || 0);
  return `Rs. ${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const Field = ({ label, value }) => (
  <div className="border-b border-black/10 pb-2">
    <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">{label}</p>
    <p className="mt-1 text-[11px] font-bold text-black break-words">{value || empty}</p>
  </div>
);

const Section = ({ title, children }) => (
  <section className="mb-6">
    <h3 className="mb-3 bg-slate-900 px-3 py-2 text-[9px] font-black uppercase tracking-[0.2em] text-white">
      {title}
    </h3>
    {children}
  </section>
);

export default function EmployeeDossierTemplate({ employee, documents = [] }) {
  if (!employee) return null;

  return (
    <div className="mx-auto min-h-[1123px] max-w-4xl bg-white p-10 text-black shadow-2xl print:shadow-none print:p-6">
      <div className="mb-8 flex items-start justify-between border-b-4 border-black pb-6">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">Personnel Dossier</p>
          <h1 className="mt-2 text-3xl font-black uppercase tracking-tight">Employee Details</h1>
          <p className="mt-2 text-xs font-bold uppercase text-slate-600">GK Vertex Personnel Registry</p>
        </div>
        <div className="flex items-center gap-4 text-right">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Employee Code</p>
            <p className="mt-1 text-xl font-black">{employee.employeeCode || empty}</p>
            <p className="mt-2 text-[9px] font-bold uppercase text-slate-500">Printed: {formatDate(new Date())}</p>
          </div>
          <div className="flex h-24 w-24 items-center justify-center overflow-hidden border-2 border-black bg-slate-100">
            {employee.profileImage ? (
              <img src={employee.profileImage} className="h-full w-full object-cover" />
            ) : (
              <span className="text-2xl font-black text-slate-400">ID</span>
            )}
          </div>
        </div>
      </div>

      <Section title="Job Details">
        <div className="grid grid-cols-3 gap-4">
          <Field label="Employee Code" value={employee.employeeCode} />
          <Field label="Full Name" value={employee.name} />
          <Field label="Father Name" value={employee.fatherName} />
          <Field label="Department" value={employee.department} />
          <Field label="Designation" value={employee.designation} />
          <Field label="Category" value={employee.employeeCategory} />
          <Field label="Employee Type" value={employee.employeeType} />
          <Field label="Joining Date" value={formatDate(employee.joiningDate)} />
          <Field label="Employee Status" value={employee.isActive ? 'Active' : 'Inactive'} />
        </div>
      </Section>

      <Section title="Identity & Contact">
        <div className="grid grid-cols-3 gap-4">
            <Field label="Aadhar Number" value={employee.aadharNumber} />
            <Field label="PAN Number" value={employee.panNumber} />
            <Field label="Date of Birth" value={employee.dateOfBirth ? String(employee.dateOfBirth).slice(0, 10) : empty} />
            <Field label="Official Email" value={employee.email} />
          <Field label="Mobile Number" value={employee.phone} />
          <Field label="Alternative Number" value={employee.alternativeNumber} />
          <Field label="PF Number" value={employee.uanNumber} />
          <Field label="ESI Number" value={employee.esiNumber} />
          <Field label="Member ID" value={employee.memberId} />
          <Field label="Resignation Date" value={formatDate(employee.resignationDate)} />
        </div>
      </Section>

      <Section title="Salary & Bank Details">
        <div className="grid grid-cols-3 gap-4">
          <Field label="Salary" value={formatMoney(employee.salary)} />
          <Field label="Payment Mode" value={employee.paymode} />
          <Field label="Bank Name" value={employee.bankName} />
          <Field label="Account Number" value={employee.accountNo} />
          <Field label="IFSC Code" value={employee.ifscCode} />
          <Field label="Aadhar File" value={employee.aadharFile ? 'Available' : empty} />
          <Field label="PAN File" value={employee.panFile ? 'Available' : empty} />
        </div>
      </Section>

      <Section title="Saved Documents">
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-y-2 border-black bg-slate-100 text-left uppercase">
              <th className="px-3 py-2 font-black">#</th>
              <th className="px-3 py-2 font-black">Document Name</th>
              <th className="px-3 py-2 font-black">Category</th>
              <th className="px-3 py-2 font-black">File Name</th>
              <th className="px-3 py-2 font-black">Uploaded On</th>
            </tr>
          </thead>
          <tbody>
            {documents.length === 0 ? (
              <tr>
                <td colSpan={5} className="border-b border-black/10 px-3 py-5 text-center font-bold text-slate-500">
                  No uploaded documents found.
                </td>
              </tr>
            ) : documents.map((doc, index) => (
              <tr key={doc.id || index} className="border-b border-black/10">
                <td className="px-3 py-2 font-bold">{index + 1}</td>
                <td className="px-3 py-2 font-bold">{doc.customCategory || doc.documentCategory || empty}</td>
                <td className="px-3 py-2">{String(doc.documentCategory || empty).replace('_', ' ')}</td>
                <td className="px-3 py-2">{doc.fileName || empty}</td>
                <td className="px-3 py-2">{formatDate(doc.uploadedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <div className="mt-16 grid grid-cols-2 gap-20 px-8">
        <div className="text-center">
          <div className="border-t border-black pt-2 text-[9px] font-black uppercase tracking-widest">Employee Signature</div>
        </div>
        <div className="text-center">
          <div className="border-t border-black pt-2 text-[9px] font-black uppercase tracking-widest">Authorized Signatory</div>
        </div>
      </div>

      <div className="mt-8 border-t border-black/10 pt-3 text-center text-[8px] font-bold uppercase tracking-widest text-slate-400">
        System generated employee dossier from GK Vertex.
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          @page { margin: 12mm; size: A4; }
        }
      `}} />
    </div>
  );
}
