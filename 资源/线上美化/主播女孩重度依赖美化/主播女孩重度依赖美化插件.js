/* v1.5 */

globalThis.__JINE_PLUGIN_VERSION = "1.5";

export default {
  manifest: {
    id: "jine-translation-avatar",
    name: "主播女孩重度依赖美化插件",
    author: "山羊",
    apiVersion: 1,
    version: "1.5",
    description: "译文让位 + 角色头像 + 输入栏像素占位符",
    permissions: ["ui", "storage"],
    settings: [
      { key: "enabled", label: "启用本插件", type: "boolean", default: true },
      { key: "transFit", label: "译文自适应让位", type: "boolean", default: true },
      { key: "autoAvatar", label: "自动抓取对方头像", type: "boolean", default: true },
    ],
  },

  setup(ctx) {
    const cleanups = [];
    const run = (fn) => {
      try {
        const c = fn(ctx);
        if (typeof c === "function") cleanups.push(c);
      } catch (e) {
        try { ctx.system.log("JINE 子模块异常", String(e)); } catch (_) {}
      }
    };
    run(setupTranslation);
    run(setupAvatar);
    run(setupPlaceholder);
    return () => { cleanups.forEach((c) => { try { c(); } catch (_) {} }); };
  },
};


function isOwnMutation(r) {
  const t = r.target && (r.target.nodeType === 1 ? r.target : r.target.parentElement);
  return !!(t && t.closest && t.closest(
    "[data-jine-h], [data-jine-scope], [data-jine-avatar], .chat-input-bar, .tb-root, .tb-panel"));
}
function keepExternal(recs) {
  return recs.some((r) => !isOwnMutation(r));
}
function readNum(el, key, dflt) {
  let v = NaN;
  try { v = parseFloat(getComputedStyle(el).getPropertyValue(key)); } catch (_) {}
  return isFinite(v) ? v : dflt;   // v1.2.0：允许负值，不再把 -155 丢回默认值
}
function sessionIdOf(w) {
  const m = String(w.className || "").match(/session-([\w-]+)/);
  return m ? m[1] : null;
}
function rooms() {
  const out = [], seen = new Set();
  document.querySelectorAll(".chat-room-wrapper").forEach((w) => {
    const layer = w.closest ? w.closest(".chat-room-layer") : null;
    if (layer && (layer.style.display === "none" || getComputedStyle(layer).display === "none")) return;
    const anchor = w.querySelector(".chat-scroll-anchored")
      || w.querySelector(".page-body.chat-room-main-pane");
    if (!anchor || seen.has(w)) return;
    let on = 0;
    try { on = Number(getComputedStyle(w).getPropertyValue("--翻译-启用").trim()); } catch (_) {}
    if (!(on > 0)) return;                 // 只接管贴了 JINE CSS 的会话
    seen.add(w); out.push([w, anchor]);
  });
  return out;
}
function hookOn(ctx, name, fn) {
  try { return ctx.hooks.on(name, fn); } catch (_) { return null; }
}

function setupTranslation(ctx) {
  const HVAR = "--trans-h";
  const HMARK = "data-jine-h";
  const SMARK = "data-jine-scope";
  let disposed = false, raf = 0, timer = 0, lastRun = 0, observer = null;
  const unsubs = [];

  const enabled = () => ctx.system.settings.get("enabled") !== false;
  const fitOn = () => ctx.system.settings.get("transFit") !== false;

  function clearTrans() {
    document.querySelectorAll("[" + HMARK + "]").forEach((el) => {
      el.style.removeProperty(HVAR);
      el.style.removeProperty("padding-bottom");
      el.style.removeProperty("margin-bottom");
      el.removeAttribute(HMARK);
      el.removeAttribute(SMARK);
    });
  }

  function measure(w, anchor) {
    const maxH = Math.max(readNum(w, "--翻译-最高", 2000), 2000);

    const shells = Array.prototype.slice.call(anchor.children)
      .filter((el) => el && el.nodeType === 1 && getComputedStyle(el).display !== "none");

    const perTarget = new Map();
    shells.forEach((shell) => {
      const trs = shell.querySelectorAll(
        ".chat-bubble-role-user .chat-bilingual-section-translation, " +
        ".chat-bubble-role-assistant .chat-bilingual-section-translation");
      trs.forEach((tr) => {
        if (tr.closest(".voice-msg-text-bubble")) return;
        const bub = tr.closest(".chat-bubble-role-user, .chat-bubble-role-assistant");
        if (!bub) return;
        let target = shell;
        const group = tr.closest(".chat-vc-group-border");
        if (group) {
          for (let i = 0; i < group.children.length; i++) {
            if (group.children[i].contains(tr)) { target = group.children[i]; break; }
          }
        }
        const r = tr.getBoundingClientRect(), bb = bub.getBoundingClientRect();
        if (!r.height && !r.width) return;
        let H = Math.ceil(r.bottom - bb.bottom);
        H = Math.max(0, Math.min(maxH, H));
        const prev = perTarget.get(target);
        if (prev === undefined || H > prev) perTarget.set(target, H);
      });
    });

    const plans = [];
    perTarget.forEach((H, target) => plans.push([target, H + "px"]));
    const planned = new Set(plans.map((p) => p[0]));

    document.querySelectorAll("[" + HMARK + "]").forEach((el) => {
      if (planned.has(el) || el.closest(".chat-room-wrapper") !== w) return;
      el.style.removeProperty(HVAR);
      el.style.removeProperty("padding-bottom");
      el.style.removeProperty("margin-bottom");
      el.removeAttribute(HMARK);
      el.removeAttribute(SMARK);
    });

    plans.forEach((pair) => {
      const shell = pair[0], val = pair[1];
      if (!shell.hasAttribute(SMARK)) shell.setAttribute(SMARK, "");
      shell.style.removeProperty("padding-bottom");
      shell.style.removeProperty("margin-bottom");
      const cur = shell.style.getPropertyValue(HVAR);
      const valN = parseFloat(val);
      if (cur === val) return;
      const curN = parseFloat(cur);
      if (isFinite(curN) && Math.abs(curN - valN) < 1) return;
      shell.style.setProperty(HVAR, val);   // 只写变量，尺寸交给 CSS
      if (shell.getAttribute(HMARK) !== val) shell.setAttribute(HMARK, val);
    });
  }

  function scan() {
    if (disposed) return;
    if (!enabled() || !fitOn()) { clearTrans(); return; }
    rooms().forEach((pair) => measure(pair[0], pair[1]));
  }

  function schedule() {
    if (disposed) return;
    const now = Date.now();
    const wait = Math.max(0, 64 - (now - lastRun));
    if (raf || timer) return;
    const fire = () => {
      raf = 0; lastRun = Date.now(); scan();
    };
    if (wait === 0) raf = requestAnimationFrame(fire);
    else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(fire); }, wait);
  }

  ["app.ready", "session.opened", "message.persisted", "message.updated", "plugins.changed"]
    .forEach((n) => { const u = hookOn(ctx, n, schedule); if (u) unsubs.push(u); });
  try { const u = ctx.system.settings.onChange(schedule); if (u) unsubs.push(u); } catch (_) {}

  try {
    observer = new MutationObserver((recs) => {
      if (!keepExternal(recs)) return;
      observer.takeRecords();
      schedule();
    });
    observer.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["style", "class"]
    });
  } catch (_) {}

  schedule();
  return () => {
    disposed = true;
    if (observer) observer.disconnect();
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    unsubs.forEach((u) => { try { if (typeof u === "function") u(); } catch (_) {} });
    clearTrans();
  };
}

function setupAvatar(ctx) {
  const AVAR = "--标题栏-头像图";
  const AMARK = "data-jine-avatar";
  let disposed = false, raf = 0, observer = null;
  const unsubs = [];

  const enabled = () => ctx.system.settings.get("enabled") !== false;
  const autoOn = () => ctx.system.settings.get("autoAvatar") !== false;

  function pickFromDom(w) {
    const imgs = w.querySelectorAll(
      '.chat-msg-wrapper[data-role="assistant"] .chat-msg-avatar img, ' +
      '.chat-msg-wrapper[data-role="assistant"] > .chat-msg-avatar img');
    for (let i = 0; i < imgs.length; i++) {
      const src = String(imgs[i].currentSrc || imgs[i].src || "").trim();
      if (src && src.indexOf("data:image/svg") !== 0) return src;
    }
    return "";
  }

  async function pickFromData(ctx, w) {
    try {
      const sid = sessionIdOf(w);
      if (!sid) return "";
      const s = ctx.data.sessions.get(sid);
      const cid = s && (s.contactId || s.characterId || s.charId);
      if (!cid) return "";
      const c = ctx.data.characters.get(cid);
      const a = c && (c.avatar || c.avatarUrl || c.avatarImage);
      return typeof a === "string" ? a.trim() : "";
    } catch (_) { return ""; }
  }

  function apply(w, src) {
    if (!src) return;
    const css = "url(" + JSON.stringify(src) + ")";
    if (w.style.getPropertyValue(AVAR) === css) return;
    w.style.setProperty(AVAR, css);
    if (!w.hasAttribute(AMARK)) w.setAttribute(AMARK, "");
  }

  function sync() {
    if (disposed) return;
    if (!enabled() || !autoOn()) {
      document.querySelectorAll("[" + AMARK + "]").forEach((w) => {
        w.style.removeProperty(AVAR); w.removeAttribute(AMARK);
      });
      return;
    }
    rooms().forEach((pair) => {
      const w = pair[0];
      let src = pickFromDom(w);
      if (!src) {
        pickFromData(ctx, w).then((s) => { if (!disposed && s) apply(w, s); });
        return;
      }
      apply(w, src);
    });
  }

  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; sync(); });
  }

  ["app.ready", "session.opened", "message.persisted", "message.updated", "plugins.changed"]
    .forEach((n) => { const u = hookOn(ctx, n, schedule); if (u) unsubs.push(u); });
  try { const u = ctx.system.settings.onChange(schedule); if (u) unsubs.push(u); } catch (_) {}

  try {
    observer = new MutationObserver((recs) => {
      if (!keepExternal(recs)) return;
      observer.takeRecords();
      schedule();
    });
    observer.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["src", "class", "style"]
    });
  } catch (_) {}

  schedule();
  return () => {
    disposed = true;
    if (observer) observer.disconnect();
    if (raf) cancelAnimationFrame(raf);
    unsubs.forEach((u) => { try { if (typeof u === "function") u(); } catch (_) {} });
    document.querySelectorAll("[" + AMARK + "]").forEach((w) => {
      w.style.removeProperty(AVAR); w.removeAttribute(AMARK);
    });
  };
}

function setupPlaceholder() {
  const tick = () => {
    document.querySelectorAll(".chat-input-textarea").forEach((ta) => {
      if (!ta.getAttribute("placeholder")) {
        try { ta.setAttribute("placeholder", " "); } catch (_) {}
      }
    });
  };
  tick();
  const id = setInterval(tick, 600);
  return () => clearInterval(id);
}
