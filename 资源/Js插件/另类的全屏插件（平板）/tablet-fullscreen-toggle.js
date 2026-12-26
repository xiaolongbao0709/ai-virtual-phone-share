// 平板全屏 · 悬浮球切换（apiVersion 1 聊天插件）
// 适配 AI Virtual Phone：全屏无手机壳 + 可拖拽悬浮球一键切换有壳/无壳

export default {
  manifest: {
    id: "tablet-fullscreen-toggle",
    name: "平板全屏 · 悬浮球切壳",
    apiVersion: 1,
    version: "1.1.0",
    author: "WorkBuddy",
    description: "平板铺满全屏、去掉手机外壳，悬浮球切换有壳/无壳，长按或双击悬浮球可用滑块实时调节图标大小",
    permissions: [],
    settings: [
      { key: "defaultFrameless", label: "默认无壳全屏", type: "boolean", default: true },
      { key: "showBall", label: "显示悬浮球", type: "boolean", default: true },
      { key: "hideStatusBar", label: "全屏时隐藏虚拟状态栏（含灵动岛）", type: "boolean", default: false },
      { key: "iconScale", label: "桌面图标大小倍数（0.7~1.6，也可长按悬浮球滑块调节）", type: "number", default: 1 },
      { key: "ballOpacity", label: "悬浮球不透明度（0.2~1）", type: "number", default: 0.85 },
      { key: "tryNativeFullscreen", label: "切换时尝试浏览器原生全屏（安卓有效）", type: "boolean", default: false },
    ],
  },

  setup(ctx) {
    const root = document.documentElement;
    const ATTR = "data-tablet-fullscreen";
    const STATUS_ATTR = "data-avp-hide-status";
    const MODE_KEY = "shellMode";
    const POS_KEY = "ballPos";

    const setting = (key, fallback) => {
      const v = ctx.system.settings.get(key);
      return v === undefined || v === null ? fallback : v;
    };
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
    const numSetting = (key, min, max, fallback) => {
      const n = Number(setting(key, fallback));
      return Number.isFinite(n) ? clamp(n, min, max) : fallback;
    };
    const safeStorageGet = (key) => {
      try { return ctx.system.storage.get(key); } catch { return null; }
    };
    const safeStorageSet = (key, value) => {
      try { ctx.system.storage.set(key, value); } catch { /* 存储不可用时静默 */ }
    };

    // ── 全屏无壳样式：只在 html 带标记时生效，移除标记即完整恢复宿主原貌 ──
    ctx.ui.injectCSS(`
/* 全屏容器：吃掉 .app-root 宽度限制与四周留白 */
html[${ATTR}="1"],
html[${ATTR}="1"] body {
  width: 100% !important;
  height: 100% !important;
  min-height: 100% !important;
  overflow: hidden !important;
}
html[${ATTR}="1"] .app-root {
  width: 100vw !important;
  max-width: none !important;
  height: 100vh !important;
  height: 100dvh !important;
  min-height: 100vh !important;
  min-height: 100dvh !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: var(--c-page-body-bg, var(--c-input, transparent)) !important;
}

/* 外壳铺满并抹掉金属中框、黑边、侧键与圆角 */
html[${ATTR}="1"] .phone-shell-wrap {
  --phone-screen-width: 100vw;
  --phone-screen-height: 100vh;
  --phone-screen-height: 100dvh;
  --phone-screen-radius: 0px;
  --phone-frame-radius: 0px;
  --phone-case-radius: 0px;
  --phone-frame-size: 0px;
  --phone-case-padding: 0px;
  --phone-case-border-size: 0px;
  width: 100vw !important;
  height: 100vh !important;
  height: 100dvh !important;
  margin: 0 !important;
  padding: 0 !important;
  gap: 0 !important;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}
html[${ATTR}="1"] .phone-case,
html[${ATTR}="1"] .phone-frame {
  width: 100% !important;
  height: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
html[${ATTR}="1"] .phone-case::before,
html[${ATTR}="1"] .phone-case::after,
html[${ATTR}="1"] .phone-frame::before,
html[${ATTR}="1"] .phone-frame::after {
  display: none !important;
}
html[${ATTR}="1"] .phone-shell {
  width: 100vw !important;
  height: 100vh !important;
  height: 100dvh !important;
  border-radius: 0 !important;
}

/* 桌面图标与 dock 按平板尺寸自适应放大，仍保持 4 列 × 6 行网格，拖拽坐标不受影响 */
html[${ATTR}="1"] .icon-grid,
html[${ATTR}="1"] .dock {
  --slot-size: clamp(56px, calc(min(calc((100vw - 180px) / 4), calc((100dvh - 300px) / 6)) * var(--avp-icon-scale, 1)), 150px);
  --slot-gap-x: clamp(20px, calc((100vw - 180px) / 18), 72px);
  --slot-icon-width: calc(var(--slot-size) * 0.9);
  --slot-icon-height: calc(var(--slot-size) * 0.9);
}
html[${ATTR}="1"] .icon-grid .icon-glyph-box,
html[${ATTR}="1"] .dock .dock-glyph-box {
  width: calc(var(--slot-size) * 0.84);
  height: calc(var(--slot-size) * 0.84);
  border-radius: calc(var(--slot-size) * 0.24);
}
html[${ATTR}="1"] .icon-grid .icon-glyph,
html[${ATTR}="1"] .dock .icon-glyph {
  width: calc(var(--slot-size) * 0.42);
  height: calc(var(--slot-size) * 0.42);
}
html[${ATTR}="1"] .icon-item { min-height: calc(var(--slot-size) + 18px); }
html[${ATTR}="1"] .dock { min-height: calc(var(--slot-size) + 30px); }
html[${ATTR}="1"] .dock .dock-item { min-height: calc(var(--slot-size) + 14px); }
html[${ATTR}="1"] .icon-label { font-size: calc(10px * var(--avp-icon-scale, 1)); }

/* 可选：隐藏虚拟状态栏时同步收紧顶部占位，避免页面头部留白 */
html[${ATTR}="1"][${STATUS_ATTR}="1"] .phone-status-bar { display: none !important; }
html[${ATTR}="1"][${STATUS_ATTR}="1"] {
  --safe-area-top: 12px;
  --phone-titlebar-safe-top: 12px;
  --page-header-safe-top: 12px;
  --home-grid-top-offset: 16px;
}
`);

    // ── 初始模式：优先用户手动切换记录，否则取默认设置 ──
    const savedMode = safeStorageGet(MODE_KEY);
    let manualMode = savedMode === "frameless" || savedMode === "case";
    let frameless = manualMode
      ? savedMode === "frameless"
      : setting("defaultFrameless", true) !== false;
    let nativeFullscreenRequested = false;

    const requestNativeFullscreen = () => {
      if (setting("tryNativeFullscreen", false) !== true || !root.requestFullscreen) return;
      const req = root.requestFullscreen();
      if (req && typeof req.catch === "function") {
        nativeFullscreenRequested = true;
        req.catch(() => { nativeFullscreenRequested = false; });
      }
    };

    // 同步宿主预留的 data-hide-case 属性（双保险，React 重渲染后也能补回）
    const syncCaseAttr = (on) => {
      const wraps = document.querySelectorAll(".phone-shell-wrap");
      for (const el of wraps) {
        if (on) el.setAttribute("data-hide-case", "1");
        else el.removeAttribute("data-hide-case");
      }
    };

    // ── 悬浮球 ──
    const ICON_CASE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 5h4"/></svg>';
    const ICON_FULL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';

    const ball = document.createElement("button");
    ball.type = "button";
    ball.setAttribute("aria-label", "切换手机壳 / 平板全屏");
    Object.assign(ball.style, {
      position: "fixed",
      zIndex: "2147482500",
      width: "48px",
      height: "48px",
      borderRadius: "50%",
      border: "1px solid rgba(255,255,255,.45)",
      background: "rgba(22,26,38,.72)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      color: "#fff",
      display: "grid",
      placeItems: "center",
      padding: "0",
      cursor: "grab",
      touchAction: "none",
      boxShadow: "0 6px 22px rgba(0,0,0,.3)",
      userSelect: "none",
      WebkitUserSelect: "none",
      WebkitTapHighlightColor: "transparent",
      transition: "opacity .18s ease, transform .18s ease",
    });
    document.body.appendChild(ball);

    const clampPos = (p) => ({
      x: clamp(Number(p?.x) || 0, 6, Math.max(6, window.innerWidth - 54)),
      y: clamp(Number(p?.y) || 0, 6, Math.max(6, window.innerHeight - 54)),
    });
    let pos = clampPos(safeStorageGet(POS_KEY) || { x: window.innerWidth - 72, y: window.innerHeight - 150 });
    const placeBall = () => {
      ball.style.left = `${Math.round(pos.x)}px`;
      ball.style.top = `${Math.round(pos.y)}px`;
    };
    placeBall();

    const updateBall = () => {
      ball.style.display = setting("showBall", true) === false ? "none" : "grid";
      ball.style.opacity = String(numSetting("ballOpacity", 0.2, 1, 0.85));
      ball.innerHTML = frameless ? ICON_CASE : ICON_FULL;
      ball.title = frameless ? "当前：无壳全屏 · 点击恢复手机壳（可拖动）" : "当前：有手机壳 · 点击切换无壳全屏（可拖动）";
      ball.setAttribute("aria-label", ball.title);
    };

    const apply = () => {
      if (frameless) {
        root.setAttribute(ATTR, "1");
        if (setting("hideStatusBar", false) === true) root.setAttribute(STATUS_ATTR, "1");
        else root.removeAttribute(STATUS_ATTR);
        root.style.setProperty("--avp-icon-scale", String(numSetting("iconScale", 0.7, 1.6, 1)));
        syncCaseAttr(true);
      } else {
        root.removeAttribute(ATTR);
        root.removeAttribute(STATUS_ATTR);
        root.style.removeProperty("--avp-icon-scale");
        syncCaseAttr(false);
        if (nativeFullscreenRequested && document.fullscreenElement) {
          const exit = document.exitFullscreen?.();
          if (exit && typeof exit.catch === "function") exit.catch(() => {});
          nativeFullscreenRequested = false;
        }
      }
      updateBall();
    };

    const toggle = () => {
      frameless = !frameless;
      manualMode = true;
      safeStorageSet(MODE_KEY, frameless ? "frameless" : "case");
      apply();
      if (frameless) requestNativeFullscreen();
      ctx.ui.toast(frameless ? "已切换：无壳全屏" : "已切换：有手机壳");
    };

    // ── 图标大小调节面板（长按或双击悬浮球打开，滑块实时生效） ──
    let activeModalEl = null;
    const setIconScale = (v) => {
      const n = clamp(Math.round(Number(v) * 100) / 100, 0.7, 1.6);
      if (!Number.isFinite(n)) return;
      ctx.system.settings.set("iconScale", n);
      if (frameless) root.style.setProperty("--avp-icon-scale", String(n));
    };
    const setBallOpacity = (v) => {
      const n = clamp(Number(v), 0.2, 1);
      if (!Number.isFinite(n)) return;
      ctx.system.settings.set("ballOpacity", n);
      ball.style.opacity = String(n);
    };

    const openPanel = () => {
      if (activeModalEl && activeModalEl.isConnected) return;
      ctx.ui.openModal((el, { close }) => {
        activeModalEl = el;
        const btn = "border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#f4f5f8;border-radius:10px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;";
        const chip = `${btn}flex:1;padding:7px 6px;font-size:12px;`;
        el.style.cssText = "width:min(420px,92vw);max-height:86vh;overflow:auto;padding:20px 22px;border-radius:20px;background:rgba(24,28,40,.96);color:#f4f5f8;font:14px/1.5 var(--app-font-family,system-ui,sans-serif);box-shadow:0 18px 60px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.12);";
        el.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px">
            <strong style="font-size:16px">平板全屏设置</strong>
            <button type="button" data-act="close" style="${btn}border-radius:999px;padding:5px 14px">完成</button>
          </div>
          <div style="margin-bottom:18px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
              <span style="font-weight:600">桌面图标大小</span>
              <span data-val="iconScale" style="font-size:12px;opacity:.75"></span>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <button type="button" data-act="minus" style="${btn}width:36px;padding:6px 0;font-size:17px">−</button>
              <input data-key="iconScale" type="range" min="0.7" max="1.6" step="0.05" style="flex:1;accent-color:#6c9bff;height:28px;cursor:pointer" />
              <button type="button" data-act="plus" style="${btn}width:36px;padding:6px 0;font-size:17px">＋</button>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button type="button" data-act="preset" data-v="0.85" style="${chip}">偏小</button>
              <button type="button" data-act="preset" data-v="1" style="${chip}">标准</button>
              <button type="button" data-act="preset" data-v="1.25" style="${chip}">偏大</button>
              <button type="button" data-act="preset" data-v="1.5" style="${chip}">特大</button>
            </div>
          </div>
          <div style="margin-bottom:18px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
              <span style="font-weight:600">悬浮球不透明度</span>
              <span data-val="ballOpacity" style="font-size:12px;opacity:.75"></span>
            </div>
            <input data-key="ballOpacity" type="range" min="0.2" max="1" step="0.05" style="width:100%;accent-color:#6c9bff;height:28px;cursor:pointer" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" data-act="shell" style="${btn}flex:1">${frameless ? "恢复手机壳" : "切到无壳全屏"}</button>
            <button type="button" data-act="status" style="${btn}flex:1">${setting("hideStatusBar", false) === true ? "显示状态栏" : "隐藏状态栏"}</button>
          </div>
          <div style="margin-top:14px;font-size:12px;opacity:.55">关闭浮层即可查看效果；长按或双击悬浮球随时回来调整</div>
        `;

        const refresh = () => {
          const icon = numSetting("iconScale", 0.7, 1.6, 1);
          const opacity = numSetting("ballOpacity", 0.2, 1, 0.85);
          const valIcon = el.querySelector('[data-val="iconScale"]');
          const valOpacity = el.querySelector('[data-val="ballOpacity"]');
          const rangeIcon = el.querySelector('[data-key="iconScale"]');
          const rangeOpacity = el.querySelector('[data-key="ballOpacity"]');
          if (valIcon) valIcon.textContent = `${icon.toFixed(2)}× · ${icon < 0.9 ? "偏小" : icon < 1.1 ? "标准" : icon < 1.35 ? "偏大" : "特大"}`;
          if (valOpacity) valOpacity.textContent = `${Math.round(opacity * 100)}%`;
          if (rangeIcon) rangeIcon.value = String(icon);
          if (rangeOpacity) rangeOpacity.value = String(opacity);
          const statusBtn = el.querySelector('[data-act="status"]');
          if (statusBtn) statusBtn.textContent = setting("hideStatusBar", false) === true ? "显示状态栏" : "隐藏状态栏";
          const shellBtn = el.querySelector('[data-act="shell"]');
          if (shellBtn) shellBtn.textContent = frameless ? "恢复手机壳" : "切到无壳全屏";
        };

        const onInput = (e) => {
          const key = e.target?.dataset?.key;
          if (key === "iconScale") setIconScale(e.target.value);
          else if (key === "ballOpacity") setBallOpacity(e.target.value);
          else return;
          refresh();
        };
        const onClickPanel = (e) => {
          const target = e.target?.closest?.("button[data-act]");
          if (!target) return;
          const act = target.dataset.act;
          if (act === "close") {
            close();
            return;
          }
          if (act === "minus" || act === "plus") {
            setIconScale(numSetting("iconScale", 0.7, 1.6, 1) + (act === "plus" ? 0.05 : -0.05));
          } else if (act === "preset") {
            setIconScale(Number(target.dataset.v));
          } else if (act === "status") {
            ctx.system.settings.set("hideStatusBar", setting("hideStatusBar", false) !== true);
          } else if (act === "shell") {
            toggle();
          }
          refresh();
        };
        el.addEventListener("input", onInput);
        el.addEventListener("click", onClickPanel);
        refresh();
      });
    };

    let drag = null;
    let longPressTimer = 0;
    let tapTimer = 0;
    let lastTap = 0;
    let suppressTap = false;
    const clearLongPress = () => {
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = 0; }
    };
    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.stopPropagation();
      clearLongPress();
      suppressTap = false;
      try { ball.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      const ptrId = e.pointerId;
      drag = { id: ptrId, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
      ball.style.cursor = "grabbing";
      longPressTimer = setTimeout(() => {
        longPressTimer = 0;
        if (drag && drag.id === ptrId && !drag.moved) {
          suppressTap = true;
          drag = null;
          ball.style.cursor = "grab";
          openPanel();
        }
      }, 550);
    };
    const onPointerMove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.stopPropagation();
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) > 6) {
        drag.moved = true;
        clearLongPress();
      }
      if (!drag.moved) return;
      pos = clampPos({ x: drag.ox + dx, y: drag.oy + dy });
      placeBall();
    };
    const onPointerUp = (e) => {
      clearLongPress();
      if (!drag || e.pointerId !== drag.id) return;
      e.stopPropagation();
      const moved = drag.moved;
      drag = null;
      ball.style.cursor = "grab";
      if (moved) {
        pos.x = pos.x < window.innerWidth / 2 ? 10 : window.innerWidth - 58;
        pos = clampPos(pos);
        placeBall();
        safeStorageSet(POS_KEY, pos);
      } else if (!suppressTap) {
        const now = Date.now();
        if (now - lastTap < 280) {
          clearTimeout(tapTimer);
          tapTimer = 0;
          lastTap = 0;
          openPanel();
        } else {
          lastTap = now;
          tapTimer = setTimeout(() => { tapTimer = 0; lastTap = 0; toggle(); }, 300);
        }
      }
      suppressTap = false;
    };
    const onPointerCancel = () => {
      clearLongPress();
      drag = null;
      suppressTap = false;
      ball.style.cursor = "grab";
    };
    const onClick = (e) => e.stopPropagation();
    const onResize = () => {
      pos = clampPos(pos);
      placeBall();
      apply();
    };

    ball.addEventListener("pointerdown", onPointerDown);
    ball.addEventListener("pointermove", onPointerMove);
    ball.addEventListener("pointerup", onPointerUp);
    ball.addEventListener("pointercancel", onPointerCancel);
    ball.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);

    ctx.system.settings.onChange((next) => {
      if (!manualMode && next && "defaultFrameless" in next) {
        frameless = next.defaultFrameless !== false;
      }
      apply();
    });

    // 页面结构刷新后补挂 data-hide-case；CSS 开关挂在 html 上，不依赖 DOM 稳定性
    const syncOnEvent = () => syncCaseAttr(frameless);
    ctx.hooks.on("app.ready", syncOnEvent);
    ctx.hooks.on("session.opened", syncOnEvent);
    ctx.hooks.on("plugins.changed", syncOnEvent);
    ctx.system.timers.setInterval(syncOnEvent, 1500);

    apply();

    // 禁用/卸载时恢复宿主原貌（CSS、计时器与事件监听由宿主自动撤销）
    return () => {
      clearTimeout(tapTimer);
      clearLongPress();
      ball.removeEventListener("pointerdown", onPointerDown);
      ball.removeEventListener("pointermove", onPointerMove);
      ball.removeEventListener("pointerup", onPointerUp);
      ball.removeEventListener("pointercancel", onPointerCancel);
      ball.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      ball.remove();
      root.removeAttribute(ATTR);
      root.removeAttribute(STATUS_ATTR);
      root.style.removeProperty("--avp-icon-scale");
      syncCaseAttr(false);
      if (nativeFullscreenRequested && document.fullscreenElement) {
        document.exitFullscreen?.().catch?.(() => {});
      }
    };
  },
};
