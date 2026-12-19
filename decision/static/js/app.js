const app = document.getElementById("app");

const money = value =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(value);

function escapeHTML(value) {
    const element = document.createElement("div");
    element.textContent = String(value ?? "");
    return element.innerHTML
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

async function api(url, data) {
    const response = await fetch(url, data === undefined ? {} : {
        method: "POST",
        headers: {"Content-Type": "application/json","X-CV-Request":"1"},
        body: JSON.stringify(data)
    });

    if(response.status===401) location.replace("/login");
    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            typeof result.detail === "string"
            ? result.detail
            : "Please check the entered values."
        );
    }

    return result;
}

function heading(title, description) {
    return `
    <div class="page-heading row between">
        <div>
            <h1 class="page-title">${title}</h1>
            <p class="subtitle">${description}</p>
        </div>
        <button class="primary-btn" onclick="navigate('studio')">
            + New analysis
        </button>
    </div>`;
}

function stat(title, value, icon, color, description) {
    return `
    <div class="card stat">
        <div class="row between">
            <span class="stat-label">${title}</span>
            <span class="stat-icon ${color}">${icon}</span>
        </div>
        <div class="stat-value">${value}</div>
        <div class="stat-info">${description}</div>
    </div>`;
}

function bar(label, value, maximum, color, display) {
    const percent = maximum > 0
        ? Math.min(100, Math.abs(value) / maximum * 100)
        : 0;

    return `
    <div class="row between">
        <span class="subtitle">${label}</span>
        <strong>${display}</strong>
    </div>
    <div class="progress">
        <div class="progress-fill"
             style="width:${percent}%;background:${color}">
        </div>
    </div>`;
}

function badge(value) {
    return `<span class="badge ${escapeHTML(value)}">
        ${escapeHTML(value)}
    </span>`;
}

function table(records) {
    if (!records.length) {
        return '<div class="empty">No matching decisions yet.</div>';
    }

    return `
    <div class="table-wrap">
    <table>
        <thead>
            <tr>
                <th>Client</th>
                <th>Revenue</th>
                <th>Original profit</th>
                <th>Revised profit</th>
                <th>Risk</th>
                <th>Status</th>
                <th>Report</th>
            </tr>
        </thead>
        <tbody>
            ${records.map(r => `
            <tr>
                <td><strong>${escapeHTML(r.client)}</strong></td>
                <td>${money(r.revenue)}</td>
                <td>${money(r.original_profit)}</td>
                <td>${money(r.revised_profit)}</td>
                <td>${badge(r.risk_level)}</td>
                <td>${badge(r.status)}</td>
                <td>
                    <button class="link"
                     data-report="${escapeHTML(r.id)}">
                        View →
                    </button>
                </td>
            </tr>`).join("")}
        </tbody>
    </table>
    </div>`;
}

function riskChart(risks) {
    const colors = {
        LOW: "#10b981",
        MEDIUM: "#eab308",
        HIGH: "#f97316",
        CRITICAL: "#ef4444"
    };

    return Object.entries(risks.distribution)
        .map(([key, value]) =>
            bar(key, value, risks.total_decisions, colors[key], value)
        ).join("");
}

async function dashboard() {
    const stats = await api("/api/dashboard");

    const decisions = stats.recent;
    const risks = stats;

    const original = stats.original_total;
    const revised = stats.revised_total;

    const max = Math.max(
        Math.abs(original),
        Math.abs(revised),
        Math.abs(stats.total_actual_profit),
        1
    );

    app.innerHTML = `
    ${heading(
        "Executive Dashboard",
        "Monitor profitability, business risks and organisational decisions."
    )}

    <div class="stats">
        ${stat("Total decisions",
            stats.total_decisions, "▦", "blue",
            stats.total_clients + " clients")}

        ${stat("Profit at risk",
            money(stats.potential_profit_erosion), "₹", "orange",
            "Across pending decisions")}

        ${stat("High-risk decisions",
            stats.high_risk_decisions, "△", "red",
            "High and critical classifications")}

        ${stat("Actual profit",
            money(stats.total_actual_profit), "↗", "green",
            stats.completed_decisions + " completed decisions")}
    </div>

    <div class="grid">
        <div class="card">
            <h2 class="card-title">Profitability overview</h2>
            <p class="subtitle">
                Projected totals across saved analyses.
                Actual profit covers completed decisions.
            </p>

            <div class="chart">
                ${bar("Original expected profit",
                    original, max, "#3878ef", money(original))}

                ${bar("Revised expected profit",
                    revised, max, "#e98a27", money(revised))}

                ${bar("Realised profit",
                    stats.total_actual_profit, max,
                    "#10b981", money(stats.total_actual_profit))}
            </div>

            <p class="subtitle">
                Bar lengths represent absolute amounts.
                Multiple scenarios can include the same project.
            </p>
        </div>

        <div class="card">
            <h2 class="card-title">Risk distribution</h2>
            <p class="subtitle">Across all saved decisions</p>
            <div class="chart">${riskChart(risks)}</div>
        </div>
    </div>

    <div class="card">
        <div class="row between">
            <div>
                <h2 class="card-title">Recent decisions</h2>
                <p class="subtitle">
                    ${stats.pending_decisions} awaiting outcomes
                </p>
            </div>

            <button class="link" onclick="navigate('history')">
                View all →
            </button>
        </div>

        ${table(decisions.slice(0, 5))}
    </div>`;
}

function projectForm(simulator = false) {
    app.innerHTML = `
    ${heading(
        simulator ? "Financial Simulator" : "AI Decision Studio",
        simulator
        ? "Evaluate pricing changes without saving a decision."
        : "Combine financial analysis with organisational memory."
    )}

    <div class="grid">
        <div class="card">
            <h2 class="card-title">Project information</h2>

            <form id="projectForm" class="section">

                <label>Client name</label>
                <input name="client" required maxlength="150"
                       placeholder="XYZ Solutions">

                <label>Requested changes</label>
                <textarea name="description" required
                    maxlength="2000" rows="4"
                    placeholder="Describe the business decision"></textarea>

                <div class="form-grid">
                    <div>
                        <label>Contract value (₹)</label>
                        <input name="revenue" type="number"
                               min="1" max="1000000000000"
                               required>
                    </div>

                    <div>
                        <label>Base cost (₹)</label>
                        <input name="base_cost" type="number"
                               min="0" max="1000000000000"
                               required>
                    </div>

                    <div>
                        <label>Additional cost (₹)</label>
                        <input name="additional_cost" type="number"
                               min="0" max="1000000000000"
                               required>
                    </div>

                    <div>
                        <label>Additional fee (₹)</label>
                        <input name="additional_fee" type="number"
                               value="0" min="0" max="1000000000000"
                               required>
                    </div>
                </div>

                <div class="row">
                    <button class="primary-btn" type="submit">
                        ${simulator ? "Calculate impact" : "Analyze & save"}
                    </button>

                    <button class="icon-btn" type="button"
                            id="sampleButton">
                        Load sample
                    </button>
                </div>

                <p class="subtitle section">
                    ${simulator
                    ? "Uses local financial calculations."
                    : "Sends project information to Hindsight Cloud and saves the analysis locally."}
                </p>

            </form>
        </div>

        <div class="card" id="result">
            <h2 class="card-title">Decision insights</h2>
            <div class="empty">
                Enter project details to generate your analysis.
            </div>
        </div>
    </div>`;

    const form = document.getElementById("projectForm");
    const result = document.getElementById("result");

    document.getElementById("sampleButton").onclick = () => {
        const data = {
            client: "XYZ Solutions",
            description: "Additional payment integration and reporting without revised pricing.",
            revenue: 600000,
            base_cost: 420000,
            additional_cost: 100000,
            additional_fee: 0
        };

        Object.entries(data).forEach(([key, value]) => {
            form.elements[key].value = value;
        });
    };

    form.onsubmit = async event => {
        event.preventDefault();

        const button = form.querySelector('[type="submit"]');
        button.disabled = true;

        const data = Object.fromEntries(new FormData(form));

        ["revenue", "base_cost",
         "additional_cost", "additional_fee"].forEach(key => {
            data[key] = Number(data[key]);
        });

        result.innerHTML = `
            <div class="notice">
                ${simulator
                ? "Calculating financial impact..."
                : "Retrieving historical memories and generating recommendations..."}
            </div>`;

        try {
            const response = await api(
                simulator
                ? "/api/financial-analysis"
                : "/api/analyze",
                data
            );

            const f = simulator
                ? response
                : response.financial_analysis;

            result.innerHTML = financialReport(f);

            if (!simulator) {
                result.innerHTML += `
                    <div class="notice">
                        ${response.memory_count} memories retrieved
                    </div>
                    <h3>AI Recommendation</h3>
                    <div class="report section">${
                        escapeHTML(response.ai_recommendation)
                    }</div>
                    <button class="primary-btn section"
                        data-report="${escapeHTML(response.decision_id)}">
                        Open full report
                    </button>`;
            }

        } catch (error) {
            result.innerHTML = `
                <div class="notice error">
                    ${escapeHTML(error.message)}
                </div>`;
        } finally {
            button.disabled = false;
        }
    };
}

function financialReport(f) {
    return `
    <div class="row between">
        <h2 class="card-title">Financial impact</h2>
        ${badge(f.risk_level)}
    </div>

    <div class="notice">
        <p>Original profit</p>
        <h2>${money(f.original_profit)}</h2>

        <br>

        <p>Revised profit</p>
        <h2>${money(f.revised_profit)}</h2>
    </div>

    <div class="memory-item">
        <strong>Profit reduction</strong>
        <p>${f.profit_reduction_percentage === null
            ? "N/A"
            : f.profit_reduction_percentage + "%"}</p>
    </div>

    <div class="memory-item">
        <strong>Profit margin</strong>
        <p>${f.original_margin}% → ${f.revised_margin}%</p>
    </div>

    <div class="memory-item">
        <strong>Uncovered cost</strong>
        <p>${money(f.uncovered_cost)}</p>
    </div>

    <div class="memory-item">
        <strong>Total fee to preserve profit</strong>
        <p>${money(f.fee_to_preserve_profit)}</p>
    </div>

    <div class="memory-item">
        <strong>Total fee to preserve margin</strong>
        <p>${f.fee_to_preserve_margin === null
            ? "Unavailable"
            : money(f.fee_to_preserve_margin)}</p>
    </div>`;
}

async function historyPage(feedback = false) {
    let records = await api("/api/decisions");

    if (feedback) {
        records = records.filter(r => r.status === "PENDING");
    }

    app.innerHTML = `
    ${heading(
        feedback ? "Feedback Centre" : "Decision History",
        feedback
        ? "Select a pending decision to record its actual outcome."
        : "Search and review previous business decisions."
    )}

    <div class="card">
        <input id="search"
               placeholder="Search by client, risk or status...">
        <div id="records">${table(records)}</div>
    </div>`;

    document.getElementById("search").oninput = event => {
        const query = event.target.value.toLowerCase();

        const filtered = records.filter(r =>
            [r.client, r.risk_level, r.status, r.description]
            .join(" ").toLowerCase().includes(query)
        );

        document.getElementById("records").innerHTML =
            table(filtered);
    };
}

async function openReport(id) {
    const r = await api("/api/decisions/" + encodeURIComponent(id));

    app.innerHTML = `
    ${heading("Decision Report", escapeHTML(r.client))}

    <div class="row">
        <button class="icon-btn" onclick="navigate('history')">
            ← History
        </button>

        <button class="primary-btn" onclick="window.print()">
            Print / Save PDF
        </button>
    </div>

    <div class="grid section">
        <div class="card">
            <h2 class="card-title">AI Recommendation</h2>
            <p class="subtitle">${escapeHTML(r.description)}</p>

            <div class="report section">${
                escapeHTML(r.ai_recommendation)
            }</div>
        </div>

        <div class="card">
            ${financialReport(r.financial_analysis)}
        </div>
    </div>

    <div class="card">
        <details>
            <summary>
                Historical evidence (${r.memory_count})
            </summary>
            ${r.historical_evidence.map(item => `
                <div class="memory-item">
                    <p>${escapeHTML(item.text)}</p>
                    <small class="subtitle">
                        ${escapeHTML(item.source || item.memory_id || "")}
                    </small>
                </div>
            `).join("")}
        </details>
    </div>

    <div class="card section" id="outcomePanel"></div>`;

    const panel = document.getElementById("outcomePanel");

    if (r.status === "COMPLETED") {
        panel.innerHTML = `
            <h2 class="card-title">Actual outcome</h2>
            <div class="notice">
                ${escapeHTML(r.management_decision)}
                <h2>${money(r.actual_profit)}</h2>
            </div>
            <p>${escapeHTML(r.lessons_learned)}</p>`;
    } else {
        panel.innerHTML = `
        <h2 class="card-title">Record actual outcome</h2>

        <form id="outcomeForm" class="section">

            <label>Management decision</label>

            <select name="management_decision">
                <option>APPROVED</option>
                <option>REJECTED</option>
                <option>RENEGOTIATED</option>
                <option>DEFERRED</option>
            </select>

            <div class="form-grid">
                <div>
                    <label>Actual revenue (₹)</label>
                    <input name="actual_revenue"
                           type="number" min="0" required>
                </div>

                <div>
                    <label>Actual cost (₹)</label>
                    <input name="actual_cost"
                           type="number" min="0" required>
                </div>
            </div>

            <label>Lessons learned</label>
            <textarea name="lessons_learned"
                      rows="4" minlength="3"
                      maxlength="3000" required></textarea>

            <button class="primary-btn">
                Save outcome
            </button>

            <p class="subtitle section">
                Outcomes are saved locally and can be recorded once.
            </p>
        </form>`;

        document.getElementById("outcomeForm").onsubmit =
        async event => {
            event.preventDefault();

            if (!confirm("Confirm these final outcome details?")) return;

            const data = Object.fromEntries(
                new FormData(event.target)
            );

            data.actual_revenue = Number(data.actual_revenue);
            data.actual_cost = Number(data.actual_cost);

            try {
                await api(
                    "/api/decisions/" + encodeURIComponent(id) + "/outcome",
                    data
                );

                await openReport(id);
            } catch (error) {
                alert(error.message);
            }
        };
    }

    window.scrollTo(0, 0);
}

function memoryPage() {
    app.innerHTML = heading("Memory Explorer","Search Hindsight and trace each result to its source.") + `
    <style>
    #mx{--ink:#06735d;overflow-wrap:anywhere;min-width:0}
    body.dark #mx{--ink:#61e5c1}
    #mx form,#mx .controls,#mx .meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    #mx input,#mx select{margin:0;min-width:0;width:auto;max-width:100%}
    #mx input{flex:1 1 220px}
    #mx .controls{margin:18px 0}
    #mx button:focus-visible,#mx summary:focus-visible{outline:3px solid var(--blue)}
    #mx .chip{cursor:pointer;padding:8px 13px;border:1px solid var(--border);color:var(--text);background:var(--surface);border-radius:22px;font:inherit;font-size:13px}
    #mx .chip[aria-pressed=true]{background:var(--primary);color:white}
    #mx .meta,#mx .fine{color:var(--muted);font-size:13px;line-height:1.6}
    #mx .meta b,#mx summary{color:var(--ink);font-weight:600}
    #mx article{margin:12px 0;padding:20px;box-shadow:none}
    #mx article:first-child{border-left:4px solid var(--primary)}
    #mx p{font-size:16px;line-height:1.65;margin:10px 0;color:var(--text)}
    #mx summary{cursor:pointer;margin-top:12px;font-size:13px}
    #mx .refs{padding:12px;margin-top:10px;background:var(--soft);border-radius:10px;font-size:13px;line-height:1.7}
    #mx .refs li{margin-left:18px}
    #mx h3{margin-top:24px}
    #mx [hidden]{display:none}
    </style>
    <section id="mx">
      <form id="memoryForm" class="card">
        <input name="query" aria-label="Search historical memories" maxlength="1000" required placeholder="Search a client, project or policy">
        <button class="primary-btn">Search memories</button>
        <label style="display:flex;align-items:center;gap:6px;margin:0"><input type="checkbox" name="refresh" style="flex:none;width:auto"> Force fresh search</label>
      </form>
      <div id="memoryResults" class="section" role="status"></div>
      <div id="mxView"></div>
    </section>`;
    const form=document.getElementById("memoryForm");
    const status=document.getElementById("memoryResults");
    const view=document.getElementById("mxView");
    const esc=escapeHTML;
    form.onsubmit=async event=>{
        event.preventDefault();
        const query=form.elements.query.value.trim();
        if(!query){status.textContent="Enter a search term.";view.replaceChildren();return;}
        const submit=form.querySelector("button");
        if(submit.disabled)return;
        submit.disabled=true;
        view.replaceChildren();
        status.textContent="Searching Hindsight...";
        try{
            const started=performance.now();
            const data=await api("/api/memory/search",{query,refresh:form.elements.refresh.checked});
            const rows=data.memories;
            status.textContent=rows.length+(rows.length===1?" result from ":" results from ")+data.retrieved+(data.retrieved===1?" memory for ":" memories for ")+query+" | "+(data.cache==="hit"?"Cached (up to 20s)":"Live search")+" | "+Math.round(performance.now()-started)+" ms";
            if(!rows.length){status.textContent="No memories found. Try a client name or a shorter phrase.";return;}
            const groups=[
                ["All",()=>true],
                ["Document matches",r=>r.match_reason.includes("Same document:")],
                ["Text matches",r=>r.match_reason.includes("Text:")],
                ["Recall only",r=>r.match_reason==="Hindsight recall"]
            ];
            view.innerHTML=`<div class="controls">${groups.map(([name,test],i)=>`<button class="chip" data-index="${i}">${name} (${rows.filter(test).length})</button>`).join("")}</div>
            <div class="controls"><input type="search" aria-label="Filter within results" placeholder="Filter by exact phrase, e.g. ABC Retail"><select aria-label="Memory type"><option value="">All types</option></select></div>
            <div class="fine" role="status"></div><div class="cards"></div><button class="chip" id="mxMore">Show more</button>`;
            const filter=view.querySelector("input"),kind=view.querySelector("select"),more=view.querySelector("#mxMore");
            for(const type of new Set(rows.map(r=>r.type).filter(Boolean)))kind.add(new Option(type,type));
            const cards=view.querySelector(".cards");
            let active=0,limit=6;
            function draw(){
                const phrase=filter.value.trim().toLowerCase();
                const list=rows.filter(r=>groups[active][1](r)&&(!kind.value||r.type===kind.value)&&r.text.toLowerCase().includes(phrase));
                view.querySelectorAll("[data-index]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.index===active)));
                view.querySelector(".fine").textContent=list.length?"Showing "+Math.min(limit,list.length)+" of "+list.length+" in ranked order. Match categories can overlap.":"No matches. Clear the filter or choose All.";
                cards.innerHTML=list.slice(0,limit).map((r,i)=>{
                    const [fact,...extra]=r.text.split(" | ");
                    const refs=r.references?.length?r.references:[r];
                    return `<article class="card"><div class="meta"><b>${i===0?"Top match":"#"+(i+1)}</b><span>${esc(r.type||"Memory")}</span><span>${r.copies>1?esc(r.copies)+" grouped":""}</span></div>
                    <p>${esc(fact)}</p>
                    <div class="fine">${esc(r.match_reason)}</div>
                    <details><summary>Source and context</summary><div class="refs">
                    ${extra.map(s=>"<div>"+esc(s)+"</div>").join("")}
                    <ul>${refs.map(ref=>`<li>${esc(ref.type||"Memory")} &middot; ${esc(ref.document_id||"No document ID")}${ref.id?"<br>Memory ID: "+esc(ref.id):""}</li>`).join("")}</ul></div></details></article>`;
                }).join("");
                more.hidden=list.length<=limit;
                more.textContent="Show "+Math.min(6,Math.max(0,list.length-limit))+" more";
            }
            function reset(){limit=6;draw();}
            view.querySelectorAll("[data-index]").forEach(b=>b.onclick=()=>{active=+b.dataset.index;reset();});
            filter.oninput=kind.onchange=reset;
            more.onclick=()=>{limit+=6;draw();};
            draw();
        }catch(error){status.textContent=error.message;}
        finally{submit.disabled=false;}
    };
}

async function risksPage() {
    const result = await api("/api/risks");

    app.innerHTML = `
    ${heading(
        "Risk Intelligence",
        "Identify business decisions with elevated financial risk."
    )}

    <div class="card">
        <h2 class="card-title">Risk distribution</h2>
        <div class="chart">
            ${riskChart(result)}
        </div>
    </div>

    <div class="card section">
        <h2 class="card-title">High-risk decisions</h2>
        ${table(result.high_risk_projects)}
    </div>`;
}

async function settingsPage() {
    const health = await api("/api/health");

    app.innerHTML = `
    ${heading(
        "Settings",
        "Application information and connected services."
    )}

    <div class="card">
        <h2 class="card-title">System information</h2>

        <div class="memory-item">
            Application: ${escapeHTML(health.application)}
        </div>

        <div class="memory-item">
            Version: ${escapeHTML(health.version)}
        </div>

        <div class="memory-item">
            Database: ${escapeHTML(health.database)}
        </div>

        <div class="memory-item">
            Memory bank: ${escapeHTML(health.memory_bank)}
        </div>

        <div class="memory-item">
            Backend status: ${escapeHTML(health.status)}
        </div>

        <div class="row section">
            <a href="/docs" target="_blank" rel="noopener">
                API documentation
            </a>

            <a href="http://127.0.0.1:8080"
               target="_blank" rel="noopener">
                Data ingestion dashboard
            </a>
        </div>
    </div>`;
}

const pages = {
    dashboard: dashboard,
    studio: () => projectForm(false),
    simulator: () => projectForm(true),
    memory: memoryPage,
    history: () => historyPage(false),
    risks: risksPage,
    feedback: () => historyPage(true),
    settings: settingsPage
};

async function navigate(page) {
    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === page
        );
    });

    const selected = document.querySelector(
        '[data-page="' + page + '"]'
    );

    document.getElementById("breadcrumb").textContent =
        selected.textContent.trim();

    if (window.innerWidth <= 950) {
        document.body.classList.remove("collapsed");
    }

    app.innerHTML = '<div class="card">Loading...</div>';

    try {
        await pages[page]();
    } catch (error) {
        app.innerHTML = `
            <div class="card notice error">
                ${escapeHTML(error.message)}
            </div>`;
    }

    window.scrollTo(0, 0);
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.onclick = () => navigate(button.dataset.page);
});

document.addEventListener("click", event => {
    const button = event.target.closest("[data-report]");

    if (button) {
        openReport(button.dataset.report)
            .catch(error => alert(error.message));
    }
});

document.getElementById("menuButton").onclick = () => {
    document.body.classList.toggle("collapsed");
};

document.getElementById("themeButton").onclick = () => {
    document.body.classList.toggle("dark");

    localStorage.setItem(
        "cognivault-theme",
        document.body.classList.contains("dark")
        ? "dark" : "light"
    );
};

if (localStorage.getItem("cognivault-theme") === "dark") {
    document.body.classList.add("dark");
}

api("/api/health")
    .then(() => {
        document.getElementById("connection").innerHTML =
            '<span class="status-dot"></span> Backend connected';
    })
    .catch(() => {
        document.getElementById("connection").textContent =
            "Backend unavailable";
    });


