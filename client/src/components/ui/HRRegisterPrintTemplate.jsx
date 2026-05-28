const COMPANY_NAME = 'Nu-Cork Products Private Limited'
const COMPANY_ADDRESS = 'Plot No. E-370, Phase - 1, RIICO Industrial Area, Bhiwadi - 301019'

const formatText = (value) => {
  const text = String(value ?? '').trim()
  return text ? text.replace(/_/g, ' ') : '-'
}

const getValue = (record, key) => {
  if (typeof key === 'function') return key(record)
  if (!key) return '-'
  return String(key).split('.').reduce((current, part) => current?.[part], record)
}

const getStatusClassName = (value) => {
  const status = String(value || '').trim().toUpperCase()
  if (['APPROVED', 'ACTIVE', 'PASS', 'VERIFIED'].includes(status)) return 'border border-emerald-700 bg-emerald-50 px-2 py-1 text-emerald-800'
  if (['REJECTED', 'DECLINED', 'FAIL', 'INACTIVE'].includes(status)) return 'border border-rose-700 bg-rose-50 px-2 py-1 text-rose-800'
  if (['PENDING', 'OPEN'].includes(status)) return 'border border-amber-700 bg-amber-50 px-2 py-1 text-amber-800'
  return ''
}

export default function HRRegisterPrintTemplate({
  title,
  subtitle,
  documentCode = 'HR-REGISTER',
  records = [],
  columns = [],
  summary = [],
  highlights = [],
  preparedBy = 'HR Department',
  logoSrc = '/nucork-logo.jpeg',
}) {
  const generatedAt = new Date().toLocaleString('en-IN')

  return (
    <div className="hr-register-print mx-auto min-h-[760px] max-w-[1180px] bg-white p-8 font-sans text-black shadow-2xl print:min-h-0 print:max-w-none print:p-0 print:shadow-none">
      <div className="border border-black">
        <header className="border-b border-black px-8 py-5">
          <div className="flex items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white">
                <img src={logoSrc} alt="Nu-Cork" className="h-12 w-12 object-contain" />
              </div>
              <div>
                <h1 className="text-2xl font-black uppercase tracking-wide">{COMPANY_NAME}</h1>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-gray-600">{COMPANY_ADDRESS}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[9px] font-black uppercase tracking-[0.35em] text-gray-500">{documentCode}</p>
              <p className="mt-1 text-[10px] font-black uppercase tracking-widest">Generated: {generatedAt}</p>
            </div>
          </div>
          <div className="mt-5 border-y border-dashed border-black py-2 text-center">
            <h2 className="text-base font-black uppercase tracking-[0.18em]">{title}</h2>
            {subtitle && <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-600">{subtitle}</p>}
          </div>
        </header>

        {summary.length > 0 && (
          <section
            className="grid border-b border-black text-center"
            style={{ gridTemplateColumns: `repeat(${summary.length}, minmax(0, 1fr))` }}
          >
            {summary.map((item, index) => (
              <div key={`${item.label}-${index}`} className="border-r border-black p-3 last:border-r-0">
                <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">{item.label}</p>
                <p className={`mt-1 inline-block text-base font-black uppercase leading-tight ${String(item.label).toLowerCase().includes('status') ? getStatusClassName(item.value) : ''}`}>
                  {formatText(item.value)}
                </p>
              </div>
            ))}
          </section>
        )}

        {highlights.length > 0 && (
          <section className="border-b border-black bg-gray-50 px-8 py-4">
            <div className="grid grid-cols-3 gap-3">
              {highlights.map((item, index) => (
                <div key={`${item.label}-${index}`} className="border-2 border-black bg-white px-4 py-3">
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">{item.label}</p>
                  <p className={`mt-1 inline-block text-base font-black uppercase leading-tight ${String(item.label).toLowerCase().includes('status') ? getStatusClassName(item.value) : ''}`}>
                    {formatText(item.value)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-gray-100">
              <th className="border-b border-r border-black px-2.5 py-2 text-[9px] font-black uppercase tracking-widest">S.No</th>
              {columns.map((column, index) => (
                <th key={`${column.label}-${index}`} className={`border-b border-r border-black px-2.5 py-2 text-[9px] font-black uppercase tracking-widest last:border-r-0 ${column.align === 'right' ? 'text-right' : column.align === 'center' ? 'text-center' : ''}`}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="px-4 py-12 text-center text-xs font-black uppercase tracking-widest text-gray-500">
                  No records available for print
                </td>
              </tr>
            ) : records.map((record, rowIndex) => (
              <tr key={record.id || rowIndex} className="break-inside-avoid">
                <td className="border-b border-r border-black px-2.5 py-2 text-[10px] font-bold">{rowIndex + 1}</td>
                {columns.map((column, colIndex) => {
                  const value = getValue(record, column.key)
                  const isStatusColumn = String(column.label || '').toLowerCase().includes('status')
                  return (
                    <td key={`${record.id || rowIndex}-${column.label}-${colIndex}`} className={`border-b border-r border-black px-2.5 py-2 text-[10px] font-bold leading-relaxed last:border-r-0 ${column.align === 'right' ? 'text-right' : column.align === 'center' ? 'text-center' : ''}`}>
                      <span className={`inline-block uppercase ${isStatusColumn ? getStatusClassName(value) : ''}`}>
                        {formatText(value)}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="grid grid-cols-3 gap-10 px-8 py-10">
          <div className="pt-8 text-center">
            <div className="border-t border-black pt-2 text-[10px] font-black uppercase tracking-widest">{preparedBy}</div>
          </div>
          <div className="pt-8 text-center">
            <div className="border-t border-black pt-2 text-[10px] font-black uppercase tracking-widest">HR Verification</div>
          </div>
          <div className="pt-8 text-center">
            <div className="border-t border-black pt-2 text-[10px] font-black uppercase tracking-widest">Authorized Signatory</div>
          </div>
        </footer>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          @page { size: auto; margin: 10mm; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body * { visibility: hidden !important; }
          .hr-register-print, .hr-register-print * { visibility: visible !important; }
          .hr-register-print {
            position: fixed !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            max-width: none !important;
            min-height: 0 !important;
            background: #fff !important;
            color: #000 !important;
          }
          .hr-register-print table {
            table-layout: auto !important;
            width: 100% !important;
          }
        }
      `}} />
    </div>
  )
}
