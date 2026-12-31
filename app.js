(() => {
  "use strict";

  const SOLANA_RPCS = [
    "https://api.mainnet-beta.solana.com",
    "https://solana-rpc.publicnode.com",
  ];

  let baseArchive = null;
  let activeArchive = null;
  let activeCategory = "All";
  let currentDigest = "";
  let activeInsightIdx = 0;

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function catClass(cat) {
    if (cat.startsWith("AI")) return "cat-AI";
    if (cat.startsWith("Solana")) return "cat-Solana";
    if (cat === "Security") return "cat-Security";
    if (cat === "Automation") return "cat-Automation";
    return "cat-Infrastructure";
  }

  function catColor(cat) {
    if (cat.startsWith("AI")) return "#38bdf8";
    if (cat.startsWith("Solana")) return "#10b981";
    if (cat === "Security") return "#f59e0b";
    if (cat === "Automation") return "#a855f7";
    return "#94a3b8";
  }

  function canonicalString(obj) {
    if (Array.isArray(obj)) return "[" + obj.map(canonicalString).join(",") + "]";
    if (obj && typeof obj === "object") {
      return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalString(obj[k])).join(",") + "}";
    }
    return JSON.stringify(obj);
  }

  async function computeCapsuleDigest(archive) {
    const payload = {
      owner: archive.owner,
      year: archive.year || 2026,
      solana_address: archive.solana_address || "",
      milestones: (archive.milestones || []).map((m) => ({ date: m.date, title: m.title, repo: m.repo })),
    };
    const bytes = new TextEncoder().encode(canonicalString(payload));
    const buf = await crypto.subtle.digest("SHA-256", bytes);
    currentDigest = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    $("digest-preview").textContent = currentDigest;
    const addr = archive.solana_address || "<YOUR_SOLANA_ADDRESS>";
    $("sol-memo-cmd").textContent = `solana transfer ${addr} 0 --allow-unfunded-recipient --with-memo "ARCHIVE2026:${currentDigest.slice(0, 32)}"`;
  }

  function renderKPIs(archive) {
    $("hero-tagline").textContent = archive.tagline || "";
    $("kpi-repos").textContent = String(archive.stats?.public_repos ?? archive.milestones?.length ?? 0);
    $("kpi-milestones").textContent = String((archive.milestones || []).length);
    $("kpi-skills").textContent = String(archive.stats?.mit_skills ?? 0);
    $("kpi-infra").textContent = `$${archive.stats?.monthly_infra_usd ?? 0}/mo`;
  }

  function renderCategoryBars(archive) {
    const counts = {};
    for (const m of archive.milestones || []) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    }
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    $("category-bars").innerHTML = entries
      .map(([cat, count]) => {
        const pct = Math.round((count / maxVal) * 100);
        return `
          <div class="bar-row">
            <span>${escapeHtml(cat)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${catColor(cat)}"></div></div>
            <strong style="font-family:var(--mono);text-align:right">${count}</strong>
          </div>`;
      })
      .join("");
  }

  function renderFilterPills(archive) {
    const cats = ["All", ...new Set((archive.milestones || []).map((m) => m.category))];
    if (!cats.includes(activeCategory)) activeCategory = "All";
    $("filter-pills").innerHTML = cats
      .map((c) => `<button type="button" class="filter-pill ${c === activeCategory ? "active" : ""}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
      .join("");
    $("filter-pills").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.cat;
        renderFilterPills(archive);
        renderTimeline(archive);
      });
    });
  }

  function renderTimeline(archive) {
    const items = (archive.milestones || []).filter((m) => activeCategory === "All" || m.category === activeCategory);
    $("timeline-grid").innerHTML = items
      .map((m) => `
        <article class="milestone-card">
          <div class="m-top">
            <span class="m-date">${escapeHtml(m.date)}</span>
            <span class="m-cat ${catClass(m.category)}">${escapeHtml(m.category)}</span>
          </div>
          <h3>${escapeHtml(m.title)}</h3>
          <p>${escapeHtml(m.summary)}</p>
          <div class="m-foot">
            <span class="m-impact">${escapeHtml(m.impact || "Shipped")}</span>
            <a href="${escapeHtml(m.url)}" target="_blank" rel="noopener">${escapeHtml(m.repo || "View")} ↗</a>
          </div>
        </article>`)
      .join("");
  }

  function renderGeminiInsights(archive) {
    const insights = archive.gemini_insights || [];
    if (!insights.length) {
      $("insight-tabs").innerHTML = "";
      $("insight-output").innerHTML = `<span class="q-label">Live Mode</span>Enter a Gemini API key below to generate a custom 2026 retrospective for @${escapeHtml(archive.owner)}.`;
      return;
    }
    if (activeInsightIdx >= insights.length) activeInsightIdx = 0;
    $("insight-tabs").innerHTML = insights
      .map((ins, i) => `<button type="button" class="tab-btn ${i === activeInsightIdx ? "active" : ""}" data-i="${i}">${escapeHtml(ins.label)}</button>`)
      .join("");
    $("insight-tabs").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeInsightIdx = Number(btn.dataset.i);
        renderGeminiInsights(archive);
      });
    });
    const cur = insights[activeInsightIdx];
    $("insight-output").innerHTML = `<span class="q-label">${escapeHtml(cur.prompt)}</span>${escapeHtml(cur.answer)}`;
  }

  async function solanaRpc(method, params) {
    let lastErr = null;
    for (const url of SOLANA_RPCS) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.error) throw new Error(json.error.message || "RPC error");
        return json.result;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("Solana RPC unavailable");
  }

  async function verifySolanaLive(address) {
    const shortAddr = address ? `${address.slice(0, 6)}...${address.slice(-6)}` : "—";
    $("sol-address").textContent = shortAddr;
    $("sol-address").title = address || "";
    $("sol-slot").textContent = "fetching...";
    $("sol-balance").textContent = "fetching...";
    $("sol-sigs").textContent = "fetching...";
    $("sol-status").textContent = "";
    if (!address) {
      $("sol-slot").textContent = "—";
      $("sol-balance").textContent = "—";
      $("sol-sigs").textContent = "—";
      return;
    }
    try {
      const [slot, balRes, sigs] = await Promise.all([
        solanaRpc("getSlot", []),
        solanaRpc("getBalance", [address]),
        solanaRpc("getSignaturesForAddress", [address, { limit: 5 }]),
      ]);
      const sol = (Number(balRes?.value ?? 0) / 1e9).toFixed(4);
      $("sol-slot").textContent = Number(slot).toLocaleString();
      $("sol-balance").textContent = `${sol} SOL`;
      $("sol-sigs").textContent = `${Array.isArray(sigs) ? sigs.length : 0} recent`;
      $("sol-status").textContent = "Verified live via Solana mainnet RPC.";
    } catch (err) {
      $("sol-slot").textContent = "rate-limited";
      $("sol-balance").textContent = "unavailable";
      $("sol-sigs").textContent = "unavailable";
      $("sol-status").textContent = `RPC notice: ${err.message} (capsule hash remains valid offline).`;
    }
  }

  async function hydrateFromGitHub(username) {
    const clean = username.trim().replace(/^@/, "");
    if (!clean) return;
    $("hydrate-status").textContent = `Loading live 2026 repos & DEV posts for @${clean}...`;
    try {
      const [rRepos, rDev] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=18&sort=updated`),
        fetch(`https://dev.to/api/articles?username=${encodeURIComponent(clean)}&per_page=5`),
      ]);
      if (!rRepos.ok) throw new Error(`GitHub returned HTTP ${rRepos.status}`);
      const repos = await rRepos.json();
      const devPosts = rDev.ok ? await rDev.json() : [];
      const milestones = [];
      for (const r of repos.slice(0, 10)) {
        const text = `${r.name} ${r.description || ""} ${r.language || ""}`.toLowerCase();
        let cat = "Infrastructure";
        if (/security|guard|audit|firewall/.test(text)) cat = "Security";
        else if (/solana|x402|web3|crypto/.test(text)) cat = "Solana & x402";
        else if (/mcp|ai|llm|gemini|agent/.test(text)) cat = "AI & MCP";
        else if (/bot|auto|alert|cli/.test(text)) cat = "Automation";
        milestones.push({
          date: String(r.updated_at || r.created_at || "2026").slice(0, 10),
          category: cat,
          title: r.name,
          summary: r.description || `Open-source repository (${r.language || "Multi-lang"}).`,
          repo: r.name,
          url: r.html_url,
          impact: `★ ${r.stargazers_count || 0}`,
        });
      }
      for (const p of (Array.isArray(devPosts) ? devPosts : []).slice(0, 3)) {
        milestones.push({
          date: String(p.published_at || "2026").slice(0, 10),
          category: "AI & MCP",
          title: p.title,
          summary: p.description || "Published DEV Community post.",
          repo: "DEV Post",
          url: p.url,
          impact: `${p.positive_reactions_count || 0} reactions`,
        });
      }
      activeArchive = {
        owner: clean,
        year: 2026,
        tagline: `Live 2026 archive hydrated from GitHub & DEV APIs for @${clean}.`,
        solana_address: clean === baseArchive.owner ? baseArchive.solana_address : "",
        stats: {
          public_repos: repos.length,
          mit_skills: 0,
          monthly_infra_usd: 0,
        },
        milestones: milestones.sort((a, b) => b.date.localeCompare(a.date)),
        gemini_insights: [
          {
            id: "live",
            label: "Hydrated Summary",
            prompt: `Archive snapshot for @${clean}`,
            answer: `Loaded ${repos.length} recent GitHub repositories and ${Array.isArray(devPosts) ? devPosts.length : 0} DEV posts directly in your browser. Add a Gemini API key below to generate a personalized narrative, or copy the SHA-256 digest to seal it on Solana.`,
          },
        ],
      };
      activeCategory = "All";
      activeInsightIdx = 0;
      await renderAll(activeArchive);
      $("hydrate-status").innerHTML = `Loaded live archive for <strong>@${escapeHtml(clean)}</strong>`;
    } catch (err) {
      $("hydrate-status").textContent = `Could not load @${clean}: ${err.message}`;
    }
  }

  async function askGemini(e) {
    e.preventDefault();
    const key = $("gemini-key").value.trim();
    const q = $("gemini-question").value.trim();
    if (!q) return;
    if (!key) {
      $("gemini-status").textContent = "Add a Gemini API key (stays in RAM only) or click the pre-computed tabs above.";
      return;
    }
    $("gemini-status").textContent = "Querying Gemini 2.5 Flash...";
    try {
      const context = JSON.stringify({
        owner: activeArchive.owner,
        year: 2026,
        stats: activeArchive.stats,
        milestones: (activeArchive.milestones || []).map((m) => ({ date: m.date, category: m.category, title: m.title, summary: m.summary })),
      });
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `You are analyzing a developer's 2026 archive JSON. Be concise (3-4 sentences), insightful, and grounded ONLY in this data.\n\nARCHIVE:\n${context}\n\nQUESTION: ${q}` }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 320 },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response returned.";
      $("insight-output").innerHTML = `<span class="q-label">Gemini 2.5 Flash · ${escapeHtml(q)}</span>${escapeHtml(answer)}`;
      $("gemini-status").textContent = "Live Gemini answer generated (key was not saved).";
    } catch (err) {
      $("gemini-status").textContent = `Gemini error: ${err.message}`;
    }
  }

  async function signWithPhantom() {
    const provider = window.solana;
    if (!provider || !provider.isPhantom) {
      $("sol-status").textContent = "Phantom wallet not detected — use the Solana Memo CLI command below.";
      return;
    }
    try {
      await provider.connect();
      const msg = new TextEncoder().encode(`2026 Builder Archive (@${activeArchive.owner})\nSHA-256: ${currentDigest}`);
      const sig = await provider.signMessage(msg, "utf8");
      const hex = Array.from(sig.signature).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
      $("sol-status").textContent = `Signed by Phantom! Sig prefix: ${hex}...`;
    } catch (err) {
      $("sol-status").textContent = `Signing cancelled: ${err.message}`;
    }
  }

  async function renderAll(archive) {
    renderKPIs(archive);
    renderCategoryBars(archive);
    renderFilterPills(archive);
    renderTimeline(archive);
    renderGeminiInsights(archive);
    await computeCapsuleDigest(archive);
    verifySolanaLive(archive.solana_address);
  }

  async function init() {
    const res = await fetch("./data/archive-2026.json");
    baseArchive = await res.json();
    activeArchive = baseArchive;
    await renderAll(activeArchive);

    $("load-user-form").addEventListener("submit", (e) => {
      e.preventDefault();
      hydrateFromGitHub($("gh-user-input").value);
    });
    $("reset-btn").addEventListener("click", async () => {
      $("gh-user-input").value = "";
      activeArchive = baseArchive;
      activeCategory = "All";
      activeInsightIdx = 0;
      await renderAll(activeArchive);
      $("hydrate-status").innerHTML = `Showing verified 2026 archive for <strong>@${escapeHtml(baseArchive.owner)}</strong>`;
    });
    $("copy-digest-btn").addEventListener("click", () => {
      navigator.clipboard?.writeText(currentDigest);
      $("sol-status").textContent = "SHA-256 capsule hash copied.";
    });
    $("copy-memo-btn").addEventListener("click", () => {
      navigator.clipboard?.writeText($("sol-memo-cmd").textContent);
      $("sol-status").textContent = "Solana Memo CLI command copied.";
    });
    $("download-json-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ ...activeArchive, sha256: currentDigest }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${activeArchive.owner}-2026-archive.json`;
      a.click();
    });
    $("gemini-form").addEventListener("submit", askGemini);
    $("sol-refresh-btn").addEventListener("click", () => verifySolanaLive(activeArchive.solana_address));
    $("sol-sign-btn").addEventListener("click", signWithPhantom);
  }

  init().catch((err) => {
    $("hydrate-status").textContent = `Init error: ${err.message}`;
  });
})();
