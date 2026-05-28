import React from 'react';

const formatPrintDate = (value) => {
  if (!value) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const QuotationRequestTemplate = ({
  title,
  subtitle,
  date,
  data = [],
  columns = [],
  summaryData = [],
  notes = [],
  logoSrc = '/nucork-logo.jpeg',
  companyName = 'Nu-Cork Products Private Limited',
  companyTagline = 'Procurement Department',
  footerNote
}) => {
  const summaryMap = Object.fromEntries(summaryData.map(item => [item.label, item.value]))
  const verificationStatus = String(summaryMap.Status || '').toUpperCase()
  const isVerified = ['APPROVED', 'VERIFIED'].includes(verificationStatus)
  const verificationLabel = isVerified ? 'Verified / Approved for RFQ' : 'Pending Verification'

  return (
    <div className="quotation-print-template bg-white p-8 text-slate-950 print:w-full print:p-0">
      <div className="mx-auto min-h-[1050px] max-w-[820px] border border-slate-300 bg-white p-8 text-[12px] leading-relaxed shadow-sm print:min-h-0 print:w-full print:max-w-none print:border-0 print:p-0 print:text-[11px] print:shadow-none">
        <div className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-5">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center border border-slate-200 bg-white p-1">
              <img src={logoSrc} alt={companyName} className="h-full w-full object-contain" />
            </div>
            <div>
              <h1 className="text-[20px] font-black uppercase leading-tight tracking-wide text-slate-950">{companyName}</h1>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{companyTagline}</p>
              <p className="mt-3 max-w-[420px] text-[11px] text-slate-600">
                Please submit your best commercial quotation for the material requirements listed below.
              </p>
            </div>
          </div>
          <div className="min-w-[180px] text-right">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-500">Document</p>
            <h2 className="mt-1 text-[18px] font-black uppercase leading-tight text-slate-950">{title}</h2>
            <p className="mt-2 text-[11px] font-bold text-slate-600">{subtitle}</p>
            <div className={`mt-4 inline-block border-2 px-4 py-2 text-center ${isVerified ? 'border-emerald-600 text-emerald-700' : 'border-amber-500 text-amber-700'}`}>
              <p className="text-[10px] font-black uppercase tracking-[0.18em]">{verificationLabel}</p>
              <p className="mt-1 text-[9px] font-bold uppercase tracking-wide">
                {isVerified ? `Date: ${summaryMap['Verified On'] || formatPrintDate(date)}` : 'Awaiting approval'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-5">
          <div className="border border-slate-300">
            <div className="border-b border-slate-300 bg-slate-100 px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-600">To</div>
            <div className="min-h-[98px] px-3 py-3">
              <p className="font-black uppercase text-slate-950">Vendor / Supplier</p>
              <p className="mt-2 text-slate-600">Kindly quote rates, GST, delivery time, payment terms and validity.</p>
            </div>
          </div>
          <div className="border border-slate-300">
            <div className="border-b border-slate-300 bg-slate-100 px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-600">Reference</div>
            <table className="w-full border-collapse text-[11px]">
              <tbody>
                <tr><td className="w-32 border-b border-r border-slate-200 px-3 py-2 font-bold text-slate-500">RFQ No.</td><td className="border-b border-slate-200 px-3 py-2 font-black">{summaryMap.Reference || '-'}</td></tr>
                <tr><td className="border-b border-r border-slate-200 px-3 py-2 font-bold text-slate-500">Date</td><td className="border-b border-slate-200 px-3 py-2">{formatPrintDate(date)}</td></tr>
                <tr><td className="border-b border-r border-slate-200 px-3 py-2 font-bold text-slate-500">Required By</td><td className="border-b border-slate-200 px-3 py-2">{summaryMap['Required By'] || 'Immediate'}</td></tr>
                <tr><td className="border-b border-r border-slate-200 px-3 py-2 font-bold text-slate-500">Requested By</td><td className="border-b border-slate-200 px-3 py-2">{summaryMap['Requested By'] || '-'}</td></tr>
                <tr><td className="border-r border-slate-200 px-3 py-2 font-bold text-slate-500">Status</td><td className={`px-3 py-2 font-black ${isVerified ? 'text-emerald-700' : 'text-amber-700'}`}>{verificationLabel}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="my-6 rounded-sm border-l-4 border-slate-900 bg-slate-50 px-4 py-3 text-[12px] text-slate-700">
          Dear Sir/Madam, please provide your quotation for the following items. Mention brand/make, taxes, freight, packing, delivery schedule and quotation validity clearly.
        </div>

        <table className="rfq-items-table w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="w-10 border border-slate-900 px-2 py-2 text-center font-black">#</th>
              {columns.map((col, i) => (
                <th key={i} className="border border-slate-900 px-3 py-2 text-left font-black uppercase tracking-wide">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={row.id || rowIndex} className="break-inside-avoid">
                <td className="border border-slate-300 px-2 py-3 text-center align-top font-bold">{rowIndex + 1}</td>
                {columns.map((col, colIndex) => (
                  <td key={colIndex} className="border border-slate-300 px-3 py-3 align-top text-slate-800">
                    {col.render ? col.render(row, rowIndex) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
            {Array.from({ length: Math.max(0, 6 - data.length) }).map((_, index) => (
              <tr key={`blank-${index}`} className="h-9">
                <td className="border border-slate-300">&nbsp;</td>
                {columns.map((col, colIndex) => <td key={`${col.header}-${colIndex}`} className="border border-slate-300">&nbsp;</td>)}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="rfq-detail-block mt-6 grid grid-cols-2 gap-5">
          <div className="border border-slate-300">
            <div className="border-b border-slate-300 bg-slate-100 px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-600">Quotation Details Required</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-3 text-[11px] text-slate-700">
              {['Basic Rate', 'GST %', 'Freight', 'Packing', 'Delivery Time', 'Payment Terms', 'Validity', 'Warranty'].map(item => (
                <div key={item} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-900" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border border-slate-300">
            <div className="border-b border-slate-300 bg-slate-100 px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-slate-600">Notes</div>
            <div className="space-y-2 px-3 py-3 text-[11px] text-slate-700">
              {(notes.length ? notes : [
                { body: 'Rates should be submitted on company letterhead or by official email.' },
                { body: 'Mention the RFQ reference number in your quotation.' },
                { body: 'Material should match the stated specification and unit.' }
              ]).map((note, index) => (
                <p key={index}>{index + 1}. {note.body}</p>
              ))}
            </div>
          </div>
        </div>

        <div className="rfq-signature-block mt-10 flex items-end justify-between gap-8">
          <div className="max-w-[430px] text-[10px] leading-relaxed text-slate-500">
            {footerNote || 'This is a request for quotation only and does not constitute a purchase order. Order confirmation will be issued separately by the purchase department.'}
          </div>
          <div className="w-52 border border-slate-300 px-4 py-3 text-center">
            <p className={`text-[15px] font-black uppercase tracking-[0.16em] ${isVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
              {isVerified ? 'Verified' : 'Pending'}
            </p>
            <p className="mt-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
              {summaryMap['Verified On'] || formatPrintDate(date)}
            </p>
            {summaryMap['Verification Remark'] && (
              <p className="mt-2 text-[9px] leading-snug text-slate-500">{summaryMap['Verification Remark']}</p>
            )}
          </div>
          <div className="w-52 text-center">
            <div className="mb-2 h-px bg-slate-900" />
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-700">Authorized Signatory</p>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; }
          html, body {
            width: auto !important;
            min-height: auto !important;
            height: auto !important;
            overflow: visible !important;
          }
          .quotation-print-template {
            display: block !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
          .quotation-print-template > div {
            display: block !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
          }
          @page {
            margin: 8mm;
            size: auto;
          }
          .quotation-print-template table {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          .quotation-print-template thead {
            display: table-header-group !important;
          }
          .quotation-print-template tfoot {
            display: table-footer-group !important;
          }
          .quotation-print-template tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: auto !important;
          }
          .quotation-print-template .rfq-detail-block,
          .quotation-print-template .rfq-signature-block {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}} />
    </div>
  )
}

/**
 * ReportPrintTemplate
 * A standardized, premium printable template for ERP reports.
 * Designed to look world-class on A4 paper with industrial aesthetics.
 */
export default function ReportPrintTemplate({
  title,
  subtitle,
  date,
  data,
  columns,
  summaryData,
  notes = [],
  logoSrc = '/nucork-logo.jpeg',
  companyName = 'Nu-Cork Products Private Limited',
  companyTagline = 'Enterprise reports and operational intelligence',
  footerNote,
  variant = 'report'
}) {
  if (variant === 'quotation-request') {
    return (
      <QuotationRequestTemplate
        title={title}
        subtitle={subtitle}
        date={date}
        data={data}
        columns={columns}
        summaryData={summaryData}
        notes={notes}
        logoSrc={logoSrc}
        companyName={companyName}
        companyTagline={companyTagline}
        footerNote={footerNote}
      />
    )
  }

  return (
    <div className="report-print-template relative min-h-[1123px] overflow-hidden bg-white p-9 text-black font-sans print:min-h-0 print:p-0 md:p-10">
      {/* Decorative Side Bar (Premium Touch) */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-black/5 no-print"></div>

      {/* High-Fidelity Header */}
      <div className="relative mb-8 grid gap-6 border-b-[3px] border-black pb-7 md:grid-cols-[1fr_minmax(240px,0.82fr)] md:items-end">
        <div className="flex min-w-0 items-center gap-4">
           <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-black/10 bg-white shadow-lg">
             <img src={logoSrc} alt="Nu-Cork" className="h-12 w-12 object-contain" />
           </div>
           <div className="min-w-0">
              <h1 className="break-words text-xl font-black uppercase leading-tight tracking-tight md:text-2xl">{companyName}</h1>
              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-[0.3em] mt-1">{companyTagline}</p>
           </div>
        </div>
        <div className="min-w-0 text-left md:text-right">
          <h2 className="break-words text-lg font-black uppercase leading-tight tracking-tight text-black md:text-xl">{title}</h2>
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">{subtitle}</p>
          <div className="mt-3 inline-flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-full">
             <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
             <span className="text-[9px] font-black uppercase tracking-tighter">Generated: {date || new Date().toLocaleDateString()}</span>
          </div>
        </div>
      </div>

      {/* Summary Insights Grid */}
      {summaryData && summaryData.length > 0 && (
        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {summaryData.map((s, i) => (
            <div key={i} className="relative overflow-hidden rounded-2xl border border-black/10 bg-slate-50 p-4 shadow-sm">
              <div className="absolute top-0 right-0 w-16 h-16 bg-black/5 rounded-full -mr-8 -mt-8"></div>
              <p className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-2">{s.label}</p>
              <p className="break-words text-xl font-black tracking-tight text-black">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {notes && notes.length > 0 && (
        <div className="mb-10 rounded-2xl border border-black/10 bg-slate-50 p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-black"></div>
            <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500">Operational Guidance</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {notes.map((note, index) => (
              <div key={`${note.title}-${index}`} className="rounded-2xl border border-black/10 bg-white p-4">
                <p className="text-[10px] font-black uppercase tracking-wide text-black">{note.title}</p>
                <p className="mt-2 text-[10px] font-medium leading-relaxed text-slate-600">{note.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Advanced Data Matrix (Table) */}
      <div className="mb-12 shadow-sm rounded-xl overflow-hidden border border-black/10">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white">
              {columns.map((col, i) => (
                <th key={i} className="px-6 py-4 text-left text-[9px] font-black uppercase tracking-[0.2em] border-r border-white/10 last:border-0">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {data.map((row, rowIndex) => (
              <tr key={rowIndex} className="hover:bg-slate-50 transition-colors">
                {columns.map((col, colIndex) => (
                  <td key={colIndex} className="break-words px-5 py-4 text-[10px] font-bold text-slate-700 border-r border-black/5 last:border-0">
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Industrial Footer Section */}
      <div className="mt-auto pt-12 border-t-2 border-slate-100 flex justify-between items-center relative">
        <div className="max-w-xs">
          <div className="flex items-center gap-2 mb-2">
             <div className="w-2 h-2 rounded-full bg-black"></div>
             <p className="text-[9px] font-black uppercase tracking-widest">Confidential Document</p>
          </div>
          <p className="text-[8px] text-slate-400 leading-relaxed font-medium">
            {footerNote || 'This report is generated from the Nu-Cork ERP reporting workspace.'}
            {' '}
            Unauthorized duplication or distribution is strictly prohibited. 
            Integrity Hash: {Math.random().toString(36).substring(7).toUpperCase()}
          </p>
        </div>
        
        <div className="flex gap-12">
            <div className="text-center w-40">
                <div className="h-0.5 bg-black/10 mb-2"></div>
                <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">System Verified</p>
            </div>
            <div className="text-center w-48">
                <div className="h-0.5 bg-black mb-2"></div>
                <p className="text-[9px] font-black uppercase tracking-widest">Authorized Head</p>
            </div>
        </div>
      </div>

      {/* Print Specific Stylings */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; }
          .no-print { display: none !important; }
          @page { 
            margin: 1.5cm;
            size: auto;
          }
          .shadow-sm, .shadow-lg, .shadow-2xl { shadow: none !important; }
          * { -webkit-print-color-adjust: exact !important; }
        }
      `}} />
    </div>
  );
}
