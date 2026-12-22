const LINKS_KEY = "voltix_links_clean";
const SAVED_KEY = "voltix_saved_clean";
const MONET_KEY = "voltix_monet_v1";
const METRICS_KEY = "voltix_metrics_v1";
const LEGACY_KEYS = ["voltix_affiliate_links_v1", "voltix_offer_list_v1"];

const FALLBACK_PRODUCTS = [
  { id: "cel-1", name: "Smartphone 5G 256GB", store: "Mercado Livre", price: 2199, url: "https://lista.mercadolivre.com.br/" },
  { id: "not-1", name: "Notebook Ultrafino 16GB SSD", store: "Amazon", price: 3499, url: "https://www.amazon.com.br/" },
  { id: "tab-1", name: "Tablet 11\" 128GB Wi-Fi", store: "Shopee", price: 1649, url: "https://shopee.com.br/" },
  { id: "pc-1", name: "Mini PC Desktop 32GB NVMe", store: "AliExpress", price: 1890, url: "https://pt.aliexpress.com/" }
];

const DEFAULT_MONET = {
  sponsorTitle: "Espaço Patrocinado — Anuncie seu Setup ou Loja",
  sponsorText: "Destaque fixo para parceiros, assistência técnica ou cupons exclusivos.",
  sponsorUrl: "https://wa.me/",
  vipUrl: "https://t.me/",
  consultUrl: "https://wa.me/"
};

const DEFAULT_METRICS = { sponsor: 0, vip: 0, consult: 0, share: 0, offers: 0 };

LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));

function safeUrl(raw, fallback = "#") {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch {}
  return fallback;
}

function escapeText(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let products = [...FALLBACK_PRODUCTS];
let updatedAt = "";
let links = JSON.parse(localStorage.getItem(LINKS_KEY) || "{}");
let saved = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
let monet = { ...DEFAULT_MONET, ...JSON.parse(localStorage.getItem(MONET_KEY) || "{}") };
let metrics = { ...DEFAULT_METRICS, ...JSON.parse(localStorage.getItem(METRICS_KEY) || "{}") };
let activeStore = "Todos";
let deferredPrompt = null;
let pendingWorker = null;

const el = (id) => document.getElementById(id);
const urlOf = (p) => safeUrl(links[p.id] || p.url, "https://www.amazon.com.br/");
const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function track(key) {
  metrics[key] = (metrics[key] || 0) + 1;
  localStorage.setItem(METRICS_KEY, JSON.stringify(metrics));
  renderMetrics();
}

function renderMetrics() {
  el("metricsSummary").textContent =
    `Cliques locais — Patrocinador: ${metrics.sponsor} | VIP: ${metrics.vip} | Consultoria: ${metrics.consult} | Ofertas: ${metrics.offers} | Cópias: ${metrics.share}`;
}

function renderSponsor() {
  el("sponsorTitle").textContent = monet.sponsorTitle;
  el("sponsorText").textContent = monet.sponsorText;
  el("sponsorCta").href = safeUrl(monet.sponsorUrl);
  el("vipLink").href = safeUrl(monet.vipUrl);
  el("consultLink").href = safeUrl(monet.consultUrl);
}

function renderStores() {
  const stores = ["Todos", "Mercado Livre", "Shopee", "AliExpress", "Amazon"];
  el("stores").innerHTML = stores.map((s) =>
    `<button class="chip ${activeStore === s ? "active" : ""}" data-s="${escapeText(s)}">${escapeText(s)}</button>`
  ).join("");
  document.querySelectorAll("[data-s]").forEach((b) => {
    b.onclick = () => { activeStore = b.dataset.s; renderStores(); renderCatalog(); };
  });
}

function renderCatalog() {
  const q = el("search").value.trim().toLowerCase();
  const sort = el("sort").value;
  let items = products.filter((p) =>
    (activeStore === "Todos" || p.store === activeStore) &&
    (!q || p.name.toLowerCase().includes(q) || p.store.toLowerCase().includes(q))
  );
  if (sort === "asc") items.sort((a, b) => a.price - b.price);
  if (sort === "desc") items.sort((a, b) => b.price - a.price);

  el("catalog").innerHTML = items.map((p) => {
    const isSaved = saved.includes(p.id);
    return `
      <article class="card">
        <div>
          <div class="meta">${escapeText(p.store)}</div>
          <h3 style="margin-top:4px;font-size:1rem;">${escapeText(p.name)}</h3>
        </div>
        <div>
          <div class="price">${brl(p.price)}</div>
          <div class="row" style="margin-top:10px;">
            <a class="btn primary" href="${urlOf(p)}" target="_blank" rel="noopener noreferrer nofollow sponsored" onclick="track('offers')">Abrir oferta</a>
            <button onclick="toggleSaved('${escapeText(p.id)}')">${isSaved ? "Salvo" : "Salvar"}</button>
          </div>
        </div>
      </article>
    `;
  }).join("");
  el("offersUpdated").textContent = updatedAt ? `Catálogo: ${new Date(updatedAt).toLocaleString("pt-BR")}` : "Catálogo local";
}

function toggleSaved(id) {
  saved = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
  localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  el("savedCount").textContent = saved.length;
  renderCatalog();
  renderSavedModal();
  el("sharePreview").value = buildShareText();
}

function renderSavedModal() {
  const items = products.filter((p) => saved.includes(p.id));
  el("savedList").innerHTML = items.map((p) => `
    <div class="link-item">
      <div><strong>${escapeText(p.name)}</strong><div class="meta">${escapeText(p.store)}</div></div>
      <a class="btn primary" href="${urlOf(p)}" target="_blank" rel="noopener noreferrer nofollow sponsored" onclick="track('offers')">Abrir link</a>
    </div>
  `).join("") || `<p class="meta">Nenhum item salvo.</p>`;
}

function buildShareText() {
  const items = products.filter((p) => saved.includes(p.id));
  const list = items.length ? items : products;
  const lines = list.map((p) => `• ${p.name} (${p.store}) — ${brl(p.price)} -> ${urlOf(p)}`);
  return `VOLTIX — Ofertas selecionadas:\n${lines.join("\n")}\n\nCanal VIP: ${safeUrl(monet.vipUrl)}`;
}

function copySharePack() {
  const text = buildShareText();
  el("sharePreview").value = text;
  navigator.clipboard?.writeText(text).catch(() => {});
  track("share");
}

function openLinksModal() {
  el("linksList").innerHTML = products.map((p) => `
    <div class="link-item">
      <div><strong>${escapeText(p.name)}</strong><div class="meta">${escapeText(p.store)}</div></div>
      <input type="url" data-id="${escapeText(p.id)}" value="${escapeText(urlOf(p))}" placeholder="https://..." />
    </div>
  `).join("");
  el("linksDialog").showModal();
}

function saveLinks() {
  const next = {};
  document.querySelectorAll("[data-id]").forEach((input) => {
    const val = input.value.trim();
    if (val) next[input.dataset.id] = safeUrl(val, "");
  });
  links = next;
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
  renderCatalog();
  renderSavedModal();
  el("sharePreview").value = buildShareText();
  el("linksDialog").close();
}

function openMonetModal() {
  el("sponsorTitleInput").value = monet.sponsorTitle;
  el("sponsorTextInput").value = monet.sponsorText;
  el("sponsorUrlInput").value = monet.sponsorUrl;
  el("vipUrlInput").value = monet.vipUrl;
  el("consultUrlInput").value = monet.consultUrl;
  el("monetDialog").showModal();
}

function saveMonet() {
  monet = {
    sponsorTitle: (el("sponsorTitleInput").value.trim() || DEFAULT_MONET.sponsorTitle).slice(0, 120),
    sponsorText: (el("sponsorTextInput").value.trim() || DEFAULT_MONET.sponsorText).slice(0, 220),
    sponsorUrl: safeUrl(el("sponsorUrlInput").value, DEFAULT_MONET.sponsorUrl),
    vipUrl: safeUrl(el("vipUrlInput").value, DEFAULT_MONET.vipUrl),
    consultUrl: safeUrl(el("consultUrlInput").value, DEFAULT_MONET.consultUrl)
  };
  localStorage.setItem(MONET_KEY, JSON.stringify(monet));
  renderSponsor();
  el("sharePreview").value = buildShareText();
  el("monetDialog").close();
}

function clearSavedData() {
  links = {};
  saved = [];
  monet = { ...DEFAULT_MONET };
  metrics = { ...DEFAULT_METRICS };
  LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  [LINKS_KEY, SAVED_KEY, MONET_KEY, METRICS_KEY].forEach((k) => localStorage.removeItem(k));
  el("savedCount").textContent = "0";
  renderSponsor();
  renderMetrics();
  renderCatalog();
  renderSavedModal();
  el("sharePreview").value = buildShareText();
  el("linksDialog").close();
}

async function loadOffers() {
  try {
    const res = await fetch("./offers.json", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.products) && data.products.length) {
      products = data.products.filter((p) => p && p.id && p.name && p.store);
      updatedAt = data.updated_at || "";
    }
  } catch {}
}

el("sponsorCta").addEventListener("click", () => track("sponsor"));
el("vipLink").addEventListener("click", () => track("vip"));
el("consultLink").addEventListener("click", () => track("consult"));

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  el("installBtn").hidden = false;
});

el("installBtn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
});

el("reloadSwBtn").addEventListener("click", () => {
  if (pendingWorker) pendingWorker.postMessage({ type: "SKIP_WAITING" });
  window.location.reload();
});

el("search").addEventListener("input", renderCatalog);
el("sort").addEventListener("change", renderCatalog);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    const reg = await navigator.serviceWorker.register("./sw.js").catch(() => null);
    if (!reg) return;
    if (reg.waiting) { pendingWorker = reg.waiting; el("updateBar").hidden = false; }
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw?.addEventListener("statechange", () => {
        if (nw.state === "installed" && navigator.serviceWorker.controller) {
          pendingWorker = nw;
          el("updateBar").hidden = false;
        }
      });
    });
  });
}

(async () => {
  el("savedCount").textContent = saved.length;
  renderSponsor();
  renderMetrics();
  renderStores();
  await loadOffers();
  renderCatalog();
  renderSavedModal();
  el("sharePreview").value = buildShareText();
})();
