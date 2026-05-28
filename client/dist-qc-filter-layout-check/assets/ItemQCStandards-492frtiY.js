import{r as n,j as e}from"./react-PNxiyLyi.js";import{af as Te,R as Pe,E as _e,k as j,z as u}from"./index-B1Z0MA3Q.js";import{R as Le}from"./ReportPrintTemplate-qh9VTIlV.js";import{P as Fe,c as ce,S as $e,E as De,T as pe,f as xe,F as Ge}from"./index-BwQQ3ob8.js";import{u as Qe,R as Ye}from"./RecordPagination-DhdyPAfZ.js";import{S as y}from"./SearchableSelect-DJosfgIv.js";import{P as z}from"./printer-D1C1A83L.js";import{P as ze}from"./pen-line-DIlqjYpE.js";import{A as Xe}from"./index-FQXXdLwP.js";import{m as Be}from"./proxy-ZzVJYcRs.js";import"./charts-DvS1cwt8.js";const X={itemId:"",parameterId:"",type:"RANGE",minValue:"",maxValue:"",expectedValue:"",remark:""},F={parameterId:"",type:"RANGE",minValue:"",maxValue:"",expectedValue:"",remark:""},ue=[{label:"Raw Material",value:"RAW_MATERIAL"},{label:"Semi Finished",value:"SEMI_FINISHED"},{label:"Finished Goods",value:"FINISHED"},{label:"Consumable Items",value:"CONSUMABLE"},{label:"Fixed Assets",value:"FIXED_ASSET"},{label:"Tools & Fixtures",value:"TOOLS_FIXTURES"},{label:"Measurement Instrument",value:"MEASUREMENT_INSTRUMENT"},{label:"Service Item",value:"SERVICE_ITEM"},{label:"Packing Material",value:"PACKING_MATERIAL"},{label:"Repair & Maintenance",value:"REPAIR_MAINTENANCE"},{label:"CNC Tooling",value:"CNC_TOOLING"},{label:"VMC Tooling",value:"VMC_TOOLING"},{label:"Tooling",value:"TOOLING"},{label:"Wastage & Scrap",value:"WASTAGE_SCRAP"}],he=[{label:"RANGE (MIN - MAX)",value:"RANGE"},{label:"MINIMUM REQUIRED",value:"MIN_ONLY"},{label:"MAXIMUM ALLOWED",value:"MAX_ONLY"},{label:"FIXED VALUE",value:"FIXED"},{label:"YES / NO",value:"YES_NO"},{label:"OBSERVATION / TEXT VALUE",value:"OBSERVATION"}],Ue=(r={})=>r.type==="YES_NO"?"YES / NO":r.type==="OBSERVATION"||r.type==="TEXT"?"OBSERVATION":r.type==="MIN_ONLY"?`>= ${r.minValue??"-"}`:r.type==="MAX_ONLY"?`<= ${r.maxValue??"-"}`:r.type==="FIXED"?`${r.minValue??"-"}`:`${r.minValue??"-"} - ${r.maxValue??"-"}`,be=r=>{var c,I,R,p,T;return["YES_NO","OBSERVATION","TEXT"].includes(r.type)?r.expectedValue||"Observation required":r.type==="MIN_ONLY"?`>= ${r.minValue??((c=r.parameter)==null?void 0:c.minValue)??"-"}`:r.type==="MAX_ONLY"?`<= ${r.maxValue??((I=r.parameter)==null?void 0:I.maxValue)??"-"}`:r.type==="FIXED"?`${r.minValue??((R=r.parameter)==null?void 0:R.minValue)??"-"}`:`${r.minValue??((p=r.parameter)==null?void 0:p.minValue)??"-"} - ${r.maxValue??((T=r.parameter)==null?void 0:T.maxValue)??"-"}`},B=r=>{const c=r==null?void 0:r.data;return Array.isArray(c)?c:Array.isArray(c==null?void 0:c.data)?c.data:Array.isArray(c==null?void 0:c.items)?c.items:[]},ye=r=>String(r||"").trim().toUpperCase().replace(/&/g," AND ").replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"");function rt(){var ne,oe,de;const[r,c]=n.useState([]),[I,R]=n.useState([]),[p,T]=n.useState([]),[fe,U]=n.useState(!0),[ge,q]=n.useState(!1),[S,Ne]=n.useState(null),[ve,E]=n.useState(!1),[f,W]=n.useState(null),[g,$]=n.useState(null),[H,P]=n.useState(X),[N,k]=n.useState([F]),[we,D]=n.useState([]),[v,G]=n.useState(""),[_,K]=n.useState(""),[C,J]=n.useState(""),[M,Z]=n.useState(""),[A,ee]=n.useState(""),te=n.useRef(null),Q=async()=>{var t,a,s;U(!0);try{const[i,l,d]=await Promise.allSettled([j.get("/qc-parameters"),j.get("/items"),j.get("/item-qc-standards",{params:{activeOnly:!1}})]);i.status==="fulfilled"?c(B(i.value)):u.error(((t=i.reason)==null?void 0:t.message)||"QC parameters load nahi huye"),l.status==="fulfilled"?R(B(l.value)):u.error(((a=l.reason)==null?void 0:a.message)||"Items load nahi huye"),d.status==="fulfilled"?T(B(d.value)):u.error(((s=d.reason)==null?void 0:s.message)||"Item QC standards load nahi huye")}finally{U(!1)}};n.useEffect(()=>{Q()},[]);const ae=n.useMemo(()=>new Set(p.map(t=>{var a;return t.itemId||((a=t.item)==null?void 0:a.id)}).filter(Boolean)),[p]),se=n.useMemo(()=>{if(!v)return[];const t=I.filter(a=>ye(a.itemType||a.type||a.category)===ye(v));return f?t:t.filter(a=>!ae.has(a.id))},[v,f,ae,I]),L=H.itemId,Y=n.useMemo(()=>new Set(p.filter(t=>t.itemId===L).map(t=>t.parameterId)),[p,L]),je=t=>{const a=N[t],s=new Set(N.map((i,l)=>l===t?"":i.parameterId).filter(Boolean));return r.filter(i=>i.id===(a==null?void 0:a.parameterId)||!Y.has(i.id)&&!s.has(i.id)).map(i=>({value:i.id,label:i.name,subLabel:`${i.type||"RANGE"} | ${Ue(i)} ${i.unit||""}`}))},ie=n.useMemo(()=>{const t=new Map;return p.forEach(a=>{var i;const s=a.itemId||((i=a.item)==null?void 0:i.id)||a.id;t.has(s)||t.set(s,{id:s,item:a.item,standards:[]}),t.get(s).standards.push(a)}),Array.from(t.values())},[p]),re=n.useMemo(()=>{const t=_.trim().toLowerCase();return ie.filter(a=>{var m,x,h,me;const s=!C||((m=a.item)==null?void 0:m.itemType)===C,i=!M||a.standards.some(b=>b.type===M),l=!A||a.standards.some(b=>{var O;return((O=b.parameter)==null?void 0:O.method)===A}),d=[(x=a.item)==null?void 0:x.itemCode,(h=a.item)==null?void 0:h.itemName,(me=a.item)==null?void 0:me.itemType,...a.standards.flatMap(b=>{var O;return[(O=b.parameter)==null?void 0:O.name,b.type,b.expectedValue,b.remark]})].filter(Boolean).join(" ").toLowerCase(),o=!t||d.includes(t);return s&&i&&l&&o})},[C,ie,A,M,_]),V=Qe(re,{resetKey:JSON.stringify({standardSearch:_,categoryFilter:C,modalityFilter:M,methodFilter:A})}),ke=n.useMemo(()=>{const t=new Map;return p.forEach(a=>{var i;const s=(i=a.parameter)==null?void 0:i.method;s&&t.set(s,{value:s,label:s})}),Array.from(t.values()).sort((a,s)=>a.label.localeCompare(s.label))},[p]),Ie=t=>t.standards.map(a=>{var s;return{id:a.id,itemId:a.itemId||t.id,parameterId:a.parameterId||"",type:a.type||((s=a.parameter)==null?void 0:s.type)||"RANGE",minValue:a.minValue??"",maxValue:a.maxValue??"",expectedValue:a.expectedValue||"",remark:a.remark||""}}),Se=()=>{W(null),D([]),P(X),k([{...F}]),G(""),E(!0)},Ee=t=>{var a;W(t),D([]),P({...X,itemId:t.id}),k(Ie(t)),G(((a=t.item)==null?void 0:a.itemType)||""),E(!0)},w=(t,a)=>{k(s=>s.map((i,l)=>l===t?{...i,...a}:i))},Ce=()=>k(t=>[...t,{...F}]),Me=t=>{k(a=>{if(a.length===1)return a;const s=a[t];return s!=null&&s.id&&D(i=>[...i,s.id]),a.filter((i,l)=>l!==t)})},Ae=(t,a)=>{const s=r.find(l=>l.id===t.parameterId);if(!a)throw new Error("Pehle category choose karke item select karein.");if(!t.parameterId)throw new Error("QC parameter select karein.");const i={itemId:a,...t,type:t.type||(s==null?void 0:s.type)||"RANGE",minValue:t.minValue===""?(s==null?void 0:s.minValue)??null:t.minValue,maxValue:t.maxValue===""?(s==null?void 0:s.maxValue)??null:t.maxValue};if(["YES_NO","OBSERVATION","TEXT"].includes(i.type)&&(i.minValue=null,i.maxValue=null),i.type==="YES_NO"&&!["YES","NO"].includes(i.expectedValue))throw new Error("YES / NO ke liye YES ya NO select karein.");if(["OBSERVATION","TEXT"].includes(i.type)&&!i.expectedValue)throw new Error("Observation value fill karein.");return i},Ve=async()=>{var a,s;const t=u.loading("Saving Item QC Standards...");try{const i=N.filter(o=>o.parameterId);if(i.length===0)throw new Error("Kam se kam ek QC parameter select karein.");if(i.find((o,m)=>i.findIndex(x=>x.parameterId===o.parameterId)!==m))throw new Error("Same item ke liye same parameter duplicate nahi ho sakta.");const d=i.map(o=>Ae(o,L));await Promise.all([...we.map(o=>j.delete(`/item-qc-standards/${o}`)),...d.map(o=>o.id?j.put(`/item-qc-standards/${o.id}`,o):j.post("/item-qc-standards",o))]),u.success("Item QC Standards saved",{id:t}),E(!1),Q()}catch(i){u.error(((s=(a=i.response)==null?void 0:a.data)==null?void 0:s.message)||i.message||"Item QC Standard save nahi hua",{id:t})}},Oe=async t=>{var s,i,l;if(!confirm(`Delete all QC standards for ${((s=t.item)==null?void 0:s.itemName)||"this item"}?`))return;const a=u.loading("Deleting Item QC Standards...");try{await Promise.all(t.standards.map(d=>j.delete(`/item-qc-standards/${d.id}`))),u.success("Item QC Standards deleted",{id:a}),Q()}catch(d){u.error(((l=(i=d.response)==null?void 0:i.data)==null?void 0:l.message)||"Item QC Standards delete nahi huye",{id:a})}},le=t=>{var s,i,l,d,o;const a=[{header:"Parameter",render:m=>{var x,h;return e.jsxs("div",{children:[e.jsx("p",{className:"font-black uppercase text-slate-950",children:((x=m.parameter)==null?void 0:x.name)||"-"}),e.jsx("p",{className:"mt-1 text-[10px] font-semibold uppercase text-slate-500",children:(h=m.parameter)!=null&&h.unit?`UOM: ${m.parameter.unit}`:"UOM: -"})]})}},{header:"Modality",render:m=>e.jsx("span",{className:"font-black uppercase",children:m.type||"-"})},{header:"Standard / Observation",render:m=>e.jsx("span",{className:"font-black uppercase",children:be(m)})},{header:"Instrument / Method",render:m=>{var x,h;return e.jsxs("div",{children:[e.jsx("p",{className:"font-bold uppercase",children:((x=m.parameter)==null?void 0:x.instrument)||"Manual Verification"}),e.jsx("p",{className:"mt-1 text-[10px] font-semibold uppercase text-slate-500",children:((h=m.parameter)==null?void 0:h.method)||"Standard Procedure"})]})}},{header:"Remark",render:m=>m.remark||"-"}];Ne({title:"Item QC Standard",subtitle:`${((s=t.item)==null?void 0:s.itemCode)||"-"} | ${((i=t.item)==null?void 0:i.itemName)||"-"}`,date:new Date,data:t.standards||[],columns:a,summaryData:[{label:"Item Code",value:((l=t.item)==null?void 0:l.itemCode)||"-"},{label:"Item Name",value:((d=t.item)==null?void 0:d.itemName)||"-"},{label:"Category",value:((o=t.item)==null?void 0:o.itemType)||"-"},{label:"Parameters",value:`${t.standards.length}`}],notes:[{title:"Incoming Inspection",body:"Incoming Inspection me item select karte hi ye QC parameters auto-load honge."},{title:"Standard Values",body:"Numeric, YES/NO aur observation values item-wise maintained hain."}],companyTagline:"Quality Control Department",footerNote:"This Item QC Standard is generated from Quality Control Master and is used for incoming inspection parameter validation."}),q(!0)},Re=()=>{const t=te.current;if(!t){window.print();return}const a=Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(i=>i.outerHTML).join(`
`),s=window.open("","_blank","width=980,height=1200");if(!s){window.print();return}s.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          <title>${(S==null?void 0:S.title)||"Item QC Standard"}</title>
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
            .qc-standard-print-window,
            .qc-standard-print-window * {
              visibility: visible !important;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .qc-standard-print-window,
            .report-print-template,
            .report-print-template > div {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
              margin: 0 !important;
              padding: 0 !important;
              border: 0 !important;
              box-shadow: none !important;
            }
            .report-print-template table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .report-print-template th,
            .report-print-template td {
              overflow-wrap: anywhere !important;
              word-break: normal !important;
            }
            .report-print-template thead {
              display: table-header-group !important;
            }
            .report-print-template tr {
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
              .qc-standard-print-window {
                max-width: 100% !important;
              }
            }
          </style>
        </head>
        <body>
          <main class="qc-standard-print-window">${t.innerHTML}</main>
          <script>
            window.addEventListener('load', () => {
              setTimeout(() => {
                window.focus();
                window.print();
              }, 300);
            });
          <\/script>
        </body>
      </html>
    `),s.document.close()};return e.jsxs("div",{className:"animate-fade-in space-y-8 pb-12",children:[e.jsx(Fe,{title:"Item QC Standard",subtitle:"Category choose karein, item select karein, phir us item ke QC parameters aur expected observation value add karein.",icon:e.jsx(Te,{size:28,className:"text-blue-600"}),actions:e.jsxs("button",{className:"btn-primary",onClick:Se,children:[e.jsx(ce,{size:16})," Add Item Parameter"]})}),e.jsxs("div",{className:"card grid grid-cols-1 items-end gap-4 border-slate-200 bg-white/70 p-5 shadow-xl backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto]",children:[e.jsx("div",{className:"min-w-0",children:e.jsx(y,{label:"Category Filter",placeholder:"All Categories",options:ue,value:C,onChange:J})}),e.jsx("div",{className:"min-w-0",children:e.jsx(y,{label:"Modality Filter",placeholder:"All Modalities",options:he,value:M,onChange:Z})}),e.jsx("div",{className:"min-w-0",children:e.jsx(y,{label:"Method Filter",placeholder:"All Methods",options:ke,value:A,onChange:ee})}),e.jsxs("div",{className:"min-w-0",children:[e.jsx("label",{className:"label",children:"Item / Parameter Search"}),e.jsx("input",{className:"input-field h-[42px] font-bold uppercase",value:_,onChange:t=>K(t.target.value),placeholder:"SEARCH ITEM CODE, ITEM NAME, PARAMETER..."})]}),e.jsxs("button",{onClick:()=>{J(""),Z(""),ee(""),K("")},className:"btn-secondary h-[42px] w-full px-7 xl:w-auto",children:[e.jsx(Pe,{size:16})," Reset"]})]}),fe?e.jsx($e,{}):e.jsxs("div",{className:"record-table-card card overflow-hidden",children:[e.jsxs("div",{className:"border-b border-slate-100 p-5 dark:border-white/5",children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-blue-600",children:"Item Wise Parameters"}),e.jsx("p",{className:"mt-1 text-xs font-bold text-slate-500",children:"50 records per page. Incoming Inspection me item select karte hi ye parameters auto-load honge."})]}),e.jsx("div",{className:"overflow-x-auto",children:e.jsxs("table",{className:"w-full min-w-[1060px] text-left",children:[e.jsx("thead",{className:"table-head",children:e.jsx("tr",{children:["Item","Category","Parameter Count","Parameter Names","Actions"].map(t=>e.jsx("th",{className:"table-th uppercase",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-white/5",children:re.length===0?e.jsx("tr",{children:e.jsx("td",{colSpan:5,children:e.jsx(De,{message:"Item-wise QC standards add karein"})})}):V.pageRecords.map(t=>{var a,s,i,l;return e.jsxs("tr",{"data-record-id":(a=t.standards[0])==null?void 0:a.id,className:"transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5",children:[e.jsxs("td",{className:"px-6 py-4",children:[e.jsx("p",{className:"text-xs font-black uppercase text-slate-900 dark:text-white",children:((s=t.item)==null?void 0:s.itemName)||"-"}),e.jsx("p",{className:"mt-1 font-mono text-[10px] font-bold text-slate-400",children:((i=t.item)==null?void 0:i.itemCode)||""})]}),e.jsx("td",{className:"px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500",children:((l=t.item)==null?void 0:l.itemType)||"-"}),e.jsx("td",{className:"px-6 py-4",children:e.jsx("span",{className:"inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-600/10 px-3 text-sm font-black text-blue-600",children:t.standards.length})}),e.jsx("td",{className:"px-6 py-4",children:e.jsx("div",{className:"flex max-w-[720px] flex-wrap gap-2",children:t.standards.map(d=>{var o;return e.jsx("span",{className:"rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-black uppercase text-blue-600 dark:border-white/10 dark:bg-white/[0.03]",children:((o=d.parameter)==null?void 0:o.name)||"-"},d.id)})})}),e.jsx("td",{className:"px-6 py-4 text-right",children:e.jsxs("div",{className:"flex justify-end gap-2",children:[e.jsx("button",{onClick:()=>$(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-cyan-600 hover:text-white dark:bg-white/5",title:"View",children:e.jsx(_e,{size:14})}),e.jsx("button",{onClick:()=>le(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-emerald-600 hover:text-white dark:bg-white/5",title:"Print Preview",children:e.jsx(z,{size:14})}),e.jsx("button",{onClick:()=>Ee(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5",title:"Edit Item Parameters",children:e.jsx(ze,{size:14})}),e.jsx("button",{onClick:()=>Oe(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-rose-600 hover:text-white dark:bg-white/5",title:"Delete All",children:e.jsx(pe,{size:14})})]})})]},t.id)})})]})}),e.jsx(Ye,{page:V.page,totalRecords:V.totalRecords,pageSize:V.pageSize,onPageChange:V.setPage,label:"items"})]}),e.jsx(xe,{open:ve,onClose:()=>E(!1),title:f?"Edit Item Wise Parameters":"Add Item Wise Parameter",size:"2xl",children:e.jsxs("div",{className:"space-y-6",children:[e.jsxs(Ge,{cols:2,children:[e.jsx(y,{label:"Category Filter *",placeholder:"Choose category first...",options:ue,value:v,onChange:t=>{G(t),P(a=>({...a,itemId:""})),k([{...F}])},disabled:!!f}),e.jsx(y,{label:"Item *",placeholder:v?"Select item...":"Category choose karein...",options:se.map(t=>({value:t.id,label:`${t.itemCode||""} - ${t.itemName||""}`,subLabel:t.itemType||""})),value:H.itemId,onChange:t=>P(a=>({...a,itemId:t})),disabled:!!f||!v})]}),!f&&v&&se.length===0&&e.jsx("div",{className:"rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200",children:"Is category ke sabhi items ke QC standards already add ho chuke hain. Existing item ko search karke Edit button se update karein."}),e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"flex flex-wrap items-center justify-between gap-3",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-blue-600",children:"Parameter Rows"}),e.jsxs("p",{className:"mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500",children:[N.filter(t=>t.parameterId).length," selected / ",Math.max(r.length-Y.size+N.filter(t=>t.id).length,0)," available"]})]}),e.jsxs("button",{type:"button",onClick:Ce,className:"btn-secondary h-9 px-4 text-[10px]",children:[e.jsx(ce,{size:14})," Add More"]})]}),e.jsx("div",{className:"max-h-[48vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10",children:e.jsxs("table",{className:"w-full min-w-[1120px] text-left",children:[e.jsx("thead",{className:"sticky top-0 z-10 bg-slate-100 dark:bg-slate-900",children:e.jsx("tr",{children:["#","Parameter","Modality","Standard Value","Remark",""].map(t=>e.jsx("th",{className:"px-3 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-200 dark:divide-white/10",children:N.map((t,a)=>e.jsxs("tr",{className:"align-top",children:[e.jsx("td",{className:"w-12 px-3 py-3 text-xs font-black text-slate-500",children:a+1}),e.jsx("td",{className:"w-[310px] px-3 py-3",children:e.jsx(y,{placeholder:"Select parameter...",options:je(a),value:t.parameterId,onChange:s=>{const i=r.find(l=>l.id===s);w(a,{parameterId:s,type:(i==null?void 0:i.type)||"RANGE",minValue:(i==null?void 0:i.minValue)??"",maxValue:(i==null?void 0:i.maxValue)??"",expectedValue:""})},disabled:!!t.id})}),e.jsx("td",{className:"w-[250px] px-3 py-3",children:e.jsx(y,{options:he,value:t.type,onChange:s=>w(a,{type:s})})}),e.jsx("td",{className:"w-[260px] px-3 py-3",children:t.type==="YES_NO"?e.jsx(y,{placeholder:"YES / NO",options:[{label:"YES",value:"YES"},{label:"NO",value:"NO"}],value:t.expectedValue,onChange:s=>w(a,{expectedValue:s})}):["OBSERVATION","TEXT"].includes(t.type)?e.jsx("input",{className:"input-field h-[42px] font-black uppercase",value:t.expectedValue,onChange:s=>w(a,{expectedValue:s.target.value.toUpperCase()}),placeholder:"E.G. WHITE"}):e.jsxs("div",{className:"grid grid-cols-2 gap-2",children:[(t.type==="RANGE"||t.type==="MIN_ONLY"||t.type==="FIXED")&&e.jsx("input",{type:"number",className:"input-field h-[42px] font-black",value:t.minValue,onChange:s=>w(a,{minValue:s.target.value}),placeholder:t.type==="FIXED"?"Value":"Min"}),(t.type==="RANGE"||t.type==="MAX_ONLY")&&e.jsx("input",{type:"number",className:"input-field h-[42px] font-black",value:t.maxValue,onChange:s=>w(a,{maxValue:s.target.value}),placeholder:"Max"})]})}),e.jsx("td",{className:"px-3 py-3",children:e.jsx("input",{className:"input-field h-[42px]",value:t.remark,onChange:s=>w(a,{remark:s.target.value}),placeholder:"Optional note"})}),e.jsx("td",{className:"w-14 px-3 py-3 text-right",children:e.jsx("button",{type:"button",onClick:()=>Me(a),disabled:N.length===1,className:"rounded-xl bg-white p-2 text-slate-500 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5",title:"Remove",children:e.jsx(pe,{size:14})})})]},t.id||a))})]})}),L&&r.length-Y.size<=0&&!f&&e.jsx("div",{className:"rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200",children:"Is item ke liye saare available parameters already add ho chuke hain."})]}),e.jsxs("div",{className:"flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5",children:[e.jsx("button",{className:"btn-secondary px-8",onClick:()=>E(!1),children:"Cancel"}),e.jsx("button",{className:"btn-primary px-10",onClick:Ve,children:"Save All Parameters"})]})]})}),e.jsx(xe,{open:!!g,onClose:()=>$(null),title:"View Item QC Standards",size:"2xl",children:g&&e.jsxs("div",{className:"space-y-5",children:[e.jsxs("div",{className:"grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03] md:grid-cols-3",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Item Code"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((ne=g.item)==null?void 0:ne.itemCode)||"-"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Item Name"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((oe=g.item)==null?void 0:oe.itemName)||"-"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Category"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((de=g.item)==null?void 0:de.itemType)||"-"})]})]}),e.jsx("div",{className:"max-h-[52vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10",children:e.jsxs("table",{className:"w-full min-w-[820px] text-left",children:[e.jsx("thead",{className:"sticky top-0 bg-slate-100 dark:bg-slate-900",children:e.jsx("tr",{children:["#","Parameter","Modality","Standard / Observation","UOM","Remark"].map(t=>e.jsx("th",{className:"px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-200 dark:divide-white/10",children:g.standards.map((t,a)=>{var s,i;return e.jsxs("tr",{children:[e.jsx("td",{className:"px-4 py-3 text-xs font-black text-slate-500",children:a+1}),e.jsx("td",{className:"px-4 py-3 text-xs font-black uppercase text-blue-600",children:((s=t.parameter)==null?void 0:s.name)||"-"}),e.jsx("td",{className:"px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t.type||"-"}),e.jsx("td",{className:"px-4 py-3 text-xs font-black uppercase text-slate-800 dark:text-slate-100",children:be(t)}),e.jsx("td",{className:"px-4 py-3 text-xs font-bold uppercase text-slate-500",children:((i=t.parameter)==null?void 0:i.unit)||"-"}),e.jsx("td",{className:"px-4 py-3 text-xs font-bold text-slate-500",children:t.remark||"-"})]},t.id)})})]})}),e.jsxs("div",{className:"flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5",children:[e.jsx("button",{className:"btn-secondary px-8",onClick:()=>$(null),children:"Close"}),e.jsxs("button",{className:"btn-primary px-8",onClick:()=>le(g),children:[e.jsx(z,{size:16})," Print Preview"]})]})]})}),e.jsx(Xe,{children:ge&&S&&e.jsxs(Be.div,{initial:{opacity:0},animate:{opacity:1},exit:{opacity:0},className:"qc-standard-print-preview fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6",children:[e.jsxs("div",{className:"report-print-sheet mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl print:rounded-none print:shadow-none",children:[e.jsxs("div",{className:"no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white",children:e.jsx(z,{size:18})}),e.jsxs("div",{children:[e.jsx("h2",{className:"text-[11px] font-black uppercase tracking-widest text-slate-900",children:"Item QC Standard"}),e.jsx("p",{className:"mt-0.5 text-[10px] font-semibold text-slate-500",children:"Print preview and document output"})]})]}),e.jsxs("div",{className:"flex gap-2",children:[e.jsx("button",{onClick:()=>q(!1),className:"rounded-xl bg-slate-100 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-200",children:"Exit"}),e.jsx("button",{onClick:Re,className:"rounded-xl bg-blue-600 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700",children:"Print Document"})]})]}),e.jsx("div",{ref:te,children:e.jsx(Le,{...S})})]}),e.jsx("style",{dangerouslySetInnerHTML:{__html:`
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
                .qc-standard-print-preview {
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
            `}})]})})]})}export{rt as default};
