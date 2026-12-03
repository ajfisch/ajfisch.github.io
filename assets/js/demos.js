// Interactive Research Intuition Demos
// 1. Prediction-Powered Evaluation (PPI / CollabEval)
// 2. Adaptive & Recursive Token Compute (CALM / Mixture-of-Recursions)
// 3. Conformal Risk Control (CRC / Conformal Language Modeling)

(function () {
  // Shared animation helpers: skip work while a demo is offscreen, and respect reduced-motion settings.
  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onScreen = new WeakMap();
  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => onScreen.set(e.target, e.isIntersecting)), { rootMargin: "120px" })
    : null;
  function watch(el) {
    if (observer) observer.observe(el);
    onScreen.set(el, true);
  }
  function isVisible(el) {
    return onScreen.get(el) !== false;
  }

  function initDemos() {
    initPandoraDemo();
    initMarketAnimation();
    initSequentialAuctionAnimation();
    initCalmAnimation();
    initRewardHackingDemo();
    initPPIDemo();
    initConformalDemo();
  }

  /* ============================================================
     Live Looping Animation: CALM / Adaptive Inference (Fig. 4 example)
     ============================================================ */
  function initCalmAnimation() {
    const svg = document.getElementById("calm-anim-svg");
    const cap = document.getElementById("calm-step-caption");
    const toggleBtn = document.getElementById("calm-anim-toggle");
    const restartBtn = document.getElementById("calm-restart");
    const deltaSlider = document.getElementById("calm-delta");
    const deltaVal = document.getElementById("calm-delta-val");
    const lambdaEl = document.getElementById("calm-lambda");
    const avgLayersEl = document.getElementById("calm-avg-layers");
    const speedupEl = document.getElementById("calm-speedup");
    if (!svg) return;
    watch(svg);

    const layers = 6;
    // Adapted from Fig. 4 of CALM (Schuster*, Fisch* et al., NeurIPS 2022):
    // Strict/moderate tolerance keeps the full-model phrasing; looser tolerance
    // branches autoregressively after "hit" into an alternative fluent summary.
    const seqFull = [
      { text: "Grant",   confs: [0.92, 0.97, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "Elliott", confs: [0.95, 0.99, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "hit",     confs: [0.58, 0.72, 0.83, 0.90, 0.96, 0.99], branched: false },
      { text: "a",       confs: [0.89, 0.95, 0.98, 0.99, 0.99, 0.99], branched: false },
      { text: "six",     confs: [0.52, 0.66, 0.78, 0.88, 0.95, 0.99], branched: false },
      { text: "to",      confs: [0.91, 0.96, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "put",     confs: [0.64, 0.78, 0.87, 0.93, 0.97, 0.99], branched: false },
      { text: "New",     confs: [0.90, 0.96, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "Zealand", confs: [0.96, 0.99, 0.99, 0.99, 0.99, 0.99], branched: false }
    ];
    const seqBranched = [
      { text: "Grant",   confs: [0.92, 0.97, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "Elliott", confs: [0.95, 0.99, 0.99, 0.99, 0.99, 0.99], branched: false },
      { text: "hit",     confs: [0.58, 0.72, 0.83, 0.90, 0.96, 0.99], branched: false },
      { text: "84",      confs: [0.68, 0.81, 0.90, 0.95, 0.98, 0.99], branched: true },
      { text: "in",      confs: [0.91, 0.96, 0.99, 0.99, 0.99, 0.99], branched: true },
      { text: "the",     confs: [0.94, 0.98, 0.99, 0.99, 0.99, 0.99], branched: true },
      { text: "Black",   confs: [0.76, 0.88, 0.94, 0.97, 0.99, 0.99], branched: true },
      { text: "Caps",    confs: [0.95, 0.99, 0.99, 0.99, 0.99, 0.99], branched: true },
      { text: "chase",   confs: [0.62, 0.77, 0.88, 0.94, 0.98, 0.99], branched: true }
    ];

    let tokIdx = REDUCED_MOTION ? seqFull.length : 0;
    let tokProgress = 0;
    let endPause = 0;
    let lastTime = performance.now();
    let paused = REDUCED_MOTION;
    if (paused && toggleBtn) toggleBtn.textContent = "Play";

    const layerY = (l) => 206 - (l - 1) * 28;
    const tokX = (i) => 116 + i * 71;

    // Higher consistency tolerance δ yields a lower calibrated exit threshold λ via LTT.
    function calibratedLambda(delta) {
      return Math.max(0.55, Math.min(0.98, 0.99 - 1.15 * delta));
    }

    function getExitLayer(tk, lambda) {
      for (let l = 0; l < layers; l++) {
        if (tk.confs[l] >= lambda) return l + 1;
      }
      return layers;
    }

    function paletteForExit(ex) {
      if (ex <= 2) return { main: "#2f6f5e", light: "#edf6f3", text: "#25594b" };
      if (ex <= 4) return { main: "#2c5282", light: "#edf2f8", text: "#24436b" };
      return { main: "#a15c24", light: "#faf3eb", text: "#854a1b" };
    }

    function draw(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!paused && !isVisible(svg)) {
        requestAnimationFrame(draw);
        return;
      }

      const delta = deltaSlider ? parseFloat(deltaSlider.value) : 0.10;
      const lambda = calibratedLambda(delta);
      if (deltaVal) deltaVal.textContent = delta.toFixed(2);
      if (lambdaEl) lambdaEl.textContent = lambda.toFixed(2);

      const branched = delta > 0.20;
      const tokens = branched ? seqBranched : seqFull;
      const exits = tokens.map((tk) => getExitLayer(tk, lambda));

      if (!paused) {
        if (tokIdx < tokens.length) {
          const target = exits[tokIdx] + 0.9;
          tokProgress += dt * 4.2;
          if (tokProgress >= target) {
            tokIdx += 1;
            tokProgress = 0;
          }
        } else {
          endPause += dt;
          if (endPause >= 2.0) {
            tokIdx = 0;
            tokProgress = 0;
            endPause = 0;
          }
        }
      }

      // Clean neutral Transformer layer bands
      let bands = "";
      for (let l = 1; l <= layers; l++) {
        const y = layerY(l);
        const bgTint = l % 2 === 1 ? "#f4f6f9" : "#ffffff";
        bands += `
          <rect x="74" y="${y - 10.5}" width="664" height="21" rx="4" fill="${bgTint}" stroke="#e2e6ec" stroke-width="1" />
          <text x="64" y="${y + 3.5}" text-anchor="end" fill="#64748b" font-size="10" font-weight="500" font-family="var(--font-sans)">L${l}</text>
        `;
      }

      let cols = "";
      let doneCount = 0;
      let totalLayersUsed = 0;

      tokens.forEach((tk, i) => {
        const x = tokX(i);
        const ex = exits[i];
        const pal = tk.branched
          ? { main: "#a15c24", light: "#faf3eb", text: "#854a1b" }
          : paletteForExit(ex);

        if (i < tokIdx) {
          doneCount += 1;
          totalLayersUsed += ex;
          const topY = layerY(ex);
          cols += `<line x1="${x}" y1="${layerY(1) + 7}" x2="${x}" y2="${topY}" stroke="${pal.main}" stroke-width="3" opacity="0.28" stroke-linecap="round" />`;
          for (let l = 1; l <= ex; l++) {
            const y = layerY(l);
            cols += `<circle cx="${x}" cy="${y}" r="${l === ex ? 5 : 3}" fill="${pal.main}" opacity="${l === ex ? 1 : 0.45}" />`;
          }
          cols += `
            <line x1="${x}" y1="${topY - 7}" x2="${x}" y2="34" stroke="${pal.main}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.6" />
            <rect x="${x - 30}" y="10" width="60" height="23" rx="5" fill="${tk.branched ? "#fdf6ef" : "#ffffff"}" stroke="${pal.main}" stroke-width="${tk.branched ? 1.5 : 1.3}" />
            <text x="${x}" y="25" text-anchor="middle" fill="${tk.branched ? "#854a1b" : "#181c22"}" font-size="10.5" font-weight="600" font-family="var(--font-sans)">${tk.text}</text>
            <text x="${x}" y="233" text-anchor="middle" fill="${pal.text}" font-size="9.5" font-weight="500" font-family="var(--font-sans)">L${ex}</text>
          `;
        } else if (i === tokIdx) {
          const curL = Math.min(ex, Math.max(1, tokProgress));
          const pulseY = layerY(curL);
          const confNow = tk.confs[Math.min(layers - 1, Math.floor(curL) - 1)];

          cols += `<line x1="${x}" y1="${layerY(1) + 7}" x2="${x}" y2="${pulseY}" stroke="${pal.main}" stroke-width="3.5" opacity="0.45" stroke-linecap="round" />`;
          for (let l = 1; l <= Math.floor(curL); l++) {
            cols += `<circle cx="${x}" cy="${layerY(l)}" r="3.5" fill="${pal.main}" opacity="0.55" />`;
          }

          if (tokProgress < ex) {
            cols += `
              <circle cx="${x}" cy="${pulseY}" r="5.5" fill="${pal.main}" />
              <rect x="${x + 10}" y="${pulseY - 9.5}" width="38" height="19" rx="4" fill="#1b2a3d" />
              <text x="${x + 29}" y="${pulseY + 3.5}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="600" font-family="var(--font-sans)">${Math.round(confNow * 100)}%</text>
            `;
          } else {
            doneCount += 1;
            totalLayersUsed += ex;
            const exitFrac = Math.min(1, (tokProgress - ex) / 0.65);
            const eased = 1 - Math.pow(1 - exitFrac, 3);
            const curY = layerY(ex) + (21 - layerY(ex)) * eased;
            cols += `
              <circle cx="${x}" cy="${layerY(ex)}" r="5.5" fill="${pal.main}" />
              <line x1="${x}" y1="${layerY(ex) - 7}" x2="${x}" y2="${curY + 11.5}" stroke="${pal.main}" stroke-width="1.4" stroke-dasharray="3 3" />
              <rect x="${x - 30}" y="${curY - 11.5}" width="60" height="23" rx="5" fill="${pal.main}" />
              <text x="${x}" y="${curY + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600" font-family="var(--font-sans)">${tk.text}</text>
              <text x="${x}" y="233" text-anchor="middle" fill="${pal.text}" font-size="9.5" font-weight="600" font-family="var(--font-sans)">exit L${ex}</text>
            `;
          }
        } else {
          cols += `<circle cx="${x}" cy="230" r="2" fill="#cbd5e1" />`;
        }
      });

      const fullAvg = exits.reduce((a, b) => a + b, 0) / tokens.length;
      const fullSpeedup = (layers / fullAvg).toFixed(1) + "×";
      if (avgLayersEl) avgLayersEl.textContent = `${fullAvg.toFixed(1)} / ${layers}`;
      if (speedupEl) speedupEl.textContent = fullSpeedup;

      const avgDepth = doneCount > 0 ? totalLayersUsed / doneCount : 0;
      const barFrac = avgDepth > 0 ? avgDepth / layers : 0;
      const speedup = avgDepth > 0 ? (layers / avgDepth).toFixed(1) + "×" : "—";
      const branchNote = doneCount > 3 && branched ? " · alternate phrasing" : "";
      const savingsBar = `
        <text x="74" y="259" fill="#5c6675" font-size="10.5" font-weight="500" font-family="var(--font-sans)">Average depth vs. full 6-layer pass</text>
        <rect x="262" y="250" width="200" height="9" rx="4.5" fill="#e5e9f0" />
        <rect x="262" y="250" width="${Math.round(200 * barFrac)}" height="9" rx="4.5" fill="${branched && doneCount > 3 ? "#a15c24" : "#2c5282"}" />
        <text x="474" y="259" fill="${branched && doneCount > 3 ? "#854a1b" : "#181c22"}" font-size="10.5" font-weight="500" font-family="var(--font-sans)">${doneCount > 0 ? `${avgDepth.toFixed(1)} / ${layers} layers (${speedup})${branchNote}` : "starting…"}</text>
      `;

      if (cap) {
        if (tokIdx < tokens.length) {
          cap.textContent = `Decoding token ${tokIdx + 1} ("${tokens[tokIdx].text}"): exits at Layer ${exits[tokIdx]} (confidence ≥ λ = ${lambda.toFixed(2)})`;
        } else if (branched) {
          cap.textContent = `Looser tolerance δ = ${delta.toFixed(2)} (λ = ${lambda.toFixed(2)}): faster (${fullSpeedup}), branching into an alternate fluent summary.`;
        } else {
          cap.textContent = `Tolerance δ = ${delta.toFixed(2)} (λ = ${lambda.toFixed(2)}): matches the full 6-layer phrasing at ${fullAvg.toFixed(1)} average layers (${fullSpeedup} speedup).`;
        }
      }

      svg.innerHTML = bands + cols + savingsBar;
      if (!paused) requestAnimationFrame(draw);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        paused = !paused;
        toggleBtn.textContent = paused ? "Play" : "Pause";
        if (!paused) {
          lastTime = performance.now();
          requestAnimationFrame(draw);
        }
      });
    }

    if (restartBtn) {
      restartBtn.addEventListener("click", () => {
        tokIdx = 0;
        tokProgress = 0;
        endPause = 0;
        lastTime = performance.now();
        if (paused) {
          paused = false;
          if (toggleBtn) toggleBtn.textContent = "Pause";
          requestAnimationFrame(draw);
        }
      });
    }

    if (deltaSlider) {
      deltaSlider.addEventListener("input", () => {
        tokIdx = seqFull.length;
        tokProgress = 0;
        endPause = 0;
        if (paused) draw(performance.now());
      });
    }

    requestAnimationFrame(draw);
  }

  /* ============================================================
     Live Looping Animation: Agentic Marketplace Flow
     ============================================================ */
  function initMarketAnimation() {
    const svg = document.getElementById("market-anim-svg");
    const cap = document.getElementById("market-step-caption");
    const toggleBtn = document.getElementById("market-anim-toggle");
    if (!svg) return;
    watch(svg);

    const phases = [
      { label: "A user sends a query to the market.", dur: 1800 },
      { label: "The market shows the query to every provider.", dur: 1700 },
      { label: "Each provider bids what the query is worth to it: expected quality minus its cost.", dur: 2300 },
      { label: "The highest bid wins, and the query goes to that provider.", dur: 1900 },
      { label: "The winning provider answers the user.", dur: 1800 },
      { label: "The winner is paid for the quality of its answer, and pays its bid to the market.", dur: 2500 }
    ];

    const providers = [
      { name: "Fast Small", y: 40, bid: "$0.46", win: false },
      { name: "Code Specialist", y: 110, bid: "$0.66", win: true },
      { name: "Frontier Pro", y: 180, bid: "$0.58", win: false }
    ];

    let dotsWrap = null;
    if (cap && cap.parentNode) {
      dotsWrap = document.createElement("div");
      dotsWrap.className = "phase-dots";
      dotsWrap.innerHTML = phases.map((_, i) => `<button type="button" class="phase-dot" data-p="${i}" aria-label="Go to step ${i + 1}"></button>`).join("");
      cap.parentNode.appendChild(dotsWrap);
      dotsWrap.querySelectorAll(".phase-dot").forEach((dot) => {
        dot.addEventListener("click", () => {
          phaseIdx = parseInt(dot.dataset.p, 10);
          phaseStart = performance.now();
          if (paused) draw(performance.now());
        });
      });
    }

    let phaseIdx = REDUCED_MOTION ? 3 : 0;
    let phaseStart = performance.now();
    let paused = REDUCED_MOTION;
    if (paused && toggleBtn) toggleBtn.textContent = "Play";

    function lerp(a, b, t) { return a + (b - a) * t; }
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function bezier(x0, y0, cx1, cy1, cx2, cy2, x1, y1, t) {
      const u = 1 - t;
      return {
        x: u*u*u*x0 + 3*u*u*t*cx1 + 3*u*t*t*cx2 + t*t*t*x1,
        y: u*u*u*y0 + 3*u*u*t*cy1 + 3*u*t*t*cy2 + t*t*t*y1
      };
    }

    function draw(now) {
      if (!paused && !isVisible(svg)) {
        phaseStart = now;
        requestAnimationFrame(draw);
        return;
      }
      if (!paused) {
        const elapsed = now - phaseStart;
        if (elapsed >= phases[phaseIdx].dur) {
          phaseIdx = (phaseIdx + 1) % phases.length;
          phaseStart = now;
        }
      }
      const p = phaseIdx;
      const t = paused ? 1 : ease(Math.min(1, (now - phaseStart) / phases[p].dur));
      if (cap) cap.textContent = phases[p].label;
      if (dotsWrap) {
        dotsWrap.querySelectorAll(".phase-dot").forEach((d, i) => d.classList.toggle("active", i === p));
      }

      const ux = 86, uy = 110;
      const mx = 340, my = 110;
      const px = 632;

      let movingPackets = "";

      if (p === 0) {
        const x = lerp(ux + 56, mx - 80, t);
        movingPackets += `
          <rect x="${x - 34}" y="${uy - 12}" width="68" height="24" rx="5" fill="#1b2a3d" />
          <text x="${x}" y="${uy + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600" font-family="var(--font-sans)">Query</text>
        `;
      } else if (p === 1) {
        providers.forEach((pr) => {
          const pt = bezier(mx + 80, my, mx + 145, my, px - 150, pr.y, px - 90, pr.y, t);
          movingPackets += `<circle cx="${pt.x}" cy="${pt.y}" r="4.5" fill="#2c5282" />`;
        });
      } else if (p === 2) {
        providers.forEach((pr) => {
          const pt = bezier(px - 90, pr.y, px - 150, pr.y, mx + 145, my, mx + 80, my, t);
          const bg = pr.win ? "#2f6f5e" : "#5c6675";
          movingPackets += `
            <rect x="${pt.x - 24}" y="${pt.y - 11}" width="48" height="22" rx="5" fill="${bg}" />
            <text x="${pt.x}" y="${pt.y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="600" font-family="var(--font-sans)">${pr.bid}</text>
          `;
        });
      } else if (p === 3) {
        const x = lerp(mx + 80, px - 90, t);
        movingPackets += `
          <rect x="${x - 36}" y="${my - 12}" width="72" height="24" rx="5" fill="#2f6f5e" />
          <text x="${x}" y="${my + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600" font-family="var(--font-sans)">Routed</text>
        `;
      } else if (p === 4) {
        const x = lerp(px - 90, ux + 56, t);
        movingPackets += `
          <rect x="${x - 42}" y="${my - 12}" width="84" height="24" rx="5" fill="#1b2a3d" />
          <text x="${x}" y="${my + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600" font-family="var(--font-sans)">Response</text>
        `;
      } else if (p === 5) {
        const x = lerp(ux + 56, px - 90, t);
        movingPackets += `
          <rect x="${x - 48}" y="${my - 12}" width="96" height="24" rx="5" fill="#a15c24" />
          <text x="${x}" y="${my + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="600" font-family="var(--font-sans)">Reward &amp; Pay</text>
        `;
      }

      const curves = providers
        .map((pr) => {
          const isWinPath = pr.win && p >= 3;
          const active = p === 1 || p === 2 || isWinPath;
          const stroke = isWinPath ? "#2f6f5e" : active ? "#2c5282" : "#cfd6e0";
          const d = `M ${mx + 80} ${my} C ${mx + 145} ${my}, ${px - 150} ${pr.y}, ${px - 90} ${pr.y}`;
          return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${isWinPath ? 2 : 1.3}" stroke-dasharray="${isWinPath ? "0" : "4 4"}" opacity="${active ? 0.9 : 0.75}" />`;
        })
        .join("");

      svg.innerHTML = `
        <line x1="${ux + 56}" y1="${uy}" x2="${mx - 80}" y2="${my}" stroke="${p === 0 || p === 4 || p === 5 ? "#2c5282" : "#cfd6e0"}" stroke-width="${p === 0 || p === 4 || p === 5 ? 2 : 1.3}" stroke-dasharray="${p === 4 || p === 5 ? "0" : "4 4"}" />
        ${curves}

        <rect x="${ux - 56}" y="${uy - 32}" width="112" height="64" rx="7" fill="#ffffff" stroke="${p === 0 || p === 4 || p === 5 ? "#2c5282" : "#cfd6e0"}" stroke-width="1.3" />
        <text x="${ux}" y="${uy - 3}" text-anchor="middle" fill="#181c22" font-size="12" font-weight="600" font-family="var(--font-sans)">User</text>
        <text x="${ux}" y="${uy + 14}" text-anchor="middle" fill="#687382" font-size="9.5" font-family="var(--font-sans)">${p >= 4 ? "receives reply" : "issues prompt"}</text>

        <rect x="${mx - 80}" y="${my - 38}" width="160" height="76" rx="8" fill="#edf2f7" stroke="#2c5282" stroke-width="1.4" />
        <text x="${mx}" y="${my - 5}" text-anchor="middle" fill="#1b2a3d" font-size="13" font-weight="600" font-family="var(--font-sans)">Agentic Market</text>
        <text x="${mx}" y="${my + 13}" text-anchor="middle" fill="#5c6675" font-size="10" font-family="var(--font-sans)">${p === 2 ? "collecting bids…" : p === 3 ? "winner: $0.66" : p === 5 ? "settling payment" : "first-price auction"}</text>

        ${providers
          .map((pr) => {
            const isWinActive = pr.win && p >= 3;
            const fill = isWinActive ? "#edf6f3" : "#ffffff";
            const stroke = isWinActive ? "#2f6f5e" : p === 2 ? "#2c5282" : "#cfd6e0";
            const sub =
              p === 2
                ? `bids ${pr.bid}`
                : isWinActive && p === 3
                ? "won · running"
                : isWinActive && p === 4
                ? "returning reply"
                : isWinActive && p === 5
                ? "paid · +$0.17 profit"
                : "provider agent";
            return `
              <rect x="${px - 90}" y="${pr.y - 24}" width="180" height="48" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${isWinActive ? 1.8 : 1.2}" />
              <text x="${px}" y="${pr.y - 3}" text-anchor="middle" fill="${isWinActive ? "#25594b" : "#181c22"}" font-size="11.5" font-weight="600" font-family="var(--font-sans)">${pr.name}</text>
              <text x="${px}" y="${pr.y + 13}" text-anchor="middle" fill="#687382" font-size="9.5" font-family="var(--font-sans)">${sub}</text>
            `;
          })
          .join("")}

        ${movingPackets}
      `;

      if (!paused) requestAnimationFrame(draw);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        paused = !paused;
        toggleBtn.textContent = paused ? "Play" : "Pause";
        if (!paused) {
          phaseStart = performance.now();
          requestAnimationFrame(draw);
        }
      });
    }

    requestAnimationFrame(draw);
  }

  /* ============================================================
     Live Looping Animation: Sequential Auctions (Multi-Step Chain)
     ============================================================ */
  function initSequentialAuctionAnimation() {
    const svg = document.getElementById("seq-anim-svg");
    const cap = document.getElementById("seq-step-caption");
    const toggleBtn = document.getElementById("seq-anim-toggle");
    if (!svg) return;
    watch(svg);

    const phases = [
      { label: "Step 1 auction: Search providers bid for the task. Search B wins and pays the market $0.52.", dur: 2400 },
      { label: "Search B gathers context and auctions off the updated state to Step 2.", dur: 1900 },
      { label: "Step 2 auction: Code A outbids Code B and pays Search B $0.68.", dur: 2500 },
      { label: "Code A writes a solution and auctions off verification to Step 3.", dur: 1900 },
      { label: "Step 3 auction: Verify A outbids Verify B and pays Code A $0.86.", dur: 2500 },
      { label: "Verify A completes the task and collects the $1.00 reward, with every winner along the chain paid by the next.", dur: 2900 }
    ];

    const stages = [
      {
        title: "STEP 1 · SEARCH",
        x: 205,
        agents: [
          { name: "Search A", y: 74, bid: "$0.42", win: false },
          { name: "Search B", y: 146, bid: "$0.52", win: true }
        ],
        winY: 146,
        payIn: "$0.52",
        payOut: "$0.68"
      },
      {
        title: "STEP 2 · CODE",
        x: 420,
        agents: [
          { name: "Code A", y: 74, bid: "$0.68", win: true },
          { name: "Code B", y: 146, bid: "$0.61", win: false }
        ],
        winY: 74,
        payIn: "$0.68",
        payOut: "$0.86"
      },
      {
        title: "STEP 3 · VERIFY",
        x: 635,
        agents: [
          { name: "Verify A", y: 74, bid: "$0.86", win: true },
          { name: "Verify B", y: 146, bid: "$0.79", win: false }
        ],
        winY: 74,
        payIn: "$0.86",
        payOut: "$1.00"
      }
    ];

    let dotsWrap = null;
    if (cap && cap.parentNode) {
      dotsWrap = document.createElement("div");
      dotsWrap.className = "phase-dots";
      dotsWrap.innerHTML = phases.map((_, i) => `<button type="button" class="phase-dot" data-p="${i}" aria-label="Go to step ${i + 1}"></button>`).join("");
      cap.parentNode.appendChild(dotsWrap);
      dotsWrap.querySelectorAll(".phase-dot").forEach((dot) => {
        dot.addEventListener("click", () => {
          phaseIdx = parseInt(dot.dataset.p, 10);
          phaseStart = performance.now();
          if (paused) draw(performance.now());
        });
      });
    }

    let phaseIdx = REDUCED_MOTION ? 5 : 0;
    let phaseStart = performance.now();
    let paused = REDUCED_MOTION;
    if (paused && toggleBtn) toggleBtn.textContent = "Play";

    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const lerp = (a, b, t) => a + (b - a) * t;
    const F = 'font-family="var(--font-sans)"';

    function draw(now) {
      if (!paused && !isVisible(svg)) {
        phaseStart = now;
        requestAnimationFrame(draw);
        return;
      }
      if (!paused && now - phaseStart >= phases[phaseIdx].dur) {
        phaseIdx = (phaseIdx + 1) % phases.length;
        phaseStart = now;
      }
      const p = phaseIdx;
      const t = paused ? 1 : ease(Math.min(1, (now - phaseStart) / phases[p].dur));
      if (cap) cap.textContent = phases[p].label;
      if (dotsWrap) dotsWrap.querySelectorAll(".phase-dot").forEach((d, i) => d.classList.toggle("active", i === p));

      const ux = 56, uy = 110;
      const boxW = 122, boxH = 44;

      const headers = stages
        .map((st, si) => {
          const active = (si === 0 && p >= 0) || (si === 1 && p >= 2) || (si === 2 && p >= 4);
          return `<text x="${st.x}" y="28" text-anchor="middle" fill="${active ? "#1b2a3d" : "#8b95a5"}" font-size="9.5" font-weight="700" letter-spacing="0.06em" ${F}>${st.title}</text>`;
        })
        .join("");

      const s0x = stages[0].x, s0y = stages[0].winY;
      const s1x = stages[1].x, s1y = stages[1].winY;
      const s2x = stages[2].x, s2y = stages[2].winY;

      const edge0 = `<path d="M ${ux + 36} ${uy} C ${ux + 72} ${uy}, ${s0x - boxW/2 - 36} ${s0y}, ${s0x - boxW/2} ${s0y}" fill="none" stroke="${p >= 0 ? "#2f6f5e" : "#cfd6e0"}" stroke-width="${p >= 0 ? 1.8 : 1.2}" />`;
      const edge1 = `<path d="M ${s0x + boxW/2} ${s0y} C ${s0x + boxW/2 + 44} ${s0y}, ${s1x - boxW/2 - 44} ${s1y}, ${s1x - boxW/2} ${s1y}" fill="none" stroke="${p >= 2 ? "#2f6f5e" : p === 1 ? "#2c5282" : "#cfd6e0"}" stroke-width="${p >= 2 ? 1.8 : 1.3}" stroke-dasharray="${p >= 2 ? "0" : "4 4"}" />`;
      const edge2 = `<path d="M ${s1x + boxW/2} ${s1y} C ${s1x + boxW/2 + 44} ${s1y}, ${s2x - boxW/2 - 44} ${s2y}, ${s2x - boxW/2} ${s2y}" fill="none" stroke="${p >= 4 ? "#2f6f5e" : p === 3 ? "#2c5282" : "#cfd6e0"}" stroke-width="${p >= 4 ? 1.8 : 1.3}" stroke-dasharray="${p >= 4 ? "0" : "4 4"}" />`;

      let packet = "";
      if (p === 0) {
        const x = lerp(s0x - boxW/2, ux + 36, t);
        const y = lerp(s0y, uy, t);
        packet = `
          <rect x="${x - 30}" y="${y - 11}" width="60" height="22" rx="4" fill="#a15c24" />
          <text x="${x}" y="${y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="600" ${F}>pays $0.52</text>`;
      } else if (p === 1) {
        const x = lerp(s0x + boxW/2, s1x - boxW/2, t);
        const y = lerp(s0y, s1y, t);
        packet = `
          <rect x="${x - 34}" y="${y - 11}" width="68" height="22" rx="4" fill="#1b2a3d" />
          <text x="${x}" y="${y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="600" ${F}>context</text>`;
      } else if (p === 2) {
        const x = lerp(s1x - boxW/2, s0x + boxW/2, t);
        const y = lerp(s1y, s0y, t);
        packet = `
          <rect x="${x - 30}" y="${y - 11}" width="60" height="22" rx="4" fill="#a15c24" />
          <text x="${x}" y="${y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="600" ${F}>pays $0.68</text>`;
      } else if (p === 3) {
        const x = lerp(s1x + boxW/2, s2x - boxW/2, t);
        const y = lerp(s1y, s2y, t);
        packet = `
          <rect x="${x - 34}" y="${y - 11}" width="68" height="22" rx="4" fill="#1b2a3d" />
          <text x="${x}" y="${y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="600" ${F}>solution</text>`;
      } else if (p === 4) {
        const x = lerp(s2x - boxW/2, s1x + boxW/2, t);
        const y = lerp(s2y, s1y, t);
        packet = `
          <rect x="${x - 30}" y="${y - 11}" width="60" height="22" rx="4" fill="#a15c24" />
          <text x="${x}" y="${y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="600" ${F}>pays $0.86</text>`;
      } else if (p === 5) {
        const y = 36 + 5 * Math.sin(t * Math.PI);
        packet = `
          <rect x="${s2x - 42}" y="${y - 1}" width="84" height="20" rx="4" fill="#2f6f5e" />
          <text x="${s2x}" y="${y + 12.5}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="600" ${F}>+$1.00 reward</text>`;
      }

      const cards = stages
        .map((st, si) => {
          const decided = (si === 0 && p >= 0) || (si === 1 && p >= 2) || (si === 2 && p >= 4);
          const gotPaid = (si === 0 && p >= 2) || (si === 1 && p >= 4) || (si === 2 && p >= 5);
          return st.agents
            .map((ag) => {
              const isWin = decided && ag.win;
              const isLoser = decided && !ag.win;
              const fill = isWin ? "#edf6f3" : "#ffffff";
              const stroke = isWin ? "#2f6f5e" : "#cfd6e0";
              let sub = `bids ${ag.bid}`;
              if (isWin && gotPaid) {
                sub = `paid ${st.payOut} · bid ${st.payIn}`;
              } else if (isWin) {
                sub = `won · bid ${st.payIn}`;
              } else if (isLoser) {
                sub = `bid ${ag.bid}`;
              }
              return `
                <g opacity="${isLoser ? 0.45 : 1}">
                  <rect x="${st.x - boxW/2}" y="${ag.y - boxH/2}" width="${boxW}" height="${boxH}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${isWin ? 1.8 : 1.1}" />
                  <text x="${st.x}" y="${ag.y - 3}" text-anchor="middle" fill="${isWin ? "#25594b" : "#181c22"}" font-size="11" font-weight="600" ${F}>${ag.name}</text>
                  <text x="${st.x}" y="${ag.y + 12}" text-anchor="middle" fill="${gotPaid && isWin ? "#854a1b" : "#687382"}" font-size="9" font-weight="${gotPaid && isWin ? 600 : 400}" ${F}>${sub}</text>
                </g>`;
            })
            .join("");
        })
        .join("");

      const legend = `
        <rect x="130" y="186" width="500" height="24" rx="5" fill="#ffffff" stroke="#e2e6ec" stroke-width="1" />
        <circle cx="164" cy="198" r="3.5" fill="#1b2a3d" />
        <text x="174" y="201.5" fill="#5c6675" font-size="9.5" font-weight="500" ${F}>State passes forward</text>
        <circle cx="312" cy="198" r="3.5" fill="#a15c24" />
        <text x="322" y="201.5" fill="#5c6675" font-size="9.5" font-weight="500" ${F}>Next winner pays previous provider</text>
        <circle cx="518" cy="198" r="3.5" fill="#2f6f5e" />
        <text x="528" y="201.5" fill="#5c6675" font-size="9.5" font-weight="500" ${F}>Winning chain</text>
      `;

      svg.innerHTML = `
        ${headers}
        ${edge0}${edge1}${edge2}
        <rect x="${ux - 36}" y="${uy - 28}" width="72" height="56" rx="7" fill="#ffffff" stroke="#2c5282" stroke-width="1.3" />
        <text x="${ux}" y="${uy - 3}" text-anchor="middle" fill="#181c22" font-size="11.5" font-weight="600" ${F}>User</text>
        <text x="${ux}" y="${uy + 13}" text-anchor="middle" fill="#687382" font-size="9" ${F}>$1.00 task</text>
        ${cards}
        ${packet}
        ${legend}
      `;

      if (!paused) requestAnimationFrame(draw);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        paused = !paused;
        toggleBtn.textContent = paused ? "Play" : "Pause";
        if (!paused) {
          phaseStart = performance.now();
          requestAnimationFrame(draw);
        }
      });
    }

    requestAnimationFrame(draw);
  }

  /* Model routing as Pandora's Box (looping animation) */
  function initPandoraDemo() {
    const svg = document.getElementById("pandora-anim-svg");
    const cap = document.getElementById("pandora-step-caption");
    const toggleBtn = document.getElementById("pandora-anim-toggle");
    if (!svg) return;
    watch(svg);

    const boxes = [
      { name: "Math Specialist", cheap: 0.78, res: 0.85, val: 0.72, x: 112 },
      { name: "Code Agent",      cheap: 0.71, res: 0.78, val: 0.84, x: 292 },
      { name: "Generalist",      cheap: 0.65, res: 0.71, val: 0.68, x: 472 },
      { name: "Fast Small",      cheap: 0.54, res: 0.58, val: 0.55, x: 652 }
    ];

    const phases = [
      { label: 'Sort specialists by reservation price <span class="math">r</span> (from each cheap estimate <span class="math">f</span>), highest first.', dur: 2100 },
      { label: 'Pay <span class="math">c</span> to run the accurate estimator <span class="math">g</span> on Math Specialist (<span class="math">g</span> = 0.72, below next <span class="math">r</span> = 0.78, so keep going).', dur: 2800 },
      { label: 'Pay <span class="math">c</span> to run <span class="math">g</span> on Code Agent, giving a refined estimate of <span class="math">g</span> = 0.84.', dur: 2200 },
      { label: 'Stop: the best refined estimate so far (0.84) beats every remaining <span class="math">r</span>.', dur: 2300 },
      { label: 'Commit to the Code Agent without paying to run <span class="math">g</span> on the other two.', dur: 2600 }
    ];

    let dotsWrap = null;
    if (cap && cap.parentNode) {
      dotsWrap = document.createElement("div");
      dotsWrap.className = "phase-dots";
      dotsWrap.innerHTML = phases.map((_, i) => `<button type="button" class="phase-dot" data-p="${i}" aria-label="Go to step ${i + 1}"></button>`).join("");
      cap.parentNode.appendChild(dotsWrap);
      dotsWrap.querySelectorAll(".phase-dot").forEach((dot) => {
        dot.addEventListener("click", () => {
          phaseIdx = parseInt(dot.dataset.p, 10);
          phaseStart = performance.now();
          if (paused) draw(performance.now());
        });
      });
    }

    let phaseIdx = REDUCED_MOTION ? 4 : 0;
    let phaseStart = performance.now();
    let paused = REDUCED_MOTION;
    if (paused && toggleBtn) toggleBtn.textContent = "Play";

    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const F = 'font-family="var(--font-sans)"';
    const M = (s) => `<tspan font-style="italic">${s}</tspan>`;

    function draw(now) {
      if (!paused && !isVisible(svg)) {
        phaseStart = now;
        requestAnimationFrame(draw);
        return;
      }
      if (!paused && now - phaseStart >= phases[phaseIdx].dur) {
        phaseIdx = (phaseIdx + 1) % phases.length;
        phaseStart = now;
      }
      const p = phaseIdx;
      const t = paused ? 1 : ease(Math.min(1, (now - phaseStart) / phases[p].dur));
      if (cap) cap.innerHTML = phases[p].label;
      if (dotsWrap) dotsWrap.querySelectorAll(".phase-dot").forEach((d, i) => d.classList.toggle("active", i === p));

      const opened = p >= 2 ? 2 : p >= 1 ? 1 : 0;
      const spent = opened;
      const best = opened === 0 ? null : opened === 1 ? 0.72 : 0.84;

      const boxMarkup = boxes.map((b, i) => {
        const isOpening = (p === 1 && i === 0) || (p === 2 && i === 1);
        const isOpened = i < opened;
        const isWinner = p >= 3 && i === 1;
        const isSkipped = p >= 3 && i >= 2;
        const lift = isOpening ? -16 * Math.min(1, t * 1.6) : isOpened ? -16 : 0;

        const stroke = isWinner ? "#2f6f5e" : isOpened ? "#2c5282" : "#cfd6e0";
        const fill = isWinner ? "#edf6f3" : isOpened ? "#edf2f7" : "#ffffff";
        const lidFill = isWinner ? "#2f6f5e" : isOpened ? "#2c5282" : "#cbd3de";
        const tag = isWinner ? "SELECTED" : isSkipped ? "NOT CHECKED" : isOpened ? "CHECKED" : `#${i + 1} IN ORDER`;
        const tagCol = isWinner ? "#25594b" : isOpened ? "#24436b" : "#687382";
        const revealing = isOpening && t < 0.4;
        const valText = isOpened ? (revealing ? "estimating…" : `${M("g")} = ${b.val.toFixed(2)}`) : `${M("g")} = ?`;
        const valCol = isWinner ? "#25594b" : isOpened ? "#24436b" : "#8b95a5";

        return `
          <g opacity="${isSkipped ? 0.42 : 1}">
            <rect x="${b.x - 66}" y="${56 + lift}" width="132" height="10" rx="3" fill="${lidFill}" />
            <rect x="${b.x - 70}" y="68" width="140" height="112" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${isWinner ? 1.8 : 1.2}" stroke-dasharray="${isSkipped ? "5 4" : "0"}" />
            <text x="${b.x}" y="90" text-anchor="middle" fill="${tagCol}" font-size="9.5" font-weight="700" letter-spacing="0.06em" ${F}>${tag}</text>
            <text x="${b.x}" y="112" text-anchor="middle" fill="#181c22" font-size="12.5" font-weight="600" ${F}>${b.name}</text>
            <text x="${b.x}" y="130" text-anchor="middle" fill="#5c6675" font-size="10" ${F}>${M("f")} = ${b.cheap.toFixed(2)} · ${M("r")} = ${b.res.toFixed(2)}</text>
            <rect x="${b.x - 42}" y="142" width="84" height="25" rx="5" fill="#ffffff" stroke="${stroke}" stroke-width="1" />
            <text x="${b.x}" y="158.5" text-anchor="middle" fill="${valCol}" font-size="11.5" font-weight="600" ${F}>${valText}</text>
          </g>`;
      }).join("");

      let costTag = "";
      if (p === 1 || p === 2) {
        const bx = boxes[p - 1].x;
        costTag = `
          <rect x="${bx - 42}" y="12" width="84" height="20" rx="4" fill="#faf3eb" stroke="#d9b896" stroke-width="1" />
          <text x="${bx}" y="25.5" text-anchor="middle" fill="#854a1b" font-size="9.5" font-weight="600" ${F}>query ${M("g")} (−${M("c")})</text>`;
      }

      const stop = p >= 3;
      const tallyCol = stop ? "#25594b" : "#3b4452";
      const tally = best === null
        ? `No costly ${M("g")} queries yet`
        : stop
        ? `Queried ${M("g")} on 2 of 4 · cost: 2${M("c")} · best ${M("g")} = 0.84 ≥ remaining ${M("r")} (0.71) → stop`
        : `Queried ${M("g")} on ${opened} of 4 · cost: ${spent}${M("c")} · best ${M("g")} = ${best.toFixed(2)} · next ${M("r")} = ${boxes[opened].res.toFixed(2)}`;
      const tallyMarkup = `
        <rect x="120" y="196" width="520" height="30" rx="6" fill="${stop ? "#edf6f3" : "#ffffff"}" stroke="${stop ? "#2f6f5e" : "#cfd6e0"}" stroke-width="1.1" />
        <text x="380" y="215.5" text-anchor="middle" fill="${tallyCol}" font-size="11.5" font-weight="500" ${F}>${tally}</text>`;

      svg.innerHTML = `${boxMarkup}${costTag}${tallyMarkup}`;

      if (!paused) requestAnimationFrame(draw);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        paused = !paused;
        toggleBtn.textContent = paused ? "Play" : "Pause";
        if (!paused) {
          phaseStart = performance.now();
          requestAnimationFrame(draw);
        }
      });
    }

    requestAnimationFrame(draw);
  }

  /* ============================================================
     Demo 4: Mitigating Reward Hacking (Single RM vs Ensemble vs Pessimism)
     ============================================================ */
  function initRewardHackingDemo() {
    const svg = document.getElementById("rh-svg");
    const captionEl = document.getElementById("rh-caption");
    const toggleBtn = document.getElementById("rh-anim-toggle");
    const mProxy = document.getElementById("rh-metric-proxy");
    const mOos = document.getElementById("rh-metric-oos");
    const mLimit = document.getElementById("rh-metric-limit");
    const modeBtns = Array.from(document.querySelectorAll("#demo-reward-hacking .rh-toggle"));
    if (!svg || !modeBtns.length) return;

    const F = 'font-family="var(--font-sans)"';

    const MODES = {
      single: {
        color: "#a15c24",
        tint: "#fdf6ee",
        border: "#dfb895",
        objHtml: `max<tspan font-size="8.5" dy="2">π</tspan><tspan dy="-2">  E[ r̂(x, y) ] − β D</tspan><tspan font-size="8.5" dy="2">KL</tspan><tspan dy="-2">(π ∥ π</tspan><tspan font-size="8.5" dy="2">ref</tspan><tspan dy="-2">)    ·    r̂ frozen from D</tspan>`,
        policySub2: `KL-anchored to <tspan font-style="italic">π</tspan><tspan font-size="7.5" dy="2">ref</tspan>`,
        proxyTitle: `Fixed Proxy RM  <tspan font-style="italic">r̂</tspan>`,
        proxySub1: `Scores <tspan font-style="italic">y</tspan> with frozen weights`,
        proxyBadge: "Frozen during RL",
        dataSub2: "Disconnected during RL",
        dataArrowLabel: "pre-fit once",
        updateLabel: `policy ascent ↑ on <tspan font-style="italic">r̂</tspan>(<tspan font-style="italic">x, y</tspan>)`,
        metrics: {
          proxy: "Frozen after pre-fit",
          oos: "Blind spots exploited",
          limit: "Overoptimizes at high KL"
        },
        steps: [
          "Step 1: Policy π<sub>θ</sub> samples responses y, gradually shifting outside the preference data support.",
          "Step 2: Frozen proxy r̂ scores y without seeing D again, misrating out-of-support errors too high.",
          "Step 3: Policy ascends on r̂(x, y), amplifying proxy blind spots while true quality drops."
        ]
      },
      ensemble: {
        color: "#2c5282",
        tint: "#f2f6fb",
        border: "#b7cce2",
        objHtml: `max<tspan font-size="8.5" dy="2">π</tspan><tspan dy="-2">  E[ agg(r̂</tspan><tspan font-size="8.5" dy="2">1</tspan><tspan dy="-2">, …, r̂</tspan><tspan font-size="8.5" dy="2">K</tspan><tspan dy="-2">) ] − β D</tspan><tspan font-size="8.5" dy="2">KL</tspan><tspan dy="-2">(π ∥ π</tspan><tspan font-size="8.5" dy="2">ref</tspan><tspan dy="-2">)    ·    diverse pretrain seeds</tspan>`,
        policySub2: `KL-anchored to <tspan font-style="italic">π</tspan><tspan font-size="7.5" dy="2">ref</tspan>`,
        proxyTitle: `RM Ensemble  {<tspan font-style="italic">r̂</tspan><tspan font-size="9" dy="2">1</tspan><tspan dy="-2">…</tspan><tspan font-style="italic">r̂</tspan><tspan font-size="9" dy="2">K</tspan><tspan dy="-2">}</tspan>`,
        proxySub1: `Aggregates <tspan font-style="italic">K</tspan> seeds (median / min)`,
        proxyBadge: "Frozen · diverse seeds",
        dataSub2: "Disconnected during RL",
        dataArrowLabel: "pre-fit once",
        updateLabel: `policy ascent ↑ on agg(<tspan font-style="italic">r̂</tspan><tspan font-size="7.5" dy="2">1</tspan><tspan dy="-2">…</tspan><tspan font-style="italic">r̂</tspan><tspan font-size="7.5" dy="2">K</tspan><tspan dy="-2">)</tspan>`,
        metrics: {
          proxy: "K frozen models",
          oos: "Disagreement dampens hacks",
          limit: "Shared RM blind spots"
        },
        steps: [
          "Step 1: Policy π<sub>θ</sub> samples responses y as optimization moves away from the preference dataset.",
          "Step 2: K reward models from different pretraining seeds score y; conservative aggregation dampens individual errors.",
          "Step 3: Policy updates on the aggregated score, mitigating variance hacks unless all K models share a blind spot."
        ]
      },
      pessimistic: {
        color: "#2f6f5e",
        tint: "#f0f7f4",
        border: "#a7d0c2",
        objHtml: `max<tspan font-size="8.5" dy="2">π</tspan><tspan dy="-2">  min</tspan><tspan font-size="8.5" dy="2">p ∈ U(D)</tspan><tspan dy="-2">  p(π, π′)    ·    subject to  L</tspan><tspan font-size="8.5" dy="2">pref</tspan><tspan dy="-2">(p; D) ≤ τ</tspan>`,
        policySub2: "Maximizer player",
        proxyTitle: `Adversarial Proxy  <tspan font-style="italic">p</tspan>`,
        proxySub1: `Updates ↓ against <tspan font-style="italic">π</tspan><tspan font-size="7.5" dy="2">θ</tspan><tspan dy="-2">'s samples</tspan>`,
        proxyBadge: "Active · constrained to U(D)",
        dataSub2: "Active constraint on p",
        dataArrowLabel: "anchors U(D)",
        updateLabel: `policy ascent ↑ on worst-case <tspan font-style="italic">p</tspan>`,
        metrics: {
          proxy: "Adversarial in U(D)",
          oos: "Penalized by adversary",
          limit: "Systematic bias in D"
        },
        steps: [
          "Step 1: Policy player π<sub>θ</sub> proposes responses y to maximize its preference win rate.",
          "Step 2: Adversarial proxy p updates against π<sub>θ</sub> to penalize unsupported y while staying consistent with D.",
          "Step 3: Policy ascends against the worst-case p in U(D), avoiding hacks without relying solely on heavy KL penalties."
        ]
      }
    };

    let currentMode = "single";
    let step = 0;
    let playing = true;
    let timer = null;

    function render() {
      const m = MODES[currentMode];
      const isPess = currentMode === "pessimistic";
      const isEns = currentMode === "ensemble";

      if (mProxy) mProxy.textContent = m.metrics.proxy;
      if (mOos) mOos.textContent = m.metrics.oos;
      if (mLimit) mLimit.textContent = m.metrics.limit;
      if (captionEl) captionEl.innerHTML = m.steps[step];

      const s0 = step === 0;
      const s1 = step === 1;
      const s2 = step === 2;

      const policyStroke = s0 || s2 ? m.color : "#cbd5e1";
      const policySW = s0 || s2 ? 2.1 : 1.3;
      const policyFill = s0 || s2 ? "#ffffff" : "#fbfaf7";

      const proxyStroke = s1 ? m.color : m.border;
      const proxySW = s1 ? 2.2 : 1.4;
      const proxyFill = s1 ? m.tint : "#ffffff";

      const dataStroke = s1 && isPess ? m.color : "#cbd5e1";
      const dataSW = s1 && isPess ? 2.0 : 1.25;
      const dataFill = s1 && isPess ? m.tint : "#fbfaf7";

      const sampleColor = s0 ? m.color : "#94a3b8";
      const sampleSW = s0 ? 2.3 : 1.5;

      const dataArrowColor = isPess ? (s1 ? m.color : "#5c9684") : "#94a3b8";
      const dataArrowSW = isPess ? (s1 ? 2.3 : 1.7) : 1.35;

      const updateColor = s2 ? m.color : "#94a3b8";
      const updateSW = s2 ? 2.3 : 1.5;

      const defs = `
        <defs>
          <marker id="rh-arr-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${m.color}" />
          </marker>
          <marker id="rh-arr-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#94a3b8" />
          </marker>
          <marker id="rh-arr-pess-soft" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#5c9684" />
          </marker>
        </defs>
      `;

      // Objective bar at top
      const objBar = `
        <rect x="24" y="8" width="712" height="32" rx="7" fill="#f6f4ee" stroke="#e4dfd5" stroke-width="1" />
        <rect x="34" y="15" width="70" height="18" rx="4" fill="${m.tint}" stroke="${m.border}" stroke-width="1" />
        <text x="69" y="27.2" text-anchor="middle" fill="${m.color}" font-size="9" font-weight="700" letter-spacing="0.05em" ${F}>OBJECTIVE</text>
        <text x="418" y="28" text-anchor="middle" fill="#1e293b" font-size="11.2" font-weight="600" ${F}>${m.objHtml}</text>
      `;

      // Ensemble stack shadow cards
      const ensStack = isEns
        ? `
          <rect x="294" y="54" width="206" height="102" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.1" />
          <rect x="289" y="59" width="206" height="102" rx="10" fill="#fbfcfd" stroke="#bfcfe0" stroke-width="1.2" />
        `
        : "";

      // Policy card (left)
      const policyCard = `
        <rect x="24" y="68" width="178" height="94" rx="10" fill="${policyFill}" stroke="${policyStroke}" stroke-width="${policySW}" />
        <text x="113" y="95" text-anchor="middle" fill="#111418" font-size="13" font-weight="700" ${F}>Policy <tspan font-style="italic">π</tspan><tspan font-size="9.5" dy="2.5">θ</tspan></text>
        <text x="113" y="117" text-anchor="middle" fill="#475569" font-size="10.4" ${F}>Samples <tspan font-style="italic">y</tspan> ~ <tspan font-style="italic">π</tspan><tspan font-size="8" dy="2">θ</tspan><tspan dy="-2">(· | </tspan><tspan font-style="italic">x</tspan>)</text>
        <text x="113" y="143" text-anchor="middle" fill="#64748b" font-size="9.6" font-weight="500" ${F}>${m.policySub2}</text>
      `;

      // Center Proxy / Ensemble / Adversary card
      const proxyCard = `
        ${ensStack}
        <rect x="284" y="64" width="206" height="102" rx="10" fill="${proxyFill}" stroke="${proxyStroke}" stroke-width="${proxySW}" />
        <text x="387" y="92" text-anchor="middle" fill="#111418" font-size="12.8" font-weight="700" ${F}>${m.proxyTitle}</text>
        <text x="387" y="114" text-anchor="middle" fill="#475569" font-size="10.2" ${F}>${m.proxySub1}</text>
        <rect x="315" y="129" width="144" height="22" rx="11" fill="${m.tint}" stroke="${m.border}" stroke-width="1" />
        <text x="387" y="143.5" text-anchor="middle" fill="${m.color}" font-size="9.6" font-weight="600" ${F}>${m.proxyBadge}</text>
      `;

      // Right Preference Data card
      const dataCard = `
        <rect x="572" y="68" width="164" height="94" rx="10" fill="${dataFill}" stroke="${dataStroke}" stroke-width="${dataSW}" />
        <text x="654" y="95" text-anchor="middle" fill="#111418" font-size="12.6" font-weight="700" ${F}>Preference Data <tspan font-style="italic">D</tspan></text>
        <text x="654" y="117" text-anchor="middle" fill="#475569" font-size="10.2" ${F}>Fixed pairs (<tspan font-style="italic">x, y</tspan><tspan font-size="8" dy="2">w</tspan><tspan dy="-2">, </tspan><tspan font-style="italic">y</tspan><tspan font-size="8" dy="2">l</tspan><tspan dy="-2">)</tspan></text>
        <text x="654" y="143" text-anchor="middle" fill="${isPess ? m.color : "#7c8594"}" font-size="9.5" font-weight="${isPess ? 600 : 500}" ${F}>${m.dataSub2}</text>
      `;

      // Arrow 1: Policy -> Proxy (sample y)
      const sampleArrow = `
        <line x1="202" y1="98" x2="278" y2="98" stroke="${sampleColor}" stroke-width="${sampleSW}" marker-end="url(#${s0 ? "rh-arr-active" : "rh-arr-muted"})" />
        <text x="242" y="89" text-anchor="middle" fill="${s0 ? m.color : "#64748b"}" font-size="10" font-weight="${s0 ? 600 : 500}" ${F}>sample <tspan font-style="italic">y</tspan></text>
      `;

      // Optional Arrow 1b (Pessimistic only): Adversary counter-update
      const advArrow = isPess
        ? `
          <line x1="284" y1="136" x2="208" y2="136" stroke="${s1 ? m.color : "#5c9684"}" stroke-width="${s1 ? 2.1 : 1.4}" stroke-dasharray="4 3" marker-end="url(#${s1 ? "rh-arr-active" : "rh-arr-pess-soft"})" />
          <text x="243" y="152" text-anchor="middle" fill="${s1 ? m.color : "#4c7c6d"}" font-size="9.5" font-weight="600" ${F}>adversary ↓</text>
        `
        : "";

      // Arrow 2: Data D -> Proxy
      const dataArrowMarker = isPess ? (s1 ? "rh-arr-active" : "rh-arr-pess-soft") : "rh-arr-muted";
      const dataArrow = `
        <line x1="572" y1="115" x2="496" y2="115" stroke="${dataArrowColor}" stroke-width="${dataArrowSW}" ${isPess ? "" : 'stroke-dasharray="4 4"'} marker-end="url(#${dataArrowMarker})" />
        <text x="533" y="105" text-anchor="middle" fill="${isPess ? m.color : "#7c8594"}" font-size="9.6" font-weight="${isPess ? 600 : 500}" ${F}>${m.dataArrowLabel}</text>
      `;

      // Arrow 3: Bottom update feedback loop (Proxy -> Policy)
      const updateLoop = `
        <path d="M 387 166 L 387 204 Q 387 214 377 214 L 123 214 Q 113 214 113 204 L 113 168" fill="none" stroke="${updateColor}" stroke-width="${updateSW}" stroke-linejoin="round" marker-end="url(#${s2 ? "rh-arr-active" : "rh-arr-muted"})" />
        <rect x="164" y="201" width="172" height="24" rx="12" fill="${s2 ? m.tint : "#fdfdfb"}" stroke="${s2 ? m.border : "#e2ddd4"}" stroke-width="1" />
        <text x="250" y="216.5" text-anchor="middle" fill="${s2 ? m.color : "#475569"}" font-size="10" font-weight="${s2 ? 600 : 500}" ${F}>${m.updateLabel}</text>
      `;

      // Step indicator dots (bottom right)
      const stepDots = [0, 1, 2]
        .map((idx) => {
          const dx = 682 + idx * 18;
          const active = idx === step;
          return `<circle cx="${dx}" cy="213" r="${active ? 4.2 : 3}" fill="${active ? m.color : "#cbd5e1"}" />`;
        })
        .join("");
      const stepLabel = `<text x="668" y="216.5" text-anchor="end" fill="#7c8594" font-size="9.5" font-weight="500" ${F}>Step ${step + 1}/3</text>${stepDots}`;

      svg.innerHTML = defs + objBar + policyCard + proxyCard + dataCard + sampleArrow + advArrow + dataArrow + updateLoop + stepLabel;
    }

    function startTimer() {
      stopTimer();
      timer = setInterval(() => {
        step = (step + 1) % 3;
        render();
      }, 2800);
    }

    function stopTimer() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode;
        if (!mode || !MODES[mode]) return;
        currentMode = mode;
        step = 0;
        modeBtns.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("is-active", isAct);
          b.setAttribute("aria-selected", isAct ? "true" : "false");
        });
        render();
        if (playing) startTimer();
      });
    });

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        playing = !playing;
        toggleBtn.textContent = playing ? "Pause" : "Play";
        if (playing) startTimer();
        else stopTimer();
      });
    }

    render();
    startTimer();
  }

  /* ============================================================
     Demo 5: Prediction-Powered Evaluation (Proxy vs Full vs PPI)
     ============================================================ */
  function initPPIDemo() {
    const svg = document.getElementById("ppi-svg");
    const nSlider = document.getElementById("ppi-n");
    const rSlider = document.getElementById("ppi-r");
    const nVal = document.getElementById("ppi-n-val");
    const rVal = document.getElementById("ppi-r-val");
    const promptEl = document.getElementById("ppi-stage-prompt");
    const mClassical = document.getElementById("ppi-ci-classical");
    const mHybrid = document.getElementById("ppi-ci-hybrid");
    const mReduction = document.getElementById("ppi-reduction");
    if (!svg) return;

    function render() {
      const n = parseInt(nSlider.value, 10);
      const r = parseFloat(rSlider.value);
      nVal.textContent = n;
      rVal.textContent = r.toFixed(2);

      const trueTheta = 0.72;
      const autoTheta = 0.81;
      const sigmaY = Math.sqrt(trueTheta * (1 - trueTheta));
      const sigmaF = Math.sqrt(autoTheta * (1 - autoTheta));
      const N = 2000;

      const seAuto = sigmaF / Math.sqrt(N);
      const seClassical = sigmaY / Math.sqrt(n);
      const seHybrid = Math.sqrt(
        (sigmaY * sigmaY / n) * (1 - (N / (n + N)) * r * r)
      );

      const ciAuto = 1.96 * seAuto;
      const ciClassical = 1.96 * seClassical;
      const ciHybrid = 1.96 * seHybrid;
      const reduction = (1 - ciHybrid / ciClassical) * 100;
      const effN = Math.round(n * Math.pow(seClassical / seHybrid, 2));

      if (promptEl) {
        promptEl.innerHTML = `<span class="stage-label">Task:</span> Estimate accuracy on 2,000 prompts (${n} full evaluations + 2,000 proxy predictions, +9% bias)`;
      }
      mClassical.textContent = `±${(ciClassical * 100).toFixed(1)}%`;
      mHybrid.textContent = `±${(ciHybrid * 100).toFixed(1)}%`;
      mReduction.textContent =
        reduction > 0.5
          ? `${reduction.toFixed(0)}% narrower (~${effN.toLocaleString()} effective evaluations)`
          : "0% (reduces to full evals only when r = 0)";

      const vMin = 0.45, vMax = 0.95;
      const xMin = 168, xMax = 582;
      const toX = (v) => xMin + ((v - vMin) / (vMax - vMin)) * (xMax - xMin);

      const trueX = toX(trueTheta);
      const aLo = toX(Math.max(vMin, autoTheta - ciAuto));
      const aHi = toX(Math.min(vMax, autoTheta + ciAuto));
      const aMid = toX(autoTheta);

      const cLo = toX(Math.max(vMin, trueTheta - ciClassical));
      const cHi = toX(Math.min(vMax, trueTheta + ciClassical));
      const cMid = toX(trueTheta);

      const hLo = toX(Math.max(vMin, trueTheta - ciHybrid));
      const hHi = toX(Math.min(vMax, trueTheta + ciHybrid));
      const hMid = toX(trueTheta);

      function bellPath(mu, se, baseY) {
        const height = Math.min(34, Math.max(10, 0.9 / se));
        const pts = [];
        const steps = 80;
        for (let i = 0; i <= steps; i++) {
          const v = vMin + (i / steps) * (vMax - vMin);
          const z = (v - mu) / se;
          const y = baseY - height * Math.exp(-0.5 * z * z);
          pts.push(`${i === 0 ? "M" : "L"} ${toX(v).toFixed(1)} ${y.toFixed(1)}`);
        }
        return `${pts.join(" ")} L ${xMax} ${baseY} L ${xMin} ${baseY} Z`;
      }

      const autoBell = bellPath(autoTheta, seAuto, 54);
      const classicalBell = bellPath(trueTheta, seClassical, 108);
      const hybridBell = bellPath(trueTheta, seHybrid, 162);

      const ticks = [0.5, 0.6, 0.7, 0.8, 0.9];

      svg.innerHTML = `
        <line x1="${trueX}" y1="18" x2="${trueX}" y2="174" stroke="#5c6675" stroke-dasharray="4 4" stroke-width="1.2" />
        <text x="${trueX}" y="12" text-anchor="middle" fill="#3b4452" font-size="10.5" font-weight="600" font-family="var(--font-sans)">True accuracy (72%)</text>

        <path d="${autoBell}" fill="#a15c24" fill-opacity="0.14" stroke="#a15c24" stroke-opacity="0.55" stroke-width="1" />
        <text x="10" y="50" fill="#854a1b" font-size="11.5" font-family="var(--font-sans)" font-weight="600">Proxy only</text>
        <text x="10" y="63" fill="#a15c24" font-size="9.5" font-family="var(--font-sans)">tight, but biased (+9%)</text>
        <line x1="${aLo}" y1="54" x2="${aHi}" y2="54" stroke="#a15c24" stroke-width="4" stroke-linecap="round" opacity="0.6" />
        <line x1="${aLo}" y1="47" x2="${aLo}" y2="61" stroke="#a15c24" stroke-width="2" />
        <line x1="${aHi}" y1="47" x2="${aHi}" y2="61" stroke="#a15c24" stroke-width="2" />
        <circle cx="${aMid}" cy="54" r="4.5" fill="#854a1b" />

        <path d="${classicalBell}" fill="#64748b" fill-opacity="0.14" stroke="#64748b" stroke-opacity="0.45" stroke-width="1" />
        <text x="10" y="104" fill="#3b4452" font-size="11.5" font-family="var(--font-sans)" font-weight="600">Full evals only</text>
        <text x="10" y="117" fill="#687382" font-size="9.5" font-family="var(--font-sans)">unbiased, wide CI</text>
        <line x1="${cLo}" y1="108" x2="${cHi}" y2="108" stroke="#64748b" stroke-width="4" stroke-linecap="round" opacity="0.6" />
        <line x1="${cLo}" y1="101" x2="${cLo}" y2="115" stroke="#475569" stroke-width="2" />
        <line x1="${cHi}" y1="101" x2="${cHi}" y2="115" stroke="#475569" stroke-width="2" />
        <circle cx="${cMid}" cy="108" r="4.5" fill="#3b4452" />

        <path d="${hybridBell}" fill="#2c5282" fill-opacity="0.16" stroke="#2c5282" stroke-opacity="0.6" stroke-width="1.1" />
        <text x="10" y="158" fill="#1b2a3d" font-size="11.5" font-family="var(--font-sans)" font-weight="600">Full evals + proxy</text>
        <text x="10" y="171" fill="#2c5282" font-size="9.5" font-family="var(--font-sans)">PPI: unbiased &amp; tighter</text>
        <line x1="${hLo}" y1="162" x2="${hHi}" y2="162" stroke="#2c5282" stroke-width="4.5" stroke-linecap="round" opacity="0.55" />
        <line x1="${hLo}" y1="154" x2="${hLo}" y2="170" stroke="#2c5282" stroke-width="2.2" />
        <line x1="${hHi}" y1="154" x2="${hHi}" y2="170" stroke="#2c5282" stroke-width="2.2" />
        <circle cx="${hMid}" cy="162" r="5" fill="#1b2a3d" />

        <line x1="${xMin}" y1="176" x2="${xMax}" y2="176" stroke="#cfd6e0" stroke-width="1.2" />
        ${ticks
          .map(
            (t) => `
          <line x1="${toX(t)}" y1="176" x2="${toX(t)}" y2="181" stroke="#94a3b8" stroke-width="1.2" />
          <text x="${toX(t)}" y="194" text-anchor="middle" fill="#5c6675" font-size="10.5" font-weight="500" font-family="var(--font-sans)">${Math.round(t * 100)}%</text>
        `
          )
          .join("")}
      `;
    }

    nSlider.addEventListener("input", render);
    rSlider.addEventListener("input", render);
    render();
  }

  /* ============================================================
     Demo 5: Conformal Risk Control (Claim-Level Hallucination Filtering)
     ============================================================ */
  function initConformalDemo() {
    const listEl = document.getElementById("conformal-claims");
    const outputEl = document.getElementById("conformal-output");
    const alphaSlider = document.getElementById("conformal-alpha");
    const alphaVal = document.getElementById("conformal-alpha-val");
    const lambdaEl = document.getElementById("conformal-lambda");
    const sizeEl = document.getElementById("conformal-size");
    const hitEl = document.getElementById("conformal-hit");
    if (!listEl) return;

    const claims = [
      { text: "Marie Curie was born in Warsaw in 1867.", score: 0.97, factual: true },
      { text: "She won Nobel Prizes in both Physics (1903) and Chemistry (1911).", score: 0.95, factual: true },
      { text: "She discovered the elements polonium and radium.", score: 0.91, factual: true },
      { text: "She was the first woman to become a professor at the University of Paris.", score: 0.83, factual: true },
      { text: "She served as president of the French Academy of Sciences in 1922.", score: 0.66, factual: false },
      { text: "She received an honorary doctorate from Oxford University in 1919.", score: 0.51, factual: false }
    ];

    function render() {
      const alpha = parseFloat(alphaSlider.value);
      alphaVal.textContent = alpha.toFixed(2);

      const lambda = Math.max(0.45, Math.min(0.96, 0.96 - 1.60 * alpha));

      let keptCount = 0;
      let hallucKept = 0;
      const keptSpans = [];
      const html = claims
        .map((c) => {
          const kept = c.score >= lambda;
          if (kept) {
            keptCount += 1;
            if (!c.factual) hallucKept += 1;
            keptSpans.push(
              c.factual
                ? `<span>${c.text}</span>`
                : `<span class="crc-out-halluc">${c.text}</span>`
            );
          }
          const rowClass = kept
            ? c.factual
              ? "crc-claim kept"
              : "crc-claim kept halluc"
            : "crc-claim filtered";
          const status = kept
            ? c.factual
              ? `<span class="crc-badge kept">kept · factual</span>`
              : `<span class="crc-badge halluc">kept · hallucination</span>`
            : `<span class="crc-badge filtered">${c.factual ? "filtered" : "filtered · caught"}</span>`;
          return `
            <div class="${rowClass}">
              <span class="crc-score">${c.score.toFixed(2)}</span>
              <span class="crc-text">${c.text}</span>
              ${status}
            </div>
          `;
        })
        .join("");

      listEl.innerHTML = html;
      if (outputEl) {
        outputEl.innerHTML = `<span class="stage-label">Returned response:</span> ${keptSpans.length ? keptSpans.join(" ") : "<em>(abstain)</em>"}`;
      }
      if (lambdaEl) lambdaEl.textContent = lambda.toFixed(2);
      if (sizeEl) sizeEl.textContent = `${keptCount} of ${claims.length}`;
      if (hitEl) {
        hitEl.textContent = hallucKept === 0 ? "0" : `${hallucKept} of 2`;
        hitEl.style.color = hallucKept === 0 ? "#25594b" : "#a15c24";
      }
    }

    alphaSlider.addEventListener("input", render);
    render();
  }

  document.addEventListener("DOMContentLoaded", initDemos);
})();
