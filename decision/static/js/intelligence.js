function addNavigationItem(page, label, svg, afterPage) {

    if (document.querySelector(`[data-page="${page}"]`)) {
        return;
    }

    const previous = document.querySelector(
        `[data-page="${afterPage}"]`
    );

    if (!previous) return;

    const button = document.createElement("button");

    button.className = "nav-item";
    button.dataset.page = page;

    button.innerHTML = `
        <span class="nav-icon">${cvSvg(svg)}</span>
        ${label}
    `;

    button.onclick = () => navigate(page);

    previous.insertAdjacentElement("afterend", button);
}


addNavigationItem(
    "knowledge",
    "Memory Map",
    '<circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M10 8L6 16M14 8L18 16M8 19H16"/>',
    "memory"
);


addNavigationItem(
    "comparison",
    "Decision Comparison",
    '<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/>',
    "studio"
);


function drawMemoryGraph(memories) {

    const canvas = document.getElementById("memoryCanvas");
    const detail = document.getElementById("memoryDetail");

    if (!canvas || !detail) return;

    if (!memories.length) {
        canvas.innerHTML =
            '<div class="empty">No matching memories found.</div>';
        return;
    }

    const groups = new Map();

    memories.forEach(memory => {

        const key = String(
            memory.document_id ||
            memory.metadata?.source ||
            memory.type ||
            "Unspecified source"
        );

        if (!groups.has(key)) {
            groups.set(key, []);
        }

        groups.get(key).push(memory);
    });

    const sources = [...groups.entries()].slice(0,8);

    const width = 900;
    const height = 720;

    const cx = 450;
    const cy = 360;

    const edges = [];
    const nodes = [];
    const details = [];

    function createNode(x,y,r,color,label,data) {

        const index = details.push(data) - 1;

        nodes.push(`
            <g class="memory-node"
               tabindex="0"
               role="button"
               aria-label="${escapeHTML(label)}"
               data-node="${index}">

                <circle cx="${x}" cy="${y}"
                    r="${r + 6}"
                    fill="${color}"
                    opacity=".12"/>

                <circle cx="${x}" cy="${y}"
                    r="${r}"
                    fill="${color}"
                    stroke="#ffffff55"
                    stroke-width="1.5"/>

                <text x="${x}" y="${y + 5}"
                    fill="white"
                    font-size="13"
                    font-weight="600"
                    text-anchor="middle">
                    ${escapeHTML(label)}
                </text>

            </g>
        `);
    }

    function connect(x1,y1,x2,y2,color) {

        edges.push(`
            <line
                x1="${x1}" y1="${y1}"
                x2="${x2}" y2="${y2}"
                stroke="${color}"
                stroke-width="1.8"
                opacity=".65"
            />
        `);
    }

    createNode(cx,cy,65,"#087f68","CogniVault",{
        title: "CogniVault Memory",
        text: `${memories.length} retrieved memories across ${groups.size} source groups.`
    });

    sources.forEach(([source, items], i) => {

        const angle =
            (Math.PI * 2 * i / sources.length) - Math.PI / 2;

        const x = cx + 205 * Math.cos(angle);
        const y = cy + 205 * Math.sin(angle);

        connect(cx,cy,x,y,"#38bdf8");

        createNode(x,y,30,"#326bdd","S" + (i+1),{
            title: "Source " + (i+1),
            source: source,
            text: `${items.length} memories associated with this source group.`
        });

        const shown = items.slice(0,8);

        shown.forEach((memory,j) => {

            const childAngle =
                Math.PI * 2 * j / shown.length;

            const mx = x + 83 * Math.cos(childAngle);
            const my = y + 83 * Math.sin(childAngle);

            connect(x,y,mx,my,"#647fa7");

            const color =
                memory.type === "observation"
                ? "#9363dc"
                : "#168f83";

            createNode(mx,my,15,color,String(j+1),{
                title: "Memory " + (j+1),
                source: source,
                type: memory.type || "Memory",
                text: memory.text || "No text available"
            });
        });
    });

    canvas.innerHTML = `
        <svg viewBox="0 0 ${width} ${height}"
             xmlns="http://www.w3.org/2000/svg">
            ${edges.join("")}
            ${nodes.join("")}
        </svg>
    `;

    function selectNode(index) {

        const entry = details[index];

        detail.innerHTML = `
            <span class="memory-tag">Memory details</span>
            <h3>${escapeHTML(entry.title)}</h3>

            ${entry.type ? `
                <p><strong>Type</strong><br>
                ${escapeHTML(entry.type)}</p>
            ` : ""}

            <p>${escapeHTML(entry.text)}</p>

            ${entry.source ? `
                <p class="subtitle">
                    Source group<br>
                    ${escapeHTML(entry.source)}
                </p>
            ` : ""}
        `;
    }

    canvas.querySelectorAll("[data-node]").forEach(node => {

        node.addEventListener("click", () => {
            selectNode(Number(node.dataset.node));
        });

        node.addEventListener("keydown", event => {

            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                selectNode(Number(node.dataset.node));
            }
        });
    });

    selectNode(0);
}


function knowledgePage() {

    app.innerHTML = `
        ${heading(
            "Memory Map",
            "Explore historical decisions, source documents and retrieved business knowledge."
        )}

        <div class="card">

            <form id="graphForm" class="graph-search">

                <input id="graphQuery"
                    required
                    maxlength="1000"
                    value="ABC Retail and XYZ Solutions project profitability and management decisions">

                <button class="primary-btn">
                    Generate memory map
                </button>

            </form>

            <div class="quick-query">

                <button data-query="ABC Retail project financial mistakes">
                    ABC Retail
                </button>

                <button data-query="XYZ Solutions successful renegotiation">
                    XYZ Solutions
                </button>

                <button data-query="Management policies and organisational lessons">
                    Management policies
                </button>

                <button data-query="Historical causes of profit reduction">
                    Profit erosion
                </button>

            </div>

        </div>

        <div class="memory-map-layout">

            <div class="memory-canvas" id="memoryCanvas">

                <div class="empty">
                    Generate a map to explore your memories.
                </div>

            </div>

            <div class="card memory-detail" id="memoryDetail">

                <h3>Memory inspector</h3>

                <p class="subtitle">
                    Select a memory node to inspect its contents.
                </p>

            </div>

        </div>

        <div class="graph-legend">

            <span>
                <i style="background:#087f68"></i>
                Memory bank
            </span>

            <span>
                <i style="background:#326bdd"></i>
                Source group
            </span>

            <span>
                <i style="background:#168f83"></i>
                Memory
            </span>

            <span>
                <i style="background:#9363dc"></i>
                Observation
            </span>

        </div>

        <p class="subtitle section">
            Displays up to eight source groups and eight memories
            per group. Connections indicate grouping by source.
        </p>

        <div id="graphEvidence" class="section"></div>
    `;

    const form = document.getElementById("graphForm");
    const query = document.getElementById("graphQuery");

    document.querySelectorAll("[data-query]").forEach(button => {

        button.onclick = () => {
            query.value = button.dataset.query;
            form.requestSubmit();
        };
    });

    form.onsubmit = async event => {

        event.preventDefault();

        const button = form.querySelector("button");
        const canvas = document.getElementById("memoryCanvas");
        const evidence = document.getElementById("graphEvidence");

        button.disabled = true;

        canvas.innerHTML =
            '<div class="empty">Retrieving Hindsight memories...</div>';

        evidence.innerHTML = "";

        try {

            const result = await api("/api/memory/search", {
                query: query.value
            });

            if (!canvas.isConnected) return;

            drawMemoryGraph(result.memories);

            evidence.innerHTML = `
                <div class="card">
                    <details>
                        <summary>
                            All retrieved evidence (${result.count})
                        </summary>

                        ${result.memories.map(memory => `
                            <div class="memory-evidence">
                                ${escapeHTML(memory.text)}
                                <small>
                                    ${escapeHTML(memory.document_id || memory.type || "")}
                                </small>
                            </div>
                        `).join("")}

                    </details>
                </div>
            `;

        } catch (error) {

            canvas.innerHTML = `
                <div class="empty">${escapeHTML(error.message)}</div>
            `;

        } finally {
            button.disabled = false;
        }
    };
}

pages.knowledge = knowledgePage;
async function comparisonPage() {

    const decisions = await api("/api/decisions");

    app.innerHTML = `
        ${heading(
            "Decision Comparison",
            "Compare financial calculations with memory-informed business recommendations."
        )}

        <div class="card">

            <label>Select a business decision</label>

            <select id="comparisonSelect">

                ${decisions.map(d => `
                    <option value="${escapeHTML(d.id)}">
                        ${escapeHTML(d.client)}
                        — ${money(d.revenue)}
                        — ${escapeHTML(d.status)}
                    </option>
                `).join("")}

            </select>

        </div>

        <div id="comparisonContent"></div>
    `;

    const select = document.getElementById("comparisonSelect");

    const content = document.getElementById("comparisonContent");

    if (!decisions.length) {

        content.innerHTML = `
            <div class="card section empty">
                Create a business analysis first.
            </div>`;

        return;
    }

    async function loadComparison() {

        const selected = select.value;

        content.innerHTML =
            '<div class="card section">Loading decision...</div>';

        try {

            const decision = await api(
                "/api/decisions/" + encodeURIComponent(selected)
            );

            if (select.value !== selected) return;

            const financial = decision.financial_analysis;

            const evidence = decision.historical_evidence || [];

            const variance = decision.actual_profit !== null
                ? decision.actual_profit - decision.revised_profit
                : null;

            content.innerHTML = `

                <div class="intelligence-grid">

                    <div class="intelligence-card">

                        <span class="basic-tag">
                            WITHOUT HISTORICAL MEMORY
                        </span>

                        <h2>Financial assessment</h2>

                        <p class="subtitle">
                            Deterministic calculations using only
                            the supplied project information.
                        </p>

                        <div class="insight-line">
                            <small>Contract value</small>
                            <strong>
                                ${money(financial.original_revenue)}
                            </strong>
                        </div>

                        <div class="insight-line">
                            <small>Expected profit</small>
                            <strong>
                                ${money(financial.original_profit)}
                            </strong>
                        </div>

                        <div class="insight-line">
                            <small>Revised profit</small>
                            <strong>
                                ${money(financial.revised_profit)}
                            </strong>
                        </div>

                        <div class="insight-line">
                            <small>Profit reduction</small>
                            <strong>
                                ${financial.profit_reduction_percentage === null
                                ? "N/A"
                                : financial.profit_reduction_percentage + "%"}
                            </strong>
                        </div>

                        <div class="insight-line">
                            <small>Risk classification</small>
                            ${badge(financial.risk_level)}
                        </div>

                        <div class="notice">

                            ${financial.uncovered_cost > 0
                            ? `The proposed agreement leaves
                               ${money(financial.uncovered_cost)}
                               in additional costs uncovered.`
                            : "The additional fee covers the additional cost."}

                        </div>

                        <p class="subtitle">
                            This assessment has no historical
                            customer experience or organisational
                            policy context.
                        </p>

                    </div>

                    <div class="intelligence-card memory-powered">

                        <span class="memory-tag">
                            HINDSIGHT MEMORY ENABLED
                        </span>

                        <h2>Memory-informed recommendation</h2>

                        <p class="subtitle">
                            Analysis generated using historical
                            business experiences and financial data.
                        </p>

                        <div class="insight-line">
                            <small>Historical memories retrieved</small>
                            <strong>${decision.memory_count}</strong>
                        </div>

                        <div class="report section"
                             data-formatted="true">
                            ${cvFormatReport(decision.ai_recommendation)}
                        </div>

                    </div>

                </div>

                ${variance !== null ? `

                    <div class="comparison-footer">

                        <h2>Recorded business outcome</h2>

                        <p>
                            Management decision:
                            ${escapeHTML(decision.management_decision)}
                        </p>

                        <div class="learning-metrics section">

                            <div class="learning-metric">
                                <strong>
                                    ${money(decision.revised_profit)}
                                </strong>
                                <span>Projected profit</span>
                            </div>

                            <div class="learning-metric">
                                <strong>
                                    ${money(decision.actual_profit)}
                                </strong>
                                <span>Actual profit</span>
                            </div>

                            <div class="learning-metric">
                                <strong>
                                    ${variance > 0 ? "+" : ""}
                                    ${money(variance)}
                                </strong>
                                <span>Profit variance</span>
                            </div>

                        </div>

                        <p class="section">
                            ${escapeHTML(decision.lessons_learned)}
                        </p>

                    </div>

                ` : ""}

                <div class="card section">

                    <details>
                        <summary>
                            Inspect historical evidence (${evidence.length})
                        </summary>

                        ${evidence.map(item => `
                            <div class="memory-evidence">

                                ${escapeHTML(item.text)}

                                <small>
                                    ${escapeHTML(
                                        item.source ||
                                        item.memory_id ||
                                        "Historical memory"
                                    )}
                                </small>

                            </div>
                        `).join("")}

                    </details>

                </div>

                <div class="notice">
                    The recorded financial variance compares the
                    original proposal with the reported outcome.
                    It does not establish that AI alone caused
                    the improvement.
                </div>

            `;

        } catch (error) {

            content.innerHTML = `
                <div class="notice error">
                    ${escapeHTML(error.message)}
                </div>`;
        }
    }

    select.onchange = loadComparison;

    await loadComparison();
}

pages.comparison = comparisonPage;
