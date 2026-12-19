(() => {

const formatINR = value =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(value);

pages.simulator = function () {

    app.innerHTML = `
    ${heading(
        "Financial Simulator",
        "Explore pricing strategies and protect project profitability."
    )}

    <div class="cv-simulator">

        <section class="card">

            <div class="cv-sim-header">
                <h2>Project economics</h2>
                <button class="icon-btn" id="cvDemo">
                    Load sample
                </button>
            </div>

            <div class="cv-fields">

                <label>
                    Client name
                    <input id="cvClient"
                        value="NovaTech Industries">
                </label>

                <label>
                    Contract value (₹)
                    <input type="number" id="cvRevenue"
                        min="1" max="1000000000000"
                        value="1000000">
                </label>

                <label>
                    Estimated development cost (₹)
                    <input type="number" id="cvBase"
                        min="0" max="1000000000000"
                        value="700000">
                </label>

                <label>
                    Additional development cost (₹)
                    <input type="number" id="cvExtra"
                        min="0" max="1000000000000"
                        value="200000">
                </label>

                <label>
                    Proposed additional fee (₹)
                    <input type="number" id="cvFee"
                        min="0" max="1000000000000"
                        value="0">
                </label>

            </div>

            <div class="cv-slider-box">

                <div class="cv-sim-header">
                    <strong>Negotiation slider</strong>
                    <strong id="cvFeeLabel"></strong>
                </div>

                <input type="range"
                    id="cvSlider"
                    min="0"
                    max="400000"
                    step="1"
                    value="0"
                    aria-label="Proposed additional fee">

                <div class="cv-sim-header">
                    <small>₹0</small>
                    <small id="cvSliderMax"></small>
                </div>

            </div>

            <button class="primary-btn cv-full"
                id="cvTransfer">
                Continue to AI Decision Studio →
            </button>

            <p class="cv-muted">
                Simulation runs locally. No decision is saved
                until you submit it in AI Decision Studio.
            </p>

        </section>

        <section class="card">

            <div class="cv-sim-header">
                <h2>Live financial impact</h2>
                <span id="cvRisk"></span>
            </div>

            <div id="cvResults" aria-live="polite"></div>

        </section>

    </div>

    <section class="card cv-scenarios">

        <h2>Negotiation strategies</h2>

        <p class="cv-muted">
            Compare three pricing options and apply one instantly.
        </p>

        <div id="cvOptions"></div>

    </section>
    `;

    const field = id => document.getElementById(id);

    function calculate() {

        const inputs = [
            "cvRevenue", "cvBase", "cvExtra", "cvFee"
        ].map(field);

        const [r,b,e,f] = inputs.map(
            input => Number(input.value)
        );

        const valid = inputs.every(input =>
            input.value !== "" &&
            input.checkValidity() &&
            Number.isSafeInteger(Number(input.value))
        );

        field("cvTransfer").disabled = !valid;
        field("cvSlider").disabled = !valid;

        if (!valid) {
            field("cvResults").textContent =
                "Enter valid whole-rupee amounts. Contract value must be positive.";
            field("cvOptions").innerHTML = "";
            field("cvRisk").textContent = "";
            field("cvFeeLabel").textContent = "";
            field("cvSliderMax").textContent = "";
            return;
        }

        const original = r - b;
        const revised = r + f - b - e;

        const originalMargin = original / r * 100;
        const revisedMargin = revised / (r + f) * 100;

        const reduction = original > 0
            ? (original - revised) / original * 100
            : null;

        const marginFee = b > 0
            ? (BigInt(e) * BigInt(r) + BigInt(b) - 1n)
                / BigInt(b)
            : e === 0 ? 0n : null;

        const usableMarginFee =
            marginFee !== null &&
            marginFee <= 1000000000000n
                ? Number(marginFee)
                : null;

        let risk = "LOW";

        if (revised < 0) {
            risk = "CRITICAL";
        } else if (
            revised === 0 ||
            (reduction !== null &&
                Number(reduction.toFixed(2)) >= 50)
        ) {
            risk = "HIGH";
        } else if (
            revised < original ||
            Number(revisedMargin.toFixed(2)) <
            Number(originalMargin.toFixed(2))
        ) {
            risk = "MEDIUM";
        }

        const sliderMax = Math.min(
            1000000000000,
            Math.max(
                1000,
                e * 2,
                usableMarginFee || 0,
                f
            )
        );

        field("cvSlider").max = sliderMax;
        field("cvSlider").value = f;

        field("cvSliderMax").textContent =
            formatINR(sliderMax);

        field("cvFeeLabel").textContent = formatINR(f);

        field("cvRisk").innerHTML =
            `<span class="cv-risk cv-${risk}">${risk}</span>`;

        const difference = revised - original;

        const maximum = Math.max(
            Math.abs(original),
            Math.abs(revised),
            1
        );

        const row = (label,value) => `
            <div class="cv-fin-row">
                <span>${label}</span>
                <strong>${value}</strong>
            </div>
        `;

        const profitBar = (label,value,color) => `
            <div class="cv-profit-bar">
                <div class="cv-sim-header">
                    <span>${label}</span>
                    <strong>${formatINR(value)}</strong>
                </div>
                <div class="cv-track">
                    <div style="
                        width:${Math.abs(value)/maximum*100}%;
                        background:${value < 0 ? "#ef4444" : color}
                    "></div>
                </div>
            </div>
        `;

        field("cvResults").innerHTML = `

            <div class="cv-profit-hero">
                <small>Projected profit</small>
                <h1 style="color:${
                    revised < 0 ? "#ef4444" : "var(--text)"
                }">
                    ${formatINR(revised)}
                </h1>

                <strong style="color:${
                    difference < 0 ? "#f97316" : "#10b981"
                }">
                    ${difference > 0 ? "+" : ""}
                    ${formatINR(difference)}
                    versus original target
                </strong>
            </div>

            ${profitBar(
                "Original profit",original,"#3b82f6"
            )}

            ${profitBar(
                "Revised profit",revised,
                revised >= original ? "#10b981" : "#f59e0b"
            )}

            ${row("Original margin",
                originalMargin.toFixed(2) + "%")}

            ${row("Revised margin",
                revisedMargin.toFixed(2) + "%")}

            ${row("Profit reduction",
                reduction === null
                    ? "Not applicable"
                    : reduction.toFixed(2) + "%")}

            ${row("Uncovered cost",
                formatINR(Math.max(e-f,0)))}

            ${row("Fee to preserve profit",
                formatINR(e))}

            ${row("Fee to preserve margin",
                marginFee === null
                    ? "No finite fee"
                    : formatINR(marginFee))}

            <div class="cv-advice">
                ${
                    revised < 0
                    ? "The proposed terms produce a project loss."
                    : f < e
                    ? "An additional " +
                      formatINR(e-f) +
                      " is needed to restore the original profit."
                    : marginFee !== null &&
                      BigInt(f) >= marginFee
                    ? "The proposed fee preserves or improves the original margin."
                    : "The original profit is protected, but the margin is lower."
                }
            </div>
        `;

        function scenario(title,fee,description) {

            if (fee === null) {
                return `
                    <article class="cv-option">
                        <h3>${title}</h3>
                        <p>Unavailable within the supported fee range.</p>
                    </article>
                `;
            }

            const profit = r + fee - b - e;
            const margin = profit / (r + fee) * 100;

            return `
                <article class="cv-option ${
                    fee === f ? "cv-selected" : ""
                }">

                    <h3>${title}</h3>

                    <p class="cv-muted">${description}</p>

                    <small>Additional fee</small>

                    <h2>${formatINR(fee)}</h2>

                    ${row("Profit",formatINR(profit))}
                    ${row("Margin",margin.toFixed(2)+"%")}

                    <button class="icon-btn cv-full"
                        data-cv-fee="${fee}">
                        Apply strategy
                    </button>

                </article>
            `;
        }

        field("cvOptions").innerHTML = `

            ${scenario(
                "Absorb the cost",
                0,
                "Accept the requested work at the existing price."
            )}

            ${scenario(
                "Protect profit",
                e,
                "Recover the additional development cost."
            )}

            ${scenario(
                "Protect margin",
                usableMarginFee,
                "Maintain the original profit percentage."
            )}

        `;

        field("cvOptions")
            .querySelectorAll("[data-cv-fee]")
            .forEach(button => {

                button.onclick = () => {
                    field("cvFee").value =
                        button.dataset.cvFee;
                    calculate();
                };

            });

    }

    ["cvRevenue","cvBase","cvExtra","cvFee"]
        .forEach(id => {
            field(id).addEventListener("input",calculate);
        });

    field("cvSlider").oninput = event => {
        field("cvFee").value = event.target.value;
        calculate();
    };

    field("cvDemo").onclick = () => {
        field("cvClient").value = "NovaTech Industries";
        field("cvRevenue").value = 1000000;
        field("cvBase").value = 700000;
        field("cvExtra").value = 200000;
        field("cvFee").value = 0;
        calculate();
    };

    field("cvTransfer").onclick = async () => {

        const values = {
            client: field("cvClient").value,
            revenue: field("cvRevenue").value,
            base_cost: field("cvBase").value,
            additional_cost: field("cvExtra").value,
            additional_fee: field("cvFee").value
        };

        await navigate("studio");

        const form = document.getElementById("projectForm");

        if (!form) return;

        Object.entries(values).forEach(([key,value]) => {
            const input = form.elements.namedItem(key);
            if (input) input.value = value;
        });

        form.elements.namedItem("description")?.focus();
    };

    calculate();

};

})();
