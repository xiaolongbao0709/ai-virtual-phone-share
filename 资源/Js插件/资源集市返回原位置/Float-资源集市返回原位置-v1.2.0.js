const ROOT = ".rh-root";
const BODY = ".rh-body";
const ENTRY = ".rh-entry:not(.rh-entry-pending)";

function contextKey(root) {
  return JSON.stringify([
    root.querySelector(".rh-address")?.textContent.trim() ?? "",
    root.querySelector(".rh-tab[data-active]")?.textContent.trim() ?? "",
    root.querySelector(".rh-search-input")?.value ?? "",
    root.querySelector(".rh-statusbar > span:last-child")?.textContent.trim() ?? "",
  ]);
}

function rowKey(row) {
  const title = row.querySelector(".rh-entry-title");
  return JSON.stringify([
    title?.textContent.trim() ?? "",
    [...(title?.querySelectorAll("img") ?? [])].map(img => img.getAttribute("alt") || img.getAttribute("src") || ""),
    row.querySelector("img.rh-entry-thumb")?.getAttribute("src") ?? "",
  ]);
}

export default {
  manifest: {
    id: "float-resource-hub-return-position",
    name: "资源集市 · 返回原位置",
    version: "1.2.0",
    apiVersion: 1,
    permissions: ["ui"],
    description: "从资源详情返回时恢复列表阅读位置，并在工具栏提供回顶按钮。",
  },
  setup() {
    let pending = null;
    let frame = null;
    let active = true;

    const toolbars = new Map();

    function clearToolbar(root) {
      const state = toolbars.get(root);
      if (!state) return;
      const { back, node, original, arrow, addedLabel, up } = state;
      up.remove();
      if (node.parentNode === back && node.data === arrow) node.data = original;
      if (addedLabel && back.getAttribute("aria-label") === "返回") back.removeAttribute("aria-label");
      toolbars.delete(root);
    }

    function syncToolbars() {
      for (const root of toolbars.keys()) if (!root.isConnected) clearToolbar(root);
      for (const root of document.querySelectorAll(ROOT)) {
        const toolbar = root.querySelector(".rh-toolbar");
        const back = toolbar?.querySelector("button.rh-btn");
        const state = toolbars.get(root);
        if (state && state.back === back && state.node.parentNode === back && state.up.parentElement === toolbar) continue;
        if (state) clearToolbar(root);
        if (!back || !root.querySelector(BODY)) continue;
        const node = [...back.childNodes].find(node => node.nodeType === 3 && /^\s*(←|‹|❮|〈)\s*返回\s*$/.test(node.data));
        if (!node) continue;
        const original = node.data;
        const arrow = original.trim()[0];
        const addedLabel = !back.hasAttribute("aria-label");
        const up = document.createElement("button");
        up.type = "button";
        up.className = "rh-btn float-market-return-top";
        up.style.flexShrink = "0";
        up.textContent = "↑";
        up.title = "回到顶部";
        up.setAttribute("aria-label", "回到顶部");
        up.onclick = () => {
          const body = root.querySelector(BODY);
          if (body) body.scrollTop = 0;
        };
        toolbars.set(root, { back, node, original, arrow, addedLabel, up });
        node.data = arrow;
        if (addedLabel) back.setAttribute("aria-label", "返回");
        back.after(up);
      }
    }

    function schedule() {
      if (active && pending && frame === null) frame = requestAnimationFrame(restore);
    }

    function restore() {
      frame = null;
      const record = pending;
      if (!active || !record) return;
      if (!record.root.isConnected) { pending = null; return; }
      const body = record.root.querySelector(BODY);
      if (!body) return;
      if (body.classList.contains("rh-body-detail")) {
        record.sawDetail = true;
        return;
      }
      if (!record.sawDetail) return;
      if (contextKey(record.root) !== record.context) { pending = null; return; }

      const rows = [...body.querySelectorAll(ENTRY)];
      if (!rows.length && body.querySelector(".rh-center-hint")?.textContent.includes("正在读取")) return;
      pending = null;
      if (!rows.length) return;
      const matches = rows.filter(row => rowKey(row) === record.key);
      const row = matches.length === 1 ? matches[0] : matches[record.ordinal];
      let target = record.scroll;
      if (row) target = body.scrollTop + row.getBoundingClientRect().top
        - body.getBoundingClientRect().top - record.offset;
      target = Math.max(0, Math.min(target, body.scrollHeight - body.clientHeight));
      if (Math.abs(body.scrollTop - target) > 1) {
        if (typeof body.scrollTo === "function") body.scrollTo({ top: target, behavior: "instant" });
        else body.scrollTop = target;
      }
    }

    function capture(event) {
      const element = event.target;
      if (typeof element?.closest !== "function") return;
      const row = element.closest(ENTRY);
      const body = row?.closest(BODY);
      const root = body?.closest(ROOT);
      if (!root || body.classList.contains("rh-body-detail")) return;
      const key = rowKey(row);
      let ordinal = 0;
      for (const candidate of body.querySelectorAll(ENTRY)) {
        if (candidate === row) break;
        if (rowKey(candidate) === key) ordinal++;
      }
      pending = {
        root, key, ordinal, context: contextKey(root), scroll: body.scrollTop,
        offset: row.getBoundingClientRect().top - body.getBoundingClientRect().top,
        sawDetail: false,
      };
      schedule();
    }

    const observer = new MutationObserver(() => {
      if (!active) return;
      syncToolbars();
      if (!pending) return;
      // 详情可能在下一帧前已关闭；先记下真正打开过，再尝试恢复。
      if (pending.root.querySelector(BODY)?.classList.contains("rh-body-detail")) pending.sawDetail = true;
      schedule();
    });
    observer.observe(document.body || document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["class"],
    });
    document.addEventListener("click", capture, true);
    syncToolbars();

    return () => {
      active = false;
      pending = null;
      observer.disconnect();
      for (const root of toolbars.keys()) clearToolbar(root);
      document.removeEventListener("click", capture, true);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  },
};
