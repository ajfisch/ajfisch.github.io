// Main UI logic: theme toggle, publication rendering, filtering, search, BibTeX copy

(function () {
  const TOPICS = [
    "All",
    "Multi-Agent & Routing",
    "Reasoning & Collaboration",
    "Efficient Inference",
    "Alignment",
    "Efficient Evaluation",
    "Uncertainty & Conformal",
    "QA & NLP"
  ];

  const TOPIC_LABELS = {
    "All": "All",
    "Multi-Agent & Routing": "Multi-Agent",
    "Reasoning & Collaboration": "Collaborative AI",
    "Efficient Inference": "Efficient Inference",
    "Alignment": "Alignment",
    "Efficient Evaluation": "Evaluation",
    "Uncertainty & Conformal": "Uncertainty",
    "QA & NLP": "QA & NLP"
  };
  const label = (t) => TOPIC_LABELS[t] || t;

  let activeTopic = "All";
  let hoveredTopic = null;
  let searchQuery = "";
  let awardsOnly = false;

  function initTheme() {
    document.documentElement.removeAttribute("data-theme");
    try { localStorage.removeItem("theme"); } catch (_) {}
  }

  const COMPOUND_SURNAMES = {
    "Felipe Maia Polo": "F.\u00A0Maia\u00A0Polo",
    "Yasin Abbasi Yadkori": "Y.\u00A0Abbasi\u00A0Yadkori"
  };

  function shortenAuthor(name) {
    if (name === "et al.") return "et\u00A0al.";
    const star = name.endsWith("*") ? "*" : "";
    const clean = star ? name.slice(0, -1).trim() : name.trim();
    if (COMPOUND_SURNAMES[clean]) return COMPOUND_SURNAMES[clean] + star;
    const parts = clean.split(/\s+/);
    if (parts.length < 2) return name;
    return `${parts[0][0].toUpperCase()}.\u00A0${parts[parts.length - 1]}${star}`;
  }

  function formatAuthors(authors) {
    return authors
      .map((a) => {
        const short = shortenAuthor(a);
        if (a.includes("Adam Fisch")) {
          return `<strong>${short}</strong>`;
        }
        return short;
      })
      .join(", ");
  }

  function makeBibtex(p) {
    const cleanAuthors = p.authors
      .map((a) => (a === "et al." ? "others" : a.replace(/\*/g, "")))
      .join(" and ");
    const entryType = p.preprint ? "article" : p.venue.includes("TMLR") ? "article" : "inproceedings";
    const venueLine = p.preprint
      ? `  journal={arXiv preprint arXiv:${p.arxiv}},`
      : p.venue.includes("TMLR")
      ? `  journal={Transactions on Machine Learning Research (TMLR)},`
      : `  booktitle={${p.venue.replace(/\s+\d{4}$/, "")}},`;

    return `@${entryType}{${p.id},
  title={${p.title}},
  author={${cleanAuthors}},
${venueLine}
  year={${p.year}},
  url={https://arxiv.org/abs/${p.arxiv}}
}`;
  }

  function paperTime(p) {
    const m = (p.arxiv || "").match(/^(\d{2})(\d{2})\./);
    if (m) {
      const ay = 2000 + parseInt(m[1], 10);
      const am = Math.max(1, Math.min(12, parseInt(m[2], 10)));
      if (ay === p.year) {
        return p.year + (am - 0.5) / 12;
      }
      if (ay < p.year) {
        return p.year + 0.16;
      }
    }
    return p.year + 0.5;
  }

  function edgeTaper(t, tMin, tMax, pad) {
    if (t <= tMin || t >= tMax) return 0;
    if (t < tMin + pad) {
      const u = (t - tMin) / pad;
      return 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    if (t > tMax - pad) {
      const u = (tMax - t) / pad;
      return 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
    return 1;
  }

  function buildPolyline(pts) {
    if (pts.length < 2) return "";
    let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)}`;
    }
    return d;
  }

  function buildWaveSegments(ts, vals, globalMax, timeX, baseY, maxPeakH) {
    const thresh = globalMax * 0.012;
    const segments = [];
    let cur = null;

    for (let i = 0; i < ts.length; i++) {
      const v = vals[i];
      if (v > thresh) {
        if (!cur) {
          cur = [];
          if (i > 0) cur.push([timeX(ts[i - 1]), baseY]);
        }
        cur.push([timeX(ts[i]), baseY - (v / globalMax) * maxPeakH]);
      } else if (cur) {
        cur.push([timeX(ts[i]), baseY]);
        segments.push(cur);
        cur = null;
      }
    }
    if (cur) {
      cur.push([timeX(ts[ts.length - 1]), baseY]);
      segments.push(cur);
    }
    return segments;
  }

  function renderTimeline() {
    const wrap = document.getElementById("pub-timeline");
    if (!wrap || !window.PUBLICATIONS) return;

    const series = [
      { topic: "QA & NLP",                  color: "#64748b", id: "qa" },
      { topic: "Uncertainty & Conformal",   color: "#2c7a7b", id: "unc" },
      { topic: "Efficient Inference",       color: "#2b6cb0", id: "inf" },
      { topic: "Alignment",                 color: "#9a5a3a", id: "aln" },
      { topic: "Efficient Evaluation",      color: "#5b5ea6", id: "evl" },
      { topic: "Reasoning & Collaboration", color: "#2f6f5e", id: "col" },
      { topic: "Multi-Agent & Routing",     color: "#24518c", id: "mar" }
    ];

    const minY = 2016;
    const maxY = 2026;
    const tMin = 2016.0;
    const tMax = 2027.0;

    const plotW = 700;
    const xStart = 8;
    const xEnd = plotW - 10;

    const topPad = 34;
    const rowStep = 14.5;
    const maxPeakH = 37;
    const axisY = topPad + (series.length - 1) * rowStep;
    const yearTextY = axisY + 14;
    const eraY = axisY + 25;
    const svgH = eraY + 15;

    const timeX = (t) => xStart + ((t - tMin) / (tMax - tMin)) * (xEnd - xStart);
    const yearCenterX = (yr) => timeX(yr + 0.5);

    const N = 220;
    const sigma = 0.54;
    const ts = Array.from({ length: N }, (_, i) => tMin + (i / (N - 1)) * (tMax - tMin));

    const seriesData = series.map((s) => {
      const papers = window.PUBLICATIONS.filter((p) => {
        if (!p.topics.includes(s.topic)) return false;
        if (awardsOnly && !p.award) return false;
        return true;
      });
      const pts = papers.map(paperTime);
      const vals = ts.map((t) => {
        if (!pts.length) return 0;
        let sum = 0;
        for (let i = 0; i < pts.length; i++) {
          const d = (t - pts[i]) / sigma;
          sum += Math.exp(-0.5 * d * d);
        }
        return sum * edgeTaper(t, tMin, tMax, 0.45);
      });
      const years = papers.map((p) => p.year);
      const awards = papers.filter((p) => p.award).length;
      return {
        ...s,
        papers,
        count: papers.length,
        minYr: years.length ? Math.min(...years) : null,
        maxYr: years.length ? Math.max(...years) : null,
        awards,
        vals
      };
    });

    let globalMax = 0;
    seriesData.forEach((s) => {
      for (let i = 0; i < s.vals.length; i++) {
        if (s.vals[i] > globalMax) globalMax = s.vals[i];
      }
    });
    if (globalMax <= 0) globalMax = 1;

    const defs = seriesData
      .map(
        (s) => `
        <linearGradient id="ridge-grad-${s.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${s.color}" stop-opacity="0.22" />
          <stop offset="68%" stop-color="${s.color}" stop-opacity="0.08" />
          <stop offset="100%" stop-color="${s.color}" stop-opacity="0.015" />
        </linearGradient>
        <linearGradient id="ridge-grad-hi-${s.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${s.color}" stop-opacity="0.33" />
          <stop offset="68%" stop-color="${s.color}" stop-opacity="0.13" />
          <stop offset="100%" stop-color="${s.color}" stop-opacity="0.025" />
        </linearGradient>`
      )
      .join("");

    let axisMarkup = `<line x1="${xStart}" y1="${axisY + 0.5}" x2="${xEnd}" y2="${axisY + 0.5}" stroke="#e2ddd4" stroke-width="1" />`;
    for (let yr = minY; yr <= maxY; yr++) {
      const x = yearCenterX(yr);
      const isMajor = yr === 2016 || yr === 2021 || yr === 2026;
      axisMarkup += `
        <line x1="${x.toFixed(1)}" y1="${axisY + 0.5}" x2="${x.toFixed(1)}" y2="${(axisY + (isMajor ? 4.5 : 3)).toFixed(1)}" stroke="${isMajor ? "#c8c2b7" : "#dcd7ce"}" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${yearTextY}" text-anchor="middle" fill="${isMajor ? "#3e4652" : "#7c8594"}" font-size="9.5" font-weight="${isMajor ? 600 : 400}" font-family="var(--font-sans)">${yr}</text>
      `;
    }

    const eras = [
      { name: "FAIR", start: 2016.05, end: 2017.85 },
      { name: "MIT", start: 2018.02, end: 2023.85 },
      { name: "Google DeepMind", start: 2024.02, end: 2026.95 }
    ];
    const eraMarkup = eras
      .map((er) => {
        const x0 = timeX(er.start);
        const x1 = timeX(er.end);
        const mid = (x0 + x1) / 2;
        return `
          <line x1="${x0.toFixed(1)}" y1="${eraY}" x2="${x1.toFixed(1)}" y2="${eraY}" stroke="#d5d0c7" stroke-width="1" />
          <line x1="${x0.toFixed(1)}" y1="${eraY - 2.5}" x2="${x0.toFixed(1)}" y2="${eraY + 2}" stroke="#d5d0c7" stroke-width="1" />
          <line x1="${x1.toFixed(1)}" y1="${eraY - 2.5}" x2="${x1.toFixed(1)}" y2="${eraY + 2}" stroke="#d5d0c7" stroke-width="1" />
          <text x="${mid.toFixed(1)}" y="${eraY + 11.5}" text-anchor="middle" fill="#687382" font-size="9.2" font-weight="500" letter-spacing="0.03em" font-family="var(--font-sans)">${er.name}</text>
        `;
      })
      .join("");

    const focusedTopic = hoveredTopic || (activeTopic !== "All" ? activeTopic : null);
    wrap.classList.toggle("has-focus", Boolean(focusedTopic));

    const labelsMarkup = seriesData
      .map((s, idx) => {
        const baseY = topPad + idx * rowStep;
        const isFocused = focusedTopic === s.topic;
        const isSelected = activeTopic === s.topic;
        return `
          <g class="ridge-label-row ${isFocused ? "is-focused" : ""}" data-topic="${s.topic}" role="button" tabindex="0" aria-label="Filter by ${s.topic} (${s.count} papers)">
            <rect x="0" y="${(baseY - 7.5).toFixed(1)}" width="124" height="14.5" fill="transparent" />
            <text class="ridge-label" x="103" y="${(baseY + 2.8).toFixed(1)}" text-anchor="end" fill="${isFocused || isSelected ? s.color : "#343b46"}" font-size="10.2" font-weight="${isFocused || isSelected ? 600 : 500}" font-family="var(--font-sans)">${label(s.topic)}</text>
            <line class="ridge-swatch" x1="110" y1="${(baseY - 0.5).toFixed(1)}" x2="119" y2="${(baseY - 0.5).toFixed(1)}" stroke="${s.color}" stroke-width="${isFocused ? 2.4 : 1.7}" stroke-linecap="round" opacity="${isFocused ? 1 : 0.8}" />
          </g>
        `;
      })
      .join("");

    const curvesMarkup = seriesData
      .map((s, idx) => {
        const baseY = topPad + idx * rowStep;
        const isFocused = focusedTopic === s.topic;
        const segs = buildWaveSegments(ts, s.vals, globalMax, timeX, baseY, maxPeakH);

        const pathsMarkup = segs
          .map((pts) => {
            const strokeD = buildPolyline(pts);
            const areaD = `${strokeD} Z`;
            return `
              <path class="ridge-veil" d="${areaD}" fill="#fffefd" fill-opacity="0.72" />
              <path class="ridge-fill" d="${areaD}" fill="url(#${isFocused ? "ridge-grad-hi" : "ridge-grad"}-${s.id})" opacity="${isFocused ? 1 : 0.94}" />
              <path class="ridge-stroke" d="${strokeD}" fill="none" stroke="${s.color}" stroke-width="${isFocused ? 2.15 : 1.5}" stroke-opacity="${isFocused ? 1 : 0.88}" stroke-linecap="round" stroke-linejoin="round" />
            `;
          })
          .join("");

        return `
          <g class="ridge-series ${isFocused ? "is-focused" : ""}" data-topic="${s.topic}" role="button" tabindex="0" aria-label="Filter by ${s.topic} (${s.count} papers)">
            <rect x="${xStart}" y="${(baseY - 8).toFixed(1)}" width="${xEnd - xStart}" height="14.5" fill="transparent" />
            <line class="ridge-base" x1="${xStart}" y1="${baseY.toFixed(1)}" x2="${xEnd}" y2="${baseY.toFixed(1)}" stroke="${isFocused ? s.color : "#ebe7df"}" stroke-width="0.75" stroke-opacity="${isFocused ? 0.42 : 0.82}" />
            ${pathsMarkup}
          </g>
        `;
      })
      .join("");

    wrap.innerHTML = `
      <div class="ridge-layout">
        <div class="ridge-labels-col">
          <svg viewBox="0 0 124 ${svgH}" aria-hidden="true">
            ${labelsMarkup}
          </svg>
        </div>
        <div class="ridge-scroll">
          <svg viewBox="0 0 ${plotW} ${svgH}" role="img" aria-label="Smooth overlapping density curves of publications by research area from 2016 to 2026">
            <defs>${defs}</defs>
            ${curvesMarkup}
            ${axisMarkup}
            ${eraMarkup}
          </svg>
        </div>
      </div>
      <div class="ridge-readout" id="ridge-readout"></div>
    `;

    const readoutEl = wrap.querySelector("#ridge-readout");
    const seriesByTopic = new Map(seriesData.map((s) => [s.topic, s]));

    function updateReadout(topic) {
      if (!readoutEl) return;
      if (!topic) {
        const total = window.PUBLICATIONS.filter((p) => !awardsOnly || p.award).length;
        readoutEl.innerHTML = `
          <span class="ridge-readout-left">
            <span class="ridge-readout-meta">Publication waves across 7 research themes (${total} ${awardsOnly ? "awarded " : ""}papers, 2016&ndash;2026)</span>
          </span>
          <span class="ridge-readout-hint">Hover a curve &middot; click to filter</span>
        `;
        return;
      }
      const info = seriesByTopic.get(topic);
      if (!info) return;
      const spanStr = info.minYr
        ? info.minYr === info.maxYr
          ? `${info.minYr}`
          : `${info.minYr}&ndash;${info.maxYr}`
        : "no matching papers";
      const awardStr = info.awards
        ? ` &middot; ${info.awards} ${info.awards === 1 ? "award / spotlight" : "awards &amp; spotlights"}`
        : "";
      const actionHint = activeTopic === topic ? "Click to show all" : "Click to filter";
      readoutEl.innerHTML = `
        <span class="ridge-readout-left">
          <span class="ridge-readout-swatch" style="background:${info.color};"></span>
          <span class="ridge-readout-topic">${info.topic}</span>
          <span class="ridge-readout-meta">&middot; ${info.count} ${info.count === 1 ? "paper" : "papers"} (${spanStr})${awardStr}</span>
        </span>
        <span class="ridge-readout-hint">${actionHint}</span>
      `;
    }

    function applyFocusVisuals(topic) {
      const eff = topic || (activeTopic !== "All" ? activeTopic : null);
      wrap.classList.toggle("has-focus", Boolean(eff));

      wrap.querySelectorAll(".ridge-label-row").forEach((g) => {
        const t = g.dataset.topic;
        const info = seriesByTopic.get(t);
        const isF = eff === t;
        g.classList.toggle("is-focused", isF);
        const lbl = g.querySelector(".ridge-label");
        if (lbl && info) {
          lbl.setAttribute("fill", isF || activeTopic === t ? info.color : "#343b46");
          lbl.setAttribute("font-weight", isF || activeTopic === t ? "600" : "500");
        }
      });

      wrap.querySelectorAll(".ridge-series").forEach((g) => {
        const t = g.dataset.topic;
        const info = seriesByTopic.get(t);
        const isF = eff === t;
        g.classList.toggle("is-focused", isF);
        const base = g.querySelector(".ridge-base");
        if (base && info) {
          base.setAttribute("stroke", isF ? info.color : "#ebe7df");
        }
        g.querySelectorAll(".ridge-fill").forEach((fill) => {
          if (info) fill.setAttribute("fill", `url(#${isF ? "ridge-grad-hi" : "ridge-grad"}-${info.id})`);
        });
      });

      updateReadout(eff);
    }

    updateReadout(focusedTopic);

    wrap.querySelectorAll(".ridge-series, .ridge-label-row").forEach((el) => {
      const t = el.dataset.topic;
      el.addEventListener("mouseenter", () => {
        hoveredTopic = t;
        applyFocusVisuals(t);
      });
      el.addEventListener("mouseleave", () => {
        hoveredTopic = null;
        applyFocusVisuals(null);
      });
      const toggleTopic = () => {
        activeTopic = activeTopic === t ? "All" : t;
        renderFilterPills();
        renderTimeline();
        renderPublications();
      };
      el.addEventListener("click", toggleTopic);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleTopic();
        }
      });
    });
  }

  function renderFilterPills() {
    const wrap = document.getElementById("filter-pills");
    if (!wrap) return;
    wrap.innerHTML =
      `<span class="demo-index-label">Topic</span>` +
      TOPICS.map(
        (topic) =>
          `<button type="button" class="filter-pill ${topic === activeTopic ? "active" : ""}" data-topic="${topic}">${label(topic)}</button>`
      ).join(`<span class="demo-index-sep" aria-hidden="true">&middot;</span>`);

    wrap.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTopic = btn.dataset.topic;
        renderFilterPills();
        renderTimeline();
        renderPublications();
      });
    });
  }

  function renderPublications() {
    const container = document.getElementById("pub-container");
    const countEl = document.getElementById("pub-count");
    if (!container || !window.PUBLICATIONS) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = window.PUBLICATIONS.filter((p) => {
      if (activeTopic !== "All" && !p.topics.includes(activeTopic)) return false;
      if (awardsOnly && !p.award) return false;
      if (q) {
        const hay = `${p.title} ${p.authors.join(" ")} ${p.venue} ${p.year} ${p.tldr} ${p.topics.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">No publications match your current filter. Try clearing the search or switching topics.</div>`;
      return;
    }

    // Group by year descending
    const byYear = new Map();
    filtered.forEach((p) => {
      if (!byYear.has(p.year)) byYear.set(p.year, []);
      byYear.get(p.year).push(p);
    });

    const years = Array.from(byYear.keys()).sort((a, b) => b - a);

    container.innerHTML = years
      .map((year) => {
        const papers = [...byYear.get(year)].sort((a, b) =>
          (b.arxiv || "").localeCompare(a.arxiv || "")
        );
        return `
          <div class="year-group">
            <h3 class="year-heading">${year}</h3>
            <div class="pub-list">
              ${papers.map(renderCard).join("")}
            </div>
          </div>
        `;
      })
      .join("");

    // Wire up interactive card behavior
    container.querySelectorAll(".pub-card").forEach((card) => {
      const summary = card.querySelector(".pub-summary");
      const toggleCard = () => {
        const isOpen = card.classList.toggle("open");
        summary.setAttribute("aria-expanded", isOpen ? "true" : "false");
      };
      summary.addEventListener("click", (e) => {
        if (e.target.closest("a")) return; // let links open normally
        if (window.getSelection && window.getSelection().toString().trim()) return;
        toggleCard();
      });
      summary.addEventListener("keydown", (e) => {
        if (e.target.closest("a")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleCard();
        }
      });

      const bibToggle = card.querySelector(".bibtex-toggle");
      const bibBox = card.querySelector(".bibtex-box");
      if (bibToggle && bibBox) {
        bibToggle.addEventListener("click", (e) => {
          e.stopPropagation();
          bibBox.classList.toggle("show");
        });
      }

      const copyBtn = card.querySelector(".copy-btn");
      const pre = card.querySelector(".bibtex-pre");
      if (copyBtn && pre) {
        copyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(pre.textContent).then(() => {
            const old = copyBtn.textContent;
            copyBtn.textContent = "Copied!";
            setTimeout(() => (copyBtn.textContent = old), 1400);
          });
        });
      }

      card.querySelectorAll(".pub-tag").forEach((tag) => {
        tag.addEventListener("click", (e) => {
          e.stopPropagation();
          activeTopic = tag.dataset.topic;
          renderFilterPills();
          renderTimeline();
          renderPublications();
        });
      });
    });
  }

  function renderCard(p) {
    const bib = makeBibtex(p);
    const scholarUrl = p.scholarId
      ? `https://scholar.google.com/citations?view_op=view_citation&hl=en&user=LYRkQhMAAAAJ&citation_for_view=${p.scholarId}`
      : `https://scholar.google.com/scholar?q=${encodeURIComponent(p.title)}`;
    const venueLabel = p.preprint ? `arXiv ${p.year}` : p.venue;
    return `
      <article class="pub-card" id="paper-${p.id}">
        <div class="pub-summary" role="button" tabindex="0" aria-expanded="false">
          <h4 class="pub-title">${p.title}</h4>
          <p class="pub-authors">${formatAuthors(p.authors)}</p>
          <div class="pub-bottom-row">
            <div class="pub-meta">
              <span class="venue-badge ${p.preprint ? "preprint" : ""}">${venueLabel}</span>
              ${p.award ? `<span class="award-badge">${p.award}</span>` : ""}
            </div>
            <div class="pub-actions">
              <a class="pub-link-btn" href="https://arxiv.org/abs/${p.arxiv}" target="_blank" rel="noopener">arXiv</a>
              <a class="pub-link-btn" href="https://arxiv.org/pdf/${p.arxiv}.pdf" target="_blank" rel="noopener">PDF</a>
              <a class="pub-link-btn" href="${scholarUrl}" target="_blank" rel="noopener">Scholar</a>
              ${p.code ? `<a class="pub-link-btn" href="${p.code}" target="_blank" rel="noopener">Code</a>` : ""}
              <span class="pub-chevron" aria-hidden="true"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
            </div>
          </div>
        </div>
        <div class="pub-details">
          <p class="pub-tldr">${p.tldr}</p>
          <div class="pub-detail-footer">
            <div class="pub-tags">
              ${p.topics.map((t) => `<span class="pub-tag" data-topic="${t}">${label(t)}</span>`).join("")}
            </div>
            <div>
              <button type="button" class="bibtex-toggle">BibTeX</button>
              <button type="button" class="copy-btn">Copy BibTeX</button>
            </div>
          </div>
          <div class="bibtex-box">
            <pre class="bibtex-pre">${bib}</pre>
          </div>
        </div>
      </article>
    `;
  }

  function initControls() {
    const searchInput = document.getElementById("pub-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value;
        renderPublications();
      });
    }

    const awardBtn = document.getElementById("award-toggle");
    if (awardBtn) {
      awardBtn.addEventListener("click", () => {
        awardsOnly = !awardsOnly;
        awardBtn.classList.toggle("active", awardsOnly);
        renderTimeline();
        renderPublications();
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();

    const emailLink = document.getElementById("email-link");
    if (emailLink) {
      emailLink.addEventListener("click", (e) => {
        e.preventDefault();
        window.location.href = "mailto:" + ["fi", "sch"].join("") + "@" + ["goo", "gle.com"].join("");
      });
    }

    // Parse URL query (?topic=...) if on publications page
    const params = new URLSearchParams(window.location.search);
    const topicParam = params.get("topic");
    if (topicParam && TOPICS.includes(topicParam)) {
      activeTopic = topicParam;
    }

    renderFilterPills();
    renderTimeline();
    initControls();
    renderPublications();

    // Auto-expand paper if linked via hash (#paper-...)
    function openHashPaper() {
      if (window.location.hash && window.location.hash.startsWith("#paper-")) {
        const target = document.querySelector(window.location.hash);
        if (target) {
          target.classList.add("open");
          const sum = target.querySelector(".pub-summary");
          if (sum) sum.setAttribute("aria-expanded", "true");
          setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
        }
      }
    }
    openHashPaper();
    window.addEventListener("hashchange", openHashPaper);
  });
})();
