let CFG = {};
let markerLayer,
  markerMap = {},
  pendingFiles = [];
let map, UI, ABOUT;
let currentTree = {};
const COLOR_POOL = [
  "#1D9E75",
  "#378ADD",
  "#EF9F27",
  "#D85A30",
  "#7F77DD",
  "#D4537E",
  "#639922",
  "#E24B4A",
];
const autoColorMap = {};
const folderState = {};
const hullLayers = {}; // subKey → L.polygon or L.polyline

async function init() {
  CFG = await fetch("config.json").then((r) => r.json());
  UI = CFG.UI;
  ABOUT = CFG.ABOUT;

  // 手機版 swipe down 關閉 sidebar
  const sidebar = document.getElementById("sidebar");
  let touchStartY = 0;
  sidebar.addEventListener(
    "touchstart",
    (e) => {
      touchStartY = e.touches[0].clientY;
    },
    { passive: true },
  );
  sidebar.addEventListener(
    "touchend",
    (e) => {
      const diff = e.changedTouches[0].clientY - touchStartY;
      if (diff > 60) {
        // 向下滑 60px 就關閉
        sidebar.classList.remove("mobile-open");
        sidebar.classList.add("collapsed");
        document.getElementById("btn-sidebar-toggle").style.color = "#888";
      }
    },
    { passive: true },
  );

  applyText();
  initMap();
  buildAboutPanel();
  setupDropZone();
  loadMarkers();
}

function getFolderColor(folderName) {
  if (CFG.folderColors?.[folderName]) return CFG.folderColors[folderName];
  if (!autoColorMap[folderName]) {
    const idx = Object.keys(autoColorMap).length % COLOR_POOL.length;
    autoColorMap[folderName] = COLOR_POOL[idx];
  }
  return autoColorMap[folderName];
}

function createColorMarker(color) {
  return L.divIcon({
    className: "",
    html: `<svg width="18" height="24" viewBox="0 0 18 24" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 0C5.1 0 2 3.1 2 7c0 5.2 7 17 7 17s7-11.8 7-17c0-3.9-3.1-7-7-7z" fill="${color}"/>
        <circle cx="9" cy="7" r="3" fill="white"/>
      </svg>`,
    iconSize: [18, 24],
    iconAnchor: [9, 24],
    popupAnchor: [0, -26],
  });
}

// ── Inject UI text ────────────────────────────────────────────────
function setText(id, text) {
  const el = document.getElementById(id);
  if (el && text !== undefined) el.textContent = text;
}
function setAttr(id, attr, val) {
  const el = document.getElementById(id);
  if (el) el.setAttribute(attr, val);
}

function applyText() {
  setText("site-title", UI.siteTitle);
  setText("status", UI.statusLoading);
  setText("btn-refresh", UI.btnRefresh);
  setText("btn-upload", UI.btnUpload);
  setText("btn-about", UI.btnAbout);
  setText("upload-panel-title", UI.uploadPanelTitle);
  setText("upload-folder-label", UI.uploadFolderLabel);
  setText("upload-drop-title", UI.uploadDropTitle);
  setText("upload-drop-sub", UI.uploadDropSub);
  setText("btn-start-upload", UI.uploadBtnStart);
  setAttr("folder-input", "placeholder", UI.uploadFolderPlaceholder);
  setAttr("folder-input", "value", UI.uploadFolderDefault);

  // 只在 iOS 顯示提示
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
    const hint = document.getElementById("upload-ios-hint");
    if (hint) {
      hint.textContent = UI.uploadIosHint;
      hint.style.display = "block";
    }
  }
}

// ── About Panel ───────────────────────────────────────────────────
function buildAboutPanel() {
  setText("about-title", ABOUT.title);
  setText("about-desc", ABOUT.description);
  setText("about-stack-label", ABOUT.stackLabel);
  setText("about-arch-label", ABOUT.archLabel);
  setText("about-version", ABOUT.version);

  const link = document.getElementById("about-link");
  if (link) {
    link.href = CFG.SITE_URL;
    link.textContent = CFG.SITE_URL.replace("https://", "").replace(/\/$/, "");
  }

  // Tags
  const tagsEl = document.getElementById("about-tags");
  if (tagsEl) {
    ABOUT.tags.forEach((t) => {
      const span = document.createElement("span");
      span.className = "about-tag";
      span.textContent = t;
      tagsEl.appendChild(span);
    });
  }

  // Stack
  const stackEl = document.getElementById("about-stack");
  if (stackEl) {
    ABOUT.stack.forEach((s) => {
      const div = document.createElement("div");
      div.className = "about-stack-item";
      div.textContent = s;
      stackEl.appendChild(div);
    });
  }

  const howEl = document.getElementById("about-how");
  if (howEl && ABOUT.howItWorks) {
    howEl.innerHTML = ABOUT.howItWorks
      .map(
        (s) => `
    <div class="hiw-row">
      <div class="hiw-icon">${s.icon}</div>
      <div class="hiw-text">
        <div class="hiw-title">${s.title} <span class="hiw-tag">${s.tag}</span></div>
        <div class="hiw-desc">${s.desc}</div>
      </div>
    </div>`,
      )
      .join("");
  }

  // Architecture SVG
  buildArchSvg();
}

function buildArchSvg() {
  const container = document.getElementById("arch-svg-container");
  if (!container) return;
  const a = ABOUT.arch;
  const n = a.nodes;

  // Helper to build a node group (title + optional subtitle)
  const node = (x, y, w, fill, stroke, key) => {
    const [title, sub] = n[key];
    const cy = sub ? y + 14 : y + 17;
    return `
      <rect x="${x}" y="${y}" width="${w}" height="34" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="0.5"/>
      <text font-size="11" font-weight="500" fill="${darken(fill)}" x="${x + w / 2}" y="${cy}" text-anchor="middle">${title}</text>
      ${sub ? `<text font-size="9" fill="${mid(fill)}" x="${x + w / 2}" y="${y + 27}" text-anchor="middle">${sub}</text>` : ""}`;
  };

  // Colour pairs [fill, dark text, mid text]
  const C = {
    gray: ["#F1EFE8", "#444441", "#888"],
    teal: ["#E1F5EE", "#085041", "#0F6E56"],
    amber: ["#FAEEDA", "#633806", "#854F0B"],
    purple: ["#EEEDFE", "#3C3489", "#534AB7"],
    blue: ["#E6F1FB", "#0C447C", "#185FA5"],
    coral: ["#FAECE7", "#712B13", "#993C1D"],
  };
  const darken = (fill) =>
    Object.values(C).find((c) => c[0] === fill)?.[1] ?? "#333";
  const mid = (fill) =>
    Object.values(C).find((c) => c[0] === fill)?.[2] ?? "#666";

  const [teal, amber, purple, blue, coral, gray] = [
    C.teal[0],
    C.amber[0],
    C.purple[0],
    C.blue[0],
    C.coral[0],
    C.gray[0],
  ];

  const svg = `
  <svg width="100%" viewBox="0 0 520 260" style="display:block;">
    <defs>
      <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </marker>
    </defs>

    <!-- Upload row -->
    <text font-size="10" fill="#aaa" x="10" y="18">${a.uploadLabel}</text>

    <rect x="10" y="26" width="80" height="34" rx="10" fill="${gray}" stroke="#B4B2A9" stroke-width="0.5"/>
    <text font-size="8" fill="#444441" x="50" y="47" text-anchor="middle">${n.client[0]}</text>

    <line x1="90" y1="43" x2="105" y2="43" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(105, 26, 80, teal, "#5DCAA5", "s3heic")}
    <line x1="185" y1="43" x2="205" y2="43" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    <text font-size="9" fill="#aaa" x="195" y="37" text-anchor="middle">${a.trigger}</text>
    ${node(205, 26, 90, amber, "#EF9F27", "lambda1")}
    <line x1="295" y1="43" x2="315" y2="43" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(315, 26, 90, purple, "#AFA9EC", "dynamo1")}

    <path d="M250 60 L250 80 L145 80 L145 60" fill="none" stroke="#BA7517" stroke-width="0.5" stroke-dasharray="3 2" marker-end="url(#arr)"/>
    <text font-size="9" fill="#aaa" x="197" y="93" text-anchor="middle">${a.saveJpeg}</text>

    <!-- View row -->
    <text font-size="10" fill="#aaa" x="10" y="118">${a.viewLabel}</text>
    ${node(10, 126, 70, gray, "#B4B2A9", "browser")}
    <line x1="80"  y1="143" x2="100" y2="143" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(100, 126, 80, blue, "#85B7EB", "cf1")}
    <line x1="180" y1="143" x2="200" y2="143" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(200, 126, 80, coral, "#F0997B", "apigw")}
    <line x1="280" y1="143" x2="300" y2="143" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(300, 126, 80, amber, "#EF9F27", "lambda2")}
    <line x1="380" y1="143" x2="400" y2="143" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(400, 126, 80, purple, "#AFA9EC", "dynamo2")}

    <!-- imageUrl path -->
    <path d="M45 160 L45 220 L140 220 L140 200" fill="none" stroke="#1d9e75" stroke-width="0.5" stroke-dasharray="3 2" marker-end="url(#arr)"/>
    <text font-size="9" fill="#0F6E56" x="58" y="200" text-anchor="start">${a.imageUrl}</text>
    ${node(100, 166, 80, blue, "#85B7EB", "cf2")}
    <line x1="180" y1="183" x2="200" y2="183" stroke="#888" stroke-width="1" marker-end="url(#arr)"/>
    ${node(200, 166, 80, teal, "#5DCAA5", "s3jpg")}
  </svg>`;

  container.innerHTML = svg;
}

function toggleAbout() {
  const el = document.getElementById("about-overlay");
  const isOpen = el.style.display === "flex";
  el.style.display = isOpen ? "none" : "flex";
  setText("num-photos", `${Object.keys(markerMap).length} pins`);
}

// ── Popup ─────────────────────────────────────────────────────────
function safeId(s3Key) {
  return s3Key.replace(/[^a-zA-Z0-9]/g, "_");
}

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d)
    ? null
    : d.toLocaleString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function startEdit(id) {
  document.getElementById(`desc-view-${id}`).style.display = "none";
  document.getElementById(`desc-input-${id}`).style.display = "block";
  document.getElementById(`char-count-${id}`).style.display = "block";
  document.getElementById(`btn-edit-${id}`).style.display = "none";
  document.getElementById(`btn-save-${id}`).style.display = "block";
  document.getElementById(`btn-cancel-${id}`).style.display = "block";
  document.getElementById(`desc-input-${id}`).focus();
}

function cancelEdit(id, orig) {
  document.getElementById(`desc-input-${id}`).value = orig;
  document.getElementById(`desc-view-${id}`).style.display = "block";
  document.getElementById(`desc-input-${id}`).style.display = "none";
  document.getElementById(`char-count-${id}`).style.display = "none";
  document.getElementById(`btn-edit-${id}`).style.display = "block";
  document.getElementById(`btn-save-${id}`).style.display = "none";
  document.getElementById(`btn-cancel-${id}`).style.display = "none";
  document.getElementById(`fb-${id}`).textContent = "";
}

function updateCharCount(id) {
  const input = document.getElementById(`desc-input-${id}`);
  const counter = document.getElementById(`char-count-${id}`);
  const len = input.value.length;
  counter.textContent = `${len} / ${CFG.MAX_DESC}`;
  counter.classList.toggle("over", len >= CFG.MAX_DESC);
}

async function saveDesc(s3Key, id) {
  const description = document.getElementById(`desc-input-${id}`).value.trim();
  const fb = document.getElementById(`fb-${id}`);
  fb.textContent = UI.popupSaving;
  fb.className = "popup-feedback";

  try {
    const res = await fetch(CFG.API_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ s3Key, description }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const view = document.getElementById(`desc-view-${id}`);
    view.textContent = description || UI.popupNotesEmpty;
    view.className = `popup-desc-view ${description ? "" : "empty"}`;

    const entry = markerMap[s3Key];
    if (entry) {
      entry.item.description = description;
      entry.marker.setPopupContent(buildPopup(entry.item));
    }

    cancelEdit(id, description);
    fb.textContent = UI.popupSaveOk;
    fb.className = "popup-feedback ok";
    setTimeout(() => {
      fb.textContent = "";
    }, 2000);
  } catch {
    fb.textContent = UI.popupSaveFail;
    fb.className = "popup-feedback err";
  }
}

async function deleteItem(s3Key) {
  if (!confirm(UI.popupDeleteConfirm.replace("{key}", s3Key))) return;
  try {
    const res = await fetch(
      `${CFG.API_URL}?s3Key=${encodeURIComponent(s3Key)}`,
      { method: "DELETE" },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await loadMarkers();
  } catch (err) {
    alert(UI.popupDeleteFail + err.message);
  }
}
