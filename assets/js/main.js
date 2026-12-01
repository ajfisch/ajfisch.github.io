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

  function renderTimeline() {
    const wrap = document.getElementById("pub-timeline");
    if (!wrap || !window.PUBLICATIONS) return;

    const rows = [
      "Multi-Agent & Routing",
      "Reasoning & Collaboration",
      "Efficient Evaluation",
      "Alignment",
      "Efficient Inference",
      "Uncertainty & Conformal",
      "QA & NLP"
    ];

    const minY = 2016;
    const maxY = 2026;
    const labelX = 128;
    const xStart = 148;
    const xEnd = 796;
    const rowH = 19;
    const topPad = 12;
    const axisY = topPad + rows.length * rowH + 6;
    const svgH = axisY + 18;
    const yearX = (yr) => xStart + ((yr - minY) / (maxY - minY)) * (xEnd - xStart);

    // Year gridlines & ticks
    let grid = "";
    for (let yr = minY; yr <= maxY; yr++) {
      const x = yearX(yr);
      grid += `
        <line x1="${x.toFixed(1)}" y1="${topPad - 4}" x2="${x.toFixed(1)}" y2="${axisY - 4}" stroke="#eceae4" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${axisY + 11}" text-anchor="middle" fill="#6b7280" font-size="9.5" font-weight="500" font-family="var(--font-sans)">${yr}</text>
      `;
    }

    const rowMarkup = rows
      .map((topic, ri) => {
        const y = topPad + ri * rowH + rowH / 2;
        const isActive = activeTopic === topic;
        const dimmed = activeTopic !== "All" && !isActive;

        // Papers matching this topic (respecting awardsOnly filter)
        const papers = window.PUBLICATIONS.filter((p) => {
          if (!p.topics.includes(topic)) return false;
          if (awardsOnly && !p.award) return false;
          return true;
        });

        // Group by year for clean horizontal jitter without overlap
        const byYear = new Map();
        papers.forEach((p) => {
          if (!byYear.has(p.year)) byYear.set(p.year, []);
          byYear.get(p.year).push(p);
        });

        const yrs = Array.from(byYear.keys()).sort((a, b) => a - b);
        const spanLine =
          yrs.length >= 2
            ? `<line x1="${yearX(yrs[0]).toFixed(1)}" y1="${y}" x2="${yearX(yrs[yrs.length - 1]).toFixed(1)}" y2="${y}" stroke="${isActive ? "#2c5282" : "#dfdCD5"}" stroke-width="${isActive ? 1.4 : 1.1}" opacity="${isActive ? 0.45 : 0.9}" />`
            : "";

        let dots = "";
        byYear.forEach((list, yr) => {
          list.sort((a, b) => (a.arxiv || "").localeCompare(b.arxiv || ""));
          const baseX = yearX(yr);
          const step = list.length > 3 ? 8.5 : 10;
          list.forEach((p, idx) => {
            const dx = (idx - (list.length - 1) / 2) * step;
            const cx = Math.max(xStart - 6, Math.min(xEnd + 6, baseX + dx));
            const isAward = Boolean(p.award);
            const fill = isAward ? "#9a541e" : "#2c5282";
            const r = isAward ? 4.3 : 3.8;
            const venueLabel = p.preprint ? `arXiv ${p.year}` : p.venue;
            const safeTitle = p.title.replace(/"/g, "&quot;");
            const safeMeta = `${venueLabel}${p.award ? ` · ${p.award}` : ""}`.replace(/"/g, "&quot;");
            dots += `<circle class="tl-dot" cx="${cx.toFixed(1)}" cy="${y}" r="${r}" fill="${fill}" stroke="#ffffff" stroke-width="1.2" data-id="${p.id}" data-title="${safeTitle}" data-meta="${safeMeta}" />`;
          });
        });

        return `
          <g class="tl-row" opacity="${dimmed ? 0.24 : 1}">
            <text class="tl-label" x="${labelX}" y="${y + 3.5}" text-anchor="end" fill="${isActive ? "#1b3a63" : "#404854"}" font-size="10.5" font-weight="${isActive ? 600 : 500}" font-family="var(--font-sans)" data-topic="${topic}">${label(topic)}</text>
            ${spanLine}
            ${dots}
          </g>
        `;
      })
      .join("");

    const defaultReadout = `
      <span>Hover a dot to preview &middot; click a dot to open paper &middot; click a topic to filter</span>
      <span class="tl-legend">
        <span class="tl-legend-item"><span class="tl-swatch" style="background:#2c5282;"></span>Paper</span>
        <span class="tl-legend-item"><span class="tl-swatch" style="background:#9a541e;"></span>Oral / spotlight / award</span>
      </span>
    `;

    wrap.innerHTML = `
      <svg viewBox="0 0 824 ${svgH}" role="img" aria-label="Interactive timeline of publications across research topics from 2016 to 2026">
        ${grid}
        ${rowMarkup}
      </svg>
      <div class="tl-readout" id="tl-readout">${defaultReadout}</div>
    `;

    const readout = wrap.querySelector("#tl-readout");
    wrap.querySelectorAll(".tl-label").forEach((lbl) => {
      lbl.addEventListener("click", () => {
        const t = lbl.dataset.topic;
        activeTopic = activeTopic === t ? "All" : t;
        renderFilterPills();
        renderTimeline();
        renderPublications();
      });
    });

    wrap.querySelectorAll(".tl-dot").forEach((dot) => {
      dot.addEventListener("mouseenter", () => {
        dot.setAttribute("r", "5.5");
        if (readout) {
          readout.innerHTML = `<span class="tl-readout-title">${dot.dataset.title}</span><span>${dot.dataset.meta}</span>`;
        }
      });
      dot.addEventListener("mouseleave", () => {
        const isAward = dot.getAttribute("fill") === "#9a541e";
        dot.setAttribute("r", isAward ? "4.3" : "3.8");
        if (readout) readout.innerHTML = defaultReadout;
      });
      dot.addEventListener("click", () => {
        const pid = dot.dataset.id;
        let target = document.getElementById(`paper-${pid}`);
        if (!target) {
          activeTopic = "All";
          searchQuery = "";
          const si = document.getElementById("pub-search");
          if (si) si.value = "";
          renderFilterPills();
          renderTimeline();
          renderPublications();
          target = document.getElementById(`paper-${pid}`);
        }
        if (target) {
          target.classList.add("open");
          const sum = target.querySelector(".pub-summary");
          if (sum) sum.setAttribute("aria-expanded", "true");
          target.scrollIntoView({ behavior: "smooth", block: "center" });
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
