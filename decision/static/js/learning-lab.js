(()=>{
addNavigationItem("lab","Learning Lab",'<path d="M3 20h18M5 16l5-6 4 3 6-9M15 4h5v5"/>',"dashboard");
const esc=escapeHTML;
const style=document.createElement("style");
style.textContent=`
#lab{display:grid;min-width:0;gap:16px;grid-template-columns:minmax(0,1fr)}
#lab .card{margin:0;padding:20px;line-height:1.55}
#lab h2{font-size:18px;margin:0 0 6px}
#lab h3{font-size:16px;margin:8px 0}
#lab .note,#lab small{color:var(--muted);font-size:13px;line-height:1.6}
#lab .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:14px}
#lab .inset{padding:16px;border:1px solid var(--border);background:var(--soft);border-radius:13px;overflow-wrap:anywhere}
#lab .inset+ .inset:not(.pair .inset){margin-top:12px}
#lab .tabs{display:flex;gap:6px;flex-wrap:wrap}
#lab .tabs button{border:1px solid var(--border);border-radius:9px;padding:10px 14px;color:var(--text);background:var(--surface);cursor:pointer}
#lab .tabs button[aria-pressed=true]{background:var(--primary);color:white}
#lab .trail{padding:0 0 18px 16px;border-left:2px solid var(--primary);margin:12px 0}
#lab summary{cursor:pointer;font-weight:600;margin:10px 0}
#lab details{overflow-wrap:anywhere}
#lab .pane{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
#lab button:focus-visible{outline:3px solid #428bea}
#lab select{width:100%;min-width:0;text-overflow:ellipsis}
#lab .tag{color:var(--muted);font-size:11px;letter-spacing:.1em;font-weight:700;text-transform:uppercase}
#lab .primary-btn{margin-top:12px}
#lab .action{border-left:4px solid var(--primary)}
#learnEntry{display:flex;align-items:center;gap:14px;justify-content:space-between;flex-wrap:wrap;border-left:4px solid var(--primary)}
`;
document.head.append(style);
const observer=new MutationObserver(()=>{
 const dx=document.querySelector("#dx");
 if(dx&&!dx.querySelector("#learnEntry")){
  const grid=dx.querySelector(".dxgrid");
  if(!grid)return;
  grid.insertAdjacentHTML("afterend",'<section class="card" id="learnEntry"><div><h2>What changed after earlier decisions?</h2><small>Compare the same quote with and without past outcomes.</small></div><button class="dxlink">Open Learning Lab &rarr;</button></section>');
  dx.querySelector("#learnEntry button").onclick=()=>navigate("lab");
 }
});
observer.observe(app,{childList:true});
const date=v=>new Date(v).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
const signed=x=>(x>0?"+":"")+money(x);
const label=r=>r.client+" / "+date(r.created_at)+" / "+r.id.slice(0,6);
const options=rows=>rows.map(r=>`<option value="${esc(r.id)}">${esc(label(r))}</option>`).join("");
const stats=r=>`<small>${r.completed} completed &middot; ${r.met} met or exceeded original profit ${r.completed?"("+Math.round(100*r.met/r.completed)+"%)":""} &middot; ${r.below} below target</small><p>Actual minus revised projection: ${r.completed?signed(r.variance):"No outcome"}</p>`;
const base="/api/learning-lab/";
pages.lab=async()=>{
 const marker=app.firstElementChild;
 const [d,user]=await Promise.all([api(base+"overview"),api("/auth/me")]);
 if(!marker?.isConnected)return;
 const write=["admin","manager"].includes(user.role);
 const done=d.rows.filter(r=>r.status==="COMPLETED"&&r.actual_profit!=null);
 const count=d.patterns.filter(p=>p.repeated_shortfall).length;
 const screens=["Compare","Patterns","Evaluate","Timeline"];
 app.innerHTML=`<div id="lab"><div class="cvlead"><small>Organisational learning</small><h1>Learning Lab</h1><p>${done.length} completed &middot; ${done.filter(r=>r.alignment).length} reviewed &middot; ${count} repeated shortfall patterns</p></div>
 <div class="tabs">${screens.map(x=>`<button>${x}</button>`).join("")}</div><div id="bodyLab"></div></div>`;
 const lab=document.getElementById("lab");
 function show(tab){
  lab.querySelectorAll(".tabs button").forEach(b=>b.setAttribute("aria-pressed",String(b.textContent===tab)));
  const pane=document.createElement("div");pane.className="pane";lab.querySelector("#bodyLab").replaceChildren(pane);
  const $=s=>pane.querySelector(s);
  if(!d.rows.length){pane.innerHTML='<div class="card">Save a decision in AI Decision Studio to begin.</div>';return;}
  if(tab==="Compare"){
   if(!write){pane.innerHTML='<div class="card">Managers and admins can run live comparisons. Use Patterns, Evaluate or Timeline to review recorded results.</div>';return;}
   pane.innerHTML=`<div class="card"><h2>Same figures, different context</h2><label>Saved decision<select>${options(d.rows)}</select></label>
   <div id="scope"></div><p class="note">This sends the selected client and scope to Hindsight for fresh recall. Both sides use the same local pricing rules. The right side adds linked cases. This is a replay with current knowledge, not a second AI prediction.</p>
   <button class="primary-btn">Compare with Hindsight</button></div><div class="pane" role="status"></div>`;
   const picker=$("select"),button=$("button"),out=$("[role=status]");
   picker.value=(d.rows.find(r=>r.status==="PENDING")||d.rows[0]).id;
   function preview(){
    const r=d.rows.find(x=>x.id===picker.value);out.innerHTML="";
    $("#scope").innerHTML=`<p>${esc(r.description)}</p><div class="cvband"><div class="cvmetric">Original profit<strong>${money(r.original_profit)}</strong></div><div class="cvmetric">Revised profit<strong>${money(r.revised_profit)}</strong></div></div>`;
   }
   picker.onchange=preview;preview();
   button.onclick=async()=>{
    picker.disabled=button.disabled=true;out.textContent="Checking source documents against completed decisions...";
    try{
     const x=await api(base+"compare/"+encodeURIComponent(picker.value),{});
     if(!out.isConnected)return;
     const r=x.result;
     out.innerHTML=`<div class="pair"><section class="card"><div class="tag">01 / Figures only</div><h2>${esc(x.finance.risk_level)} risk</h2>${esc(r.base)}</section>
     <section class="card action"><div class="tag">02 / Figures + recalled outcomes</div><h2>${esc(r.strength)}</h2>${esc(r.advice)}</section></div>
     <div class="card"><h2>Evidence check</h2>${x.retrieved} memories retrieved &middot; ${x.cases.length} linked cases &middot; ${r.met} met target &middot; ${r.missed} below
     <p class="note">Group: ${esc(x.category)}. Only different completed decisions in this cost group with an exact Hindsight document link count. One or two cases are limited. Three or more on the same side of target form a consistent sample. Mixed results override both. These labels describe evidence, not probabilities.</p>
     ${x.cases.length?'<label>Replay by outcome date<input type="range" min="0" max="'+(x.progress.length-1)+'" value="'+(x.progress.length-1)+'"></label><div id="replay" class="inset"></div>':'<p>No comparable linked outcome. Verify source IDs or record an outcome before relying on precedent.</p>'}
     ${x.cases.map(c=>`<details><summary>[${esc(c.label)}] ${esc(c.client)} &middot; ${date(c.updated_at)} &middot; ${money(c.actual_profit)} actual</summary>
     <p>Original target ${money(c.original_profit)}. Management decision: ${esc(c.management_decision)}</p><p>Recorded lesson: ${esc(c.lessons_learned)}</p><p>Hindsight excerpt: ${esc(c.quote)}</p><small>${esc(c.source)}</small></details>`).join("")}
     <details><summary>Other context, excluded from case counts (${x.context.length} shown)</summary>${x.context.map(c=>`<p>${esc(c.text)}</p><small>${esc(c.reason)} &middot; ${esc(c.source)}</small>`).join("")}</details>
     <p class="note">Review project differences, costs and dates before acting. Results cannot establish that following advice caused a profit change.</p></div>`;
     const slider=$("input[type=range]");
     if(slider){slider.oninput=()=>{const i=Number(slider.value);$("#replay").textContent=x.progress[i].included+" cases included / "+x.progress[i].strength+" / "+x.progress[i].advice;};slider.oninput();}
    }catch(err){out.textContent=err.message;}finally{picker.disabled=button.disabled=false;}
   };
  }else if(tab==="Patterns"){
   pane.innerHTML=`<div class="card"><h2>Recurring scope changes</h2><p class="note">At least two decisions with the same cost coverage. A repeated shortfall requires two completed cases below original profit. Pending amounts are exposure only.</p>
   ${d.patterns.map(p=>`<div class="trail"><h3>${esc(p.label)} &middot; ${p.repeated_shortfall?"Repeated shortfall":"Recurring exposure"}</h3>${stats(p)}<p>${money(p.exposed)} uncovered on pending work</p><small>${esc(p.clients.join(", "))}</small><details><summary>Records</summary>${d.rows.filter(q=>p.ids.includes(q.id)).map(q=>"<p>"+esc(label(q))+" / "+esc(q.status)+"</p>").join("")}</details></div>`).join("")||"<p>Not enough comparable changes yet.</p>"}</div>
   <div class="pair">${[["Management actions",d.strategies],["Client history",d.profiles]].map(([h,rows])=>`<section class="card"><h2>${h}</h2>${rows.map(r=>`<div class="trail"><b>${esc(r.action||r.client)}</b>${stats(r)}</div>`).join("")||"No completed cases."}</section>`).join("")}</div>`;
  }else if(tab==="Evaluate"){
   if(!done.length){pane.innerHTML='<div class="card">Record a completed outcome in Feedback Centre first.</div>';return;}
   pane.innerHTML=`<div class="card"><h2>Review a recommendation</h2><label>Completed decision<select>${options(done)}</select></label><div id="eval"></div></div>`;
   const choice=$("select");
   choice.onchange=async()=>{
    const key=choice.value,area=$("#eval");area.textContent="Loading...";
    try{
     const r=await api("/api/decisions/"+encodeURIComponent(key));
     if(choice.value!==key)return;
     const saved=done.find(c=>c.id===key);
     area.innerHTML=`<div class="cvband">${[["Original",r.original_profit],["Projected",r.revised_profit],["Actual",r.actual_profit],["Actual minus projected",r.actual_profit-r.revised_profit]].map(([k,v])=>'<div class="cvmetric">'+k+'<strong>'+money(v)+'</strong></div>').join("")}</div>
     <h3>${esc(r.management_decision)}</h3><p>${esc(r.lessons_learned)}</p>
     <details open><summary>Original AI recommendation</summary><div style="white-space:pre-wrap">${esc(r.ai_recommendation)}</div></details>
     <div id="saved" class="inset">${saved.alignment?esc(saved.alignment+" / "+saved.actor+" / "+saved.comment):"No human assessment yet."}</div>
     ${write?'<form><label>Was the advice followed?<select required><option value="">Choose an assessment</option><option>Followed</option><option>Partly followed</option><option>Not followed</option><option>Unclear</option></select></label><label>Evidence for your assessment<textarea maxlength="500" required></textarea></label><button class="primary-btn">Save local review</button><p role="status"></p></form>':""}`;
     const form=$("form");if(form)form.onsubmit=async ev=>{
      ev.preventDefault();const b=form.querySelector("button"),msg=form.querySelector("p");b.disabled=true;choice.disabled=true;
      try{
       const alignment=form.querySelector("select").value,comment=form.querySelector("textarea").value.trim();
       await api(base+"review/"+encodeURIComponent(key),{alignment,comment});
       Object.assign(saved,{alignment,comment,actor:user.name});$("#saved").textContent=alignment+" / "+user.name+" / "+comment;
       lab.querySelector(".cvlead p").textContent=done.length+" completed / "+done.filter(x=>x.alignment).length+" reviewed / "+count+" repeated shortfall patterns";
       msg.textContent="Review saved locally. The original decision is unchanged.";form.reset();
      }catch(err){msg.textContent=err.message;}finally{b.disabled=false;choice.disabled=false;}
     };
    }catch(err){area.textContent=err.message;}
   };choice.onchange();
  }else{
   pane.innerHTML=`<div class="card"><h2>Learning timeline</h2><p class="note">Newest first. Submission status is current. Event dates come from local records.</p>
   ${d.timeline.map(t=>`<div class="trail"><div class="tag">${date(t.at)} / ${t.kind} / ${esc(t.id.slice(0,6))}</div><h3>${esc(t.client)} &middot; ${money(t.amount)}</h3><p>${esc(t.note)}</p><small>${t.kind==="Outcome"?(t.submitted?"Marked submitted to Hindsight":"Awaiting submission"):"Revised profit forecast"}</small></div>`).join("")}</div>`;
  }
 }
 lab.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>show(b.textContent));
 show(write?"Compare":"Patterns");
};
})();
