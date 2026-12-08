const KEY = "float-plugin-web-fullscreen-disabled-v1";
const ROW = "data-float-web-fullscreen";
const MENU = ".appearance-main-menu";

export default {
  manifest: {
    id: "float-web-fullscreen-switch", name: "外观 · 网页全屏开关",
    apiVersion: 1, version: "1.0.0", permissions: ["ui"],
    description: "仅开关 Float 网页自身请求的全屏，不更改桌面安装的启动模式。",
  },
  setup(ctx) {
    const root = document.documentElement;
    const nativeRequest = root.requestFullscreen;
    if (typeof nativeRequest !== "function") {
      ctx.ui.toast("这个浏览器不支持网页全屏，开关未启用。");
      return;
    }
    const original = Object.getOwnPropertyDescriptor(root, "requestFullscreen");
    let blocked = false;
    try { blocked = localStorage.getItem(KEY) === "1"; } catch {}
    let frame = null, stopped = false, row = null, control = null, stopExitPending = false;
    const display = window.matchMedia("(display-mode: fullscreen)");
    const status = () => document.fullscreenElement === root
      ? "当前：网页全屏。"
      : display.matches ? "当前：桌面图标启动的全屏，不受此开关控制。" : "当前：未进入网页全屏。";
    const refresh = () => {
      if (!row) return;
      control.checked = !blocked;
      row.querySelector("small").textContent = status();
    };
    // Limit the interception to this document's root. Leave other elements and other apps alone.
    function requestFullscreen(...args) {
      if (this === root && blocked) return Promise.resolve();
      return Reflect.apply(nativeRequest, this, args);
    }
    try {
      Object.defineProperty(root, "requestFullscreen", { configurable: true, writable: true, value: requestFullscreen });
    } catch {
      ctx.ui.toast("当前页面无法挂载网页全屏开关。");
      return;
    }
    function exitPageFullscreen() {
      if (stopExitPending || document.fullscreenElement !== root) return;
      stopExitPending = true;
      Promise.resolve().then(() => {
        if (!stopped && blocked && document.fullscreenElement === root) {
          if (typeof document.exitFullscreen !== "function") throw Error("无法退出网页全屏");
          return document.exitFullscreen();
        }
      }).catch(() => {
        if (!stopped) ctx.ui.toast("已停止自动进入网页全屏，但本次需要用浏览器手势退出。");
      }).finally(() => { stopExitPending = false; if (!stopped) refresh(); });
    }
    const onFullscreen = () => { if (blocked) exitPageFullscreen(); refresh(); };
    function sync() {
      frame = null;
      if (stopped) return;
      const menu = document.querySelector(MENU);
      const title = menu && [...menu.querySelectorAll(".appearance-menu-section-title")]
        .find(node => node.textContent.trim() === "System Settings");
      const group = title?.nextElementSibling?.matches(".menu-group") ? title.nextElementSibling : null;
      const target = group || menu;
      if (row?.parentElement === target) return;
      row?.remove(); row = null; control = null;
      if (!target) return;
      row = document.createElement("label");
      row.setAttribute(ROW, "");
      row.className = "menu-item";
      row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;";
      const copy = document.createElement("span");
      copy.style.cssText = "display:grid;gap:4px;text-align:left;flex:1;min-width:0;";
      const name = document.createElement("span");
      name.className = "menu-label appearance-menu-item-label";
      name.textContent = "网页全屏";
      const note = document.createElement("small");
      note.style.cssText = "font-size:11px;line-height:1.4;opacity:.74;";
      copy.append(name, note);
      control = document.createElement("input");
      control.type = "checkbox";
      control.setAttribute("role", "switch");
      control.setAttribute("aria-label", "网页全屏");
      control.style.cssText = "width:20px;height:20px;flex:none;accent-color:var(--c-success,#3c9a74);";
      row.addEventListener("click", event => event.stopPropagation());
      control.addEventListener("change", () => {
        const next = !control.checked;
        try { localStorage.setItem(KEY, next ? "1" : "0"); }
        catch { refresh(); ctx.ui.toast("浏览器没有保存这个设置，开关未更改。"); return; }
        blocked = next;
        if (blocked) exitPageFullscreen();
        refresh();
      });
      row.append(copy, control);
      target.append(row);
      refresh();
    }
    const observer = new MutationObserver(() => {
      if (frame === null && !stopped) frame = requestAnimationFrame(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("fullscreenchange", onFullscreen);
    display.addEventListener?.("change", refresh);
    sync();
    return () => {
      stopped = true;
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      document.removeEventListener("fullscreenchange", onFullscreen);
      display.removeEventListener?.("change", refresh);
      row?.remove();
      if (Object.getOwnPropertyDescriptor(root, "requestFullscreen")?.value === requestFullscreen) {
        if (original) Object.defineProperty(root, "requestFullscreen", original);
        else delete root.requestFullscreen;
      }
    };
  },
};
