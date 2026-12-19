(()=>{
const $=s=>app.querySelector(s), esc=escapeHTML;
const css=document.createElement("style");
css.textContent=`
#app .card{min-width:0;overflow-wrap:anywhere}
#app .grid,#app .cv-simulator{align-items:start}
#app .page-heading{flex-wrap:wrap;gap:12px}
#app .cvband{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:16px 0}
.cvband>*{flex:1 1 145px;min-width:0}
.cvband button,.cvband select{width:auto;margin:0}
.cvmetric{padding:16px;border-radius:14px;background:var(--soft);color:var(--text);font-size:13px}
.cvmetric strong{display:block;font-size:clamp(18px,2vw,26px);letter-spacing:-.03em;margin-top:6px;overflow-wrap:anywhere}
.cvmetric.loss strong{color:#bf354d}body.dark .cvmetric.loss strong{color:#ff94a2}
.cvlead{background:linear-gradient(115deg,#113958,#086958);color:#fff;padding:22px;border-radius:16px;line-height:1.6}
.cvlead small{font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:#acf6dc}
.cvlead strong{display:block;font-size:clamp(23px,3vw,32px);font-variant-numeric:tabular-nums}
#app .cvsection{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:18px 0 8px}
#app .cvnote{font-size:13px;line-height:1.6;color:var(--muted)}
#app :is(input,textarea,select,button):focus-visible{outline:3px solid #4895ea;outline-offset:2px}
#app .cvline{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:16px 0;border-bottom:1px solid var(--border)}
.cvline strong{overflow-wrap:anywhere}
body[data-role="analyst"] :is(#cvTransfer,#outcomeForm,.page-heading button[onclick*="studio"]){display:none!important}
@media(max-width:760px){#app .grid,#app .cv-simulator,#app .form-grid,#app .cv-fields{grid-template-columns:minmax(0,1fr)}#app .row{flex-wrap:wrap}#app .card{padding:16px}#app .cvband>*{flex-basis:130px}#app .table-wrap{max-width:100%;overflow:auto}}
@media(prefers-reduced-motion:no-preference){body:not(.cvquiet) #app>.card,body:not(.cvquiet) #app>.grid,body:not(.cvquiet) #app>.cv-simulator{animation:cvappear .22s ease-out}@keyframes cvappear{from{opacity:.6;transform:translateY(4px)}to{opacity:1;transform:none}}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
body.cvquiet *{animation:none!important;transition:none!important}
`;
document.head.append(css);
document.body.classList.toggle("cvquiet",localStorage.getItem("cvquiet")==="1");
const metric=(title,value,loss=false)=>`<div class="cvmetric ${loss?'loss':''}">${esc(title)}<strong>${esc(value)}</strong></div>`;
const options=values=>values.map(v=>`<option>${v}</option>`).join("");
const select=(label,values)=>`<select aria-label="${label}"><option value="">${label}</option>${options(values)}</select>`;
function fields(form){
 for(const el of form.querySelectorAll("input,textarea,select")){
  if(el.previousElementSibling?.tagName==="LABEL"){
   el.id=el.id||"cv_"+el.name;el.previousElementSibling.htmlFor=el.id;
  }
 }
}
pages.studio=()=>{
 projectForm(false);
 $(".page-heading button")?.remove();
 const form=$("#projectForm"), result=$("#result");
 fields(form);
 form.querySelector(".form-grid")?.insertAdjacentHTML("beforebegin",'<h3 class="cvsection">02 / Pricing in INR</h3>');
 form.insertAdjacentHTML("afterbegin",'<h3 class="cvsection">01 / Client and scope</h3>');
 const preview=()=>{
  const vals=["revenue","base_cost","additional_cost","additional_fee"].map(k=>form.elements.namedItem(k));
  if(vals.some(e=>!e.value||!e.checkValidity())){
   result.innerHTML='<div class="cvlead"><small>Decision preview</small><h2>How will the scope change affect profit?</h2>Enter the four amounts for a local calculation.</div><h3 class="cvsection">Before you submit</h3><p class="cvnote">Check the client, added scope and proposed fee. Analyze &amp; save sends the project to Hindsight and stores the decision locally.</p>';return;
  }
  const [r,b,c,f]=vals.map(e=>Number(e.value)),profit=r-b+f-c;
  result.innerHTML=`<div class="cvlead"><small>Revised profit / local preview</small><strong>${money(profit)}</strong>Revised margin ${(profit/(r+f)*100).toFixed(2)}%</div>
  <div class="cvband">${metric("Original profit",money(r-b))}${metric("Change in profit",money(f-c),f<c)}</div>
  <h3>Negotiation target</h3><div class="cvline">Fee needed to preserve original profit <strong>${money(c)}</strong></div>
  <div class="cvline">Remaining gap <strong>${money(Math.max(c-f,0))}</strong></div>
  <p class="cvnote section">Preview only. Analyze &amp; save sends these details to Hindsight for evidence and a recommendation.</p>`;
 };
 form.addEventListener("input",preview);
 $("#sampleButton").addEventListener("click",preview);
 form.addEventListener("submit",()=>{for(const e of form.elements)if(e.tagName!=="BUTTON")e.readOnly=true;},true);
 const submit=form.onsubmit;
 form.onsubmit=async e=>{try{await submit(e);}finally{for(const field of form.elements)field.readOnly=false;}};
 form.addEventListener("focusin",()=>{if(!result.querySelector(".report"))preview();});preview();queueMicrotask(preview);
};
const simulate=pages.simulator;
pages.simulator=()=>{
 simulate();
 const fee=$("#cvFee"),extra=$("#cvExtra");
 $("#cvTransfer").insertAdjacentHTML("beforebegin",'<div class="cvband"><button class="icon-btn" id="cvZero">No extra fee</button><button class="icon-btn" id="cvCover">Cover added cost</button></div><div class="cvnote" id="cvGap" aria-live="polite"></div>');
 function refresh(){const gap=extra.valueAsNumber-fee.valueAsNumber;
 $("#cvGap").textContent=!Number.isFinite(gap)||!fee.validity.valid||!extra.validity.valid?"Check the fee and cost.":gap>0?money(gap)+" of added cost remains uncovered.":gap<0?money(-gap)+" above the added cost.":"Added cost fully covered.";}
 $("#cvZero").onclick=()=>{fee.value=0;fee.dispatchEvent(new Event("input",{bubbles:true}));};
 $("#cvCover").onclick=()=>{fee.value=extra.value;fee.dispatchEvent(new Event("input",{bubbles:true}));};
 $(".cv-simulator").addEventListener("input",refresh);
 app.addEventListener("click",function onClick(){if(!extra.isConnected){app.removeEventListener("click",onClick);return;}queueMicrotask(()=>{if(extra.isConnected)refresh();});});
 refresh();
};
function collection(title,desc,records,pending=false){
 app.innerHTML=heading(title,desc)+`<section class="card"><div class="cvband"><input aria-label="Search decisions" placeholder="Client or scope" id="cvFind">${select("All risks",["LOW","MEDIUM","HIGH","CRITICAL"])}${pending?'':select("All statuses",["PENDING","COMPLETED"])}<button class="icon-btn" id="cvReset">Clear filters</button></div><div id="cvCount" role="status" class="cvnote"></div><div id="records"></div><div class="cvband"><button class="icon-btn" id="cvPrev">Previous</button><button class="icon-btn" id="cvNext">Next</button></div></section>`;
 const find=$("#cvFind"),[risk,status]=app.querySelectorAll("select");
 let offset=0;
 function draw(){
  const rows=records.filter(r=>(!risk.value||r.risk_level===risk.value)&&(!status?.value||r.status===status.value)&&[r.client,r.description,r.status,r.risk_level].join(" ").toLowerCase().includes(find.value.trim().toLowerCase()));
  $("#cvCount").textContent=rows.length?(offset+1)+" to "+Math.min(rows.length,offset+10)+" of "+rows.length+" decisions":"No matching decisions";
  $("#records").innerHTML=table(rows.slice(offset,offset+10));
  $("#cvPrev").disabled=!offset;$("#cvNext").disabled=offset+10>=rows.length;
  $("#cvPrev").parentElement.style.display=rows.length>10?"flex":"none";
 }
 for(const ctrl of [find,risk,status])if(ctrl)ctrl.oninput=()=>{offset=0;draw();};
 $("#cvPrev").onclick=()=>{offset-=10;draw();};$("#cvNext").onclick=()=>{offset+=10;draw();};
 $("#cvReset").onclick=()=>{find.value=risk.value="";if(status)status.value="";offset=0;draw();};
 draw();
}
for(const page of ["history","feedback","risks"])pages[page]=async()=>{
 const marker=app.firstElementChild;
 const rows=await api("/api/decisions");
 if(!marker?.isConnected)return;
 const pending=rows.filter(r=>r.status==="PENDING");
 if(page==="feedback")return collection("Feedback Centre","Open a pending report to record the final figures and lessons learned.",pending,true);
 if(page==="history")return collection("Decision History","Search all saved decisions or filter by risk and outcome.",rows);
 const high=rows.filter(r=>["HIGH","CRITICAL"].includes(r.risk_level));
 const gap=pending.reduce((sum,r)=>sum+Math.max(0,r.original_profit-r.revised_profit),0);
 const distribution=Object.fromEntries(["LOW","MEDIUM","HIGH","CRITICAL"].map(k=>[k,rows.filter(r=>r.risk_level===k).length]));
 collection("Risk Intelligence","Review risk across the portfolio. Filters below apply to the decision list.",rows);
 $(".card").insertAdjacentHTML("beforebegin",`<div class="cvband">${metric("High or critical",high.length+" of "+rows.length)}${metric("Pending at high risk",high.filter(x=>x.status==="PENDING").length)}${metric("Profit at risk / all pending",money(gap),gap>0)}</div>
 <div class="card"><h2 class="card-title">Portfolio risk</h2>${rows.length?riskChart({distribution,total_decisions:rows.length}):"No decisions yet"}</div><h3 class="cvsection">Decision list</h3>`);
};
pages.settings=async()=>{
 const marker=app.firstElementChild;
 const [me,h]=await Promise.all([api("/auth/me"),api("/api/health")]);
 if(!marker?.isConnected)return;
 const line=(k,v)=>`<div class="cvline"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
 app.innerHTML=heading("Settings","Account, display and local services.")+`<div class="grid">
 <section class="card"><h2>Account</h2>${line("Signed in as",me.name)}${line("Access",me.role)}${line("Session ends",new Date(me.expires*1000).toLocaleString())}
 <h3 class="cvsection">Display</h3><div class="cvband"><button id="cvLight" class="icon-btn">Switch theme</button><button id="cvMotion" class="icon-btn"></button></div></section>
 <section class="card"><h2>Workspace</h2>${line("Backend",h.status)}${line("Version",h.version)}${line("Storage",h.database)}${line("Memory bank",h.memory_bank)}
 <div class="cvband">${me.role==="admin"?'<a href="/docs" target="_blank" rel="noopener">API documentation</a><a href="/api/admin/audit" target="_blank" rel="noopener">Audit log</a>':""}
 <a href="http://127.0.0.1:8080" target="_blank" rel="noopener">Data ingestion</a></div></section></div>`;
 $("#cvLight").onclick=()=>document.getElementById("themeButton").click();
 const motion=$("#cvMotion");
 const update=()=>motion.textContent=document.body.classList.contains("cvquiet")?"Allow motion":"Reduce motion";
 motion.onclick=()=>{localStorage.setItem("cvquiet",document.body.classList.toggle("cvquiet")?"1":"0");update();};update();
};
const report=openReport;
openReport=async id=>{
 await report(id);
 const form=$("#outcomeForm");if(!form)return;
 fields(form);
 const note=document.createElement("div");note.className="cvmetric";note.setAttribute("role","status");
 form.before(note);
 const refresh=()=>{
  const r=form.elements.namedItem("actual_revenue"),c=form.elements.namedItem("actual_cost");
  note.textContent=r.value&&c.value&&r.validity.valid&&c.validity.valid?"Actual profit: "+money(r.valueAsNumber-c.valueAsNumber):"Enter final revenue and cost to preview actual profit.";
 };
 form.oninput=refresh;refresh();
};
})();
