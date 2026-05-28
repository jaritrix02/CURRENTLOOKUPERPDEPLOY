import{r as b,j as n,a as Z}from"./react-PNxiyLyi.js";import{i as H,e as ee,a as te,s as B,b as re,c as ne}from"./subMonths-CRJRinOK.js";import{c as ae,t as A,g as se,s as oe,f as v}from"./format-mVbgGZla.js";function le(r){return ae(r,Date.now())}function ce(r,s){var g,p;const a=se(),i=a.weekStartsOn??((p=(g=a.locale)==null?void 0:g.options)==null?void 0:p.weekStartsOn)??0,t=A(r),d=t.getDay(),h=(d<i?-7:0)+6-(d-i);return t.setDate(t.getDate()+h),t.setHours(23,59,59,999),t}function ie(r,s){const a=A(r),i=A(s);return a.getFullYear()===i.getFullYear()&&a.getMonth()===i.getMonth()}function de(r){return H(r,le(r))}const _=292,D=12,Y=r=>{var a;if(!r)return null;const s=T(r,"date")||new Date(r);return Number.isNaN((a=s==null?void 0:s.getTime)==null?void 0:a.call(s))?null:s},j=(r,s)=>r?s==="month"?v(r,"yyyy-MM"):v(r,"dd/MM/yyyy"):"",C=(r,s)=>r?s==="month"?v(r,"yyyy-MM"):v(r,"yyyy-MM-dd"):"",he=r=>{const s=String(r||"").replace(/[^\d/]/g,""),a=s.replace(/\D/g,"").slice(0,8),i=(s.match(/\//g)||[]).length;if(!a)return"";let t=a.slice(0,2);return(a.length>2||a.length===2&&i>=1)&&(t+="/"),a.length>2&&(t+=a.slice(2,4)),(a.length>4||a.length===4&&i>=2)&&(t+="/"),a.length>4&&(t+=a.slice(4,8)),t},T=(r,s)=>{const a=String(r||"").trim();if(!a)return null;if(s==="month"){const g=a.match(/^(\d{4})-(\d{1,2})$/);if(!g)return null;const p=Number(g[1]),l=Number(g[2])-1,u=new Date(p,l,1);return u.getFullYear()===p&&u.getMonth()===l?u:null}const i=a.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),t=a.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/),d=i?{year:Number(i[1]),month:Number(i[2])-1,day:Number(i[3])}:t?{year:Number(t[3]),month:Number(t[2])-1,day:Number(t[1])}:null;if(!d)return null;const h=new Date(d.year,d.month,d.day);return h.getFullYear()===d.year&&h.getMonth()===d.month&&h.getDate()===d.day?h:null};function pe({value:r,onChange:s,label:a,placeholder:i="Select Date",mode:t="date",placement:d="top"}){const[h,g]=b.useState(!1),p=t==="month"?r?new Date(r):null:Y(r),[l,u]=b.useState(p||new Date),[m,f]=b.useState(p),[O,w]=b.useState(p?j(p,t):""),[y,N]=b.useState(t),[V,P]=b.useState({top:0,left:0,width:_}),M=b.useRef(null),S=b.useRef(null);b.useEffect(()=>{if(r){const e=t==="month"?new Date(r):Y(r);w(j(e,t)),f(e),u(e||new Date)}else w(""),f(null)},[r,t]),b.useEffect(()=>{const e=o=>{const c=M.current&&M.current.contains(o.target),x=S.current&&S.current.contains(o.target);!c&&!x&&g(!1)};return document.addEventListener("mousedown",e),()=>document.removeEventListener("mousedown",e)},[]),b.useEffect(()=>{if(!h)return;const e=()=>{var R;const c=M.current;if(!c)return;const x=c.getBoundingClientRect(),k=((R=S.current)==null?void 0:R.offsetHeight)||360,I=x.top-D,F=window.innerHeight-x.bottom-D;let L=(d==="top"?I>=k||F<k:F<k&&I>F)?x.top-k-8:x.bottom+8;L=Math.max(D,Math.min(L,window.innerHeight-k-D));let E=x.left;E=Math.max(D,Math.min(E,window.innerWidth-_-D)),P({top:L,left:E,width:_})};e();const o=requestAnimationFrame(e);return window.addEventListener("resize",e),window.addEventListener("scroll",e,!0),()=>{cancelAnimationFrame(o),window.removeEventListener("resize",e),window.removeEventListener("scroll",e,!0)}},[h,d,y,l]);const $=e=>{const o=y==="year"?120:y==="month"?12:1;u(e==="next"?re(l,o):ne(l,o))},z=e=>{const o=t==="month"?e.target.value:he(e.target.value);if(w(o),!o.trim()){f(null),s("");return}const c=T(o,t);c&&(f(c),u(c),s(C(c,t)))},J=()=>{const e=T(O,t);if(e)w(j(e,t)),f(e),u(e),s(C(e,t));else if(O.trim()){const o=t==="month"?r?new Date(r):null:Y(r);w(j(o,t))}},W=e=>{f(e),u(e),s(C(e,t)),w(j(e,t)),g(!1)},q=()=>{const e=new Date;f(e),u(e),s(C(e,t)),w(j(e,t)),g(!1)},G=["Su","Mo","Tu","We","Th","Fr","Sa"],K=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],Q=ee({start:oe(B(l)),end:ce(te(B(l)))}),U=l.getFullYear()-6,X=Array.from({length:18},(e,o)=>U+o);return n.jsxs("div",{className:"relative w-full",ref:M,children:[a&&n.jsx("div",{className:"flex items-center justify-between mb-1.5",children:n.jsx("label",{className:"text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400",children:a})}),n.jsxs("div",{className:`
          relative flex h-[40px] items-center gap-3
          bg-white dark:bg-slate-900/80
          border rounded px-4
          group
          ${h?"border-indigo-500 ring-2 ring-indigo-500/10":"border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500"}
        `,children:[n.jsx("input",{type:"text",value:O,placeholder:t==="month"?i:"dd/mm/yyyy",inputMode:t==="month"?"text":"numeric",maxLength:t==="month"?void 0:10,onChange:z,onBlur:J,className:`
            flex-1 min-w-0 bg-transparent border-none outline-none
            text-sm font-bold uppercase tracking-wide
            text-black dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600
            cursor-text
          `}),n.jsx("button",{type:"button",onMouseDown:e=>e.preventDefault(),onClick:()=>g(e=>!e),className:`shrink-0 ${h?"text-black dark:text-white":"text-slate-400 dark:text-slate-500"}`,children:n.jsxs("svg",{className:"w-4 h-4",fill:"none",stroke:"currentColor",viewBox:"0 0 24 24",children:[n.jsx("rect",{x:"3",y:"4",width:"18",height:"18",rx:"3",strokeWidth:2}),n.jsx("path",{d:"M8 2v4M16 2v4M3 10h18",strokeWidth:2,strokeLinecap:"round"})]})})]}),h&&typeof document<"u"&&Z.createPortal(n.jsxs("div",{ref:S,className:`
            fixed z-[9999]
            bg-white dark:bg-[#0d1117]
            border border-slate-200 dark:border-slate-800
            rounded-2xl overflow-hidden
            shadow-[0_20px_60px_-10px_rgba(0,0,0,0.25)]
            dark:shadow-[0_20px_60px_-10px_rgba(0,0,0,0.6)]
          `,style:V,children:[n.jsxs("div",{className:"flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800",children:[n.jsx("button",{onClick:()=>$("prev"),className:`\r
                w-7 h-7 flex items-center justify-center\r
                rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800\r
                text-slate-500 dark:text-slate-400\r
                hover:text-black dark:hover:text-white\r
              `,children:n.jsx("svg",{className:"w-4 h-4",fill:"none",stroke:"currentColor",viewBox:"0 0 24 24",children:n.jsx("path",{strokeLinecap:"round",strokeLinejoin:"round",strokeWidth:2.5,d:"M15 19l-7-7 7-7"})})}),n.jsxs("div",{className:"flex items-center gap-1.5",children:[n.jsx("button",{onClick:()=>N(e=>e==="month"?"date":"month"),className:`\r
                  px-3 py-1 rounded-lg\r
                  text-[11px] font-black uppercase tracking-widest\r
                  text-black dark:text-white\r
                  hover:bg-slate-100 dark:hover:bg-slate-800\r
                `,children:v(l,"MMMM")}),n.jsx("button",{onClick:()=>N(e=>e==="year"?"date":"year"),className:`\r
                  px-3 py-1 rounded-lg\r
                  text-[11px] font-black uppercase tracking-widest\r
                  text-slate-500 dark:text-slate-400\r
                  hover:bg-slate-100 dark:hover:bg-slate-800\r
                  hover:text-black dark:hover:text-white\r
                `,children:v(l,"yyyy")})]}),n.jsx("button",{onClick:()=>$("next"),className:`\r
                w-7 h-7 flex items-center justify-center\r
                rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800\r
                text-slate-500 dark:text-slate-400\r
                hover:text-black dark:hover:text-white\r
              `,children:n.jsx("svg",{className:"w-4 h-4",fill:"none",stroke:"currentColor",viewBox:"0 0 24 24",children:n.jsx("path",{strokeLinecap:"round",strokeLinejoin:"round",strokeWidth:2.5,d:"M9 5l7 7-7 7"})})})]}),n.jsxs("div",{className:"p-3",children:[y==="year"&&n.jsx("div",{className:"grid grid-cols-3 gap-1.5",children:X.map(e=>{const o=m&&m.getFullYear()===e,c=new Date().getFullYear()===e;return n.jsx("button",{onClick:()=>{u(new Date(e,l.getMonth(),1)),N("month")},className:`
                        py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wide
                        ${o?"bg-black dark:bg-white text-white dark:text-black shadow-md":c?"border-2 border-black dark:border-white text-black dark:text-white":"text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white"}
                      `,children:e},e)})}),y==="month"&&n.jsx("div",{className:"grid grid-cols-3 gap-1.5",children:K.map((e,o)=>{const c=m&&m.getMonth()===o&&m.getFullYear()===l.getFullYear(),x=new Date().getMonth()===o&&new Date().getFullYear()===l.getFullYear();return n.jsx("button",{onClick:()=>{const k=new Date(l.getFullYear(),o,1);t==="month"?W(k):(u(k),N("date"))},className:`
                        py-3 rounded-xl text-[11px] font-black uppercase tracking-wide
                        ${c?"bg-black dark:bg-white text-white dark:text-black shadow-md":x?"border-2 border-black dark:border-white text-black dark:text-white":"text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-black dark:hover:text-white"}
                      `,children:e},e)})}),y==="date"&&n.jsxs(n.Fragment,{children:[n.jsx("div",{className:"grid grid-cols-7 mb-1",children:G.map(e=>n.jsx("div",{className:"py-1.5 text-center text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-600",children:e},e))}),n.jsx("div",{className:"grid grid-cols-7 gap-0.5",children:Q.map((e,o)=>{const c=ie(e,l),x=m&&H(e,m),k=de(e);return n.jsx("button",{onClick:()=>W(e),className:`
                          aspect-square flex items-center justify-center
                          text-[11px] font-bold rounded-xl
                          ${c?"":"text-slate-300 dark:text-slate-700 hover:text-slate-400"}
                          ${x?"bg-black dark:bg-white text-white dark:text-black shadow-md font-black":c?"text-black dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800":""}
                          ${k&&!x?"border-2 border-black dark:border-white font-black":""}
                        `,children:v(e,"d")},o)})})]})]}),n.jsx("div",{className:`\r
            flex items-center justify-between\r
            px-4 py-3\r
            border-t border-slate-100 dark:border-slate-800\r
            bg-slate-50 dark:bg-slate-900/50\r
          `,children:n.jsx("div",{className:"flex items-center gap-2 ml-auto",children:n.jsx("button",{onClick:q,className:`\r
                  px-3 py-1.5 rounded-lg\r
                  text-[10px] font-black uppercase tracking-widest\r
                  text-black dark:text-white\r
                  bg-slate-100 dark:bg-slate-800\r
                  hover:bg-slate-200 dark:hover:bg-slate-700\r
                `,children:"Today"})})})]}),document.body)]})}export{pe as C};
