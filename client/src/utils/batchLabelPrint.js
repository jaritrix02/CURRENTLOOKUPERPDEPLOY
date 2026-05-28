const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]))

const formatType = (value) => String(value || 'ITEM').replace(/_/g, ' ')

export const printBatchLabel = (item = {}) => {
  if (!item.batchNumberEnabled) return false

  const itemCode = item.itemCode || 'NO-CODE'
  const itemName = item.itemName || 'Item'
  const batchNo = item.defaultBatchNo || `${itemCode}-BATCH`
  const unitCode = item.unit?.unitCode || item.unit?.code || ''
  const gstCode = item.gst?.hsnCode || item.gst?.rateName || 'NO GST'
  const printDate = new Date().toLocaleDateString('en-IN')
  const win = window.open('', '_blank')
  if (!win) return false

  win.document.write(`
    <html>
      <head>
        <title>Batch Label - ${escapeHtml(itemCode)}</title>
        <style>
          body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;font-family:Arial,sans-serif;color:#111827}
          .label{width:380px;border:2px solid #111827;border-radius:18px;padding:20px;box-sizing:border-box}
          .top{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #d1d5db;padding-bottom:10px}
          .eyebrow{font-size:8px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:#64748b}
          h1{margin:5px 0 0;font-size:18px;line-height:1.15;text-transform:uppercase}
          .tag{border:1px solid #111827;border-radius:999px;padding:6px 9px;font-size:9px;font-weight:900;text-transform:uppercase;white-space:nowrap}
          .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
          .box{border:1px solid #e5e7eb;border-radius:12px;padding:8px}
          .box .k{font-size:8px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#64748b}
          .box .v{margin-top:4px;font-size:11px;font-weight:900;text-transform:uppercase}
          .batch{margin-top:14px;border:2px dashed #111827;border-radius:14px;padding:12px;text-align:center}
          .batch .v{font-family:Consolas,monospace;font-size:18px;letter-spacing:.14em;font-weight:900}
          .foot{margin-top:12px;display:flex;justify-content:space-between;font-size:8px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#64748b}
          @media print{body{min-height:auto}.label{page-break-inside:avoid}}
        </style>
      </head>
      <body>
        <section class="label">
          <div class="top">
            <div>
              <div class="eyebrow">Batch Label</div>
              <h1>${escapeHtml(itemName)}</h1>
            </div>
            <div class="tag">${escapeHtml(formatType(item.itemType))}</div>
          </div>
          <div class="grid">
            <div class="box"><div class="k">Item Code</div><div class="v">${escapeHtml(itemCode)}</div></div>
            <div class="box"><div class="k">Unit</div><div class="v">${escapeHtml(unitCode || '-')}</div></div>
            <div class="box"><div class="k">Min Stock</div><div class="v">${escapeHtml(item.minStockLevel ?? 0)}</div></div>
            <div class="box"><div class="k">Max Stock</div><div class="v">${escapeHtml(item.maxStockLevel ?? 0)}</div></div>
            <div class="box"><div class="k">GST / HSN</div><div class="v">${escapeHtml(gstCode)}</div></div>
            <div class="box"><div class="k">Print Date</div><div class="v">${escapeHtml(printDate)}</div></div>
          </div>
          <div class="batch">
            <div class="eyebrow">Batch No.</div>
            <div class="v">${escapeHtml(batchNo)}</div>
          </div>
          <div class="foot"><span>Nexus ERP</span><span>${escapeHtml(itemCode)}</span></div>
        </section>
        <script>setTimeout(() => { window.print(); window.close(); }, 450);</script>
      </body>
    </html>
  `)
  win.document.close()
  return true
}
