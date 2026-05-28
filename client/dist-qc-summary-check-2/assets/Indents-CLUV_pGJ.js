import{u as Se,h as Ee,r as i,j as e}from"./react-PNxiyLyi.js";import{z as c,r as Pe,R as De,E as Re,g as Ie,Y as Ae,k as $}from"./index-BSSHybbO.js";import{u as Ce,P as qe,T as Le,b as Te,c as Oe,R as Me,d as B,S as $e,E as Be,B as se,f as re,g as _e}from"./index-CZenCfBn.js";import{socket as A}from"./socket-Cc0fEBZF.js";import{R as ze}from"./ReportPrintTemplate-qh9VTIlV.js";import{u as Fe,R as Ve}from"./RecordPagination-Cc-Y_vKH.js";import{A as le}from"./index-FQXXdLwP.js";import{m as ie}from"./proxy-ZzVJYcRs.js";import{P as Qe}from"./pen-line-DgjLjgmM.js";import{P as ne}from"./printer-Bsvi3ITF.js";import{S as Ue}from"./SearchableSelect-DJosfgIv.js";import"./charts-DvS1cwt8.js";import"./realtime-BcxXcwBL.js";const _={PURCHASE_PROCESS:"Purchase Process",INTERNAL_REQUESTED:"Internal Store Issue",BOTH_LEVEL:"Stock + Purchase"},He=[{value:"PENDING",label:"Pending",active:"bg-amber-500 text-white shadow-md shadow-amber-500/15",idle:"bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"},{value:"APPROVED",label:"Approved",active:"bg-emerald-600 text-white shadow-md shadow-emerald-500/15",idle:"bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"},{value:"REJECTED",label:"Rejected",active:"bg-red-600 text-white shadow-md shadow-red-500/15",idle:"bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300"},{value:"ALL",label:"All Records",active:"bg-blue-600 text-white shadow-md shadow-blue-500/15",idle:"bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"}],C=r=>Number(r||0).toLocaleString("en-IN",{maximumFractionDigits:3}),q=r=>{var u,x,m,p,h;return((x=(u=r==null?void 0:r.item)==null?void 0:u.unit)==null?void 0:x.unitCode)||((m=r==null?void 0:r.item)==null?void 0:m.unitCode)||((h=(p=r==null?void 0:r.item)==null?void 0:p.unit)==null?void 0:h.unitName)||"UNITS"},L=r=>{const u=(r==null?void 0:r.requestMode)||"BOTH_LEVEL";return((r==null?void 0:r.items)||[]).reduce((x,m)=>{const p=Number(m.requestQty||0)-Number(m.shortQty||0)-Number(m.closedQty||0);return u==="INTERNAL_REQUESTED"?x:u==="BOTH_LEVEL"?x+Math.max(0,p-Number(m.stockInHand||0)):x+Math.max(0,p)},0)};function nt(){var W,Y,X,Z;const{user:r}=Se(t=>t.auth),{canWrite:u,canExecute:x,canDeleteMulti:m}=Ce("purchase_indent"),p=Ee(),[h,oe]=i.useState([]),[de,z]=i.useState(!0),[ce,F]=i.useState(!1),[g,pe]=i.useState(null),[E,V]=i.useState(""),[P,Q]=i.useState(""),[b,T]=i.useState(""),[f,me]=i.useState(""),[D,U]=i.useState(null),[v,R]=i.useState([]),H=i.useRef(null),[ue,O]=i.useState(!1),[xe,M]=i.useState(!1),[l,he]=i.useState(null),[N,G]=i.useState({status:"APPROVED",approvalRemark:""}),y=()=>{z(!0),$.get("/indents",{params:{type:E||void 0,search:f||void 0}}).then(t=>oe(t.data.data)).finally(()=>z(!1))};i.useEffect(()=>(y(),A.on("indent:created",()=>{c("New Indent Created",{icon:"📝"}),y()}),A.on("indent:approved",()=>{c("Indent Status Updated",{icon:"✅"}),y()}),()=>{A.off("indent:created"),A.off("indent:approved")}),[E,b]);const be=async()=>{var t,a;try{await $.put(`/indents/${l.id}/approve`,N),c.success(`Indent ${N.status}. Approved indent se Purchase Order create karein.`),O(!1),y()}catch(s){c.error(((a=(t=s.response)==null?void 0:t.data)==null?void 0:a.message)||"Error")}},ge=t=>{var s,n,o;const a=[{header:"Material / Item Description",render:d=>{var k,S;return e.jsxs("div",{children:[e.jsx("p",{className:"font-black uppercase text-slate-950",children:((k=d.item)==null?void 0:k.itemName)||"-"}),e.jsxs("p",{className:"mt-1 text-[10px] font-semibold uppercase text-slate-500",children:["Code: ",((S=d.item)==null?void 0:S.itemCode)||"-"]})]})}},{header:"Quantity",render:d=>e.jsx("span",{className:"font-black",children:C(d.requestQty)})},{header:"Unit",render:d=>q(d)},{header:"Required By",render:()=>t.dueDate?new Date(t.dueDate).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"Immediate"},{header:"Remarks / Specification",render:d=>d.remark||"As per approved sample/specification"}];pe({variant:"quotation-request",title:"Request for Quotation",subtitle:`RFQ Ref: ${t.indentNo}`,date:t.createdAt||new Date,data:t.items||[],columns:a,summaryData:[{label:"Reference",value:t.indentNo},{label:"Required By",value:t.dueDate?new Date(t.dueDate).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"Immediate"},{label:"Requested By",value:`${((s=t.requestedBy)==null?void 0:s.name)||"-"}${(n=t.requestedBy)!=null&&n.department?`, ${t.requestedBy.department}`:""}`},{label:"Items",value:`${((o=t.items)==null?void 0:o.length)||0}`},{label:"Status",value:t.status||"PENDING"},{label:"Verified On",value:t.approvalDate?new Date(t.approvalDate).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):""},{label:"Verification Remark",value:t.approvalRemark||""}],notes:[{body:"Please quote item-wise rate, GST, freight, packing charges and delivery schedule."},{body:"Mention quotation validity and payment terms clearly."},{body:"Attach product datasheet or brand/make details wherever applicable."}],companyTagline:"Procurement Department",footerNote:"This RFQ is generated from Material Acquisition and is intended only for obtaining supplier quotation. Purchase order will be issued separately after approval."}),F(!0)},fe=()=>{const t=H.current;if(!t){window.print();return}const a=Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(n=>n.outerHTML).join(`
`),s=window.open("","_blank","width=980,height=1200");if(!s){window.print();return}s.document.write(`<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          <title>${(g==null?void 0:g.title)||"Print Document"}</title>
          ${a}
          <style>
            @page {
              margin: 8mm;
              size: auto;
            }
            html,
            body {
              width: auto !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: visible !important;
              background: #fff !important;
            }
            body *,
            .rfq-print-window,
            .rfq-print-window * {
              visibility: visible !important;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .rfq-print-window,
            .quotation-print-template,
            .quotation-print-template > div {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              min-height: 0 !important;
              margin: 0 !important;
              overflow: visible !important;
              border: 0 !important;
              box-shadow: none !important;
            }
            .rfq-print-window {
              box-sizing: border-box !important;
              padding: 0 !important;
            }
            .quotation-print-template {
              padding: 0 !important;
            }
            .quotation-print-template table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .quotation-print-template th,
            .quotation-print-template td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .rfq-items-table {
              page-break-inside: auto !important;
              break-inside: auto !important;
            }
            .rfq-items-table thead {
              display: table-header-group !important;
            }
            .rfq-items-table tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .rfq-detail-block,
            .rfq-signature-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .no-print {
              display: none !important;
            }
            @media screen {
              body {
                padding: 16px !important;
              }
              .rfq-print-window {
                max-width: 100% !important;
              }
            }
          </style>
        </head>
        <body>
          <main class="rfq-print-window">${t.innerHTML}</main>
          <script>
            window.addEventListener('load', () => {
              setTimeout(() => {
                window.focus();
                window.print();
              }, 300);
            });
          <\/script>
        </body>
      </html>`),s.document.close()},ve=()=>{if(!I.length)return c.error("No indents to export");_e(I,`Material_Indents_${new Date().toISOString().slice(0,10)}`,[{label:"Indent No",key:"indentNo"},{label:"Type",key:"type"},{label:"Fulfillment Mode",render:t=>_[t.requestMode]||""},{label:"Status",key:"status"},{label:"Requested By",render:t=>{var a;return((a=t.requestedBy)==null?void 0:a.name)||""}},{label:"Department",render:t=>{var a;return((a=t.requestedBy)==null?void 0:a.department)||""}},{label:"Due Date",render:t=>t.dueDate?new Date(t.dueDate).toLocaleDateString():""},{label:"Items",render:t=>{var a;return((a=t.items)==null?void 0:a.length)||0}}]),c.success("Indent registry exported")},Ne=async()=>{var s,n;const t=h.filter(o=>v.includes(o.id));if(t.filter(o=>o.status!=="PENDING").length){c.error("Approved/Rejected indent delete nahi hoga. Pehle approval reopen karein.");return}if(t.length&&window.confirm(`${t.length} selected pending indent delete karne hain?`))try{await Promise.all(t.map(o=>$.delete(`/indents/${o.id}`))),c.success("Selected pending indents deleted"),R([]),y()}catch(o){c.error(((n=(s=o.response)==null?void 0:s.data)==null?void 0:n.message)||"Selected indents delete nahi hue")}};x||(r==null?void 0:r.role)==="ADMIN"||(r==null||r.role);const ye=h.reduce((t,a)=>(t.ALL+=1,t[a.status]=(t[a.status]||0)+1,t),{ALL:0,PENDING:0,APPROVED:0,REJECTED:0}),we=b||"ALL",I=h.filter(t=>{var a,s,n;return(!f||((a=t.indentNo)==null?void 0:a.toLowerCase().includes(f.toLowerCase()))||((n=(s=t.requestedBy)==null?void 0:s.name)==null?void 0:n.toLowerCase().includes(f.toLowerCase())))&&(!b||t.status===b)&&(!P||t.requestMode===P)&&(D===null||D.includes(t.id))}),w=Fe(I,{resetKey:JSON.stringify({search:f,typeFilter:E,requestModeFilter:P,statusFilter:b,recordFilterIds:D})}),J=w.pageRecords,j=J.filter(t=>t.status==="PENDING"),K=j.length>0&&j.every(t=>v.includes(t.id)),je=t=>{if(t.status!=="PENDING"){c.error("Approved/Rejected indent select-delete nahi hoga. Pehle approval reopen karein.");return}R(a=>a.includes(t.id)?a.filter(s=>s!==t.id):[...a,t.id])},ke=()=>{if(K){R(t=>t.filter(a=>!j.some(s=>s.id===a)));return}R(t=>[...new Set([...t,...j.map(a=>a.id)])])};return e.jsxs("div",{className:"record-page-shell",children:[e.jsx(qe,{title:"Material Acquisition",subtitle:"Internal requisitions and material forecasting for enterprise consumption.",icon:e.jsx(Pe,{size:28,className:"text-blue-600"}),actions:e.jsxs(e.Fragment,{children:[v.length>0&&e.jsxs("button",{className:"btn-danger",onClick:Ne,disabled:!m,children:[e.jsx(Le,{size:15})," Delete Selected (",v.length,")"]}),e.jsx(Te,{onClick:ve}),u&&e.jsxs("button",{className:"btn-primary",onClick:()=>p("/purchase/indent/create"),children:[e.jsx(Oe,{size:16})," Raise Indent"]})]})}),e.jsx("div",{className:"card grid gap-2 p-2 md:grid-cols-4",children:He.map(t=>{const a=we===t.value;return e.jsx("button",{type:"button",onClick:()=>T(t.value==="ALL"?"":t.value),className:`rounded-lg px-3 py-2 text-left transition-all ${a?t.active:t.idle}`,children:e.jsxs("div",{className:"flex items-center justify-between gap-3",children:[e.jsx("span",{className:"text-[10px] font-black uppercase tracking-widest",children:t.label}),e.jsx("span",{className:"text-lg font-black",children:ye[t.value]||0})]})},t.value)})}),e.jsxs("div",{className:"card grid gap-2 border-slate-200 bg-white/70 px-4 py-2.5 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_44px] xl:items-end",children:[e.jsx("div",{className:"w-full",children:e.jsx(Me,{label:"Material Acquisition Search",records:h,getLabel:t=>{var a,s;return`${t.indentNo||""} - ${((a=t.requestedBy)==null?void 0:a.name)||""} - ${((s=t.requestedBy)==null?void 0:s.department)||""}`},value:D,onChange:U,placeholder:"All Indents",compact:!0})}),e.jsxs("div",{className:"w-full",children:[e.jsx("label",{className:"label mb-1 text-[10px]",children:"Indent Type"}),e.jsx(B,{placeholder:"Select Indent Type",options:[{label:"Open Indent",value:"OPEN_INDENT"},{label:"Against Order",value:"AGAINST_ORDER"},{label:"Production",value:"PRODUCTION"}],value:E,onChange:t=>V(t),multiple:!1,compact:!0})]}),e.jsxs("div",{className:"w-full",children:[e.jsx("label",{className:"label mb-1 text-[10px]",children:"Fulfillment Mode"}),e.jsx(B,{placeholder:"Select Fulfillment",options:[{label:"Purchase Process",value:"PURCHASE_PROCESS"},{label:"Internal Requested",value:"INTERNAL_REQUESTED"},{label:"Both Level",value:"BOTH_LEVEL"}],value:P,onChange:t=>Q(t),multiple:!1,compact:!0})]}),e.jsxs("div",{className:"w-full",children:[e.jsx("label",{className:"label mb-1 text-[10px]",children:"Authority State"}),e.jsx(B,{placeholder:"Select State",options:[{label:"Pending Auth",value:"PENDING"},{label:"Approved",value:"APPROVED"},{label:"Rejected",value:"REJECTED"}],value:b,onChange:t=>T(t),multiple:!1,compact:!0})]}),e.jsx("button",{onClick:()=>{me(""),V(""),Q(""),T(""),U(null)},className:"btn-secondary h-9 w-11 px-0 py-0 md:col-span-2 xl:col-span-1",children:e.jsx(De,{size:14})})]}),de?e.jsx($e,{}):e.jsxs("div",{className:"record-table-card card overflow-hidden",children:[e.jsx("div",{className:"overflow-x-auto custom-scrollbar",children:e.jsxs("table",{className:"w-full min-w-[1120px] border-collapse",children:[e.jsx("thead",{className:"bg-slate-50/80 text-slate-500 dark:bg-white/[0.03] dark:text-slate-400",children:e.jsxs("tr",{children:[e.jsx("th",{className:"w-16 px-6 py-4 text-left",children:e.jsx("input",{type:"checkbox",checked:K,onChange:ke,disabled:!j.length,className:"h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40"})}),["Reference","Modality","Originator Portfolio","Volume","Target Date","Authority State","Actions"].map((t,a)=>e.jsx("th",{className:`px-6 py-4 text-left text-[11px] font-bold tracking-wide ${a===6?"text-right":""}`,children:t},t))]})}),e.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-white/5",children:e.jsx(le,{children:I.length===0?e.jsx("tr",{children:e.jsx("td",{colSpan:8,children:e.jsx(Be,{})})}):J.map((t,a)=>{var s,n,o,d,k,S,ee;return e.jsxs(ie.tr,{"data-record-id":t.id,initial:{opacity:0,y:10},animate:{opacity:1,y:0},transition:{delay:a*.02},className:"group transition-all hover:bg-slate-50/80 dark:hover:bg-white/[0.04]",children:[e.jsx("td",{className:"px-6 py-5",children:e.jsx("input",{type:"checkbox",checked:v.includes(t.id),onChange:()=>je(t),disabled:t.status!=="PENDING",title:t.status==="PENDING"?"Select pending indent":"Approved/Rejected indent locked hai",className:"h-4 w-4 rounded border-slate-300 accent-blue-600 disabled:opacity-40"})}),e.jsx("td",{className:"px-6 py-5 font-mono text-xs font-bold tracking-wide text-blue-600",children:t.indentNo}),e.jsx("td",{className:"px-6 py-5",children:e.jsx("span",{className:"px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10",children:(s=t.indentType)==null?void 0:s.replace(/_/g," ")})}),e.jsx("td",{className:"px-6 py-5",children:e.jsxs("div",{className:"flex flex-col",children:[e.jsx("span",{className:"text-xs font-bold text-slate-900 dark:text-white uppercase",children:(n=t.requestedBy)==null?void 0:n.name}),e.jsx("span",{className:"text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase mt-1",children:(o=t.requestedBy)==null?void 0:o.department})]})}),e.jsxs("td",{className:"px-6 py-5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300",children:[(d=t.items)==null?void 0:d.length," SKUs"]}),e.jsx("td",{className:"px-6 py-5 text-xs font-bold uppercase text-slate-600 dark:text-slate-400",children:t.dueDate?new Date(t.dueDate).toLocaleDateString("en-IN",{day:"2-digit",month:"short"}):"IMMEDIATE"}),e.jsx("td",{className:"px-6 py-5",children:e.jsx(se,{status:t.status})}),e.jsx("td",{className:"px-6 py-5 text-right",children:e.jsxs("div",{className:"flex min-w-[156px] justify-end gap-2",children:[e.jsx("button",{onClick:()=>{he(t),M(!0)},className:"p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-blue-600 hover:text-white transition-all",title:"View details",children:e.jsx(Re,{size:16})}),u&&t.status==="PENDING"&&e.jsx("button",{onClick:()=>p(`/purchase/indent/create?editId=${t.id}`),className:"p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-cyan-600 hover:text-white transition-all",title:"Edit indent","aria-label":`Edit ${t.indentNo}`,children:e.jsx(Qe,{size:16})}),e.jsx("button",{onClick:()=>ge(t),className:"p-2.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 hover:bg-indigo-600 hover:text-white transition-all",title:"Print",children:e.jsx(ne,{size:16})}),t.status==="APPROVED"&&e.jsx("button",{onClick:()=>{var te,ae;if((ae=(te=t.purchaseOrders)==null?void 0:te[0])==null?void 0:ae.poNo){p(`/purchase/orders?search=${encodeURIComponent(t.indentNo)}`);return}if(L(t)>0){p(`/purchase/orders/create?indentId=${t.id}`);return}c.error("Is approved indent me purchase shortage nahi hai, isliye PO create nahi hoga.")},className:`p-2.5 rounded-lg transition-all ${(k=t.purchaseOrders)!=null&&k.length||L(t)>0?"bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white dark:bg-amber-500/10":"bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-500"}`,title:(S=t.purchaseOrders)!=null&&S.length?"Open linked Purchase Order":L(t)>0?"Create Purchase Order":"No purchase shortage","aria-label":(ee=t.purchaseOrders)!=null&&ee.length?`Open linked purchase order for ${t.indentNo}`:`Purchase order action for ${t.indentNo}`,children:e.jsx(Ie,{size:16})})]})})]},t.id)})})})]})}),e.jsx(Ve,{page:w.page,totalRecords:w.totalRecords,pageSize:w.pageSize,onPageChange:w.setPage,label:"indents"})]}),e.jsx(re,{open:ue,onClose:()=>O(!1),title:"HOD Acquisition Authority",size:"sm",children:l&&e.jsxs("div",{className:"space-y-6",children:[e.jsxs("div",{className:"bg-blue-600/5 rounded-2xl p-5 border border-blue-500/10",children:[e.jsxs("div",{className:"flex justify-between items-center mb-4",children:[e.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase tracking-wide",children:"Indent Reference"}),e.jsx("span",{className:"font-mono font-bold text-blue-700 dark:text-blue-400 tracking-wide text-sm",children:l.indentNo})]}),e.jsxs("div",{className:"flex justify-between items-center mb-3",children:[e.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase tracking-wide",children:"Line Item Volume"}),e.jsxs("span",{className:"font-bold text-slate-900 dark:text-white text-sm",children:[(W=l.items)==null?void 0:W.length," SKUs"]})]}),e.jsxs("div",{className:"flex justify-between items-center mb-3",children:[e.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase tracking-wide",children:"Purchase Shortage"}),e.jsxs("span",{className:"font-bold text-amber-600 dark:text-amber-400 text-sm",children:[L(l).toLocaleString("en-IN")," Units"]})]}),e.jsxs("div",{className:"flex justify-between items-center",children:[e.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase tracking-wide",children:"Fulfillment"}),e.jsx("span",{className:"font-bold text-slate-900 dark:text-white uppercase text-sm",children:_[l.requestMode]||"Stock + Purchase"})]})]}),e.jsxs("div",{children:[e.jsx("label",{className:"label text-sm font-bold",children:"Authorization Decision *"}),e.jsx(Ue,{options:[{label:"APPROVE REQUEST",value:"APPROVED"},{label:"REJECT REQUEST",value:"REJECTED"}],value:N.status,onChange:t=>G(a=>({...a,status:t}))})]}),e.jsxs("div",{children:[e.jsx("label",{className:"label text-sm font-bold",children:"Authority Remarks"}),e.jsx("textarea",{className:"input-field text-sm",rows:3,value:N.approvalRemark,onChange:t=>G(a=>({...a,approvalRemark:t.target.value})),placeholder:"Decision rationale for audit trail..."})]}),e.jsxs("div",{className:"flex justify-end gap-3 pt-6 border-t dark:border-white/5",children:[e.jsx("button",{className:"btn-secondary px-8",onClick:()=>O(!1),children:"Discard"}),e.jsx("button",{className:N.status==="APPROVED"?"btn-primary px-12":"btn-danger px-12",onClick:be,children:"Confirm Decision"})]})]})}),e.jsx(re,{open:xe,onClose:()=>M(!1),title:`Indent Analysis - ${l==null?void 0:l.indentNo}`,size:"xl",children:l&&e.jsxs("div",{className:"flex flex-col h-[70vh]",children:[e.jsx("div",{className:"shrink-0 grid grid-cols-2 md:grid-cols-5 gap-8 pb-8 border-b dark:border-white/5",children:[{l:"Modality",v:(Y=l.indentType)==null?void 0:Y.replace(/_/g," ")},{l:"Fulfillment",v:_[l.requestMode]||"Stock + Purchase"},{l:"Authority State",v:e.jsx(se,{status:l.status})},{l:"Originator",v:(X=l.requestedBy)==null?void 0:X.name},{l:"Target Completion",v:l.dueDate?new Date(l.dueDate).toLocaleDateString():"IMMEDIATE"}].map((t,a)=>e.jsxs("div",{className:"flex flex-col",children:[e.jsx("span",{className:"text-xs font-bold text-slate-500 uppercase tracking-wide mb-2",children:t.l}),e.jsx("span",{className:"text-sm font-bold text-slate-900 dark:text-white uppercase",children:t.v})]},a))}),e.jsxs("div",{className:"flex-1 overflow-y-auto custom-scrollbar py-8",children:[e.jsxs("h4",{className:"text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide mb-6 flex items-center gap-2",children:[e.jsx(Ae,{size:16})," Material Specification Breakdown"]}),e.jsx("div",{className:"card overflow-hidden border-slate-200 dark:border-white/5 shadow-xl",children:e.jsxs("table",{className:"w-full",children:[e.jsx("thead",{className:"table-head",children:e.jsxs("tr",{children:[e.jsx("th",{className:"px-6 py-4 text-xs font-bold text-white",children:"Item Identity"}),e.jsx("th",{className:"px-6 py-4 text-center text-xs font-bold text-white",children:"Inventory"}),e.jsx("th",{className:"px-6 py-4 text-center text-xs font-bold text-white",children:"Demand"}),e.jsx("th",{className:"px-6 py-4 text-right text-xs font-bold text-white",children:"Acquisition Cost"})]})}),e.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-white/5",children:(Z=l.items)==null?void 0:Z.map(t=>{var a,s;return e.jsxs("tr",{"data-record-id":t.id,className:"hover:bg-slate-50 dark:hover:bg-white/5 transition-colors",children:[e.jsx("td",{className:"px-6 py-5",children:e.jsxs("div",{className:"flex flex-col",children:[e.jsx("span",{className:"text-sm font-bold text-slate-800 dark:text-slate-200 uppercase",children:(a=t.item)==null?void 0:a.itemName}),e.jsxs("span",{className:"text-xs font-semibold text-slate-500 uppercase mt-1",children:["CODE: ",(s=t.item)==null?void 0:s.itemCode]})]})}),e.jsxs("td",{className:"px-6 py-5 text-center text-sm font-bold text-slate-600 dark:text-slate-400 uppercase",children:[C(t.stockInHand)," ",q(t)]}),e.jsxs("td",{className:"px-6 py-5 text-center text-sm font-bold text-blue-700 dark:text-blue-400 uppercase bg-blue-500/5",children:[C(t.requestQty)," ",q(t)]}),e.jsx("td",{className:"px-6 py-5 text-right",children:e.jsxs("div",{className:"flex flex-col",children:[e.jsx("span",{className:"text-sm font-bold text-slate-900 dark:text-white",children:t.lastPrice?`Rs. ${t.lastPrice}`:"-"}),e.jsxs("span",{className:"text-xs font-semibold text-slate-500 uppercase mt-1",children:["Vendor: ",t.lastVendor||"N/A"]}),e.jsxs("span",{className:"text-xs font-semibold text-slate-500 uppercase mt-1",children:["Last Qty: ",C(t.lastQty)," ",q(t)]})]})})]},t.id)})})]})})]}),e.jsx("div",{className:"shrink-0 flex justify-end gap-3 pt-6 border-t dark:border-white/5",children:e.jsx("button",{className:"btn-secondary px-8",onClick:()=>M(!1),children:"Close Analysis"})})]})}),e.jsx(le,{children:ce&&g&&e.jsxs(ie.div,{initial:{opacity:0},animate:{opacity:1},exit:{opacity:0},className:"indent-print-preview fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6",children:[e.jsxs("div",{className:"report-print-sheet mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl print:rounded-none print:shadow-none",children:[e.jsxs("div",{className:"no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white",children:e.jsx(ne,{size:18})}),e.jsxs("div",{children:[e.jsx("h2",{className:"text-[11px] font-black uppercase tracking-widest text-slate-900",children:"Transaction Certification"}),e.jsx("p",{className:"mt-0.5 text-[10px] font-semibold text-slate-500",children:"Print preview and document output"})]})]}),e.jsxs("div",{className:"flex gap-2",children:[e.jsx("button",{onClick:()=>F(!1),className:"rounded-xl bg-slate-100 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-200",children:"Exit"}),e.jsx("button",{onClick:fe,className:"rounded-xl bg-blue-600 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700",children:"Print Document"})]})]}),e.jsx("div",{ref:H,children:e.jsx(ze,{...g})})]}),e.jsx("style",{dangerouslySetInnerHTML:{__html:`
              @media print {
                html,
                body {
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                }
                #root,
                #root > *,
                .record-page-shell,
                .record-page-shell > *,
                main,
                main > * {
                  position: static !important;
                  height: auto !important;
                  min-height: auto !important;
                  max-height: none !important;
                  overflow: visible !important;
                }
                body * {
                  visibility: hidden !important;
                }
                .indent-print-preview {
                  position: absolute !important;
                  inset: 0 auto auto 0 !important;
                  z-index: auto !important;
                  display: block !important;
                  width: 100% !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  background: white !important;
                  padding: 0 !important;
                }
                .report-print-sheet,
                .report-print-sheet * {
                  visibility: visible !important;
                }
                .report-print-sheet {
                  position: static !important;
                  inset: auto !important;
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  height: auto !important;
                  min-height: auto !important;
                  overflow: visible !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                }
                .report-print-sheet .no-print {
                  display: none !important;
                  visibility: hidden !important;
                }
              }
            `}})]})})]})}export{nt as default};
