/* EveryInfra Multi-Browser Extension MV3 Popup Controller (Chrome / Edge / Firefox · v0.1.7)
 * Uses live POST https://api.everyinfra.com/api/v1/sandbox/token ($0.05 zero-login sandbox)
 * or optional user production API key stored locally in extension storage.local.
 */
(function () {
  "use strict";

  const extApi = typeof browser !== "undefined" ? browser : chrome;
  const { API_BASE, matchTabUrl, buildCodeSnippets } = window.EveryInfraMatcher;
  const $ = (id) => document.getElementById(id);

  const STORE_META = {
    chrome: { source: "chrome_web_store", campaign: "g2-chrome-ext-b1", client: "chrome-ext-v014" },
    edge: { source: "edge_addons", campaign: "g2-edge-ext-b1", client: "edge-ext-v014" },
    firefox: { source: "firefox_amo", campaign: "g2-firefox-ext-b1", client: "firefox-ext-v014" },
  };

  let currentMatch = null;
  let currentAction = "data";
  let lastPayload = { json: "", csv: "", tsv: "", curl: "", python: "", mcp: "" };
  let activeTab = "json";

  function getStoreMeta() {
    const ch = (document.body && document.body.dataset.storeChannel) || "chrome";
    return STORE_META[ch] || STORE_META.chrome;
  }

  function storageGet(keys) {
    try {
      const maybe = extApi.storage.local.get(keys);
      if (maybe && typeof maybe.then === "function") return maybe;
    } catch (_) {}
    return new Promise((resolve) => extApi.storage.local.get(keys, resolve));
  }

  function storageSet(obj) {
    try {
      const maybe = extApi.storage.local.set(obj);
      if (maybe && typeof maybe.then === "function") return maybe;
    } catch (_) {}
    return new Promise((resolve) => extApi.storage.local.set(obj, resolve));
  }

  function queryActiveTab() {
    try {
      const maybe = extApi.tabs.query({ active: true, currentWindow: true });
      if (maybe && typeof maybe.then === "function") return maybe;
    } catch (_) {}
    return new Promise((resolve) => extApi.tabs.query({ active: true, currentWindow: true }, resolve));
  }

  function extractRows(data) {
    const root = data && typeof data === "object" && data.data ? data.data : data;
    let rows = null;
    if (Array.isArray(root)) {
      rows = root;
    } else if (root && typeof root === "object") {
      for (const key of ["segments", "transcript", "comments", "items", "employees", "reviews", "results", "list", "places", "posts"]) {
        if (Array.isArray(root[key]) && root[key].length > 0) {
          rows = root[key];
          break;
        }
      }
      if (!rows) rows = [root];
    } else {
      return { headers: ["value"], flatRows: [{ value: root }] };
    }
    const flatRows = rows.map((row) => (row && typeof row === "object" && !Array.isArray(row) ? row : { value: row }));
    const headers = [];
    const seen = new Set();
    flatRows.slice(0, 50).forEach((r) => {
      Object.keys(r).forEach((k) => {
        if (!seen.has(k)) {
          seen.add(k);
          headers.push(k);
        }
      });
    });
    return { headers, flatRows };
  }

  function csvCell(val) {
    if (val === null || val === undefined) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  }

  function tsvCell(val) {
    if (val === null || val === undefined) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    return str.replace(/[\t\r\n]+/g, " ");
  }

  function jsonToCsv(data) {
    const { headers, flatRows } = extractRows(data);
    const lines = [headers.map(csvCell).join(",")];
    flatRows.forEach((r) => {
      lines.push(headers.map((h) => csvCell(r[h])).join(","));
    });
    return lines.join("\n");
  }

  function jsonToTsv(data) {
    const { headers, flatRows } = extractRows(data);
    const lines = [headers.map(tsvCell).join("\t")];
    flatRows.forEach((r) => {
      lines.push(headers.map((h) => tsvCell(r[h])).join("\t"));
    });
    return lines.join("\n");
  }

  function setStatus(text, kind) {
    const el = $("status-bar");
    el.textContent = text;
    el.className = `status ${kind || ""}`;
    el.classList.remove("hidden");
  }

  function renderMatch(match, url) {
    currentMatch = match;
    $("tab-url").textContent = url || "";
    if (!match) {
      $("site-badge").textContent = "Ready · 16 Auto-Detected Sites";
      $("reset-url").classList.add("hidden");
      $("unsupported").classList.remove("hidden");
      $("action-row").classList.add("hidden");
      return;
    }
    $("unsupported").classList.add("hidden");
    $("action-row").classList.remove("hidden");
    $("reset-url").classList.remove("hidden");
    $("site-badge").textContent = `Detected: ${match.label}`;

    const sel = $("action-select");
    sel.innerHTML = "";
    match.actions.forEach((item, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${item.label} (${item.pricePer1k}/1K)`;
      sel.appendChild(opt);
    });
    updatePricePill();
  }

  function updatePricePill() {
    if (!currentMatch) return;
    const item = currentMatch.actions[Number($("action-select").value) || 0];
    $("price-pill").textContent = `${item.pricePer1k} / 1K`;
  }

  async function resolveToken() {
    const stored = await storageGet(["ei_prod_key", "ei_sbx_token", "ei_sbx_exp"]);
    if (stored && stored.ei_prod_key) {
      return { token: stored.ei_prod_key, mode: "production" };
    }
    const now = Date.now();
    if (stored && stored.ei_sbx_token && stored.ei_sbx_exp && now < stored.ei_sbx_exp) {
      return { token: stored.ei_sbx_token, mode: "sandbox" };
    }
    const meta = getStoreMeta();
    const res = await fetch(`${API_BASE}/api/v1/sandbox/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ref: meta.campaign, client_name: meta.client }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      throw new Error(data.message || data.error?.message || `Sandbox limit reached (HTTP ${res.status}). Sign up for $10 min prepaid · $0/mo.`);
    }
    const expMs = data.expires_at ? Date.parse(data.expires_at) : now + 23 * 3600 * 1000;
    await storageSet({ ei_sbx_token: data.token, ei_sbx_exp: expMs });
    return { token: data.token, mode: "sandbox" };
  }

  async function runExtraction() {
    if (!currentMatch) return;
    const item = currentMatch.actions[Number($("action-select").value) || 0];
    currentAction = item.action;
    const btn = $("run-btn");
    btn.disabled = true;
    setStatus("Calling EveryInfra gateway…");

    const t0 = performance.now();
    try {
      const { token, mode } = await resolveToken();
      const res = await fetch(`${API_BASE}/api/v1/social`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platform: currentMatch.platform,
          action: item.action,
          params: item.params,
        }),
      });
      const ms = Math.round(performance.now() - t0);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 402 || res.status === 429) {
          await storageSet({ ei_sbx_token: "", ei_sbx_exp: 0 });
        }
        throw new Error(data.message || data.error?.message || `HTTP ${res.status}`);
      }

      const snippets = buildCodeSnippets(currentMatch.platform, item.action, item.params);
      lastPayload = {
        json: JSON.stringify(data, null, 2),
        csv: jsonToCsv(data),
        tsv: jsonToTsv(data),
        curl: snippets.curl,
        python: snippets.python,
        mcp: snippets.mcp,
      };
      setStatus(`HTTP 200 · ${ms}ms · ${item.pricePer1k}/1K (${mode})`, "ok");
      $("result-box").classList.remove("hidden");
      showTab("json");
    } catch (err) {
      setStatus(err.message || "Request failed", "err");
    } finally {
      btn.disabled = false;
    }
  }

  function showTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".tab").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tab);
    });
    $("output-pre").textContent = lastPayload[tab] || "";
  }

  function downloadCurrentPayload() {
    const content = lastPayload[activeTab] || "";
    if (!content) return;
    const extMap = { json: "json", csv: "csv", tsv: "tsv", curl: "sh", python: "py", mcp: "txt" };
    const mimeMap = {
      json: "application/json;charset=utf-8",
      csv: "text/csv;charset=utf-8",
      tsv: "text/tab-separated-values;charset=utf-8",
      curl: "text/plain;charset=utf-8",
      python: "text/x-python;charset=utf-8",
      mcp: "text/plain;charset=utf-8",
    };
    const plat = currentMatch ? currentMatch.platform : "everyinfra";
    const filename = `everyinfra-${plat}-${currentAction}.${extMap[activeTab] || "txt"}`;
    // Prepend UTF-8 BOM for CSV/TSV so Excel opens CJK/Cyrillic/Vietnamese/Turkish cleanly
    const payload = (activeTab === "csv" || activeTab === "tsv") ? `\uFEFF${content}` : content;
    const blob = new Blob([payload], { type: mimeMap[activeTab] || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function init() {
    const meta = getStoreMeta();
    const utm = `utm_source=${meta.source}&utm_medium=extension&utm_campaign=${meta.campaign}`;
    $("prepaid-link").href = `https://everyinfra.com/en/prepaid?${utm}`;
    $("key-prepaid-link").href = `https://everyinfra.com/en/prepaid?${utm}`;
    $("upgrade-link").href = `https://everyinfra.com/auth/logto/login?first_screen=register&${utm}`;
    $("docs-link").href = `https://everyinfra.com/en/mcp-server?${utm}`;

    const stored = await storageGet(["ei_prod_key"]);
    if (stored && stored.ei_prod_key) {
      $("api-key-input").value = stored.ei_prod_key;
      $("run-btn").textContent = "▶ Extract JSON (Production Key)";
    }

    $("toggle-key").addEventListener("click", () => {
      $("key-panel").classList.toggle("hidden");
    });

    $("save-key").addEventListener("click", async () => {
      const val = $("api-key-input").value.trim();
      await storageSet({ ei_prod_key: val });
      $("run-btn").textContent = val ? "▶ Extract JSON (Production Key)" : "▶ Extract JSON (Free Sandbox)";
      $("key-panel").classList.add("hidden");
      setStatus(val ? "Production key saved locally." : "Switched to free $0.05 sandbox.", "ok");
    });

    $("action-select").addEventListener("change", updatePricePill);
    $("run-btn").addEventListener("click", runExtraction);

    $("reset-url").addEventListener("click", () => {
      $("manual-url").value = "";
      $("status-bar").classList.add("hidden");
      $("result-box").classList.add("hidden");
      renderMatch(null, "");
    });

    $("manual-url").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      const m = matchTabUrl(val);
      if (m) renderMatch(m, val);
    });

    document.querySelectorAll(".chip[data-demo-url]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const demoUrl = chip.dataset.demoUrl;
        const m = matchTabUrl(demoUrl);
        if (m) {
          $("manual-url").value = demoUrl;
          renderMatch(m, demoUrl);
          runExtraction();
        }
      });
    });

    document.querySelectorAll(".tab").forEach((el) => {
      el.addEventListener("click", () => showTab(el.dataset.tab));
    });

    $("copy-out").addEventListener("click", async () => {
      await navigator.clipboard.writeText(lastPayload[activeTab] || "");
      $("copy-out").textContent = activeTab === "tsv" ? "Paste in Sheets!" : "Copied!";
      setTimeout(() => { $("copy-out").textContent = "Copy"; }, 1400);
    });

    $("download-out").addEventListener("click", () => {
      downloadCurrentPayload();
      $("download-out").textContent = "Saved!";
      setTimeout(() => { $("download-out").textContent = "Save"; }, 1200);
    });

    const tabs = await queryActiveTab();
    const url = tabs && tabs[0] ? tabs[0].url : "";
    renderMatch(matchTabUrl(url), url);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
