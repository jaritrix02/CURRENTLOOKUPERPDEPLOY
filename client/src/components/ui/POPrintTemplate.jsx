import React from 'react'

const number = (value) => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const formatMoney = (value) => number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

const formatDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('en-IN')
}

const splitAddress = (vendor = {}) => {
  const location = [vendor.city, vendor.state, vendor.country].filter(Boolean).join(', ')
  const pin = vendor.pinCode || vendor.pincode || vendor.postalCode
  return [vendor.address || vendor.addressLine1, vendor.addressLine2, location, pin ? `PIN: ${pin}` : null].filter(Boolean)
}

const lineTax = (item = {}) => {
  const gst = item.item?.gst || item.gst || {}
  const cgst = number(gst.cgstRate ?? gst.cgst ?? item.cgst)
  const sgst = number(gst.sgstRate ?? gst.sgst ?? item.sgst)
  const igst = number(gst.igstRate ?? gst.igst ?? item.igst)
  return { cgst, sgst, igst }
}

const splitLines = value => String(value || '')
  .split(/\r?\n/)
  .map(line => line.trim())
  .filter(Boolean)

export default function POPrintTemplate({ po, data }) {
  const record = po || data || {}
  const vendor = record.vendor || {}
  const items = Array.isArray(record.items) ? record.items : []
  const taxableTotal = items.reduce((sum, item) => sum + number(item.qty) * number(item.rate), 0)
  const taxTotal = items.reduce((sum, item) => {
    const taxable = number(item.qty) * number(item.rate)
    const { cgst, sgst, igst } = lineTax(item)
    return sum + taxable * (cgst + sgst + igst) / 100
  }, 0)
  const grandTotal = taxableTotal + taxTotal
  const charges = record.chargesBreakup || {}
  const chargesTotal = number(charges.freightCharge) + number(charges.packingCharge) + number(charges.insuranceCharge) + number(charges.otherCharge) + number(charges.roundOff) - number(charges.discount)
  const visibleChargesTotal = number(charges.freightCharge) + number(charges.packingCharge) + number(charges.insuranceCharge) + number(charges.otherCharge)
  const payableTotal = grandTotal + chargesTotal
  const quantityTotal = items.reduce((sum, item) => sum + number(item.qty), 0)
  const vendorAddress = splitAddress(vendor)
  const termLines = splitLines(record.termsConditions)

  return (
    <div className="bg-white p-6 text-black print:p-0">
      <div className="mx-auto max-w-[820px] border border-black bg-white text-[11px] leading-tight shadow-sm print:max-w-none print:border-black print:shadow-none">
        <div className="border-b border-black p-3 text-center">
          <h1 className="text-lg font-black uppercase tracking-wide">NU-CORK PRODUCTS PVT. LTD.</h1>
          <p>123, Business Park, Main Road, Your City, Your State - 400001</p>
          <p>Mobile: 9876543210 | E-Mail: yourcompany@email.com</p>
          <p className="font-bold">GSTIN: 22XXXXX0000X1Z1</p>
        </div>

        <div className="grid grid-cols-[1fr_130px] border-b border-black">
          <div className="bg-[#c9d8e6] py-2 text-center text-sm font-black uppercase tracking-wider">Purchase Order</div>
          <div className="border-l border-black text-[9px]">
            <div className="border-b border-black px-2 py-1">Original for Supplier</div>
            <div className="border-b border-black px-2 py-1">Duplicate for Accounts</div>
            <div className="px-2 py-1">Triplicate for Store</div>
          </div>
        </div>

        <div className="grid grid-cols-2 border-b border-black">
          <table className="border-r border-black">
            <tbody>
              <tr><td className="w-32 border-b border-black px-2 py-1 font-bold">Reverse Charge</td><td className="border-b border-black px-2 py-1 font-bold">No</td></tr>
              <tr><td className="border-b border-black px-2 py-1 font-bold">PO No.</td><td className="border-b border-black px-2 py-1 font-black">{record.poNo || '-'}</td></tr>
              <tr><td className="border-b border-black px-2 py-1 font-bold">PO Date</td><td className="border-b border-black px-2 py-1">{formatDate(record.createdAt)}</td></tr>
              <tr><td className="px-2 py-1 font-bold">Indent Ref.</td><td className="px-2 py-1">{record.indent?.indentNo || 'Direct Purchase'}</td></tr>
            </tbody>
          </table>
          <table>
            <tbody>
              <tr><td className="w-32 border-b border-black px-2 py-1 font-bold">Vehicle No.</td><td className="border-b border-black px-2 py-1">-</td></tr>
              <tr><td className="border-b border-black px-2 py-1 font-bold">Delivery Date</td><td className="border-b border-black px-2 py-1">{formatDate(record.expectedDeliveryDate || record.deliveryDate || record.createdAt)}</td></tr>
              <tr><td className="border-b border-black px-2 py-1 font-bold">Dispatch Mode</td><td className="border-b border-black px-2 py-1">{record.modeOfDispatch || '-'}</td></tr>
              <tr><td className="px-2 py-1 font-bold">Payment Mode</td><td className="px-2 py-1">{record.paymentMode || '-'}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 border-b border-black">
          <div className="border-r border-black">
            <div className="bg-gray-200 px-2 py-1 font-black">Details of Supplier / Vendor:</div>
            <div className="min-h-[92px] px-2 py-2">
              <p><b>Name</b> {vendor.companyName || vendor.name || '-'}</p>
              <p><b>Address</b> {vendorAddress[0] || '-'}</p>
              {vendorAddress.slice(1).map((line, index) => <p key={index}>{line}</p>)}
              <p><b>E-Mail</b> {vendor.email || '-'}</p>
              <p><b>GSTIN</b> {vendor.gstNumber || '-'}</p>
            </div>
          </div>
          <div>
            <div className="bg-gray-200 px-2 py-1 font-black">Details of Receiver / Ship To:</div>
            <div className="min-h-[92px] px-2 py-2">
              <p><b>Name</b> NU-CORK PRODUCTS PVT. LTD.</p>
              <p><b>Address</b> Buyer Address, City - 400001</p>
              <p><b>E-Mail</b> your@email.com</p>
              <p><b>GSTIN</b> 22XXXXX0000X1Z1</p>
              <p><b>State</b> Your State &nbsp; <b>State Code:</b> 22</p>
            </div>
          </div>
        </div>

        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="bg-[#c9d8e6]">
              <th className="border-b border-r border-black px-1 py-2">Sr. No.</th>
              <th className="border-b border-r border-black px-1 py-2">Name of Product</th>
              <th className="border-b border-r border-black px-1 py-2">HSN/SAC</th>
              <th className="border-b border-r border-black px-1 py-2">Qty</th>
              <th className="border-b border-r border-black px-1 py-2">Unit</th>
              <th className="border-b border-r border-black px-1 py-2">Rate</th>
              <th className="border-b border-r border-black px-1 py-2">Taxable Value</th>
              <th className="border-b border-r border-black px-1 py-2" colSpan={2}>CGST</th>
              <th className="border-b border-r border-black px-1 py-2" colSpan={2}>SGST</th>
              <th className="border-b border-black px-1 py-2">Total</th>
            </tr>
            <tr className="bg-[#e7eef5]">
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1"></th>
              <th className="border-b border-r border-black px-1 py-1">Rate</th>
              <th className="border-b border-r border-black px-1 py-1">Amount</th>
              <th className="border-b border-r border-black px-1 py-1">Rate</th>
              <th className="border-b border-r border-black px-1 py-1">Amount</th>
              <th className="border-b border-black px-1 py-1"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const qty = number(item.qty)
              const rate = number(item.rate)
              const taxable = qty * rate
              const { cgst, sgst } = lineTax(item)
              const cgstAmount = taxable * cgst / 100
              const sgstAmount = taxable * sgst / 100
              const total = taxable + cgstAmount + sgstAmount
              const productName = item.item?.itemName || item.itemName || '-'
              const hsn = item.item?.gst?.hsnCode || item.item?.hsnCode || '-'
              const unit = item.item?.unit?.unitCode || item.unitCode || '-'
              return (
                <tr key={item.id || index}>
                  <td className="border-b border-r border-black px-1 py-2 text-center">{index + 1}</td>
                  <td className="border-b border-r border-black px-1 py-2">{productName}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-center">{hsn}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(qty)}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-center">{unit}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(rate)}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(taxable)}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(cgst)}%</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(cgstAmount)}</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(sgst)}%</td>
                  <td className="border-b border-r border-black px-1 py-2 text-right">{formatMoney(sgstAmount)}</td>
                  <td className="border-b border-black px-1 py-2 text-right font-bold">{formatMoney(total)}</td>
                </tr>
              )
            })}
            {Array.from({ length: Math.max(0, 6 - items.length) }).map((_, index) => (
              <tr key={`blank-${index}`} className="h-8">
                {Array.from({ length: 12 }).map((__, cellIndex) => (
                  <td key={cellIndex} className={`${cellIndex < 11 ? 'border-r' : ''} border-b border-black`}>&nbsp;</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
              <tr>
              <td className="border-r border-black px-1 py-2" colSpan={3}><b>Total Quantity</b></td>
              <td className="border-r border-black px-1 py-2 text-right font-black">{formatMoney(quantityTotal)}</td>
              <td className="border-r border-black px-1 py-2" colSpan={2}></td>
              <td className="border-r border-black px-1 py-2 text-right font-black">Rs. {formatMoney(taxableTotal)}</td>
              <td className="border-r border-black px-1 py-2" colSpan={4}></td>
              <td className="px-1 py-2 text-right font-black">Rs. {formatMoney(payableTotal)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="grid grid-cols-[1fr_260px] border-t border-black">
          <div className="border-r border-black">
            <div className="border-b border-black px-2 py-2">
              <b>Total Purchase Order Amount in Words:</b>
              <span className="ml-2">Indian Rupees {formatMoney(payableTotal)} Only</span>
            </div>
            <div className="grid grid-cols-2 border-b border-black text-[10px]">
              <div className="border-r border-black px-2 py-2">
                <b>Order Scheduling</b>
                <p>Delivery Time: {record.deliveryTime || '-'}</p>
                <p>Delivery Terms: {record.deliveryTerms || '-'}</p>
                <p>Schedule: {record.orderSchedule || '-'}</p>
              </div>
              <div className="px-2 py-2">
                <b>Document References</b>
                <p>Order Ref: {record.orderReferenceNo || '-'}</p>
                <p>Quotation: {record.quotationNo || '-'}</p>
                <p>Attachments: {record.attachmentRefs || '-'}</p>
              </div>
            </div>
            <div className="min-h-[110px] px-2 py-2">
              <b>Terms And Conditions</b>
              <ol className="ml-4 list-decimal">
                {(termLines.length ? termLines : [
                  'All material must mention PO number on invoice and packing.',
                  'Material receipt is subject to gate entry and incoming inspection approval.',
                  'Rate and tax should match this authorized purchase order.',
                  'Damaged or excess material may be returned.'
                ]).map((line, index) => <li key={index}>{line.replace(/^\d+\.\s*/, '')}</li>)}
              </ol>
            </div>
          </div>
          <div>
            <table className="w-full">
              <tbody>
                <tr><td className="border-b border-black px-2 py-1">Total Taxable Value</td><td className="border-b border-black px-2 py-1 text-right">Rs. {formatMoney(taxableTotal)}</td></tr>
                <tr><td className="border-b border-black px-2 py-1">Total Tax</td><td className="border-b border-black px-2 py-1 text-right">Rs. {formatMoney(taxTotal)}</td></tr>
                <tr><td className="border-b border-black px-2 py-1">Discount</td><td className="border-b border-black px-2 py-1 text-right">Rs. {formatMoney(number(charges.discount) * -1)}</td></tr>
                <tr><td className="border-b border-black px-2 py-1">Freight / Packing / Other</td><td className="border-b border-black px-2 py-1 text-right">Rs. {formatMoney(visibleChargesTotal)}</td></tr>
                <tr><td className="border-b border-black px-2 py-1">Round Off Value</td><td className="border-b border-black px-2 py-1 text-right">Rs. {formatMoney(charges.roundOff)}</td></tr>
                <tr><td className="border-b border-black px-2 py-1 font-black">Amount With Tax</td><td className="border-b border-black px-2 py-1 text-right font-black">Rs. {formatMoney(payableTotal)}</td></tr>
              </tbody>
            </table>
            <div className="flex min-h-[190px] flex-col justify-between p-3 text-center">
              <p>Certified that the particulars given above are true and correct</p>
              <div>
                <p className="mb-14 font-bold">For, NU-CORK PRODUCTS PVT. LTD.</p>
                <div className="border-t border-black pt-1 text-[9px]">Authorised Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print, .no-print * { display: none !important; }
          @page { margin: 8mm; size: A4; }
        }
      `}} />
    </div>
  )
}
