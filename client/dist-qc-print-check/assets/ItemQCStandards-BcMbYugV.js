import{r as n,j as e}from"./react-PNxiyLyi.js";import{af as Se,R as Ee,E as Ce,k as v,z as h}from"./index-b_sNjXnM.js";import{R as Ve}from"./ReportPrintTemplate-qh9VTIlV.js";import{P as Ae,c as re,S as Re,E as Oe,T as le,f as ne,F as Te}from"./index-j8wcaY0r.js";import{u as Me,R as Pe}from"./RecordPagination-D5Oo9kDG.js";import{S as j}from"./SearchableSelect-DJosfgIv.js";import{P as F}from"./printer-shNe_MjR.js";import{P as _e}from"./pen-line-CZYbxbsL.js";import{A as Le}from"./index-FQXXdLwP.js";import{m as $e}from"./proxy-ZzVJYcRs.js";import"./charts-DvS1cwt8.js";const G={itemId:"",parameterId:"",type:"RANGE",minValue:"",maxValue:"",expectedValue:"",remark:""},M={parameterId:"",type:"RANGE",minValue:"",maxValue:"",expectedValue:"",remark:""},oe=[{label:"Raw Material",value:"RAW_MATERIAL"},{label:"Semi Finished",value:"SEMI_FINISHED"},{label:"Finished Goods",value:"FINISHED"},{label:"Consumable Items",value:"CONSUMABLE"},{label:"Fixed Assets",value:"FIXED_ASSET"},{label:"Tools & Fixtures",value:"TOOLS_FIXTURES"},{label:"Measurement Instrument",value:"MEASUREMENT_INSTRUMENT"},{label:"Service Item",value:"SERVICE_ITEM"},{label:"Packing Material",value:"PACKING_MATERIAL"},{label:"Repair & Maintenance",value:"REPAIR_MAINTENANCE"},{label:"CNC Tooling",value:"CNC_TOOLING"},{label:"VMC Tooling",value:"VMC_TOOLING"},{label:"Tooling",value:"TOOLING"},{label:"Wastage & Scrap",value:"WASTAGE_SCRAP"}],De=[{label:"RANGE (MIN - MAX)",value:"RANGE"},{label:"MINIMUM REQUIRED",value:"MIN_ONLY"},{label:"MAXIMUM ALLOWED",value:"MAX_ONLY"},{label:"FIXED VALUE",value:"FIXED"},{label:"YES / NO",value:"YES_NO"},{label:"OBSERVATION / TEXT VALUE",value:"OBSERVATION"}],Fe=(r={})=>r.type==="YES_NO"?"YES / NO":r.type==="OBSERVATION"||r.type==="TEXT"?"OBSERVATION":r.type==="MIN_ONLY"?`>= ${r.minValue??"-"}`:r.type==="MAX_ONLY"?`<= ${r.maxValue??"-"}`:r.type==="FIXED"?`${r.minValue??"-"}`:`${r.minValue??"-"} - ${r.maxValue??"-"}`,de=r=>{var c,k,V,u,A;return["YES_NO","OBSERVATION","TEXT"].includes(r.type)?r.expectedValue||"Observation required":r.type==="MIN_ONLY"?`>= ${r.minValue??((c=r.parameter)==null?void 0:c.minValue)??"-"}`:r.type==="MAX_ONLY"?`<= ${r.maxValue??((k=r.parameter)==null?void 0:k.maxValue)??"-"}`:r.type==="FIXED"?`${r.minValue??((V=r.parameter)==null?void 0:V.minValue)??"-"}`:`${r.minValue??((u=r.parameter)==null?void 0:u.minValue)??"-"} - ${r.maxValue??((A=r.parameter)==null?void 0:A.maxValue)??"-"}`},Q=r=>{const c=r==null?void 0:r.data;return Array.isArray(c)?c:Array.isArray(c==null?void 0:c.data)?c.data:Array.isArray(c==null?void 0:c.items)?c.items:[]},me=r=>String(r||"").trim().toUpperCase().replace(/&/g," AND ").replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"");function Je(){var te,ae,se;const[r,c]=n.useState([]),[k,V]=n.useState([]),[u,A]=n.useState([]),[ce,Y]=n.useState(!0),[pe,z]=n.useState(!1),[I,xe]=n.useState(null),[ue,S]=n.useState(!1),[b,X]=n.useState(null),[y,P]=n.useState(null),[B,R]=n.useState(G),[f,w]=n.useState([M]),[he,_]=n.useState([]),[g,L]=n.useState(""),[O,U]=n.useState(""),[E,q]=n.useState(""),W=n.useRef(null),$=async()=>{var t,a,i;Y(!0);try{const[s,l,d]=await Promise.allSettled([v.get("/qc-parameters"),v.get("/items"),v.get("/item-qc-standards",{params:{activeOnly:!1}})]);s.status==="fulfilled"?c(Q(s.value)):h.error(((t=s.reason)==null?void 0:t.message)||"QC parameters load nahi huye"),l.status==="fulfilled"?V(Q(l.value)):h.error(((a=l.reason)==null?void 0:a.message)||"Items load nahi huye"),d.status==="fulfilled"?A(Q(d.value)):h.error(((i=d.reason)==null?void 0:i.message)||"Item QC standards load nahi huye")}finally{Y(!1)}};n.useEffect(()=>{$()},[]);const H=n.useMemo(()=>new Set(u.map(t=>{var a;return t.itemId||((a=t.item)==null?void 0:a.id)}).filter(Boolean)),[u]),K=n.useMemo(()=>{if(!g)return[];const t=k.filter(a=>me(a.itemType||a.type||a.category)===me(g));return b?t:t.filter(a=>!H.has(a.id))},[g,b,H,k]),T=B.itemId,D=n.useMemo(()=>new Set(u.filter(t=>t.itemId===T).map(t=>t.parameterId)),[u,T]),be=t=>{const a=f[t],i=new Set(f.map((s,l)=>l===t?"":s.parameterId).filter(Boolean));return r.filter(s=>s.id===(a==null?void 0:a.parameterId)||!D.has(s.id)&&!i.has(s.id)).map(s=>({value:s.id,label:s.name,subLabel:`${s.type||"RANGE"} | ${Fe(s)} ${s.unit||""}`}))},J=n.useMemo(()=>{const t=new Map;return u.forEach(a=>{var s;const i=a.itemId||((s=a.item)==null?void 0:s.id)||a.id;t.has(i)||t.set(i,{id:i,item:a.item,standards:[]}),t.get(i).standards.push(a)}),Array.from(t.values())},[u]),Z=n.useMemo(()=>{const t=O.trim().toLowerCase();return J.filter(a=>{var d,o,m,p;const i=!E||((d=a.item)==null?void 0:d.itemType)===E,s=[(o=a.item)==null?void 0:o.itemCode,(m=a.item)==null?void 0:m.itemName,(p=a.item)==null?void 0:p.itemType,...a.standards.flatMap(x=>{var ie;return[(ie=x.parameter)==null?void 0:ie.name,x.type,x.expectedValue,x.remark]})].filter(Boolean).join(" ").toLowerCase(),l=!t||s.includes(t);return i&&l})},[E,J,O]),C=Me(Z,{resetKey:JSON.stringify({standardSearch:O,categoryFilter:E})}),ye=t=>t.standards.map(a=>{var i;return{id:a.id,itemId:a.itemId||t.id,parameterId:a.parameterId||"",type:a.type||((i=a.parameter)==null?void 0:i.type)||"RANGE",minValue:a.minValue??"",maxValue:a.maxValue??"",expectedValue:a.expectedValue||"",remark:a.remark||""}}),fe=()=>{X(null),_([]),R(G),w([{...M}]),L(""),S(!0)},ge=t=>{var a;X(t),_([]),R({...G,itemId:t.id}),w(ye(t)),L(((a=t.item)==null?void 0:a.itemType)||""),S(!0)},N=(t,a)=>{w(i=>i.map((s,l)=>l===t?{...s,...a}:s))},Ne=()=>w(t=>[...t,{...M}]),ve=t=>{w(a=>{if(a.length===1)return a;const i=a[t];return i!=null&&i.id&&_(s=>[...s,i.id]),a.filter((s,l)=>l!==t)})},we=(t,a)=>{const i=r.find(l=>l.id===t.parameterId);if(!a)throw new Error("Pehle category choose karke item select karein.");if(!t.parameterId)throw new Error("QC parameter select karein.");const s={itemId:a,...t,type:t.type||(i==null?void 0:i.type)||"RANGE",minValue:t.minValue===""?(i==null?void 0:i.minValue)??null:t.minValue,maxValue:t.maxValue===""?(i==null?void 0:i.maxValue)??null:t.maxValue};if(["YES_NO","OBSERVATION","TEXT"].includes(s.type)&&(s.minValue=null,s.maxValue=null),s.type==="YES_NO"&&!["YES","NO"].includes(s.expectedValue))throw new Error("YES / NO ke liye YES ya NO select karein.");if(["OBSERVATION","TEXT"].includes(s.type)&&!s.expectedValue)throw new Error("Observation value fill karein.");return s},je=async()=>{var a,i;const t=h.loading("Saving Item QC Standards...");try{const s=f.filter(o=>o.parameterId);if(s.length===0)throw new Error("Kam se kam ek QC parameter select karein.");if(s.find((o,m)=>s.findIndex(p=>p.parameterId===o.parameterId)!==m))throw new Error("Same item ke liye same parameter duplicate nahi ho sakta.");const d=s.map(o=>we(o,T));await Promise.all([...he.map(o=>v.delete(`/item-qc-standards/${o}`)),...d.map(o=>o.id?v.put(`/item-qc-standards/${o.id}`,o):v.post("/item-qc-standards",o))]),h.success("Item QC Standards saved",{id:t}),S(!1),$()}catch(s){h.error(((i=(a=s.response)==null?void 0:a.data)==null?void 0:i.message)||s.message||"Item QC Standard save nahi hua",{id:t})}},ke=async t=>{var i,s,l;if(!confirm(`Delete all QC standards for ${((i=t.item)==null?void 0:i.itemName)||"this item"}?`))return;const a=h.loading("Deleting Item QC Standards...");try{await Promise.all(t.standards.map(d=>v.delete(`/item-qc-standards/${d.id}`))),h.success("Item QC Standards deleted",{id:a}),$()}catch(d){h.error(((l=(s=d.response)==null?void 0:s.data)==null?void 0:l.message)||"Item QC Standards delete nahi huye",{id:a})}},ee=t=>{var i,s,l,d,o;const a=[{header:"Parameter",render:m=>{var p,x;return e.jsxs("div",{children:[e.jsx("p",{className:"font-black uppercase text-slate-950",children:((p=m.parameter)==null?void 0:p.name)||"-"}),e.jsx("p",{className:"mt-1 text-[10px] font-semibold uppercase text-slate-500",children:(x=m.parameter)!=null&&x.unit?`UOM: ${m.parameter.unit}`:"UOM: -"})]})}},{header:"Modality",render:m=>e.jsx("span",{className:"font-black uppercase",children:m.type||"-"})},{header:"Standard / Observation",render:m=>e.jsx("span",{className:"font-black uppercase",children:de(m)})},{header:"Instrument / Method",render:m=>{var p,x;return e.jsxs("div",{children:[e.jsx("p",{className:"font-bold uppercase",children:((p=m.parameter)==null?void 0:p.instrument)||"Manual Verification"}),e.jsx("p",{className:"mt-1 text-[10px] font-semibold uppercase text-slate-500",children:((x=m.parameter)==null?void 0:x.method)||"Standard Procedure"})]})}},{header:"Remark",render:m=>m.remark||"-"}];xe({title:"Item QC Standard",subtitle:`${((i=t.item)==null?void 0:i.itemCode)||"-"} | ${((s=t.item)==null?void 0:s.itemName)||"-"}`,date:new Date,data:t.standards||[],columns:a,summaryData:[{label:"Item Code",value:((l=t.item)==null?void 0:l.itemCode)||"-"},{label:"Item Name",value:((d=t.item)==null?void 0:d.itemName)||"-"},{label:"Category",value:((o=t.item)==null?void 0:o.itemType)||"-"},{label:"Parameters",value:`${t.standards.length}`}],notes:[{title:"Incoming Inspection",body:"Incoming Inspection me item select karte hi ye QC parameters auto-load honge."},{title:"Standard Values",body:"Numeric, YES/NO aur observation values item-wise maintained hain."}],companyTagline:"Quality Control Department",footerNote:"This Item QC Standard is generated from Quality Control Master and is used for incoming inspection parameter validation."}),z(!0)},Ie=()=>{const t=W.current;if(!t){window.print();return}const a=Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map(s=>s.outerHTML).join(`
`),i=window.open("","_blank","width=980,height=1200");if(!i){window.print();return}i.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <base href="${window.location.origin}/" />
          <title>${(I==null?void 0:I.title)||"Item QC Standard"}</title>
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
    `),i.document.close()};return e.jsxs("div",{className:"animate-fade-in space-y-8 pb-12",children:[e.jsx(Ae,{title:"Item QC Standard",subtitle:"Category choose karein, item select karein, phir us item ke QC parameters aur expected observation value add karein.",icon:e.jsx(Se,{size:28,className:"text-blue-600"}),actions:e.jsxs("button",{className:"btn-primary",onClick:fe,children:[e.jsx(re,{size:16})," Add Item Parameter"]})}),e.jsxs("div",{className:"card flex flex-col gap-6 border-slate-200 bg-white/70 p-5 shadow-xl backdrop-blur-xl dark:border-white/5 dark:bg-slate-900/70 md:flex-row md:items-end",children:[e.jsx("div",{className:"min-w-[260px]",children:e.jsx(j,{label:"Category Filter",placeholder:"All Categories",options:oe,value:E,onChange:q})}),e.jsxs("div",{className:"flex-1",children:[e.jsx("label",{className:"label",children:"Item / Parameter Search"}),e.jsx("input",{className:"input-field h-[42px] font-bold uppercase",value:O,onChange:t=>U(t.target.value),placeholder:"SEARCH ITEM CODE, ITEM NAME, PARAMETER..."})]}),e.jsxs("button",{onClick:()=>{q(""),U("")},className:"btn-secondary h-[42px] px-7",children:[e.jsx(Ee,{size:16})," Reset"]})]}),ce?e.jsx(Re,{}):e.jsxs("div",{className:"record-table-card card overflow-hidden",children:[e.jsxs("div",{className:"border-b border-slate-100 p-5 dark:border-white/5",children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-blue-600",children:"Item Wise Parameters"}),e.jsx("p",{className:"mt-1 text-xs font-bold text-slate-500",children:"50 records per page. Incoming Inspection me item select karte hi ye parameters auto-load honge."})]}),e.jsx("div",{className:"overflow-x-auto",children:e.jsxs("table",{className:"w-full min-w-[1060px] text-left",children:[e.jsx("thead",{className:"table-head",children:e.jsx("tr",{children:["Item","Category","Parameter Count","Parameter Names","Actions"].map(t=>e.jsx("th",{className:"table-th uppercase",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-100 dark:divide-white/5",children:Z.length===0?e.jsx("tr",{children:e.jsx("td",{colSpan:5,children:e.jsx(Oe,{message:"Item-wise QC standards add karein"})})}):C.pageRecords.map(t=>{var a,i,s,l;return e.jsxs("tr",{"data-record-id":(a=t.standards[0])==null?void 0:a.id,className:"transition-colors hover:bg-slate-50/60 dark:hover:bg-white/5",children:[e.jsxs("td",{className:"px-6 py-4",children:[e.jsx("p",{className:"text-xs font-black uppercase text-slate-900 dark:text-white",children:((i=t.item)==null?void 0:i.itemName)||"-"}),e.jsx("p",{className:"mt-1 font-mono text-[10px] font-bold text-slate-400",children:((s=t.item)==null?void 0:s.itemCode)||""})]}),e.jsx("td",{className:"px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500",children:((l=t.item)==null?void 0:l.itemType)||"-"}),e.jsx("td",{className:"px-6 py-4",children:e.jsx("span",{className:"inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-600/10 px-3 text-sm font-black text-blue-600",children:t.standards.length})}),e.jsx("td",{className:"px-6 py-4",children:e.jsx("div",{className:"flex max-w-[720px] flex-wrap gap-2",children:t.standards.map(d=>{var o;return e.jsx("span",{className:"rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-black uppercase text-blue-600 dark:border-white/10 dark:bg-white/[0.03]",children:((o=d.parameter)==null?void 0:o.name)||"-"},d.id)})})}),e.jsx("td",{className:"px-6 py-4 text-right",children:e.jsxs("div",{className:"flex justify-end gap-2",children:[e.jsx("button",{onClick:()=>P(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-cyan-600 hover:text-white dark:bg-white/5",title:"View",children:e.jsx(Ce,{size:14})}),e.jsx("button",{onClick:()=>ee(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-emerald-600 hover:text-white dark:bg-white/5",title:"Print Preview",children:e.jsx(F,{size:14})}),e.jsx("button",{onClick:()=>ge(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-blue-600 hover:text-white dark:bg-white/5",title:"Edit Item Parameters",children:e.jsx(_e,{size:14})}),e.jsx("button",{onClick:()=>ke(t),className:"rounded-xl bg-slate-100 p-2 text-slate-500 transition-all hover:bg-rose-600 hover:text-white dark:bg-white/5",title:"Delete All",children:e.jsx(le,{size:14})})]})})]},t.id)})})]})}),e.jsx(Pe,{page:C.page,totalRecords:C.totalRecords,pageSize:C.pageSize,onPageChange:C.setPage,label:"items"})]}),e.jsx(ne,{open:ue,onClose:()=>S(!1),title:b?"Edit Item Wise Parameters":"Add Item Wise Parameter",size:"2xl",children:e.jsxs("div",{className:"space-y-6",children:[e.jsxs(Te,{cols:2,children:[e.jsx(j,{label:"Category Filter *",placeholder:"Choose category first...",options:oe,value:g,onChange:t=>{L(t),R(a=>({...a,itemId:""})),w([{...M}])},disabled:!!b}),e.jsx(j,{label:"Item *",placeholder:g?"Select item...":"Category choose karein...",options:K.map(t=>({value:t.id,label:`${t.itemCode||""} - ${t.itemName||""}`,subLabel:t.itemType||""})),value:B.itemId,onChange:t=>R(a=>({...a,itemId:t})),disabled:!!b||!g})]}),!b&&g&&K.length===0&&e.jsx("div",{className:"rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200",children:"Is category ke sabhi items ke QC standards already add ho chuke hain. Existing item ko search karke Edit button se update karein."}),e.jsxs("div",{className:"space-y-4",children:[e.jsxs("div",{className:"flex flex-wrap items-center justify-between gap-3",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-blue-600",children:"Parameter Rows"}),e.jsxs("p",{className:"mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500",children:[f.filter(t=>t.parameterId).length," selected / ",Math.max(r.length-D.size+f.filter(t=>t.id).length,0)," available"]})]}),e.jsxs("button",{type:"button",onClick:Ne,className:"btn-secondary h-9 px-4 text-[10px]",children:[e.jsx(re,{size:14})," Add More"]})]}),e.jsx("div",{className:"max-h-[48vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10",children:e.jsxs("table",{className:"w-full min-w-[1120px] text-left",children:[e.jsx("thead",{className:"sticky top-0 z-10 bg-slate-100 dark:bg-slate-900",children:e.jsx("tr",{children:["#","Parameter","Modality","Standard Value","Remark",""].map(t=>e.jsx("th",{className:"px-3 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-200 dark:divide-white/10",children:f.map((t,a)=>e.jsxs("tr",{className:"align-top",children:[e.jsx("td",{className:"w-12 px-3 py-3 text-xs font-black text-slate-500",children:a+1}),e.jsx("td",{className:"w-[310px] px-3 py-3",children:e.jsx(j,{placeholder:"Select parameter...",options:be(a),value:t.parameterId,onChange:i=>{const s=r.find(l=>l.id===i);N(a,{parameterId:i,type:(s==null?void 0:s.type)||"RANGE",minValue:(s==null?void 0:s.minValue)??"",maxValue:(s==null?void 0:s.maxValue)??"",expectedValue:""})},disabled:!!t.id})}),e.jsx("td",{className:"w-[250px] px-3 py-3",children:e.jsx(j,{options:De,value:t.type,onChange:i=>N(a,{type:i})})}),e.jsx("td",{className:"w-[260px] px-3 py-3",children:t.type==="YES_NO"?e.jsx(j,{placeholder:"YES / NO",options:[{label:"YES",value:"YES"},{label:"NO",value:"NO"}],value:t.expectedValue,onChange:i=>N(a,{expectedValue:i})}):["OBSERVATION","TEXT"].includes(t.type)?e.jsx("input",{className:"input-field h-[42px] font-black uppercase",value:t.expectedValue,onChange:i=>N(a,{expectedValue:i.target.value.toUpperCase()}),placeholder:"E.G. WHITE"}):e.jsxs("div",{className:"grid grid-cols-2 gap-2",children:[(t.type==="RANGE"||t.type==="MIN_ONLY"||t.type==="FIXED")&&e.jsx("input",{type:"number",className:"input-field h-[42px] font-black",value:t.minValue,onChange:i=>N(a,{minValue:i.target.value}),placeholder:t.type==="FIXED"?"Value":"Min"}),(t.type==="RANGE"||t.type==="MAX_ONLY")&&e.jsx("input",{type:"number",className:"input-field h-[42px] font-black",value:t.maxValue,onChange:i=>N(a,{maxValue:i.target.value}),placeholder:"Max"})]})}),e.jsx("td",{className:"px-3 py-3",children:e.jsx("input",{className:"input-field h-[42px]",value:t.remark,onChange:i=>N(a,{remark:i.target.value}),placeholder:"Optional note"})}),e.jsx("td",{className:"w-14 px-3 py-3 text-right",children:e.jsx("button",{type:"button",onClick:()=>ve(a),disabled:f.length===1,className:"rounded-xl bg-white p-2 text-slate-500 transition hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5",title:"Remove",children:e.jsx(le,{size:14})})})]},t.id||a))})]})}),T&&r.length-D.size<=0&&!b&&e.jsx("div",{className:"rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200",children:"Is item ke liye saare available parameters already add ho chuke hain."})]}),e.jsxs("div",{className:"flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5",children:[e.jsx("button",{className:"btn-secondary px-8",onClick:()=>S(!1),children:"Cancel"}),e.jsx("button",{className:"btn-primary px-10",onClick:je,children:"Save All Parameters"})]})]})}),e.jsx(ne,{open:!!y,onClose:()=>P(null),title:"View Item QC Standards",size:"2xl",children:y&&e.jsxs("div",{className:"space-y-5",children:[e.jsxs("div",{className:"grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03] md:grid-cols-3",children:[e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Item Code"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((te=y.item)==null?void 0:te.itemCode)||"-"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Item Name"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((ae=y.item)==null?void 0:ae.itemName)||"-"})]}),e.jsxs("div",{children:[e.jsx("p",{className:"text-[10px] font-black uppercase tracking-widest text-slate-400",children:"Category"}),e.jsx("p",{className:"mt-1 text-sm font-black uppercase text-slate-900 dark:text-white",children:((se=y.item)==null?void 0:se.itemType)||"-"})]})]}),e.jsx("div",{className:"max-h-[52vh] overflow-auto rounded-2xl border border-slate-200 dark:border-white/10",children:e.jsxs("table",{className:"w-full min-w-[820px] text-left",children:[e.jsx("thead",{className:"sticky top-0 bg-slate-100 dark:bg-slate-900",children:e.jsx("tr",{children:["#","Parameter","Modality","Standard / Observation","UOM","Remark"].map(t=>e.jsx("th",{className:"px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t},t))})}),e.jsx("tbody",{className:"divide-y divide-slate-200 dark:divide-white/10",children:y.standards.map((t,a)=>{var i,s;return e.jsxs("tr",{children:[e.jsx("td",{className:"px-4 py-3 text-xs font-black text-slate-500",children:a+1}),e.jsx("td",{className:"px-4 py-3 text-xs font-black uppercase text-blue-600",children:((i=t.parameter)==null?void 0:i.name)||"-"}),e.jsx("td",{className:"px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500",children:t.type||"-"}),e.jsx("td",{className:"px-4 py-3 text-xs font-black uppercase text-slate-800 dark:text-slate-100",children:de(t)}),e.jsx("td",{className:"px-4 py-3 text-xs font-bold uppercase text-slate-500",children:((s=t.parameter)==null?void 0:s.unit)||"-"}),e.jsx("td",{className:"px-4 py-3 text-xs font-bold text-slate-500",children:t.remark||"-"})]},t.id)})})]})}),e.jsxs("div",{className:"flex justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/5",children:[e.jsx("button",{className:"btn-secondary px-8",onClick:()=>P(null),children:"Close"}),e.jsxs("button",{className:"btn-primary px-8",onClick:()=>ee(y),children:[e.jsx(F,{size:16})," Print Preview"]})]})]})}),e.jsx(Le,{children:pe&&I&&e.jsxs($e.div,{initial:{opacity:0},animate:{opacity:1},exit:{opacity:0},className:"qc-standard-print-preview fixed inset-0 z-[1000] overflow-y-auto bg-slate-950/95 px-3 py-4 md:px-8 md:py-6",children:[e.jsxs("div",{className:"report-print-sheet mx-auto w-[210mm] max-w-full overflow-visible rounded-2xl bg-white shadow-2xl print:rounded-none print:shadow-none",children:[e.jsxs("div",{className:"no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white",children:e.jsx(F,{size:18})}),e.jsxs("div",{children:[e.jsx("h2",{className:"text-[11px] font-black uppercase tracking-widest text-slate-900",children:"Item QC Standard"}),e.jsx("p",{className:"mt-0.5 text-[10px] font-semibold text-slate-500",children:"Print preview and document output"})]})]}),e.jsxs("div",{className:"flex gap-2",children:[e.jsx("button",{onClick:()=>z(!1),className:"rounded-xl bg-slate-100 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 transition-all hover:bg-slate-200",children:"Exit"}),e.jsx("button",{onClick:Ie,className:"rounded-xl bg-blue-600 px-5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-700",children:"Print Document"})]})]}),e.jsx("div",{ref:W,children:e.jsx(Ve,{...I})})]}),e.jsx("style",{dangerouslySetInnerHTML:{__html:`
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
            `}})]})})]})}export{Je as default};
