// 悬浮球收纳盒 · v3.0.0 · 可丽饼
// 更新内容：
// 1. 单击 = 打开悬浮球；双击 = 弹出改名 / 还原菜单（取消长按，长按在真机上容易失败）
// 2. 已收纳的球可以直接按住拖动换位置，拖动顺序会保存，重开还在
// 3. 收纳状态持久化：重新打开小手机后，已收纳的照旧藏在收纳盒里，还原过的不会再被自动收走
// 4. 横向网格一行五个、可改名、未收纳清单可手动收纳 / 一键全收

const DOCK_ID = "__plugin_float_dock_master__";
const PANEL_ID = "__plugin_float_dock_panel__";
const ATTR_CAPTURED = "data-dock-captured";
const STORE_KEY = "dockItems.v6";
const POS_KEY = "dockPos.v6";

const KNOWN_BALL_NAMES = [
  { match: (el) => el.classList.contains("asw-ball"), name: "多任务切换" },
  { match: (el) => el.classList.contains("mmv-tab") || el.closest("#mmv-root"), name: "语音导出缓存" },
];

const CSS = `
#${DOCK_ID} {
  position: fixed;
  z-index: 2147483646;
  right: 0;
  top: 42%;
  width: var(--dock-w, 10px);
  height: var(--dock-h, 48px);
  border-radius: 8px 0 0 8px;
  background: rgba(30, 32, 38, 0.75);
  opacity: var(--dock-alpha, 0.25);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-right: none;
  box-shadow: -2px 2px 8px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  transition: width 0.2s cubic-bezier(.2,.8,.2,1), opacity 0.2s, background 0.2s, border-radius 0.2s;
}
#${DOCK_ID}:hover,
#${DOCK_ID}.dock-active {
  width: 16px;
  opacity: 1;
  background: rgba(30, 32, 38, 0.95);
}
#${DOCK_ID}[data-side="left"] {
  left: 0;
  right: auto;
  border-radius: 0 8px 8px 0;
  border-right: 1px solid rgba(255, 255, 255, 0.28);
  border-left: none;
  box-shadow: 2px 2px 8px rgba(0, 0, 0, 0.12);
}
#${DOCK_ID} .dock-grip {
  width: 2px;
  height: 16px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.65);
  pointer-events: none;
}
#${DOCK_ID} .dock-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 4px #38bdf8;
  pointer-events: none;
  display: none;
}
#${DOCK_ID}.has-items .dock-dot { display: block; }

#${PANEL_ID} {
  position: fixed;
  z-index: 2147483645;
  width: min(362px, calc(100vw - 26px));
  max-height: min(70vh, 580px);
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  background: rgba(26, 28, 34, 0.94);
  backdrop-filter: blur(20px) saturate(140%);
  -webkit-backdrop-filter: blur(20px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.3);
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif;
  overflow: hidden;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateX(calc(var(--dk-dir, 1) * 26px)) scale(0.94);
  transform-origin: var(--dk-origin, right center);
  transition: transform 0.34s cubic-bezier(.22,1,.36,1), opacity 0.22s ease, visibility 0.34s;
}
#${PANEL_ID}::before {
  content: "";
  position: absolute;
  top: 6px;
  left: 50%;
  transform: translateX(-50%);
  width: 34px;
  height: 4px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.18);
  pointer-events: none;
}
#${PANEL_ID}.dk-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateX(0) scale(1);
}

.dk-sheet { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.dk-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 18px 13px 9px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}
.dk-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.2px;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dk-title em { font-style: normal; opacity: 0.42; font-weight: 500; font-size: 11px; margin-left: 5px; }
.dk-tbtn {
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: rgba(255, 255, 255, 0.86);
  border-radius: 9px;
  padding: 6px 9px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.dk-tbtn:active { background: rgba(255, 255, 255, 0.22); }
.dk-tbtn.on { background: #38bdf8; color: #06202e; }
.dk-icon-btn {
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: rgba(255, 255, 255, 0.8);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dk-icon-btn:active { background: rgba(255, 255, 255, 0.22); }

.dk-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 12px 14px 4px;
}
.dk-grid {
  display: grid;
  grid-template-columns: repeat(var(--dk-cols, 5), minmax(0, 1fr));
  gap: 11px 5px;
}
.dk-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 5px 2px 3px;
  border-radius: 12px;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s, box-shadow 0.15s;
}
.dk-card:active { background: rgba(255, 255, 255, 0.08); }
.dk-card.dk-dragging {
  z-index: 4;
  background: #1b1f28;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(56, 189, 248, 0.65);
}
.dk-card.dk-drop { box-shadow: inset 0 0 0 1.5px rgba(56, 189, 248, 0.8); }
.dk-body.dk-lock { overflow: hidden; }
.dk-ic {
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 600;
  overflow: hidden;
  color: #fff;
  flex-shrink: 0;
}
.dk-ic svg { width: 22px; height: 22px; }
.dk-ic img { width: 100%; height: 100%; object-fit: cover; border-radius: 13px; }
.dk-nm {
  width: 100%;
  font-size: 9.5px;
  line-height: 1.3;
  color: rgba(255, 255, 255, 0.72);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dk-empty {
  padding: 26px 10px 20px;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
  line-height: 1.9;
}
.dk-empty span { font-size: 11px; opacity: 0.7; }

.dk-sec {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed rgba(255, 255, 255, 0.12);
}
.dk-sec-h {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: rgba(255, 255, 255, 0.5);
  margin-bottom: 8px;
}
.dk-mini {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 4px 9px;
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;
}
.dk-mini:active { background: rgba(56, 189, 248, 0.32); }
.dk-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
  margin-bottom: 6px;
}
.dk-row .dk-ic { width: 30px; height: 30px; border-radius: 9px; font-size: 12px; }
.dk-row .dk-ic svg { width: 16px; height: 16px; }
.dk-row-nm {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dk-add {
  flex-shrink: 0;
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 11px;
  cursor: pointer;
}
.dk-add:active { background: rgba(56, 189, 248, 0.34); }

.dk-foot {
  flex-shrink: 0;
  padding: 8px 14px 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 10px;
  color: rgba(255, 255, 255, 0.32);
  text-align: center;
}

.dk-mask {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.45);
  animation: dkFade 0.16s ease-out;
}
@keyframes dkFade { from { opacity: 0; } to { opacity: 1; } }
.dk-menu {
  width: 100%;
  max-width: 246px;
  padding: 14px;
  border-radius: 16px;
  background: #262a33;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
}
.dk-menu-tt {
  font-size: 12.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  text-align: center;
  margin-bottom: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dk-mbtn {
  display: block;
  width: 100%;
  box-sizing: border-box;
  border: none;
  border-radius: 10px;
  padding: 10px;
  margin-bottom: 8px;
  font-size: 13px;
  color: #fff;
  background: rgba(255, 255, 255, 0.09);
  cursor: pointer;
}
.dk-mbtn:active { background: rgba(255, 255, 255, 0.18); }
.dk-mbtn.danger { background: rgba(255, 69, 58, 0.16); color: #ff8079; }
.dk-mbtn.ghost { background: transparent; color: rgba(255, 255, 255, 0.5); font-size: 12px; padding: 8px; margin-bottom: 0; }
.dk-inp {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 10px;
  margin-bottom: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  font-size: 13px;
  outline: none;
}
.dk-inp:focus { border-color: #38bdf8; }

[${ATTR_CAPTURED}="hidden"] {
  opacity: 0 !important;
  pointer-events: none !important;
  width: 0px !important;
  min-width: 0px !important;
  padding-left: 0px !important;
  padding-right: 0px !important;
  border-width: 0px !important;
  overflow: hidden !important;
}
`;

function h(tag, cls, html) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html !== undefined && html !== null) el.innerHTML = html;
  return el;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export default {
  manifest: {
    id: "floating-ball-dock",
    name: "悬浮球收纳盒",
    apiVersion: 1,
    version: "3.0.0",
    author: "可丽饼",
    description: "把各个插件的悬浮球统一收进一个抽屉，一行五个、可改名、可拖动排序，重启后还记得你收过哪些球。",
    settings: [
      { key: "dockTitle", label: "收纳盒名称", type: "text", default: "收纳盒" },
      { key: "cols", label: "每行显示几个 (3~6)", type: "number", default: 5 },
      { key: "autoCaptureNew", label: "自动收纳新出现的球", type: "boolean", default: false },
      { key: "maxBallSize", label: "最大识别尺寸 (px)", type: "number", default: 100 },
      { key: "barWidth", label: "贴边条宽度 (px)", type: "number", default: 10 },
      { key: "barHeight", label: "贴边条高度 (px)", type: "number", default: 48 },
      { key: "barOpacity", label: "平时不透明度 (0.1~1)", type: "number", default: 0.25 },
    ],
  },

  setup(ctx) {
    ctx.ui.injectCSS(CSS);

    const captured = new Map(); // key -> { key, el, name, iconHTML, entry, suppressUntil }
    const detected = new Map(); // key -> { key, el, name, iconHTML }  发现了但没收进来
    const elKey = new WeakMap();

    let store = [];             // 持久化：{ key, name, order, enabled }
    let hadStore = false;
    let adoptUntil = 0;         // 升级首启的过渡期：把页面现有的球先认领进来

    let isOpen = false;
    let showUncap = false;
    let panelDirty = false;
    let menuOpen = false;
    let side = "right";
    let topRatio = 0.42;
    let observer = null;
    let phoneObserver = null;
    let scanTimer = null;

    /* ---------------- 读设置 ---------------- */
    const getSetting = (key, fallback) => {
      try {
        const val = ctx.system.settings.get(key);
        return val === undefined || val === null || val === "" ? fallback : val;
      } catch (_) {
        return fallback;
      }
    };

    /* ---------------- 持久化存储 ---------------- */
    function loadStore() {
      try {
        const raw = ctx.system.storage.get(STORE_KEY);
        if (raw !== undefined && raw !== null) {
          hadStore = true;
          const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (Array.isArray(arr)) {
            store = arr.filter((x) => x && typeof x.key === "string").map((x) => ({
              key: x.key,
              name: typeof x.name === "string" ? x.name : "",
              order: typeof x.order === "number" ? x.order : 0,
              enabled: x.enabled !== false,
            }));
          }
        }
      } catch (_) {
        store = [];
      }
      if (!hadStore) adoptUntil = Date.now() + 9000;
    }

    function saveStore() {
      try { ctx.system.storage.set(STORE_KEY, JSON.stringify(store)); } catch (_) {}
    }

    function getEntry(key) {
      for (const e of store) if (e.key === key) return e;
      return null;
    }

    function nextOrder() {
      let max = 0;
      for (const e of store) if (typeof e.order === "number" && e.order > max) max = e.order;
      return max + 1;
    }

    function ensureEntry(key, name) {
      let e = getEntry(key);
      if (!e) {
        e = { key, name: name || "", order: nextOrder(), enabled: true };
        store.push(e);
        saveStore();
      }
      return e;
    }

    loadStore();

    /* ---------------- 位置 ---------------- */
    try {
      let saved = ctx.system.storage.get(POS_KEY);
      if (saved === undefined || saved === null) saved = ctx.system.storage.get("dockPos");
      const pos = typeof saved === "string" ? JSON.parse(saved) : saved;
      if (pos && (pos.side === "left" || pos.side === "right")) side = pos.side;
      if (pos && typeof pos.topRatio === "number") topRatio = pos.topRatio;
    } catch (_) {}

    /* ---------------- DOM ---------------- */
    const dock = document.createElement("div");
    dock.id = DOCK_ID;
    dock.innerHTML = '<div class="dock-dot"></div><div class="dock-grip"></div>';

    const panel = document.createElement("div");
    panel.id = PANEL_ID;

    document.body.appendChild(dock);
    document.body.appendChild(panel);

    function applyAppearance() {
      const w = Math.max(6, Math.min(32, Number(getSetting("barWidth", 10)) || 10));
      const hgt = Math.max(28, Math.min(140, Number(getSetting("barHeight", 48)) || 48));
      const alpha = Math.max(0.1, Math.min(1, Number(getSetting("barOpacity", 0.25)) || 0.25));
      dock.style.setProperty("--dock-w", w + "px");
      dock.style.setProperty("--dock-h", hgt + "px");
      dock.style.setProperty("--dock-alpha", String(alpha));
      const cols = Math.max(3, Math.min(6, Math.round(Number(getSetting("cols", 5)) || 5)));
      panel.style.setProperty("--dk-cols", String(cols));
    }

    function placeDock() {
      const H = window.innerHeight;
      const barH = dock.offsetHeight || 48;
      const y = Math.min(H - barH - 24, Math.max(24, topRatio * H));
      dock.style.top = Math.round(y) + "px";
      dock.setAttribute("data-side", side);
      if (isOpen) placePanel();
    }

    function placePanel() {
      const rect = dock.getBoundingClientRect();
      const pW = panel.offsetWidth || 330;
      const pH = panel.offsetHeight || 320;
      const gap = 10;
      let left = side === "right" ? rect.left - pW - gap : rect.right + gap;
      left = Math.max(10, Math.min(window.innerWidth - pW - 10, left));
      let top = rect.top + rect.height / 2 - pH / 2;
      top = Math.max(14, Math.min(window.innerHeight - pH - 14, top));
      panel.style.left = Math.round(left) + "px";
      panel.style.top = Math.round(top) + "px";
      panel.style.setProperty("--dk-dir", side === "right" ? "1" : "-1");
      panel.style.setProperty("--dk-origin", side === "right" ? "right center" : "left center");
    }

    /* ---------------- 识别 ---------------- */
    function isExcludedNode(el) {
      if (!el || el.nodeType !== 1) return true;
      if (el.id === DOCK_ID || el.id === PANEL_ID) return true;
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "LINK" || tag === "META") return true;
      if (el.getAttribute("data-ui") === "phone-screen") return true;
      if (el.id === "__next" || el.id === "root") return true;
      if (el.classList.contains("asw-bar") || el.classList.contains("asw-overlay")) return true;
      return false;
    }

    function isSizeLikeTrigger(rect, maxSize) {
      return rect.width >= 8 && rect.height >= 14 && rect.width <= maxSize && rect.height <= maxSize;
    }

    function findTriggerElement(rootEl, allowAbsolute) {
      if (isExcludedNode(rootEl)) return null;
      if (rootEl.getAttribute(ATTR_CAPTURED) === "hidden") return rootEl;

      const cs = window.getComputedStyle(rootEl);
      if (cs.display === "none" || cs.visibility === "hidden") return null;

      const pos = cs.position;
      const isFixed = pos === "fixed";
      const isHighZAbsolute = allowAbsolute && pos === "absolute" && (parseInt(cs.zIndex, 10) || 0) >= 100;
      if (!isFixed && !isHighZAbsolute) return null;

      const maxSize = Number(getSetting("maxBallSize", 100)) || 100;
      const rect = rootEl.getBoundingClientRect();
      if (isSizeLikeTrigger(rect, maxSize)) return rootEl;

      if (rect.width <= maxSize && rect.height <= maxSize) {
        for (const child of rootEl.querySelectorAll("*")) {
          if (child.getAttribute(ATTR_CAPTURED) === "hidden") return child;
          const ccs = window.getComputedStyle(child);
          if (ccs.display === "none" || ccs.visibility === "hidden") continue;
          if (ccs.position === "fixed" || ccs.position === "absolute") {
            if (isSizeLikeTrigger(child.getBoundingClientRect(), maxSize)) return child;
          }
        }
      }
      return null;
    }

    function signatureOf(el) {
      if (el.id) return "id:" + el.id;
      const cls = el.classList && el.classList.length ? Array.from(el.classList).sort().join(".") : "";
      if (cls) return "cls:" + cls;
      const label = (el.getAttribute("title") || el.getAttribute("aria-label") || el.getAttribute("data-label") || "").trim();
      if (label) return "lb:" + label;
      return "tag:" + el.tagName;
    }

    function keyOf(el) {
      let key = elKey.get(el);
      if (key) return key;
      const base = signatureOf(el);
      key = base;
      let n = 2;
      while ((captured.has(key) && captured.get(key).el !== el) || (detected.has(key) && detected.get(key).el !== el)) {
        key = base + "~" + n++;
      }
      elKey.set(el, key);
      return key;
    }

    function iconOf(el) {
      try {
        const svg = el.querySelector("svg");
        if (svg) return svg.outerHTML;
        const img = el.querySelector("img");
        if (img && img.src) return '<img src="' + esc(img.src) + '" alt="">';
        const txt = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
        if (txt) return esc(txt.slice(0, 2));
        return "•";
      } catch (_) {
        return "•";
      }
    }

    function autoName(el, index) {
      for (const item of KNOWN_BALL_NAMES) {
        try { if (item.match(el)) return item.name; } catch (_) {}
      }
      const label = el.getAttribute("title") || el.getAttribute("aria-label") || el.getAttribute("data-label");
      if (label && label.trim()) return label.trim().slice(0, 14);
      const raw = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (raw && raw.length <= 12) return raw;
      return "悬浮球 #" + (index || 1);
    }

    /* ---------------- 收纳 / 还原 ---------------- */
    function capture(el, key, entry, fallbackName) {
      const name = (entry && entry.name) || fallbackName || autoName(el, captured.size + 1);
      const prev = detected.get(key);
      const iconHTML = (prev && prev.iconHTML) || iconOf(el);
      captured.set(key, { key, el, name, iconHTML, entry, suppressUntil: 0 });
      detected.delete(key);
      el.setAttribute(ATTR_CAPTURED, "hidden");
      panelDirty = true;
    }

    function hideAgain(item) {
      if (!item.el || !item.el.isConnected) return;
      if (item.el.getAttribute(ATTR_CAPTURED) === "hidden") return;
      if (Date.now() < (item.suppressUntil || 0)) return;
      item.el.setAttribute(ATTR_CAPTURED, "hidden");
    }

    function restoreItem(key) {
      const item = captured.get(key);
      const entry = ensureEntry(key, item ? item.name : "");
      entry.enabled = false;
      saveStore();
      if (item && item.el) {
        item.el.removeAttribute(ATTR_CAPTURED);
        detected.set(key, { key, el: item.el, name: item.name, iconHTML: item.iconHTML });
      }
      captured.delete(key);
      panelDirty = true;
      return true;
    }

    function adoptDetected(key) {
      const d = detected.get(key);
      if (!d) return;
      const entry = getEntry(key) || ensureEntry(key, d.name);
      entry.enabled = true;
      if (!entry.name) entry.name = d.name;
      saveStore();
      if (d.el && d.el.isConnected) {
        capture(d.el, key, entry, d.name);
      } else {
        detected.delete(key);
      }
      panelDirty = true;
    }

    function renameItem(key, newName) {
      const name = String(newName || "").trim().slice(0, 20);
      if (!name) return;
      const entry = ensureEntry(key, name);
      entry.name = name;
      saveStore();
      const item = captured.get(key);
      if (item) item.name = name;
      const d = detected.get(key);
      if (d) d.name = name;
      panelDirty = true;
    }

    function handleFound(el) {
      const key = keyOf(el);

      const existing = captured.get(key);
      if (existing) {
        existing.el = el;
        hideAgain(existing);
        return;
      }

      let entry = getEntry(key);
      if (!entry) {
        // 同名同款的球被宿主重建后编号可能变化，这里承接原来那条收纳记录
        const base = signatureOf(el);
        const orphan = store.filter(
          (e) => e.enabled !== false && (e.key === base || e.key.indexOf(base + "~") === 0) && !captured.has(e.key)
        )[0];
        if (orphan) {
          elKey.set(el, orphan.key);
          entry = orphan;
          capture(el, orphan.key, orphan, orphan.name);
          return;
        }
      }

      if (entry) {
        if (entry.enabled === false) {
          const d = detected.get(key);
          if (d) d.el = el;
          else detected.set(key, { key, el, name: entry.name || autoName(el, detected.size + 1), iconHTML: iconOf(el) });
          return;
        }
        capture(el, key, entry, entry.name);
        return;
      }

      const autoNew = getSetting("autoCaptureNew", false) === true;
      if (Date.now() < adoptUntil || autoNew) {
        const e = ensureEntry(key, autoName(el, store.length + 1));
        capture(el, key, e, e.name);
      } else {
        if (!detected.has(key)) {
          detected.set(key, { key, el, name: autoName(el, detected.size + 1), iconHTML: iconOf(el) });
        }
      }
    }

    function scanBalls() {
      for (const [k, it] of Array.from(captured)) if (!it.el || !it.el.isConnected) captured.delete(k);
      for (const [k, it] of Array.from(detected)) if (!it.el || !it.el.isConnected) detected.delete(k);

      const phoneScreen = document.querySelector('[data-ui="phone-screen"]');
      if (phoneScreen && !phoneObserver) {
        phoneObserver = new MutationObserver(debouncedScan);
        phoneObserver.observe(phoneScreen, { childList: true, subtree: false });
      }

      const roots = [];
      for (const node of Array.from(document.body.children)) roots.push({ node, abs: false });
      if (phoneScreen) for (const node of Array.from(phoneScreen.children)) roots.push({ node, abs: true });

      for (const r of roots) {
        if (r.node === dock || r.node === panel) continue;
        let el = null;
        try { el = findTriggerElement(r.node, r.abs); } catch (_) { el = null; }
        if (!el || el === dock || el === panel) continue;
        try { handleFound(el); } catch (_) {}
      }

      updateBadge();
      if (isOpen && !menuOpen && !dragging) refreshPanel();
    }

    const debouncedScan = () => {
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(() => scanBalls(), 260);
    };

    function updateBadge() {
      dock.classList.toggle("has-items", captured.size > 0);
    }

    /* ---------------- 面板渲染 ---------------- */
    function sortedCaptured() {
      const arr = Array.from(captured.values());
      arr.sort((a, b) => {
        const oa = a.entry && typeof a.entry.order === "number" ? a.entry.order : 9999;
        const ob = b.entry && typeof b.entry.order === "number" ? b.entry.order : 9999;
        return oa - ob;
      });
      return arr;
    }

    /* ---------------- 拖动排序 ---------------- */
    let dragging = null;
    let dragRaf = null;

    function computeTargetIndex(x, y) {
      const d = dragging;
      const others = d.cards.filter((c) => c !== d.card);
      if (!others.length) return 0;
      const rects = others.map((c) => c.getBoundingClientRect());

      // 先锁定指针所在那一行（落在行间空隙就取最近的一行）
      let rowCard = 0;
      let best = Infinity;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (y >= r.top && y <= r.bottom) { rowCard = i; best = -1; break; }
        const dist = y < r.top ? r.top - y : y - r.bottom;
        if (dist < best) { best = dist; rowCard = i; }
      }

      // 同一行的卡片按 x 判断插到谁前面
      const rowTop = rects[rowCard].top;
      const rowIdx = [];
      for (let i = 0; i < rects.length; i++) if (Math.abs(rects[i].top - rowTop) < 4) rowIdx.push(i);

      for (const i of rowIdx) {
        const r = rects[i];
        if (x < r.left + r.width / 2) return i;
      }
      return rowIdx[rowIdx.length - 1] + 1;
    }

    function autoScrollStep() {
      if (!dragging) return;
      const body = panel.querySelector(".dk-body");
      if (body && typeof dragging.lastY === "number" && body.scrollHeight > body.clientHeight + 2) {
        const r = body.getBoundingClientRect();
        if (dragging.lastY < r.top + 34) body.scrollTop -= 7;
        else if (dragging.lastY > r.bottom - 34) body.scrollTop += 7;
      }
      dragRaf = requestAnimationFrame(autoScrollStep);
    }

    function startDrag(item, card, e) {
      const gridEl = card.parentNode;
      if (!gridEl) return;
      const cards = Array.from(gridEl.querySelectorAll(".dk-card"));
      dragging = {
        item,
        card,
        gridEl,
        cards,
        startX: e.clientX,
        startY: e.clientY,
        target: cards.indexOf(card),
        lastY: e.clientY,
      };
      card.classList.add("dk-dragging");
      card.style.pointerEvents = "none";
      const body = panel.querySelector(".dk-body");
      if (body) body.classList.add("dk-lock");
      try { if (navigator.vibrate) navigator.vibrate(6); } catch (_) {}
      dragRaf = requestAnimationFrame(autoScrollStep);
    }

    function moveDrag(e) {
      const d = dragging;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      d.card.style.transform = "translate(" + dx + "px," + Math.round(dy) + "px) scale(1.08)";
      d.lastY = e.clientY;
      const t = computeTargetIndex(e.clientX, e.clientY);
      d.target = t;
      const others = d.cards.filter((c) => c !== d.card);
      d.cards.forEach((c) => c.classList.remove("dk-drop"));
      const slot = t < others.length ? others[t] : others[others.length - 1];
      if (slot && slot !== d.card) slot.classList.add("dk-drop");
    }

    function endDrag() {
      const d = dragging;
      if (!d) return;
      dragging = null;
      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = null; }
      const body = panel.querySelector(".dk-body");
      if (body) body.classList.remove("dk-lock");
      d.card.style.transform = "";
      d.card.style.pointerEvents = "";
      d.card.classList.remove("dk-dragging");
      d.cards.forEach((c) => c.classList.remove("dk-drop"));

      const keys = d.cards.filter((c) => c !== d.card).map((c) => c.dataset.key);
      const at = Math.max(0, Math.min(d.target, keys.length));
      keys.splice(at, 0, d.card.dataset.key);

      let n = 1;
      let changed = false;
      for (const key of keys) {
        const it = captured.get(key);
        const entry = it && it.entry ? it.entry : ensureEntry(key, it ? it.name : "");
        if (entry.order !== n) changed = true;
        entry.order = n;
        n++;
      }
      if (changed) saveStore();
      renderPanel();
    }

    function cardFor(item) {
      const card = h("div", "dk-card");
      card.dataset.key = item.key;

      const ic = h("div", "dk-ic");
      ic.innerHTML = item.iconHTML || "•";

      const nm = h("div", "dk-nm");
      nm.textContent = item.name;
      nm.title = item.name;

      card.appendChild(ic);
      card.appendChild(nm);

      let sx = 0;
      let sy = 0;
      let pid = null;
      let isDrag = false;
      let tapTimer = null;
      let lastTapAt = 0;

      const fire = () => {
        togglePanel(false);
        triggerPluginAction(item);
      };

      card.addEventListener("pointerdown", (e) => {
        sx = e.clientX;
        sy = e.clientY;
        pid = e.pointerId;
        isDrag = false;
        try { card.setPointerCapture(pid); } catch (_) {}
      });

      card.addEventListener("pointermove", (e) => {
        if (pid === null || e.pointerId !== pid) return;
        if (!isDrag) {
          if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) {
            isDrag = true;
            startDrag(item, card, e);
          }
        }
        if (isDrag) {
          e.preventDefault();
          moveDrag(e);
        }
      });

      card.addEventListener("pointerup", (e) => {
        if (pid === null) return;
        pid = null;
        if (isDrag) {
          isDrag = false;
          endDrag();
          return;
        }

        // 单击打开球；快速再来一下 = 双击，打开改名/还原菜单
        const now = Date.now();
        if (tapTimer && now - lastTapAt < 300) {
          clearTimeout(tapTimer);
          tapTimer = null;
          lastTapAt = 0;
          openItemMenu(item);
          return;
        }
        lastTapAt = now;
        if (tapTimer) clearTimeout(tapTimer);
        tapTimer = setTimeout(() => {
          tapTimer = null;
          lastTapAt = 0;
          fire();
        }, 260);
      });

      card.addEventListener("pointercancel", () => {
        pid = null;
        if (isDrag) {
          isDrag = false;
          endDrag();
        }
      });

      return card;
    }

    function rowForDetected(d) {
      const row = h("div", "dk-row");
      const ic = h("div", "dk-ic");
      ic.innerHTML = d.iconHTML || "•";
      const nm = h("div", "dk-row-nm");
      nm.textContent = d.name;
      const btn = h("button", "dk-add", "收纳");
      btn.onclick = (e) => {
        e.stopPropagation();
        adoptDetected(d.key);
        refreshPanel(true);
      };
      row.appendChild(ic);
      row.appendChild(nm);
      row.appendChild(btn);
      return row;
    }

    function refreshPanel(force) {
      if (!isOpen) return;
      if (!force && !panelDirty) return;
      if (menuOpen || dragging) return;
      renderPanel();
    }

    function renderPanel() {
      panelDirty = false;
      if (showUncap && detected.size === 0) showUncap = false;
      const bodyScroll = panel.querySelector(".dk-body");
      const keepScroll = bodyScroll ? bodyScroll.scrollTop : 0;

      panel.innerHTML = "";
      const sheet = h("div", "dk-sheet");

      const head = h("div", "dk-head");
      const title = h("div", "dk-title");
      title.textContent = String(getSetting("dockTitle", "收纳盒"));
      const em = document.createElement("em");
      em.textContent = "· " + captured.size;
      title.appendChild(em);

      const uncapBtn = h("button", "dk-tbtn", "未收纳 " + detected.size);
      if (detected.size === 0) uncapBtn.style.display = "none";
      if (showUncap) uncapBtn.classList.add("on");
      uncapBtn.onclick = (e) => {
        e.stopPropagation();
        showUncap = !showUncap;
        renderPanel();
      };

      const rescanBtn = h("button", "dk-icon-btn", "↻");
      rescanBtn.title = "重新扫描页面上的悬浮球";
      rescanBtn.onclick = (e) => {
        e.stopPropagation();
        scanBalls();
        renderPanel();
      };

      head.appendChild(title);
      head.appendChild(uncapBtn);
      head.appendChild(rescanBtn);
      sheet.appendChild(head);

      const body = h("div", "dk-body");
      const grid = h("div", "dk-grid");
      grid.style.setProperty("--dk-cols", String(Math.max(3, Math.min(6, Math.round(Number(getSetting("cols", 5)) || 5)))));

      const items = sortedCaptured();
      if (items.length === 0) {
        const empty = h("div", "dk-empty");
        empty.innerHTML = detected.size > 0
          ? "这里还是空的<br><span>点右上「未收纳」把悬浮球收进来</span>"
          : "这里还是空的<br><span>页面上暂时没发现其他插件的悬浮球</span>";
        body.appendChild(empty);
      } else {
        for (const item of items) grid.appendChild(cardFor(item));
        body.appendChild(grid);
      }

      if (showUncap) {
        const sec = h("div", "dk-sec");
        const secH = h("div", "dk-sec-h");
        const st = document.createElement("span");
        st.textContent = "未收纳 " + detected.size;
        const allBtn = h("button", "dk-mini", "全部收纳");
        allBtn.onclick = (e) => {
          e.stopPropagation();
          for (const key of Array.from(detected.keys())) adoptDetected(key);
          renderPanel();
        };
        if (detected.size === 0) allBtn.style.display = "none";
        secH.appendChild(st);
        secH.appendChild(allBtn);
        sec.appendChild(secH);

        const list = Array.from(detected.values());
        if (list.length === 0) {
          const tip = h("div", "dk-empty");
          tip.innerHTML = "页面上的球都被收进来了";
          sec.appendChild(tip);
        } else {
          for (const d of list) sec.appendChild(rowForDetected(d));
        }
        body.appendChild(sec);
      }

      sheet.appendChild(body);

      const foot = h("div", "dk-foot");
      foot.textContent = "点一下打开 · 双击改名 / 还原 · 按住拖动排序";
      sheet.appendChild(foot);

      panel.appendChild(sheet);
      if (keepScroll) {
        const nb = panel.querySelector(".dk-body");
        if (nb) nb.scrollTop = keepScroll;
      }
      placePanel();
    }

    /* ---------------- 双击菜单 ---------------- */
    function closeMenu() {
      for (const mask of document.querySelectorAll(".dk-mask")) mask.remove();
      menuOpen = false;
    }

    function openItemMenu(item) {
      closeMenu();
      menuOpen = true;

      const mask = h("div", "dk-mask");
      const box = h("div", "dk-menu");

      const tt = h("div", "dk-menu-tt");
      tt.textContent = item.name;
      box.appendChild(tt);

      const renameBtn = h("button", "dk-mbtn", "改名");
      renameBtn.onclick = (e) => {
        e.stopPropagation();
        openRename(item, box);
      };
      box.appendChild(renameBtn);

      const restoreBtn = h("button", "dk-mbtn danger", "还原放回页面");
      restoreBtn.onclick = (e) => {
        e.stopPropagation();
        restoreItem(item.key);
        closeMenu();
        renderPanel();
      };
      box.appendChild(restoreBtn);

      const cancelBtn = h("button", "dk-mbtn ghost", "取消");
      cancelBtn.onclick = (e) => {
        e.stopPropagation();
        closeMenu();
      };
      box.appendChild(cancelBtn);

      mask.appendChild(box);
      mask.addEventListener("pointerdown", (e) => {
        if (e.target === mask) { e.stopPropagation(); closeMenu(); }
      });
      document.body.appendChild(mask);
    }

    function openRename(item, box) {
      box.innerHTML = "";
      const tt = h("div", "dk-menu-tt", "给这个球改个名字");
      const inp = document.createElement("input");
      inp.className = "dk-inp";
      inp.type = "text";
      inp.maxLength = 20;
      inp.value = item.name;
      inp.setAttribute("placeholder", "最多 20 个字");

      const saveBtn = h("button", "dk-mbtn", "保存");
      const cancelBtn = h("button", "dk-mbtn ghost", "取消");

      const doSave = (e) => {
        if (e) e.stopPropagation();
        const val = inp.value.trim();
        if (!val) { inp.focus(); return; }
        renameItem(item.key, val);
        closeMenu();
        renderPanel();
      };

      saveBtn.onclick = doSave;
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); doSave(); }
      });
      cancelBtn.onclick = (e) => { e.stopPropagation(); closeMenu(); };

      box.appendChild(tt);
      box.appendChild(inp);
      box.appendChild(saveBtn);
      box.appendChild(cancelBtn);
      setTimeout(() => { try { inp.focus(); inp.select(); } catch (_) {} }, 60);
    }

    /* ---------------- 触发原插件 ---------------- */
    function triggerPluginAction(item) {
      const targetEl = item.el;
      if (!targetEl) return;
      item.suppressUntil = Date.now() + 600;
      targetEl.removeAttribute(ATTR_CAPTURED);
      if (targetEl.classList.contains("asw-tucked")) targetEl.classList.remove("asw-tucked");

      const rect = targetEl.getBoundingClientRect();
      const cx = rect.left + (rect.width || 20) / 2;
      const cy = rect.top + (rect.height || 20) / 2;

      const shared = { bubbles: true, cancelable: true, composed: true, view: window, clientX: cx, clientY: cy, button: 0, buttons: 1 };
      try {
        if (typeof PointerEvent !== "undefined") {
          targetEl.dispatchEvent(new PointerEvent("pointerdown", Object.assign({}, shared, { pointerId: 1, pointerType: "touch", isPrimary: true })));
        }
        targetEl.dispatchEvent(new MouseEvent("mousedown", shared));

        if (typeof PointerEvent !== "undefined") {
          targetEl.dispatchEvent(new PointerEvent("pointerup", Object.assign({}, shared, { buttons: 0, pointerId: 1, pointerType: "touch", isPrimary: true })));
        }
        targetEl.dispatchEvent(new MouseEvent("mouseup", Object.assign({}, shared, { buttons: 0 })));
        targetEl.click();
      } catch (_) {
        try { targetEl.click(); } catch (_e) {}
      }

      setTimeout(() => {
        if (captured.has(item.key)) targetEl.setAttribute(ATTR_CAPTURED, "hidden");
      }, 120);
    }

    /* ---------------- 开关面板 ---------------- */
    function togglePanel(force) {
      isOpen = typeof force === "boolean" ? force : !isOpen;
      dock.classList.toggle("dock-active", isOpen);
      if (isOpen) {
        showUncap = showUncap && detected.size > 0;
        scanBalls();
        renderPanel();
        panel.classList.add("dk-open");
        placePanel();
      } else {
        closeMenu();
        panel.classList.remove("dk-open");
      }
    }

    /* ---------------- 拖拽贴边条 ---------------- */
    let pid = null;
    let startX = 0;
    let startY = 0;
    let origTop = 0;
    let moved = false;

    dock.addEventListener("pointerdown", (e) => {
      pid = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      origTop = dock.offsetTop;
      moved = false;
      try { dock.setPointerCapture(pid); } catch (_) {}
      e.preventDefault();
      e.stopPropagation();
    });

    dock.addEventListener("pointermove", (e) => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 6) {
        moved = true;
        if (isOpen) togglePanel(false);
      }
      if (moved) {
        const H = window.innerHeight;
        const barH = dock.offsetHeight || 48;
        dock.style.top = Math.max(24, Math.min(H - barH - 24, origTop + dy)) + "px";
        side = e.clientX < window.innerWidth / 2 ? "left" : "right";
        dock.setAttribute("data-side", side);
      }
    });

    const onPointerEnd = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (moved) {
        topRatio = dock.offsetTop / Math.max(1, window.innerHeight);
        try { ctx.system.storage.set(POS_KEY, JSON.stringify({ side, topRatio })); } catch (_) {}
        placeDock();
      } else if (e.type === "pointerup") {
        togglePanel();
      }
    };

    dock.addEventListener("pointerup", onPointerEnd);
    dock.addEventListener("pointercancel", onPointerEnd);

    const onDocDown = (e) => {
      const mask = document.querySelector(".dk-mask");
      if (mask && mask.contains(e.target)) return;
      if (isOpen && !panel.contains(e.target) && !dock.contains(e.target)) togglePanel(false);
    };
    document.addEventListener("pointerdown", onDocDown, true);

    const onResize = () => placeDock();
    window.addEventListener("resize", onResize);

    /* ---------------- 启动 ---------------- */
    applyAppearance();
    placeDock();
    scanBalls();

    observer = new MutationObserver(debouncedScan);
    observer.observe(document.body, { childList: true, subtree: false });

    const timer = ctx.system.timers.setInterval(scanBalls, 1800);

    if (ctx.system.settings.onChange) {
      ctx.system.settings.onChange(() => {
        applyAppearance();
        placeDock();
        if (isOpen) renderPanel();
      });
    }

    return () => {
      if (observer) observer.disconnect();
      if (phoneObserver) phoneObserver.disconnect();
      if (scanTimer) clearTimeout(scanTimer);
      clearInterval(timer);
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", onResize);
      for (const [, it] of captured) if (it.el) it.el.removeAttribute(ATTR_CAPTURED);
      for (const [, it] of detected) if (it.el) it.el.removeAttribute(ATTR_CAPTURED);
      closeMenu();
      captured.clear();
      detected.clear();
      dock.remove();
      panel.remove();
    };
  },
};
