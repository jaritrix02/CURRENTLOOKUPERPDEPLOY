import{j as e}from"./react-PNxiyLyi.js";const n=a=>Number(a||0),r=a=>n(a).toFixed(2),f=a=>{if(!a)return"";const d=new Date(a);return Number.isNaN(d.getTime())?String(a):d.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}).replace(/ /g,"-")},w=a=>a==null||a===""?"":String(a),i=({label:a,value:d,className:h=""})=>e.jsxs("div",{className:`flex min-w-0 items-center gap-1 ${h}`,children:[a&&e.jsx("span",{className:"shrink-0",children:a}),a&&e.jsx("span",{className:"shrink-0",children:":"}),e.jsx("span",{className:"min-w-0 truncate font-medium",children:w(d)})]});function S({form:a,monthsList:d=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],logoSrc:h="/nucork-logo.jpeg"}){if(!a)return null;const g=a.employee||{},l=s=>a[s]??g[s]??"",b=`${d[n(a.month)-1]||""}-${a.year||""}`,c=[["BASIC","basic","basicArrear"],["HRA","hra","hraArrear"],["CONVEYANCE","conveyance","conveyanceArrear"],["OT","ot","otArrear"],["Other","other","otherArrear"],["SPL","spl","splArrear"],["Incentive","incentive","incentiveArrear"],["Pro. Inc","proInc","proIncArrear"],["Tea","tea","teaArrear"],["Tea C","teaC","teaCArrear"],["Adv. Ag. Incen.","advAgIncen","advAgIncenArrear"]],p=[["TDS","tds"],["PF","pf"],["ESI","esi"],["Loan","loan"],["Advanced","advanced"],["Advance","advance"],["PF Additional","pfAdditional"],["TDS","tdsExtra"]],v=[["Present",a.present],["WeekOff",a.weekOff],["Holiday",a.holiday],["OThrs",a.oThrs],["Tot Abs.",a.totAbs],["Leave",a.leave]],u=n(a.totalEarnings)||c.reduce((s,[,t,x])=>s+n(a[t])+n(a[x]),0),m=n(a.totalDeductions)||p.reduce((s,[,t])=>s+n(a[t]),0),A=c.reduce((s,[,t])=>s+n(a[`${t}Structure`]??a[t]),0),y=c.reduce((s,[,t])=>s+n(a[t]),0),_=c.reduce((s,[,,t])=>s+n(a[t]),0);return e.jsxs("div",{className:"nucork-slip mx-auto bg-white text-black font-sans",children:[e.jsxs("div",{className:"nucork-slip-page",children:[e.jsxs("div",{className:"flex items-start justify-center gap-3",children:[e.jsx("img",{src:h,alt:"Nu-Cork",className:"h-[54px] w-[54px] object-contain"}),e.jsxs("div",{className:"text-center",children:[e.jsx("h1",{className:"text-[22px] leading-none font-normal",children:"Nu-Cork Products Private Limited"}),e.jsx("p",{className:"text-[12px] leading-tight",children:"Plot No. E-370,Phase - 1, RIICO Industrial Area"}),e.jsx("p",{className:"text-[12px] leading-tight",children:"Bhiwadi - 301019,"})]})]}),e.jsx("div",{className:"mt-1 border-t border-dashed border-black"}),e.jsxs("p",{className:"py-1 text-center text-[13px]",children:["Salary Slip for The Month of ",b]}),e.jsx("div",{className:"border-t border-dashed border-black"}),e.jsxs("div",{className:"grid grid-cols-[1fr_1.45fr_1.35fr_1fr] gap-x-5 px-1 py-1 text-[13px] leading-[1.15]",children:[e.jsx(i,{label:"Paycode",value:l("employeeCode")}),e.jsx(i,{label:"EmpName",value:l("employeeName")||l("name")}),e.jsx(i,{label:"Father/Husband Name",value:l("fatherName")}),e.jsx(i,{label:"DOJ",value:f(l("joiningDate"))}),e.jsx(i,{label:"Department",value:l("department")}),e.jsx(i,{label:"",value:""}),e.jsx(i,{label:"Paymode",value:l("paymode")||"Bank Transfer"}),e.jsx(i,{label:"IFSC Code",value:l("ifscCode")}),e.jsx(i,{label:"Designation",value:l("designation")}),e.jsx(i,{label:"ESI No.",value:l("esiNumber")}),e.jsx(i,{label:"Bank A/C",value:l("accountNo")}),e.jsx(i,{label:"PAN No",value:l("panNumber")}),e.jsx(i,{label:"Aadhar No",value:l("aadharNumber")}),e.jsx(i,{label:"UAN No",value:l("uanNumber")}),e.jsx(i,{label:"Bank",value:l("bankName")}),e.jsx("span",{})]}),e.jsxs("div",{className:"grid grid-cols-[55%_27%_18%] border-t border-black text-[13px]",children:[e.jsxs("table",{className:"w-full border-collapse",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{className:"slip-th w-[27%] text-left",children:"Head"}),e.jsx("th",{className:"slip-th text-left",children:"Salary Structure"}),e.jsx("th",{className:"slip-th text-left",children:"Earned"}),e.jsx("th",{className:"slip-th text-left",children:"Arrear"}),e.jsx("th",{className:"slip-th text-left",children:"Total"})]})}),e.jsxs("tbody",{children:[c.map(([s,t,x])=>{const o=n(a[`${t}Structure`]??a[t]),j=n(a[t]),N=n(a[x]);return e.jsxs("tr",{children:[e.jsx("td",{className:"slip-td-label",children:s}),e.jsx("td",{className:"slip-td-num",children:r(o)}),e.jsx("td",{className:"slip-td-num",children:r(j)}),e.jsx("td",{className:"slip-td-num",children:r(N)}),e.jsx("td",{className:"slip-td-num",children:r(j+N)})]},t)}),e.jsxs("tr",{className:"border-t border-black",children:[e.jsx("td",{className:"slip-total-label",children:"Total"}),e.jsx("td",{className:"slip-total-num",children:r(A)}),e.jsx("td",{className:"slip-total-num",children:r(y)}),e.jsx("td",{className:"slip-total-num",children:r(_)}),e.jsx("td",{className:"slip-total-num",children:r(u)})]})]})]}),e.jsxs("table",{className:"w-full border-collapse border-l border-black",children:[e.jsx("thead",{children:e.jsxs("tr",{children:[e.jsx("th",{className:"slip-th text-left",children:"Deduction"}),e.jsx("th",{className:"slip-th text-left",children:"D.Amount"}),e.jsx("th",{className:"slip-th text-left",children:"Total"})]})}),e.jsxs("tbody",{children:[p.map(([s,t],x)=>{const o=n(a[t]);return e.jsxs("tr",{children:[e.jsx("td",{className:"slip-td-label",children:s}),e.jsx("td",{className:"slip-td-num",children:r(o)}),e.jsx("td",{className:"slip-td-num",children:r(o)})]},`${s}-${x}`)}),Array.from({length:Math.max(0,c.length-p.length)}).map((s,t)=>e.jsxs("tr",{children:[e.jsx("td",{className:"slip-td-label",children:" "}),e.jsx("td",{className:"slip-td-num",children:" "}),e.jsx("td",{className:"slip-td-num",children:" "})]},`ded-empty-${t}`)),e.jsxs("tr",{className:"border-t border-black",children:[e.jsxs("td",{className:"slip-total-label leading-none",children:["Total",e.jsx("br",{}),"Deduction"]}),e.jsx("td",{className:"slip-total-num",children:r(m)}),e.jsx("td",{className:"slip-total-num",children:r(m)})]})]})]}),e.jsxs("div",{className:"border-l border-black",children:[e.jsx("div",{className:"slip-th h-[29px]",children:"Attendance Details"}),e.jsx("div",{className:"flex min-h-[335px] flex-col justify-start px-2 pt-4 text-[13px]",children:v.map(([s,t])=>e.jsxs("div",{className:"grid grid-cols-[1fr_60px] py-[6px]",children:[e.jsx("span",{className:"text-right pr-3",children:s}),e.jsx("span",{className:"text-right",children:r(t)})]},s))}),e.jsx("div",{className:"border-t border-black px-2 py-3",children:e.jsxs("div",{className:"grid grid-cols-[1fr_60px] font-semibold",children:[e.jsx("span",{className:"text-right pr-3",children:"Pay Days"}),e.jsx("span",{className:"text-right",children:r(a.payDays)})]})})]})]}),e.jsxs("div",{className:"mt-4 grid grid-cols-2 text-[13px]",children:[e.jsxs("div",{children:["Net Payable : ",r(u-m)]}),e.jsx("div",{className:"text-right",children:"Employee Signature ____________________"})]})]}),e.jsx("style",{children:`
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
      `})]})}export{S as N};
