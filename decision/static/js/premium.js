const cvIcons = {
    dashboard:
        '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',

    studio:
        '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M19 2v5M16.5 4.5h5"/>',

    simulator:
        '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M7 6h10M8 11h1M12 11h1M16 11h1M8 15h1M12 15h1M16 15h1M8 19h1M12 19h5"/>',

    memory:
        '<circle cx="12" cy="12" r="4"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M6 6l3 3M18 6l-3 3M6 18l3-3M18 18l-3-3"/>',

    history:
        '<path d="M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5M12 7v5l3 2"/>',

    risks:
        '<path d="M12 3L2 21h20L12 3zM12 9v5M12 17v1"/>',

    feedback:
        '<path d="M3 12a9 9 0 0 1 15-7l3 3M21 3v5h-5M21 12a9 9 0 0 1-15 7l-3-3M3 21v-5h5"/>',

    settings:
        '<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="3" fill="var(--sidebar)"/><circle cx="16" cy="17" r="3" fill="var(--sidebar)"/>'
};

function cvSvg(content) {
    return `<svg viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">${content}</svg>`;
}

document.querySelectorAll(".nav-item").forEach(button => {
    const icon = button.querySelector(".nav-icon");

    if (icon && cvIcons[button.dataset.page]) {
        icon.innerHTML = cvSvg(cvIcons[button.dataset.page]);
    }
});

function cvInline(text) {
    return escapeHTML(text)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function cvFormatReport(text) {
    const lines = String(text || "").split("\n");

    let html = "";
    let list = "";
    let recommendation = false;

    function closeList() {
        if (list) {
            html += `</${list}>`;
            list = "";
        }
    }

    for (let line of lines) {
        line = line.trim();

        if (!line) {
            closeList();
            continue;
        }

        if (/^#{1,6}\s+/.test(line)) {
            closeList();

            const title = line.replace(/^#{1,6}\s+/, "");

            recommendation =
                title.toLowerCase().includes("recommended decision");

            html += `<h3>${cvInline(title)}</h3>`;
            continue;
        }

        const bullet = /^[-*]\s+/.test(line);
        const numbered = /^\d+\.\s+/.test(line);

        if (bullet || numbered) {
            const type = bullet ? "ul" : "ol";

            if (list !== type) {
                closeList();
                list = type;
                html += `<${type}>`;
            }

            const content = line.replace(
                /^(?:[-*]|\d+\.)\s+/, ""
            );

            html += `<li>${cvInline(content)}</li>`;

        } else {
            closeList();

            html += `
                <p class="${recommendation ? "recommendation" : ""}">
                    ${cvInline(line)}
                </p>`;
        }
    }

    closeList();

    return html;
}

function cvUpgradeReports() {
    document.querySelectorAll(".report:not([data-formatted])")
        .forEach(element => {

            const text = element.textContent.trim();

            element.dataset.formatted = "true";
            element.innerHTML = cvFormatReport(text);
        });
}

const cvObserver = new MutationObserver(() => {
    cvUpgradeReports();
});

cvObserver.observe(document.getElementById("app"), {
    childList: true,
    subtree: true
});

cvUpgradeReports();

riskChart = function(risks) {

    const colors = {
        LOW: "#10b981",
        MEDIUM: "#f6bd42",
        HIGH: "#f97316",
        CRITICAL: "#ef4444"
    };

    const entries = Object.entries(risks.distribution);
    const total = risks.total_decisions || 0;

    let current = 0;
    const segments = [];

    entries.forEach(([key, value]) => {

        if (!value || !total) return;

        const next = current + value / total * 100;

        segments.push(
            `${colors[key]} ${current}% ${next}%`
        );

        current = next;
    });

    const background = segments.length
        ? `conic-gradient(${segments.join(",")})`
        : "var(--soft)";

    return `
        <div class="risk-visual">

            <div class="risk-donut"
                style="background:${background}">

                <div class="risk-inner">
                    <strong>${total}</strong>
                    <span>Decisions</span>
                </div>

            </div>

            <div class="risk-legend">
                ${entries.map(([key, value]) => `
                    <div class="legend-row">
                        <span>
                            <span class="legend-dot"
                                style="background:${colors[key]}">
                            </span>
                            ${escapeHTML(key)}
                        </span>
                        <strong>${value}</strong>
                    </div>
                `).join("")}
            </div>

        </div>`;
};

async function cvDashboard(){
 const marker=app.firstElementChild;
 const [s,m]=await Promise.all([api("/api/dashboard"),api("/api/learning/stats").catch(()=>null)]);
 if(marker && !marker.isConnected)return;
 const n=s.total_decisions, completed=s.completed_decisions;
 const delta=s.revised_total-s.original_total;
 const colors=["#18ab91","#e4b248","#f28352","#dc5163"];
 const levels=["LOW","MEDIUM","HIGH","CRITICAL"];
 let start=0;
 const arcs=levels.map((level,i)=>{
    const end=start+(n?s.distribution[level]*100/n:0);
    const arc=colors[i]+" "+start+"% "+end+"%";
    start=end;return arc;
 });
 const scale=Math.max(1,Math.abs(s.original_total),Math.abs(s.revised_total));
 function bar(label,value,color){
    return `<div class="dxrow"><span>${label}</span><strong>${money(value)}</strong></div>
    <div class="dxtrack"><i style="width:${100*Math.abs(value)/scale}%;background:${value<0?'#da5367':color}"></i></div>`;
 }
 app.innerHTML=`<section id="dx">
 <style>
 #dx{display:grid;gap:18px;min-width:0;font-variant-numeric:tabular-nums;--teal:#09725e}
 body.dark #dx{--teal:#63dfbf}
 #dx .dxrow{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 #dx .dxgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
 #dx .dxpair{display:grid;grid-template-columns:1.25fr 1fr;gap:16px}
 #dx .card{min-width:0;margin:0;padding:22px;overflow-wrap:anywhere}
 #dx h1{font-size:clamp(24px,3vw,32px);letter-spacing:-.04em}
 #dx h2{font-size:17px;letter-spacing:-.02em}
 #dx small{display:block;font-size:13px;line-height:1.55;color:var(--muted)}
 #dx .dxnum{display:block;font-size:clamp(22px,2.1vw,32px);margin:12px 0 6px;letter-spacing:-.04em}
 #dx .dxhero{background:linear-gradient(115deg,#103653,#076f62);color:white;border:none}
 #dx .dxhero small{color:#d5f4ef}
 #dx .dxtrack{height:10px;background:var(--soft);border-radius:12px;overflow:hidden;margin:9px 0 19px}
 #dx .dxtrack i{height:100%;border-radius:12px;display:block}
 #dx .dxbody{margin-top:21px;font-size:14px}
 #dx .dxwheel{width:132px;height:132px;display:grid;place-items:center;border-radius:50%}
 #dx .dxwheel div{width:100px;height:100px;background:var(--surface);display:grid;place-content:center;text-align:center;border-radius:50%;font-size:27px}
 #dx .dxlegend{flex:1;min-width:126px}
 #dx .dxlegend div{margin:9px 0}
 #dx .dxlegend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
 #dx .dxlink{background:none;border:0;color:var(--teal);cursor:pointer;font-weight:650;font-size:14px;padding:6px 0}
 #dx button:focus-visible{outline:3px solid var(--blue)}
 #dx .dxchoice{display:flex;gap:4px;flex-wrap:wrap}
 #dx .dxchoice button{background:transparent;border:0;border-radius:8px;font:inherit;font-size:13px;padding:8px 12px;color:var(--text);cursor:pointer}
 #dx .dxchoice [aria-pressed=true]{background:var(--soft);color:var(--teal);font-weight:700}
 #dx .dxlist{overflow-x:auto}
 @media(max-width:1100px){#dx .dxpair{grid-template-columns:minmax(0,1fr)}}
 @media(max-width:720px){#dx .dxgrid{grid-template-columns:minmax(0,1fr)}#dx .card{padding:16px}#dx{grid-template-columns:minmax(0,1fr)}}
 </style>
 <div class="dxrow"><div><h1>Executive dashboard</h1><small>${n} decisions across ${s.total_clients} clients &middot; All time &middot; INR</small></div>
 <button class="primary-btn" data-go="simulator">Run a simulation</button></div>
 <div class="dxgrid">
 <div class="card dxhero">Actual profit<strong class="dxnum">${completed?money(s.total_actual_profit):'&mdash;'}</strong><small>${completed} completed decisions</small></div>
 <div class="card">Profit at risk<strong class="dxnum">${money(s.potential_profit_erosion)}</strong><small>Projected profit reduction &middot; ${s.pending_decisions} pending</small></div>
 <div class="card">High or critical risk<strong class="dxnum">${s.high_risk_decisions} <small style="display:inline">of ${n}</small></strong><button class="dxlink" data-go="risks">Review risk reports &rarr;</button></div>
 </div>
 <div class="dxpair">
 <div class="card"><h2>Projected profit</h2><small>All saved decisions</small>
 <div class="dxbody">${bar("Original",s.original_total,"#8196cc")}${bar("Revised",s.revised_total,"#15af92")}</div>
 <small>Change in projected profit &nbsp; <strong>${delta>0?"+":""}${money(delta)}</strong></small>
 ${Math.min(s.original_total,s.revised_total)<0?"<small>Bar lengths show absolute values. Red indicates a loss.</small>":""}</div>
 <div class="card"><h2>Risk distribution</h2><div class="dxrow dxbody">
 <div class="dxwheel" style="background:${n?'conic-gradient('+arcs.join(',')+')':'var(--soft)'}"><div><strong>${n}</strong><small>Decisions</small></div></div>
 <div class="dxlegend">${levels.map((l,i)=>`<div class="dxrow"><span><i style="background:${colors[i]}"></i>${l[0]+l.slice(1).toLowerCase()}</span><b>${s.distribution[l]}</b></div>`).join("")}</div></div></div>
 </div>
 <div class="card dxrow"><div><h2>Organisational memory</h2><small>${m?m.submitted_memories+" outcomes submitted to Hindsight &middot; "+m.pending_sync+" awaiting sync":"Learning statistics unavailable"}</small></div>
 <button class="dxlink" data-go="memory">Explore memories &rarr;</button></div>
 <div class="card"><div class="dxrow"><div><h2>Recent decisions</h2><small>Filter the latest five records</small></div>
 <div class="dxchoice">${["All","Pending","Completed"].map(l=>`<button data-status="${l.toUpperCase()}">${l}</button>`).join("")}</div>
 <button class="dxlink" data-go="history">View all &rarr;</button></div>
 <div class="dxlist"></div></div></section>`;
 const root=document.getElementById("dx");
 root.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>navigate(b.dataset.go));
 const buttons=root.querySelectorAll("[data-status]");
 function filter(status){
   buttons.forEach(b=>b.setAttribute("aria-pressed",String(status===b.dataset.status)));
   root.querySelector(".dxlist").innerHTML=table(s.recent.filter(r=>status==="ALL"||r.status===status));
 }
 buttons.forEach(b=>b.onclick=()=>filter(b.dataset.status));
 filter("ALL");
}

pages.dashboard = cvDashboard;

const cvOriginalReport = openReport;

openReport = async function(id) {

    await cvOriginalReport(id);

    const panel = document.getElementById("outcomePanel");

    if (!panel) return;

    const record = await api(
        "/api/decisions/" + encodeURIComponent(id)
    );

    if (!panel.isConnected || record.status !== "COMPLETED") {
        return;
    }

    const variance =
        record.actual_profit - record.revised_profit;

    panel.innerHTML = `
        <div class="row between">
            <h2 class="card-title">Business outcome</h2>
            ${badge(record.status)}
        </div>

        <p class="subtitle">
            Management decision:
            ${escapeHTML(record.management_decision)}
        </p>

        <div class="outcome-grid">
            <div class="outcome-box">
                <small>Projected profit</small>
                <strong>${money(record.revised_profit)}</strong>
            </div>

            <div class="outcome-box">
                <small>Actual profit</small>
                <strong>${money(record.actual_profit)}</strong>
            </div>

            <div class="outcome-box">
                <small>Profit variance</small>
                <strong style="color:${
                    variance >= 0 ? "#10b981" : "#ef4444"
                }">
                    ${variance > 0 ? "+" : ""}${money(variance)}
                </strong>
            </div>
        </div>

        <h3>Lessons learned</h3>

        <div class="notice">
            ${escapeHTML(record.lessons_learned)}
        </div>

        <div class="row between">
            <div class="sync-status" id="cvSyncStatus">
                ${record.memory_synced
                    ? "✓ Submitted to Hindsight"
                    : "Awaiting memory submission"}
            </div>
        </div>`;

    if (!record.memory_synced && document.body.dataset.role === "admin") {

        const button = document.createElement("button");

        button.className = "primary-btn section";
        button.textContent = "Send outcome to Hindsight";

        button.onclick = async () => {

            if (!confirm(
                "Submit this project, financial outcome and lessons to Hindsight Cloud?"
            )) return;

            button.disabled = true;
            button.textContent = "Submitting...";

            try {
                await api(
                    "/api/learning/sync/" +
                    encodeURIComponent(id),
                    {}
                );

                document.getElementById("cvSyncStatus")
                    .textContent = "✓ Submitted to Hindsight";

                button.remove();

            } catch (error) {

                button.disabled = false;
                button.textContent = "Retry submission";

                alert(error.message);
            }
        };

        panel.appendChild(button);
    }
};

navigate("dashboard");
