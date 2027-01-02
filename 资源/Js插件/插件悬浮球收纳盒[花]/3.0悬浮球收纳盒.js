// 悬浮球收纳盒 · v3.0.6 · 可丽饼
// 更新内容：
// 1. 单击 = 打开悬浮球；双击 = 弹出改名字菜单（取消长按，长按在真机上容易失败）
// 1.1 还原改成页面上的按钮：点「还原」进入勾选，选中哪几个就只还原哪几个
// 1.2 删除已识别：不想要的球可以直接删掉，删过的以后不再被识别（可一键恢复）
// 1.3 双击更稳：双击判定状态放面板级（面板刷新不会吃掉第二下）、窗口放宽到 400ms、
//     手指晃动 16px 内不算拖动
// 1.4 图标直接取球自己的：封面图 / svg / 背景图 / 图标字 / shadow DOM 里的图标，
//     图片类优先（网易云音乐这种封面球能取到封面），满铺的进度环等细线图形不算图标
// 1.5 封面随歌变：每轮扫描比对封面地址，换歌后图标跟着换；球被藏着时用屏幕外副本量尺寸
// 2. 已收纳的球可以直接按住拖动换位置，拖动顺序会保存，重开还在
// 3. 收纳状态持久化：重新打开小手机后，已收纳的照旧藏在收纳盒里，还原过的不会再被自动收走
// 4. 横向网格一行五个、可改名、未收纳清单可手动收纳 / 一键全收

const DOCK_ID = "__plugin_float_dock_master__";
const PANEL_ID = "__plugin_float_dock_panel__";
const ATTR_CAPTURED = "data-dock-captured";
const STORE_KEY = "dockItems.v6";
const POS_KEY = "dockPos.v6";
const IGNORE_KEY = "dockIgnore.v6"; // 已删除（不再识别）的球：{ key, sig }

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
  position: relative;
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
.dk-chk {
  position: absolute;
  top: 1px;
  right: 4px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 1.2px solid rgba(255, 255, 255, 0.4);
  background: rgba(0, 0, 0, 0.35);
  color: transparent;
  font-size: 9px;
  line-height: 1;
  display: none;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.dk-selecting .dk-chk { display: flex; }
.dk-card.dk-sel .dk-chk { background: #38bdf8; border-color: #38bdf8; color: #06202e; }
.dk-card.dk-sel { background: rgba(56, 189, 248, 0.12); box-shadow: inset 0 0 0 1.5px rgba(56, 189, 248, 0.7); }
.dk-body.dk-lock { overflow: hidden; }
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
.dk-ic svg { width: 24px; height: 24px; }
.dk-ic img { width: 76%; height: 76%; object-fit: contain; display: block; }
.dk-ic i {
  display: block;
  width: 68%;
  height: 68%;
  background-size: contain;
  background-position: center;
  background-repeat: no-repeat;
  border-radius: 50%;
}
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
.dk-row .dk-ic i { width: 60%; height: 60%; }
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
.dk-del {
  flex-shrink: 0;
  background: rgba(255, 69, 58, 0.13);
  color: #ff8079;
  border: 1px solid rgba(255, 69, 58, 0.26);
  border-radius: 8px;
  padding: 5px 9px;
  font-size: 11px;
  cursor: pointer;
}
.dk-del:active { background: rgba(255, 69, 58, 0.3); }
.dk-ign {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  padding: 7px 9px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.04);
  font-size: 10.5px;
  color: rgba(255, 255, 255, 0.42);
}
.dk-acts {
  display: flex;
  gap: 8px;
  margin-top: 6px;
  padding: 2px 0 0;
}
.dk-abtn {
  flex: 1;
  border: none;
  border-radius: 11px;
  padding: 11px 4px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
}
.dk-abtn.danger { background: rgba(255, 69, 58, 0.16); color: #ff8079; }
.dk-abtn:active { filter: brightness(1.3); }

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
    version: "3.0.6",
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
    let ignored = [];           // 持久化：删掉的球，{ key, sig }，以后不再识别
    let hadStore = false;
    let adoptUntil = 0;         // 升级首启的过渡期：把页面现有的球先认领进来

    let isOpen = false;
    let showUncap = false;
    let selectMode = false;
    const selected = new Set();
    let panelDirty = false;
    let menuOpen = false;
    let lastTapKey = "";        // 上一次单击的球 + 时间，用来判定双击（放面板级，重渲染不丢）
    let lastTapAt = 0;
    let tapTimer = null;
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

      try {
        const raw = ctx.system.storage.get(IGNORE_KEY);
        const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (Array.isArray(arr)) {
          ignored = arr
            .filter((x) => x && typeof x.key === "string")
            .map((x) => ({ key: x.key, sig: typeof x.sig === "string" ? x.sig : "" }));
        }
      } catch (_) {
        ignored = [];
      }
    }

    function saveIgnore() {
      try { ctx.system.storage.set(IGNORE_KEY, JSON.stringify(ignored)); } catch (_) {}
    }

    /* 删过的球：同 key 或同款型号（signature 相同、编号不同）都算删过 */
    function isIgnoredKey(key) {
      for (const ig of ignored) {
        if (ig.key === key) return true;
        if (ig.sig && (key === ig.sig || key.indexOf(ig.sig + "~") === 0)) return true;
        if (!ig.sig && key.indexOf(ig.key + "~") === 0) return true;
      }
      return false;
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

    function isVisibleNode(n) {
      try {
        const cs = getComputedStyle(n);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        const r = n.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      } catch (_) {
        return false;
      }
    }

    /* 直接用要收纳那颗球自己的图标：
       svg / img / 背景图 / 图标字，挑面积最大、最居中的那个；都没有就用球自己的底色 */
    function iconOf(el) {
      try {
        const box = el.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        let bestScore = 0;
        let bestHTML = "";
        let bestWeak = false;

        const consider = (html, r, kind, node) => {
          if (!html) return;
          const w = r.width;
          const hgt = r.height;
          if (w < 10 || hgt < 10) return;
          if (box.width && (w > box.width * 1.15 || hgt > box.height * 1.15)) return;

          let weight = kind === "img" ? 2.3 : kind === "bg" ? 2 : 1;
          let cs = null;
          try { cs = getComputedStyle(node); } catch (_) {}
          const op = cs ? parseFloat(cs.opacity) : 1;
          if (op <= 0.02) {
            // 封面的 <img> 常常先 opacity:0 再淡入，别因为透明就丢掉；
            // 其它透明的都是遮罩层，直接不要
            if (kind === "img" || kind === "bg") weight *= 0.9;
            else return;
          } else if (op < 0.5) {
            weight *= 0.5;
          }
          // 满铺在球上的细线 svg（进度环、波纹之类）不是图标
          const coversAll = box.width && w >= box.width * 0.8 && hgt >= box.height * 0.8;
          let strokeOnly = !cs || cs.fill === "none" || cs.fill === "rgba(0, 0, 0, 0)" || cs.fill === "transparent";
          if (!strokeOnly && node && node.querySelectorAll) {
            const shapes = Array.from(node.querySelectorAll("path,circle,rect,line,polyline,polygon,ellipse"));
            if (shapes.length) {
              strokeOnly = shapes.every((sh) => {
                try {
                  const c = getComputedStyle(sh);
                  return c.fill === "none" || c.fill === "rgba(0, 0, 0, 0)" || c.fill === "transparent";
                } catch (_) { return false; }
              });
            }
          }
          if (kind === "svg" && coversAll && strokeOnly) weight *= 0.15;

          const d = Math.hypot(r.left + w / 2 - cx, r.top + hgt / 2 - cy);
          const weak = weight < 0.5; // 满铺的细线图形（进度环之类）
          const base = Math.min(w, hgt) * 2 + Math.min(w * hgt, 900) / 30 - d * 0.6;
          const score = base * weight;
          if (score > bestScore) { bestScore = score; bestHTML = html; bestWeak = weak; }
        };

        // 有些球是自定义元素，图标藏在 shadow DOM 里，这里一起翻出来
        const all = [];
        const walk = (root, depth) => {
          let kids = [];
          try { kids = root.querySelectorAll("*"); } catch (_) { kids = []; }
          for (const k of kids) {
            if (all.length > 240) return;
            all.push(k);
            if (depth < 3 && k.shadowRoot) walk(k.shadowRoot, depth + 1);
          }
        };
        if (el.shadowRoot) walk(el.shadowRoot, 1);
        walk(el, 0);
        const nodes = all.filter((n) => /^(svg|img|picture|canvas|i|b|span|div)$/i.test(n.tagName));

        for (const n of nodes) {
          if (n.getAttribute(ATTR_CAPTURED) === "hidden") continue;
          if (!isVisibleNode(n)) continue;
          const r = n.getBoundingClientRect();
          const tag = n.tagName.toLowerCase();
          if (tag === "svg") {
            const clone = n.cloneNode(true);
            clone.removeAttribute("id");
            clone.removeAttribute("class");
            clone.removeAttribute("style");
            clone.removeAttribute("aria-hidden");
            // 原本靠外层 CSS 上色的，挪走后会掉色，这里把算出来的颜色钉进去
            try {
              const cs = getComputedStyle(n);
              clone.style.color = cs.color;
              if (cs.fill && cs.fill !== "none") clone.style.fill = cs.fill;
              if (cs.stroke && cs.stroke !== "none") {
                clone.style.stroke = cs.stroke;
                clone.style.strokeWidth = cs.strokeWidth;
              }
            } catch (_) {}
            consider(clone.outerHTML, r, "svg", n);
          } else if (tag === "img" || tag === "picture") {
            const src = (tag === "img" ? (n.currentSrc || n.src) : (n.querySelector("img") ? (n.querySelector("img").currentSrc || n.querySelector("img").src) : ""));
            if (src) consider('<img src="' + esc(src) + '" alt="">', r, "img", n);
          } else if (tag === "canvas") {
            try { consider('<img src="' + n.toDataURL() + '" alt="">', r, "img", n); } catch (_) {}
          } else {
            let bg = "";
            try { bg = getComputedStyle(n).backgroundImage || ""; } catch (_) {}
            const m = bg && bg !== "none" ? bg.match(/url\(["']?(.*?)["']?\)/) : null;
            if (m && m[1]) consider('<i style="background-image:url(&quot;' + esc(m[1]) + '&quot;)"></i>', r, "bg", n);
          }
        }

        // 只剩满铺的细线图形时宁可不显示，改用球自己的样子（小图标是正常的，别误杀）
        if (bestWeak && bestScore < 40) bestHTML = "";
        if (bestHTML) return bestHTML;

        // 球自己就是一张背景图
        let ownBg = "";
        try { ownBg = getComputedStyle(el).backgroundImage || ""; } catch (_) {}
        const om = ownBg && ownBg !== "none" ? ownBg.match(/url\(["']?(.*?)["']?\)/) : null;
        if (om && om[1]) return '<i style="background-image:url(&quot;' + esc(om[1]) + '&quot;)"></i>';

        // 图标字（iconfont 通常画在 ::before / ::after 上）
        const targets = [el].concat(Array.from(el.querySelectorAll("*")).slice(0, 30));
        for (const t of targets) {
          for (const pseudo of ["::before", "::after"]) {
            let content = "";
            try { content = getComputedStyle(t, pseudo).content || ""; } catch (_) {}
            content = String(content).replace(/^["']|["']$/g, "").trim();
            if (content && content !== "none" && content !== "normal" && content !== "''") {
              return esc(content.slice(0, 2));
            }
          }
        }

        // 角标上的数字（消息数、条数）不是图标，纯数字/纯符号一律跳过
        const looksLikeIcon = (t) => {
          if (!t) return false;
          const v = String(t).replace(/\s+/g, "");
          if (!v) return false;
          if (!/[\p{L}\p{S}]/u.test(v)) return false;
          return !/^[\d#+\-\*×…·.,:;!?/]+$/.test(v);
        };
        let txt = "";
        const textNodes = all.filter((n) => /^(span|i|b|div|em|strong)$/i.test(n.tagName));
        let bestTxtScore = -1;
        for (const n of textNodes) {
          if (n.getAttribute(ATTR_CAPTURED) === "hidden") continue;
          if (!isVisibleNode(n)) continue;
          const t = (n.textContent || "").replace(/\s+/g, " ").trim();
          if (t.length > 2 || !looksLikeIcon(t)) continue;
          const r = n.getBoundingClientRect();
          if (r.width < 6 || r.height < 6) continue;
          const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
          const sc = Math.min(r.width, r.height) * 2 - d * 0.6;
          if (sc > bestTxtScore) { bestTxtScore = sc; txt = t; }
        }
        if (!txt) {
          const own = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          if (own.length <= 2 && looksLikeIcon(own)) txt = own;
        }
        if (!txt) {
          for (const n of all) {
            if (!n.shadowRoot) continue;
            const t = (n.shadowRoot.textContent || "").replace(/\s+/g, " ").trim();
            if (t.length <= 2 && looksLikeIcon(t)) { txt = t; break; }
          }
        }
        if (txt) return esc(txt.slice(0, 2));

        // 真的什么都没有：用球自己的底色画个小块，视觉上跟那颗球一致
        let color = "";
        let grad = "";
        try {
          const cs = getComputedStyle(el);
          color = cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "";
          grad = cs.backgroundImage && cs.backgroundImage.indexOf("gradient") >= 0 ? cs.backgroundImage : "";
        } catch (_) {}
        if (grad) return '<i style="background-image:' + esc(grad) + '"></i>';
        if (color) return '<i style="background-color:' + esc(color) + '"></i>';
        return "•";
      } catch (_) {
        return "•";
      }
    }

    /* 球被藏起来时量不到尺寸：克隆一份到屏幕外（保持原尺寸）再取图标 */
    function probeIcon(el) {
      let clone = null;
      try {
        const rect = el.getBoundingClientRect();
        clone = el.cloneNode(true);
        clone.removeAttribute(ATTR_CAPTURED);
        clone.style.position = "fixed";
        clone.style.left = "-9999px";
        clone.style.top = "0px";
        clone.style.opacity = "0";
        clone.style.zIndex = "-1";
        clone.style.pointerEvents = "none";
        if (!clone.style.width && rect.width > 0) clone.style.width = rect.width + "px";
        if (!clone.style.height && rect.height > 0) clone.style.height = rect.height + "px";
        document.body.appendChild(clone);
        return iconOf(clone);
      } catch (_) {
        return "";
      } finally {
        if (clone && clone.parentNode) clone.parentNode.removeChild(clone);
      }
    }

    function isArtIcon(html) {
      return /^<img |^<i style="background-image/.test(String(html || ""));
    }

    /* 轻量版：只读图片/背景图地址，用来跟随封面变化（球被藏着也读得到） */
    function liveArtSrc(el) {
      try {
        for (const im of el.querySelectorAll("img")) {
          const src = im.currentSrc || im.getAttribute("src") || "";
          if (src && src.length > 8) return src;
        }
        for (const n of el.querySelectorAll("div,span,i")) {
          let bg = "";
          try { bg = getComputedStyle(n).backgroundImage || ""; } catch (_) {}
          const m = bg && bg !== "none" ? bg.match(/url\(["']?(.*?)["']?\)/) : null;
          if (m && m[1] && m[1].length > 8) return m[1];
        }
      } catch (_) {}
      return "";
    }

    function autoName(el, index) {
      for (const item of KNOWN_BALL_NAMES) {
        try { if (item.match(el)) return item.name; } catch (_) {}
      }
      const label = el.getAttribute("title") || el.getAttribute("aria-label") || el.getAttribute("data-label");
      if (label && label.trim()) return label.trim().slice(0, 14);
      const raw = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      // 角标数量（"12"、"99+"）不是名字
      const onlyNum = raw && !/[\p{L}\p{S}]/u.test(raw.replace(/\s+/g, ""));
      if (raw && raw.length <= 12 && !onlyNum) return raw;
      return "悬浮球 #" + (index || 1);
    }

    /* ---------------- 收纳 / 还原 ---------------- */
    function capture(el, key, entry, fallbackName) {
      const name = (entry && entry.name) || fallbackName || autoName(el, captured.size + 1);
      const prev = detected.get(key);
      const existing = captured.get(key);
      const prevIcon = (prev && prev.iconHTML) || (existing && existing.iconHTML) || "";
      const freshIcon = iconOf(el);
      const weakIcon = !prevIcon || prevIcon === "•" || prevIcon.length <= 6; // 之前只是文字/圆点兜底
      const iconHTML = weakIcon && freshIcon ? freshIcon : prevIcon || freshIcon;
      // 只有「图标本来就是图片/背景图」的球才跟随封面变化，避免小图标盖住主图标
      const nowArt = liveArtSrc(el);
      const artSrc = isArtIcon(iconHTML) ? nowArt : ((existing && existing.artSrc) || "");
      const artSig = (existing && existing.artSig) || nowArt;
      captured.set(key, { key, el, name, iconHTML, artSrc, artSig, entry, suppressUntil: 0 });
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

    /* ---------------- 删除已识别 ---------------- */
    function deleteItem(key) {
      adoptUntil = 0; // 用户开始手动管理了，就不再自动认领新球
      const item = captured.get(key);
      const d = detected.get(key);
      const el = (item && item.el) || (d && d.el) || null;
      // 只按有区分度的特征记型号，别用 tag 这种太泛的，免得把同类别的球全删了
      const rawSig = el ? signatureOf(el) : "";
      const sig = rawSig && rawSig.indexOf("tag:") !== 0 ? rawSig : "";

      if (el && el.isConnected) el.removeAttribute(ATTR_CAPTURED);
      captured.delete(key);
      detected.delete(key);

      const idx = store.findIndex((e) => e.key === key);
      if (idx >= 0) store.splice(idx, 1);

      if (!isIgnoredKey(key)) {
        ignored.push({ key, sig: sig || "" });
        saveIgnore();
      }
      saveStore();
      selected.delete(key);
      panelDirty = true;
      return true;
    }

    function deleteSelected() {
      const keys = Array.from(selected);
      if (!keys.length) {
        try { ctx.ui.toast("先点选要删掉的球"); } catch (_) {}
        return;
      }
      const n = keys.length;
      for (const key of keys) deleteItem(key);
      selected.clear();
      selectMode = false;
      panel.classList.remove("dk-selecting");
      panelDirty = true;
      renderPanel();
      try { ctx.ui.toast("已删除 " + n + " 个，以后不再识别"); } catch (_) {}
    }

    function unignoreAll() {
      const n = ignored.length;
      ignored = [];
      saveIgnore();
      // 恢复识别只是「重新能被发现」，不该顺手又抢回盒子里，所以关掉首启认领窗口
      adoptUntil = 0;
      panelDirty = true;
      scanBalls();
      showUncap = true;
      renderPanel();
      try { ctx.ui.toast("已恢复识别 " + n + " 个"); } catch (_) {}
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

    function restoreSelected() {
      const keys = Array.from(selected);
      if (!keys.length) {
        try { ctx.ui.toast("先点选要放回的球"); } catch (_) {}
        return;
      }
      for (const key of keys) restoreItem(key);
      selected.clear();
      selectMode = false;
      panel.classList.remove("dk-selecting");
      panelDirty = true;
      renderPanel();
    }

    function renameItem(key, newName) {      const name = String(newName || "").trim().slice(0, 20);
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
      if (isIgnoredKey(key)) return; // 删过的球，不再识别、也不再收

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
          (e) => e.enabled !== false && (e.key === base || e.key.indexOf(base + "~") === 0) && !captured.has(e.key) && !isIgnoredKey(e.key)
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

      // 封面会随歌换，每轮扫描顺手比一下地址，变了就换图标
      for (const it of captured.values()) {
        if (!it.el || !it.el.isConnected) continue;
        const art = liveArtSrc(it.el);
        if (!art || art === it.artSig) continue;
        it.artSig = art;
        if (it.artSrc || isArtIcon(it.iconHTML)) {
          // 本来就是封面图标：换地址就行
          it.artSrc = art;
          it.iconHTML = '<img src="' + esc(art) + '" alt="">';
          panelDirty = true;
          continue;
        }
        // 原来抓到的是装饰/进度环之类，量一次，真是封面就换过来
        const html = probeIcon(it.el);
        if (isArtIcon(html)) {
          it.artSrc = art;
          it.iconHTML = html;
          panelDirty = true;
        }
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

      const chk = h("div", "dk-chk", "✓");

      if (selectMode && selected.has(item.key)) card.classList.add("dk-sel");

      card.appendChild(chk);
      card.appendChild(ic);
      card.appendChild(nm);

      let sx = 0;
      let sy = 0;
      let pid = null;
      let isDrag = false;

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
        if (!isDrag && !selectMode) {
          // 双击时手指常带几像素晃动，阈值太小会被当成拖动，所以放宽到 16px
          if (Math.hypot(e.clientX - sx, e.clientY - sy) > 16) {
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

        if (selectMode) {
          if (selected.has(item.key)) selected.delete(item.key);
          else selected.add(item.key);
          renderPanel();
          return;
        }

        // 单击打开球；同一个球快速再来一下 = 双击，打开改名字菜单
        const now = Date.now();
        if (lastTapKey === item.key && now - lastTapAt < 400) {
          if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
          lastTapKey = "";
          lastTapAt = 0;
          openItemMenu(item);
          return;
        }
        lastTapKey = item.key;
        lastTapAt = now;
        if (tapTimer) clearTimeout(tapTimer);
        tapTimer = setTimeout(() => {
          tapTimer = null;
          fire();
        }, 300);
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
      const del = h("button", "dk-del", "删除");
      del.title = "删掉，以后不再识别这个球";
      del.onclick = (e) => {
        e.stopPropagation();
        deleteItem(d.key);
        renderPanel();
        try { ctx.ui.toast("已删除，以后不再识别"); } catch (_) {}
      };
      row.appendChild(ic);
      row.appendChild(nm);
      row.appendChild(del);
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
      if (showUncap && detected.size === 0 && ignored.length === 0) showUncap = false;
      const bodyScroll = panel.querySelector(".dk-body");
      const keepScroll = bodyScroll ? bodyScroll.scrollTop : 0;

      panel.innerHTML = "";
      const sheet = h("div", "dk-sheet");

      const head = h("div", "dk-head");
      const title = h("div", "dk-title");
      title.textContent = String(getSetting("dockTitle", "收纳盒"));
      const em = document.createElement("em");
      em.textContent = selectMode ? "· 已选 " + selected.size : "· " + captured.size;
      title.appendChild(em);

      head.appendChild(title);

      if (selectMode) {
        const cancelSel = h("button", "dk-icon-btn", "✕");
        cancelSel.title = "退出勾选";
        cancelSel.onclick = (e) => {
          e.stopPropagation();
          selectMode = false;
          selected.clear();
          panel.classList.remove("dk-selecting");
          renderPanel();
        };
        head.appendChild(cancelSel);
      } else {
        const uncapBtn = h("button", "dk-tbtn", detected.size > 0 ? "未收纳 " + detected.size : "已删 " + ignored.length);
        if (detected.size === 0 && ignored.length === 0) uncapBtn.style.display = "none";
        if (showUncap) uncapBtn.classList.add("on");
        uncapBtn.onclick = (e) => {
          e.stopPropagation();
          showUncap = !showUncap;
          renderPanel();
        };

        const restoreBtn = h("button", "dk-tbtn", "还原");
        if (captured.size === 0) restoreBtn.style.display = "none";
        restoreBtn.title = "勾选后还原放回页面，或删除不再识别";
        restoreBtn.onclick = (e) => {
          e.stopPropagation();
          selectMode = true;
          selected.clear();
          showUncap = false;
          panel.classList.add("dk-selecting");
          renderPanel();
        };

        const rescanBtn = h("button", "dk-icon-btn", "↻");
        rescanBtn.title = "重新扫描页面上的悬浮球";
        rescanBtn.onclick = (e) => {
          e.stopPropagation();
          scanBalls();
          renderPanel();
        };

        if (detected.size > 0 || ignored.length > 0) head.appendChild(uncapBtn);
        head.appendChild(restoreBtn);
        head.appendChild(rescanBtn);
      }      sheet.appendChild(head);

      if (selectMode) panel.classList.add("dk-selecting");
      else panel.classList.remove("dk-selecting");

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
        st.textContent = detected.size > 0 ? "未收纳 " + detected.size : "已删除的球";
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
          if (detected.size > 0) {
            const tip = h("div", "dk-empty");
            tip.innerHTML = "页面上的球都被收进来了";
            sec.appendChild(tip);
          }
        } else {
          for (const d of list) sec.appendChild(rowForDetected(d));
        }
        if (ignored.length > 0) {
          const ign = h("div", "dk-ign");
          const txt = document.createElement("span");
          txt.textContent = "已删除 " + ignored.length + " 个，不再识别";
          const back = h("button", "dk-mini", "恢复识别");
          back.onclick = (e) => {
            e.stopPropagation();
            unignoreAll();
          };
          ign.appendChild(txt);
          ign.appendChild(back);
          sec.appendChild(ign);
        }
        body.appendChild(sec);
      }

      if (selectMode) {
        const acts = h("div", "dk-acts");
        const rBtn = h("button", "dk-abtn", selected.size ? "还原 " + selected.size : "还原");
        rBtn.title = "把勾选的放回页面";
        const dBtn = h("button", "dk-abtn danger", selected.size ? "删除 " + selected.size : "删除");
        dBtn.title = "删掉勾选的，以后不再识别";
        if (!selected.size) {
          rBtn.style.opacity = "0.45";
          dBtn.style.opacity = "0.45";
        }
        rBtn.onclick = (e) => {
          e.stopPropagation();
          restoreSelected();
        };
        dBtn.onclick = (e) => {
          e.stopPropagation();
          deleteSelected();
        };
        acts.appendChild(rBtn);
        acts.appendChild(dBtn);
        body.appendChild(acts);
      }

      sheet.appendChild(body);

      const foot = h("div", "dk-foot");
      foot.textContent = selectMode
        ? "勾选后：还原 = 放回页面，删除 = 以后不再识别"
        : "点一下打开 · 双击改名 · 按住拖动排序";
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

      const delBtn = h("button", "dk-mbtn danger", "删除");
      delBtn.onclick = (e) => {
        e.stopPropagation();
        const key = item.key;
        closeMenu();
        deleteItem(key);
        renderPanel();
        try { ctx.ui.toast("已删除，以后不再识别"); } catch (_) {}
      };
      box.appendChild(delBtn);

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
        selectMode = false;
        selected.clear();
        panel.classList.remove("dk-selecting");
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
