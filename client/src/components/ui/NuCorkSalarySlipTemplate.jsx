import React from 'react'

const toNumber = (value) => Number(value || 0)

const money = (value) => toNumber(value).toFixed(2)

const formatDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')
}

const cleanText = (value) => value === null || value === undefined || value === '' ? '' : String(value)

const RowText = ({ label, value, className = '' }) => (
  <div className={`flex min-w-0 items-center gap-1 ${className}`}>
    {label && <span className="shrink-0">{label}</span>}
    {label && <span className="shrink-0">:</span>}
    <span className="min-w-0 truncate font-medium">{cleanText(value)}</span>
  </div>
)

export default function NuCorkSalarySlipTemplate({
  form,
  monthsList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  logoSrc = '/nucork-logo.jpeg'
}) {
  if (!form) return null

  const employee = form.employee || {}
  const get = (key) => form[key] ?? employee[key] ?? ''
  const monthLabel = `${monthsList[toNumber(form.month) - 1] || ''}-${form.year || ''}`

  const earnings = [
    ['BASIC', 'basic', 'basicArrear'],
    ['HRA', 'hra', 'hraArrear'],
    ['CONVEYANCE', 'conveyance', 'conveyanceArrear'],
    ['OT', 'ot', 'otArrear'],
    ['Other', 'other', 'otherArrear'],
    ['SPL', 'spl', 'splArrear'],
    ['Incentive', 'incentive', 'incentiveArrear'],
    ['Pro. Inc', 'proInc', 'proIncArrear'],
    ['Tea', 'tea', 'teaArrear'],
    ['Tea C', 'teaC', 'teaCArrear'],
    ['Adv. Ag. Incen.', 'advAgIncen', 'advAgIncenArrear']
  ]

  const deductions = [
    ['TDS', 'tds'],
    ['PF', 'pf'],
    ['ESI', 'esi'],
    ['Loan', 'loan'],
    ['Advanced', 'advanced'],
    ['Advance', 'advance'],
    ['PF Additional', 'pfAdditional'],
    ['TDS', 'tdsExtra']
  ]

  const attendance = [
    ['Present', form.present],
    ['WeekOff', form.weekOff],
    ['Holiday', form.holiday],
    ['OThrs', form.oThrs],
    ['Tot Abs.', form.totAbs],
    ['Leave', form.leave]
  ]

  const totalEarnings = toNumber(form.totalEarnings) || earnings.reduce((sum, [, key, arrearKey]) => sum + toNumber(form[key]) + toNumber(form[arrearKey]), 0)
  const totalDeductions = toNumber(form.totalDeductions) || deductions.reduce((sum, [, key]) => sum + toNumber(form[key]), 0)
  const totalStructure = earnings.reduce((sum, [, key]) => sum + toNumber(form[`${key}Structure`] ?? form[key]), 0)
  const totalEarnedBeforeArrear = earnings.reduce((sum, [, key]) => sum + toNumber(form[key]), 0)
  const totalArrear = earnings.reduce((sum, [, , arrearKey]) => sum + toNumber(form[arrearKey]), 0)

  return (
    <div className="nucork-slip mx-auto bg-white text-black font-sans">
      <div className="nucork-slip-page">
        <div className="flex items-start justify-center gap-3">
          <img src={logoSrc} alt="Nu-Cork" className="h-[54px] w-[54px] object-contain" />
          <div className="text-center">
            <h1 className="text-[22px] leading-none font-normal">Nu-Cork Products Private Limited</h1>
            <p className="text-[12px] leading-tight">Plot No. E-370,Phase - 1, RIICO Industrial Area</p>
            <p className="text-[12px] leading-tight">Bhiwadi - 301019,</p>
          </div>
        </div>

        <div className="mt-1 border-t border-dashed border-black" />
        <p className="py-1 text-center text-[13px]">Salary Slip for The Month of {monthLabel}</p>
        <div className="border-t border-dashed border-black" />

        <div className="grid grid-cols-[1fr_1.45fr_1.35fr_1fr] gap-x-5 px-1 py-1 text-[13px] leading-[1.15]">
          <RowText label="Paycode" value={get('employeeCode')} />
          <RowText label="EmpName" value={get('employeeName') || get('name')} />
          <RowText label="Father/Husband Name" value={get('fatherName')} />
          <RowText label="DOJ" value={formatDate(get('joiningDate'))} />
          <RowText label="Department" value={get('department')} />
          <RowText label="" value="" />
          <RowText label="Paymode" value={get('paymode') || 'Bank Transfer'} />
          <RowText label="IFSC Code" value={get('ifscCode')} />
          <RowText label="Designation" value={get('designation')} />
          <RowText label="ESI No." value={get('esiNumber')} />
          <RowText label="Bank A/C" value={get('accountNo')} />
          <RowText label="PAN No" value={get('panNumber')} />
          <RowText label="Aadhar No" value={get('aadharNumber')} />
          <RowText label="UAN No" value={get('uanNumber')} />
          <RowText label="Bank" value={get('bankName')} />
          <span />
        </div>

        <div className="grid grid-cols-[55%_27%_18%] border-t border-black text-[13px]">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="slip-th w-[27%] text-left">Head</th>
                <th className="slip-th text-left">Salary Structure</th>
                <th className="slip-th text-left">Earned</th>
                <th className="slip-th text-left">Arrear</th>
                <th className="slip-th text-left">Total</th>
              </tr>
            </thead>
            <tbody>
              {earnings.map(([label, key, arrearKey]) => {
                const structure = toNumber(form[`${key}Structure`] ?? form[key])
                const earned = toNumber(form[key])
                const arrear = toNumber(form[arrearKey])
                return (
                  <tr key={key}>
                    <td className="slip-td-label">{label}</td>
                    <td className="slip-td-num">{money(structure)}</td>
                    <td className="slip-td-num">{money(earned)}</td>
                    <td className="slip-td-num">{money(arrear)}</td>
                    <td className="slip-td-num">{money(earned + arrear)}</td>
                  </tr>
                )
              })}
              <tr className="border-t border-black">
                <td className="slip-total-label">Total</td>
                <td className="slip-total-num">{money(totalStructure)}</td>
                <td className="slip-total-num">{money(totalEarnedBeforeArrear)}</td>
                <td className="slip-total-num">{money(totalArrear)}</td>
                <td className="slip-total-num">{money(totalEarnings)}</td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse border-l border-black">
            <thead>
              <tr>
                <th className="slip-th text-left">Deduction</th>
                <th className="slip-th text-left">D.Amount</th>
                <th className="slip-th text-left">Total</th>
              </tr>
            </thead>
            <tbody>
              {deductions.map(([label, key], index) => {
                const amount = toNumber(form[key])
                return (
                  <tr key={`${label}-${index}`}>
                    <td className="slip-td-label">{label}</td>
                    <td className="slip-td-num">{money(amount)}</td>
                    <td className="slip-td-num">{money(amount)}</td>
                  </tr>
                )
              })}
              {Array.from({ length: Math.max(0, earnings.length - deductions.length) }).map((_, index) => (
                <tr key={`ded-empty-${index}`}>
                  <td className="slip-td-label">&nbsp;</td>
                  <td className="slip-td-num">&nbsp;</td>
                  <td className="slip-td-num">&nbsp;</td>
                </tr>
              ))}
              <tr className="border-t border-black">
                <td className="slip-total-label leading-none">Total<br />Deduction</td>
                <td className="slip-total-num">{money(totalDeductions)}</td>
                <td className="slip-total-num">{money(totalDeductions)}</td>
              </tr>
            </tbody>
          </table>

          <div className="border-l border-black">
            <div className="slip-th h-[29px]">Attendance Details</div>
            <div className="flex min-h-[335px] flex-col justify-start px-2 pt-4 text-[13px]">
              {attendance.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[1fr_60px] py-[6px]">
                  <span className="text-right pr-3">{label}</span>
                  <span className="text-right">{money(value)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-black px-2 py-3">
              <div className="grid grid-cols-[1fr_60px] font-semibold">
                <span className="text-right pr-3">Pay Days</span>
                <span className="text-right">{money(form.payDays)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 text-[13px]">
          <div>Net Payable : {money(totalEarnings - totalDeductions)}</div>
          <div className="text-right">Employee Signature ____________________</div>
        </div>
      </div>

      <style>{`
        .nucork-slip {
          width: 1120px;
          max-width: 100%;
          padding: 0;
        }
        .nucork-slip-page {
          min-height: 720px;
          padding: 18px 28px 18px;
          border: 1px solid #111;
          font-family: Arial, Helvetica, sans-serif;
        }
        .slip-th {
          height: 29px;
          padding: 4px 6px;
          border-right: 1px solid #111;
          border-bottom: 1px solid #111;
          font-weight: 400;
          white-space: nowrap;
        }
        .slip-th:last-child {
          border-right: 0;
        }
        .slip-td-label {
          height: 29px;
          padding: 5px 7px;
          border-right: 1px solid #111;
          vertical-align: middle;
          white-space: nowrap;
        }
        .slip-td-num {
          height: 29px;
          padding: 5px 5px;
          border-right: 1px solid #111;
          text-align: right;
          vertical-align: middle;
          white-space: nowrap;
        }
        .slip-td-num:last-child {
          border-right: 0;
        }
        .slip-total-label {
          height: 45px;
          padding: 7px;
          border-right: 1px solid #111;
          font-weight: 700;
          vertical-align: middle;
        }
        .slip-total-num {
          height: 45px;
          padding: 7px 5px;
          border-right: 1px solid #111;
          text-align: right;
          font-weight: 700;
          vertical-align: middle;
        }
        .slip-total-num:last-child {
          border-right: 0;
        }
        @media print {
          @page {
            size: A4 landscape;
            margin: 7mm;
          }
          .nucork-slip {
            width: 100%;
            max-width: none;
          }
          .nucork-slip-page {
            min-height: auto;
            border: 1px solid #111;
            padding: 10px 14px;
          }
        }
      `}</style>
    </div>
  )
}
