export default {
  manifest: {
    id: "user-reference-image",
    name: "user也要参考图",
    apiVersion: 1,
    version: "1.15.0",
    author: "mimimiaomiao",
    description: "上传一次自己的参考图（可再加一个人），用 GPT 生图，出图落在面板第三格，点一下就能保存。适配 liquid-glass 玻璃主题。",
    permissions: ["chat.read", "chat.write", "network", "ui", "storage"],
    settings: [
      {
        key: "apiKey",
        label: "API Key（留空则自动读小手机生图配置）",
        type: "text",
        default: "",
        description: "只在自动读取失败时填。只填裸 key，不要带 Bearer。",
      },
      {
        key: "baseUrl",
        label: "Base URL（留空则自动读）",
        type: "text",
        default: "",
        description: "例如 https://api.foxapi.cc/v1",
      },
      {
        key: "model",
        label: "模型（留空则自动读）",
        type: "text",
        default: "",
        description: "例如 gpt-image-1",
      },
      {
        key: "size",
        label: "默认尺寸",
        type: "select",
        default: "1024x1536",
        options: [
          { value: "1024x1536", label: "竖图 1024×1536" },
          { value: "1024x1024", label: "方图 1024×1024" },
          { value: "1536x1024", label: "横图 1536×1024" },
        ],
      },
    ],
  },

  setup(ctx) {
    const KV_KEY = "ai_phone_image_generation_settings_v1";
    const SK_REF = "myref.ref";
    const SK_EXTRA = "myref.extra";
    const SK_AI = "myref.aiRewrite";

    ctx.ui.injectCSS(`
      /* 与 liquid-glass 对话框版同一套材质：薄玻璃 + 亮边 + 冷调投影 */
      /* 顶栏图标按钮：跟 .page-back-btn 同尺寸同墨色，不抢戏 */
      .myref-head-btn {
        display:inline-flex; align-items:center; justify-content:center;
        width:34px; height:34px; padding:0; margin-right:2px;
        border:0; border-radius:11px; background:transparent;
        color:rgba(9,14,20,.62); cursor:pointer;
        -webkit-tap-highlight-color:transparent;
        transition: background .16s ease, color .16s ease, transform .16s ease;
      }
      .myref-head-btn:active { background:rgba(255,255,255,.45); color:rgba(9,14,20,.9); transform:scale(.94); }

      .myref-x {
        margin-left:auto; width:26px; height:26px; padding:0;
        border:0; border-radius:9px; cursor:pointer;
        font-size:12px; line-height:1; color:rgba(9,14,20,.5);
        background:rgba(255,255,255,.5);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(9,14,20,.05);
      }
      .myref-box h3 span {
        margin-left:auto; font-size:10px; font-weight:500; letter-spacing:.08em;
        text-transform:uppercase; color:rgba(9,14,20,.34);
      }

      .myref-pill {
        display:inline-flex; align-items:center; gap:5px;
        height:26px; padding:0 9px; margin:2px 6px 2px 0;
        border-radius:9px; cursor:pointer; user-select:none;
        color:rgba(9,14,20,.62);
        font-size:10.5px; letter-spacing:.02em; line-height:1;
        background:rgba(255,255,255,.30);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.85),
          inset 0 0 0 1px rgba(255,255,255,.45);
        -webkit-backdrop-filter: blur(10px) saturate(160%);
        backdrop-filter: blur(10px) saturate(160%);
        transition: background .16s ease, color .16s ease;
        vertical-align:middle;
      }
      .myref-pill svg { display:block; opacity:.76; }
      .myref-pill span { font-size:10.5px; }
      .myref-pill:active { background:rgba(255,255,255,.6); color:rgba(9,14,20,.8); }

      .myref-box {
        width:min(358px, 88vw); padding:16px; border-radius:26px;
        color:rgba(9,14,20,.92); font-size:13px;
        background:
          linear-gradient(104deg, rgba(255,255,255,.55) 0%, rgba(255,255,255,.10) 22%, rgba(255,255,255,0) 70%),
          radial-gradient(48% 26% at 20% 0%, rgba(255,255,255,.95), rgba(255,255,255,0) 74%),
          linear-gradient(180deg, rgba(255,255,255,.74), rgba(255,255,255,.56));
        box-shadow:
          inset 0 1.5px 0 rgba(255,255,255,.96),
          inset 0 0 0 1px rgba(255,255,255,.58),
          inset 0 -1px 0 rgba(255,255,255,.4),
          0 26px 60px -30px rgba(10,26,42,.6);
        -webkit-backdrop-filter: blur(20px) saturate(180%);
        backdrop-filter: blur(20px) saturate(180%);
        -webkit-font-smoothing: antialiased;
      }
      .myref-box h3 {
        margin:0 0 12px; font-size:14.5px; font-weight:650; letter-spacing:.01em;
        display:flex; align-items:center; gap:7px; color:rgba(9,14,20,.92);
      }
      .myref-box h3::before {
        content:""; width:6px; height:6px; border-radius:50%;
        background:#35d067; box-shadow:0 0 0 2px rgba(53,208,103,.16);
      }
      .myref-box h3 span {
        margin-left:auto; font-size:10.5px; font-weight:500; letter-spacing:.06em;
        text-transform:uppercase; color:rgba(9,14,20,.38);
      }
      .myref-row { display:flex; gap:9px; margin-bottom:9px; }
      .myref-thumb {
        flex:1; aspect-ratio:1/1; border-radius:18px; overflow:hidden; cursor:pointer;
        display:flex; align-items:center; justify-content:center;
        text-align:center; white-space:pre-line; line-height:1.5;
        font-size:11px; color:rgba(9,14,20,.42);
        background:rgba(255,255,255,.34);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.9),
          inset 0 0 0 1px rgba(255,255,255,.5);
        -webkit-backdrop-filter: blur(8px) saturate(150%);
        backdrop-filter: blur(8px) saturate(150%);
      }
      .myref-thumb img { width:100%; height:100%; object-fit:cover; display:block; }

      .myref-row.single { align-items:center; gap:12px; margin-bottom:14px; }
      .myref-row.single .myref-thumb { flex:0 0 auto; width:88px; height:88px; }
      .myref-side { display:flex; flex-direction:column; gap:5px; }
      .myref-side b { font-size:12.5px; font-weight:600; color:rgba(9,14,20,.86); }
      .myref-side span { font-size:11px; line-height:1.6; color:rgba(9,14,20,.46); }
      .myref-row { align-items:stretch; }
      .myref-row .myref-thumb { flex:0 0 auto; width:96px; height:96px; aspect-ratio:auto; font-size:10px; }
      .myref-result { position:relative; }
      .myref-result.has-result {
        box-shadow:
          0 0 0 1px rgba(255,255,255,.7),
          0 10px 22px -14px rgba(16,38,56,.5);
      }
      .myref-btns.myref-resultbar { display:none; margin-top:2px; }
      .myref-btns.myref-resultbar.show { display:flex; }
      .myref-hintline {
        font-size:10.5px; line-height:1.6; color:rgba(9,14,20,.44);
        margin:-4px 0 4px;
      }
      .myref-thumb { position:relative; }
      .myref-clear {
        position:absolute; top:3px; right:3px; width:18px; height:18px;
        display:grid; place-items:center; border-radius:50%;
        font-size:12px; line-height:1; color:rgba(9,14,20,.62);
        background:rgba(255,255,255,.94);
        box-shadow: 0 1px 3px rgba(9,14,20,.22), inset 0 0 0 1px rgba(9,14,20,.06);
        cursor:pointer; z-index:2;
      }
      .myref-clear:active { background:#fff; color:rgba(9,14,20,.9); }
      .myref-switchrow {
        display:flex; align-items:center; gap:10px;
        margin:10px 0 2px; padding:10px 12px; border-radius:16px;
        background:rgba(255,255,255,.32);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.85), inset 0 0 0 1px rgba(255,255,255,.5);
      }
      .myref-switchtxt { flex:1; display:flex; flex-direction:column; gap:3px; }
      .myref-switchtxt b { font-size:12px; font-weight:600; color:rgba(9,14,20,.86); }
      .myref-switchtxt span { font-size:10px; line-height:1.5; color:rgba(9,14,20,.44); }
      .myref-switch {
        flex:0 0 auto; width:40px; height:24px; padding:0; border:0; border-radius:999px;
        position:relative; cursor:pointer;
        background:rgba(9,14,20,.14);
        box-shadow: inset 0 1px 2px rgba(9,14,20,.18);
        transition: background .2s ease;
      }
      .myref-switch::after {
        content:""; position:absolute; top:3px; left:3px; width:18px; height:18px;
        border-radius:50%; background:#fff;
        box-shadow: 0 1px 3px rgba(9,14,20,.28);
        transition: transform .2s ease;
      }
      .myref-switch.on { background:#35d067; }
      .myref-switch.on::after { transform: translateX(16px); }

      .myref-box label {
        display:block; margin:12px 0 6px; font-size:11px;
        letter-spacing:.03em; color:rgba(9,14,20,.46);
      }
      .myref-box textarea, .myref-box select, .myref-box input {
        width:100%; box-sizing:border-box;
        padding:10px 12px; font-size:12.5px; color:rgba(9,14,20,.9);
        border:0; border-radius:16px; outline:none;
        background:rgba(255,255,255,.52);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.9),
          inset 0 0 0 1px rgba(9,14,20,.06);
        -webkit-appearance:none; appearance:none;
      }
      .myref-box textarea { min-height:66px; resize:vertical; line-height:1.6; }
      .myref-box textarea::placeholder { color:rgba(9,14,20,.32); }
      .myref-box select {
        background-image:linear-gradient(45deg,transparent 50%,rgba(9,14,20,.4) 50%),linear-gradient(135deg,rgba(9,14,20,.4) 50%,transparent 50%);
        background-position:calc(100% - 16px) 52%, calc(100% - 11px) 52%;
        background-size:5px 5px, 5px 5px; background-repeat:no-repeat;
      }

      .myref-chips { display:flex; gap:6px; flex-wrap:wrap; margin-top:7px; }
      .myref-chip {
        padding:5px 11px; border-radius:999px; cursor:pointer;
        font-size:11px; color:rgba(9,14,20,.62);
        background:rgba(255,255,255,.44);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.85), inset 0 0 0 1px rgba(9,14,20,.05);
        transition: background .16s ease;
      }
      .myref-chip:active { background:rgba(255,255,255,.72); }

      .myref-go {
        width:100%; margin-top:14px; padding:12px; border:0; border-radius:16px;
        font-size:13.5px; font-weight:600; letter-spacing:.02em; cursor:pointer;
        color:rgba(9,14,20,.9);
        background:
          linear-gradient(180deg, rgba(255,255,255,.62), rgba(255,255,255,.40));
        box-shadow:
          inset 0 1.5px 0 rgba(255,255,255,.95),
          inset 0 0 0 1px rgba(255,255,255,.62),
          inset 0 -1px 0 rgba(255,255,255,.4),
          0 0 0 1px rgba(9,14,20,.045),
          0 12px 26px -18px rgba(12,28,44,.55);
        -webkit-backdrop-filter: blur(12px) saturate(180%);
        backdrop-filter: blur(12px) saturate(180%);
        transition: transform .16s ease, opacity .16s ease, background .16s ease;
      }
      .myref-go:active { transform: scale(.985); background:linear-gradient(180deg, rgba(255,255,255,.8), rgba(255,255,255,.55)); }
      .myref-go:disabled { opacity:.5; }

      .myref-st {
        display:none; margin-top:10px; padding:9px 12px; border-radius:14px;
        font-size:11.5px; line-height:1.55; word-break:break-all; white-space:pre-wrap;
      }
      .myref-st.show { display:block; }
      .myref-st.info { color:rgba(9,14,20,.62); background:rgba(255,255,255,.42);
        box-shadow: inset 0 0 0 1px rgba(255,255,255,.6); }
      .myref-st.ok { color:#1a7f4b; background:rgba(53,208,103,.13);
        box-shadow: inset 0 0 0 1px rgba(53,208,103,.3); }
      .myref-st.err { color:#b3253a; background:rgba(255,92,110,.12);
        box-shadow: inset 0 0 0 1px rgba(255,92,110,.3); }

      .myref-out { display:none; margin-top:13px; }
      .myref-out.show { display:block; }
      .myref-out img {
        width:100%; display:block; border-radius:20px;
        box-shadow:
          0 0 0 1px rgba(255,255,255,.55),
          0 14px 30px -16px rgba(16,38,56,.5);
      }
      .myref-btns { display:flex; gap:7px; margin-top:9px; }
      .myref-btns button {
        flex:1; padding:10px 0; border:0; border-radius:14px; cursor:pointer;
        font-size:12px; color:rgba(9,14,20,.78);
        background:rgba(255,255,255,.52);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(9,14,20,.05);
      }
      .myref-btns button.primary {
        color:rgba(9,14,20,.92); font-weight:600;
        background:linear-gradient(180deg, rgba(255,255,255,.82), rgba(255,255,255,.58));
        box-shadow:
          inset 0 1.5px 0 rgba(255,255,255,.98),
          inset 0 0 0 1px rgba(255,255,255,.7),
          0 10px 22px -16px rgba(12,28,44,.5);
      }

      .myref-note {
        margin-top:11px; font-size:10.5px; line-height:1.6; color:rgba(9,14,20,.4);
      }
      .myref-refmsg { padding:2px 0; }
      .myref-refmsg img {
        width:100%; display:block; border-radius:20px;
        box-shadow: 0 0 0 1px rgba(255,255,255,.55), 0 14px 30px -16px rgba(16,38,56,.5);
      }
      .myref-refmsg div { margin-top:6px; font-size:11.5px; line-height:1.5; color:rgba(9,14,20,.5); }

      .myref-box { max-height:min(80vh, 660px); overflow:auto; }
      .myref-box::-webkit-scrollbar { width:0; height:0; }

      .myref-preview { width:min(360px, 90vw); }
      .myref-preview-img {
        width:100%; display:block; border-radius:20px; background:rgba(255,255,255,.4);
        box-shadow:
          0 0 0 1px rgba(255,255,255,.6),
          0 16px 34px -18px rgba(16,38,56,.5);
        -webkit-touch-callout: default;
      }
      .myref-preview .myref-hintline { margin:9px 0 0; }
      .myref-set {
        margin:10px 0; padding:14px 15px; border-radius:22px; color:rgba(9,14,20,.9);
        background:
          radial-gradient(50% 130% at 16% 0%, rgba(255,255,255,.9), rgba(255,255,255,0) 70%),
          rgba(255,255,255,.30);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.9),
          inset 0 0 0 1px rgba(255,255,255,.5);
        -webkit-backdrop-filter: blur(14px) saturate(170%);
        backdrop-filter: blur(14px) saturate(170%);
      }
      .myref-set-title {
        display:flex; align-items:center; gap:7px;
        font-weight:600; font-size:13px; margin-bottom:10px; color:rgba(9,14,20,.92);
      }
      .myref-set-title::before {
        content:""; width:6px; height:6px; border-radius:50%;
        background:#35d067; box-shadow:0 0 0 2px rgba(53,208,103,.16);
      }
      .myref-set-thumb {
        width:62px; height:62px; flex:0 0 auto; border-radius:18px; overflow:hidden;
        display:flex; align-items:center; justify-content:center; text-align:center;
        cursor:pointer; font-size:10.5px; line-height:1.4; color:rgba(9,14,20,.42);
        background:rgba(255,255,255,.4);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(255,255,255,.6);
      }
      .myref-set-info {
        flex:1; font-size:11.5px; line-height:1.6; color:rgba(9,14,20,.52);
      }

`);

    /* ───────── 工具 ───────── */
    const toast = (t) => { try { ctx.ui.toast(t); } catch (e) {} };

    function dataUrlBytes(url) {
      const i = (url || "").indexOf(",");
      return i < 0 ? 0 : Math.round((url.length - i - 1) * 0.75);
    }

    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("图片读取失败"));
        im.src = src;
      });
    }

    function readFile(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error("读取文件失败"));
        fr.readAsDataURL(file);
      });
    }

    function shrink(dataUrl, maxSide, quality) {
      return loadImage(dataUrl).then((img) => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const g = cv.getContext("2d");
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        return cv.toDataURL("image/jpeg", quality || 0.86);
      });
    }

    function compose(leftUrl, rightUrl) {
      return Promise.all([loadImage(leftUrl), loadImage(rightUrl)]).then(([a, b]) => {
        const w = 900, h = 900, half = w / 2;
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const g = cv.getContext("2d");
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, w, h);
        [a, b].forEach((img, i) => {
          const s = Math.min(half / img.width, h / img.height);
          const dw = img.width * s, dh = img.height * s;
          g.drawImage(img, i * half + (half - dw) / 2, (h - dh) / 2, dw, dh);
        });
        return cv.toDataURL("image/jpeg", 0.84);
      });
    }

    /* ───────── 读宿主生图配置 ───────── */
    function readHostSettings() {
      return new Promise((resolve) => {
        let done = false;
        const fin = (v) => { if (!done) { done = true; resolve(v); } };
        try {
          const req = indexedDB.open("AiPhoneKvDB");
          req.onerror = () => fin(null);
          req.onblocked = () => fin(null);
          req.onupgradeneeded = () => fin(null);
          req.onsuccess = () => {
            try {
              const db = req.result;
              if (!db.objectStoreNames.contains("entries")) { fin(null); return; }
              const get = db.transaction("entries", "readonly").objectStore("entries").get(KV_KEY);
              get.onsuccess = () => fin(get.result ? get.result.value : null);
              get.onerror = () => fin(null);
            } catch (e) { fin(null); }
          };
          setTimeout(() => fin(null), 1500);
        } catch (e) { fin(null); }
      });
    }

    function pickPreset(raw) {
      let s = null;
      try { s = JSON.parse(raw || "null"); } catch (e) { s = null; }
      if (!s) {
        try { s = JSON.parse(localStorage.getItem(KV_KEY) || "null"); } catch (e) { s = null; }
      }
      if (!s) return null;
      const presets = Array.isArray(s.openaiPresets) ? s.openaiPresets : [];
      if (!presets.length) return s;
      const active = presets.find((p) => p && p.id === s.activeOpenAiPresetId) || presets[0];
      return Object.assign({}, s, active || {});
    }

    async function resolveConfig() {
      const host = pickPreset(await readHostSettings()) || {};
      const apiKey = (ctx.system.settings.get("apiKey") || host.apiKey || "").trim();
      const baseUrl = (ctx.system.settings.get("baseUrl") || host.baseUrl || "").trim().replace(/\/+$/, "");
      const model = (ctx.system.settings.get("model") || host.model || "").trim();
      return { apiKey, baseUrl, model };
    }

    /* ───────── 直连中转生图（和站内原生逻辑一致：先浏览器直连，CORS 失败再走站内） ───────── */
    function dataUrlToBlob(dataUrl) {
      return fetch(dataUrl).then((r) => r.blob());
    }

    function blobToDataUrl(blob) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error("读取返回图片失败"));
        fr.readAsDataURL(blob);
      });
    }

    async function directGenerate(cfg, refDataUrl, prompt, size, quality, onTick) {
      const base = (cfg.baseUrl || "").replace(/\/+$/, "").replace(/\/images\/(generations|edits)$/i, "").replace(/\/images$/i, "");
      const url = base + "/images/" + (refDataUrl ? "edits" : "generations");
      const headers = { Authorization: "Bearer " + cfg.apiKey };
      let body;

      if (refDataUrl) {
        const blob = await dataUrlToBlob(refDataUrl);
        const fd = new FormData();
        fd.set("model", cfg.model);
        fd.set("prompt", prompt);
        if (size && size !== "auto") fd.set("size", size);
        if (quality && quality !== "auto") fd.set("quality", quality);
        fd.append("image", blob, "reference." + ((blob.type.split("/")[1]) || "jpg"));
        body = fd;
      } else {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({ model: cfg.model, prompt: prompt, size: size, quality: quality });
      }

      const ctl = new AbortController();
      let sec = 0;
      const timer = setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 300000);
      const tick = setInterval(() => { sec += 5; try { onTick && onTick(sec); } catch (e) {} }, 5000);
      let res;
      try {
        res = await fetch(url, { method: "POST", headers: headers, body: body, signal: ctl.signal });
      } catch (e) {
        const err = new Error(e && e.message ? e.message : "直连失败");
        err.cors = true;
        throw err;
      } finally {
        clearTimeout(timer);
        clearInterval(tick);
      }

      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!res.ok) {
        let t = "";
        try { t = await res.text(); } catch (e) {}
        throw new Error("中转返回 " + res.status + "：" + (t || "").slice(0, 200));
      }
      if (ct.startsWith("image/")) {
        const blob = await res.blob();
        const dataUrl = await blobToDataUrl(blob);
        return { b64: dataUrl.split(",")[1], mimeType: blob.type || "image/png" };
      }
      let json = null;
      try { json = await res.json(); } catch (e) {}
      const item = json && (json.data && json.data[0] ? json.data[0] : json);
      if (item && item.b64_json) return { b64: item.b64_json, mimeType: "image/png" };
      if (item && item.url) {
        const r2 = await fetch(item.url);
        const blob = await r2.blob();
        const dataUrl = await blobToDataUrl(blob);
        return { b64: dataUrl.split(",")[1], mimeType: blob.type || "image/png" };
      }
      throw new Error("中转返回里没有图片：" + JSON.stringify(json).slice(0, 180));
    }

    /* ───────── 调站点生图接口（服务端拼 multipart，GPT 可用） ───────── */
    const RESULT_MARKER = "@@RESULT@@";

    function postGenerate(payload, onTick) {
      /* 同源接口优先用浏览器原生 fetch：宿主包装层可能把流缓冲区攒到最后，
         遇到"服务端已出图但流不结束"时会一起挂住 */
      const doFetch = (url, init) => {
        try { return fetch(url, init); }
        catch (e) { return (ctx.system && ctx.system.fetch ? ctx.system.fetch(url, init) : Promise.reject(e)); }
      };

      /* 关键：不等 EOF。服务端是心跳流（先吐空格保活，最后一段才是 @@RESULT@@{json}），
         Safari/WKWebView 有时永远收不到流结束信号，res.text() 就一直挂着——
         表现出来就是"没反应、不报错、但 API 已经出图了"。所以这里增量读，一拿到结果就返回。 */
      async function once(body) {
        const ctl = new AbortController();
        const timer = setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 150000);
        let tickN = 0;
        let gotBytes = 0;
        let gotChunks = 0;
        let httpStatus = 0;
        let idle = 0;
        let lastBytes = -1;
        let idleDead = false;
        const tick = setInterval(() => {
          tickN += 5;
          if (gotBytes === lastBytes) idle += 5; else { idle = 0; lastBytes = gotBytes; }
          try { onTick && onTick(tickN, gotBytes, gotChunks, httpStatus); } catch (e) {}
          /* 30 秒一个新字节都没有：基本是服务端函数被平台切了，别无限等 */
          if (idle >= 30 && !idleDead) {
            idleDead = true;
            try { ctl.abort(); } catch (e) {}
          }
        }, 5000);

        try {
          const res = await doFetch("/api/image-generation", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-stream-heartbeat": "1" },
            body: JSON.stringify(body),
            signal: ctl.signal,
          });
          httpStatus = res.status;
          try { onTick && onTick(0, gotBytes, gotChunks, httpStatus); } catch (e) {}

          if (!res.body || typeof res.body.getReader !== "function") {
            const text = await res.text();
            return parseWhole(text, res.status);
          }

          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = "";
          while (true) {
            const chunk = await reader.read();
            if (chunk.value) {
              gotChunks++;
              gotBytes += chunk.value.byteLength || 0;
              buf += dec.decode(chunk.value, { stream: true });
            }
            const idx = buf.lastIndexOf(RESULT_MARKER);
            if (idx >= 0) {
              const tail = buf.slice(idx + RESULT_MARKER.length).trim();
              if (tail) {
                let parsed = null;
                try { parsed = JSON.parse(tail); } catch (e) { parsed = null; }
                if (parsed) {
                  try { reader.cancel(); } catch (e) {}
                  return parsed;
                }
              }
            }
            if (chunk.done) break;
          }
          return parseWhole(buf, res.status);
        } catch (e) {
          if (e && (e.name === "AbortError" || /aborted/i.test(e.message || ""))) {
            const err = new Error(idleDead
              ? ("站内通道 " + tickN + " 秒只收到 " + gotBytes + " 字节就彻底没动静了（心跳停在半路），平台把函数切了。直连也被 CORS 拦时，只能换部署或换通道。")
              : ("等待超过 150 秒（期间只收到 " + gotBytes + " 字节）：图可能已生成，但平台没把结果送回来"));
            err.empty = true;
            throw err;
          }
          throw e;
        } finally {
          clearTimeout(timer);
          clearInterval(tick);
        }
      }

      function parseWhole(text, status) {
        const raw = (text || "").trim();
        const idx = raw.lastIndexOf(RESULT_MARKER);
        if (idx >= 0) {
          try { return JSON.parse(raw.slice(idx + RESULT_MARKER.length).trim()); }
          catch (e) { throw new Error("结果解析失败（服务端流末尾不是合法 JSON）"); }
        }
        if (!raw) {
          const err = new Error("服务端返回空（HTTP " + status + "）");
          err.empty = true;
          throw err;
        }
        try { return JSON.parse(raw); }
        catch (e) { throw new Error("接口返回异常（HTTP " + status + "）：" + raw.slice(0, 220)); }
      }

      return once(payload);
    }

    /* ───────── 参考图存取 ───────── */
    const getRef = () => { try { return ctx.system.storage.get(SK_REF) || ""; } catch (e) { return ""; } };
    const getExtra = () => { try { return ctx.system.storage.get(SK_EXTRA) || ""; } catch (e) { return ""; } };
    const setRef = (v) => { try { v ? ctx.system.storage.set(SK_REF, v) : ctx.system.storage.remove(SK_REF); } catch (e) { toast("参考图保存失败，换张小图试试"); } };
    const setExtra = (v) => { try { v ? ctx.system.storage.set(SK_EXTRA, v) : ctx.system.storage.remove(SK_EXTRA); } catch (e) {} };

    /* ───────── 当前会话 ───────── */
    let currentSessionId = null;
    let slotSessionId = null;
    ctx.hooks.on("session.opened", ({ sessionId }) => { currentSessionId = sessionId; });

    function activeSessionId() {
      if (slotSessionId) return slotSessionId;
      if (currentSessionId) return currentSessionId;
      try {
        const list = ctx.data.sessions.list() || [];
        if (list.length) return list[list.length - 1].id;
      } catch (e) {}
      return null;
    }

    /* ───────── 自定义消息：把生成的图发进聊天 ───────── */
    ctx.ui.messageKind("myref_photo", (el, msg) => {
      const data = (msg && msg.mediaData) || {};
      const wrap = document.createElement("div");
      wrap.className = "myref-refmsg";
      if (data.dataUrl) {
        const img = document.createElement("img");
        img.src = data.dataUrl;
        img.alt = "";
        wrap.appendChild(img);
      }
      const cap = document.createElement("div");
      cap.textContent = data.prompt ? String(data.prompt).slice(0, 60) : "我";
      wrap.appendChild(cap);
      el.appendChild(wrap);
    });

    async function insertToChat(dataUrl, prompt) {
      const sid = activeSessionId();
      if (!sid) { toast("先打开一个聊天再插入"); return false; }
      let small = dataUrl;
      try { small = await shrink(dataUrl, 1024, 0.82); } catch (e) {}
      try {
        ctx.data.messages.push({
          sessionId: sid,
          role: "assistant",
          content: "[图片]",
          mediaType: "plugin:myref_photo",
          mediaData: { dataUrl: small, prompt: prompt || "", fileType: "image" },
        });
        toast("已插入聊天");
        return true;
      } catch (e) {
        toast("插入失败：" + (e.message || e));
        return false;
      }
    }

    /* ───────── 生成面板 ───────── */
    const PRESETS = [
      ["自拍", "手机前置自拍，室内自然光，近距离半身，皮肤有真实质感"],
      ["街拍", "走在街上的随手抓拍，背景虚化，浅景深，胶片质感"],
      ["咖啡店", "坐在咖啡馆靠窗位置，午后暖光，桌面有咖啡杯"],
      ["合照", "两个人并肩站在一起合影，自然表情，画面里清晰出现两个人物，半身构图"],
    ];

    function openGenerator() {
      const ref = getRef();
      const extra = getExtra();
      let resultUrl = "";

      ctx.ui.openModal((el, { close }) => {
        /* 去掉宿主默认白卡，只留我自己的玻璃卡；遮罩改成磨砂冷色，和主题一致 */
        try {
          el.style.cssText = "background:transparent;box-shadow:none;border-radius:0;width:auto;max-height:none;overflow:visible;display:flex;align-items:center;justify-content:center;";
          const ov = el.parentElement;
          if (ov && ov !== document.body && ov.dataset && ov.dataset.chatPlugin) {
            ov.style.background = "rgba(12,22,32,.30)";
            ov.style.backdropFilter = "blur(7px) saturate(120%)";
            ov.style.webkitBackdropFilter = "blur(7px) saturate(120%)";
          }
        } catch (e) {}
        el.innerHTML = "";
        const box = document.createElement("div");
        box.className = "myref-box";

        const title = document.createElement("h3");
        title.textContent = "user也要参考图";
        const hint = document.createElement("span");
        hint.textContent = "GPT · 1.15";
        title.appendChild(hint);
        const x = document.createElement("button");
        x.type = "button";
        x.className = "myref-x";
        x.setAttribute("aria-label", "关闭");
        x.textContent = "✕";
        x.onclick = () => { try { close(); } catch (e) {} };
        title.appendChild(x);
        box.appendChild(title);

        /* 参考图槽：左=我，右=同框的人（可选） */
        const row = document.createElement("div");
        row.className = "myref-row";

        const tRef = document.createElement("div");
        tRef.className = "myref-thumb";
        row.appendChild(tRef);

        const tExtra = document.createElement("div");
        tExtra.className = "myref-thumb";
        row.appendChild(tExtra);

        /* 第三格就是生成结果，不弹窗 */
        const tOut = document.createElement("div");
        tOut.className = "myref-thumb myref-result";
        row.appendChild(tOut);
        box.appendChild(row);

        const hintLine = document.createElement("div");
        hintLine.className = "myref-hintline";
        hintLine.textContent = "左：我 · 中：同框的人（可选） · 右：生成结果（点结果可保存）";
        box.appendChild(hintLine);

        function paintThumb(node, url, text, onClear) {
          node.innerHTML = "";
          if (url) {
            const img = document.createElement("img");
            img.src = url;
            node.appendChild(img);
            if (onClear) {
              const x = document.createElement("span");
              x.className = "myref-clear";
              x.textContent = "×";
              x.setAttribute("aria-label", "移除这张参考图");
              x.onclick = (ev) => { ev.stopPropagation(); onClear(); };
              node.appendChild(x);
            }
          } else {
            node.textContent = text;
          }
        }
        const paintRef = (url) => paintThumb(tRef, url, "＋\n我的参考图", url ? () => {
          setRef(""); updateHint(); paintRef(""); tRef.blur && tRef.blur();
        } : null);
        const paintExtra = (url) => paintThumb(tExtra, url, "＋\n同框（可选）", url ? () => {
          setExtra(""); updateHint(); paintExtra("");
        } : null);
        paintRef(ref);
        paintExtra(extra);
        paintThumb(tOut, "", "结果\n待生成");

        function updateHint() {
          const hasExtra = Boolean(getExtra());
          hintLine.textContent = hasExtra
            ? "左：我 · 中：同框的人 · 右：生成结果（点 × 可去掉同框那张）"
            : "左：我 · 中：同框的人（可选） · 右：生成结果（点结果可保存）";
        }

        try { updateHint(); } catch (e) {}

        function pickFile(onDone) {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          input.onchange = () => {
            const f = input.files && input.files[0];
            if (!f) return;
            readFile(f).then((url) => shrink(url, 768, 0.84)).then(onDone).catch((e) => status("err", "处理失败：" + e.message));
          };
          input.click();
        }

        tRef.onclick = () => pickFile((url) => { setRef(url); paintRef(url); updateHint(); });
        tExtra.onclick = () => pickFile((url) => { setExtra(url); paintExtra(url); updateHint(); });
        tOut.onclick = () => {
          if (!resultUrl) { status("info", "还没生成，先点下面的按钮"); return; }
          saveImage(resultUrl);
        };

        /* 提示词 */
        const lab = document.createElement("label");
        lab.textContent = "画面要求";
        box.appendChild(lab);

        const ta = document.createElement("textarea");
        ta.placeholder = "例：坐在窗边喝咖啡，午后自然光，半身近景";
        box.appendChild(ta);

        const chips = document.createElement("div");
        chips.className = "myref-chips";
        PRESETS.forEach(([name, text]) => {
          const c = document.createElement("span");
          c.className = "myref-chip";
          c.textContent = name;
          c.onclick = () => { ta.value = text; };
          chips.appendChild(c);
        });
        box.appendChild(chips);

        /* AI 帮我写提示词（和原装「AI 帮我写成生图提示词」同一个思路：先过一次聊天 API） */
        const aiRow = document.createElement("div");
        aiRow.className = "myref-switchrow";
        const aiTxt = document.createElement("div");
        aiTxt.className = "myref-switchtxt";
        const aiTitle = document.createElement("b");
        aiTitle.textContent = "AI 帮我写成生图提示词";
        const aiSub = document.createElement("span");
        aiSub.textContent = "先用聊天 API 把上面那句改写成英文画面描述，再拿去生图";
        aiTxt.appendChild(aiTitle);
        aiTxt.appendChild(aiSub);
        aiRow.appendChild(aiTxt);

        const aiSw = document.createElement("button");
        aiSw.type = "button";
        aiSw.className = "myref-switch";
        aiSw.setAttribute("role", "switch");
        aiRow.appendChild(aiSw);
        box.appendChild(aiRow);

        let aiOn = false;
        try { aiOn = ctx.system.storage.get(SK_AI) === "1"; } catch (e) {}
        function paintSwitch() {
          aiSw.classList.toggle("on", aiOn);
          aiSw.setAttribute("aria-checked", aiOn ? "true" : "false");
        }
        paintSwitch();
        aiSw.onclick = () => {
          aiOn = !aiOn;
          paintSwitch();
          try { ctx.system.storage.set(SK_AI, aiOn ? "1" : "0"); } catch (e) {}
        };

        /* 尺寸 */
        const lab2 = document.createElement("label");
        lab2.textContent = "尺寸";
        box.appendChild(lab2);
        const sel = document.createElement("select");
        [["1024x1536", "竖图 1024×1536"], ["1024x1024", "方图 1024×1024"], ["1536x1024", "横图 1536×1024"]]
          .forEach(([v, l]) => {
            const o = document.createElement("option");
            o.value = v;
            o.textContent = l;
            sel.appendChild(o);
          });
        sel.value = ctx.system.settings.get("size") || "1024x1536";
        box.appendChild(sel);

        const lab3 = document.createElement("label");
        lab3.textContent = "画质";
        box.appendChild(lab3);

        const qsel = document.createElement("select");
        [["medium", "标准（快，约 30–60 秒）"], ["high", "高清（慢，可能超时）"]].forEach(([v, t]) => {
          const o = document.createElement("option");
          o.value = v; o.textContent = t;
          qsel.appendChild(o);
        });
        qsel.value = ctx.system.settings.get("quality") || "medium";
        box.appendChild(qsel);

        /* 生成 */
        const go = document.createElement("button");
        go.className = "myref-go";
        go.textContent = "生成我的照片";
        box.appendChild(go);

        const st = document.createElement("div");
        st.className = "myref-st";
        box.appendChild(st);

        function saveImage(url) {
          try {
            const a = document.createElement("a");
            a.href = url;
            a.download = "我的照片-" + Date.now() + ".png";
            document.body.appendChild(a);
            a.click();
            a.remove();
          } catch (e) { toast("下载失败，长按结果图保存吧"); }
        }

        /* 结果操作按钮：平时不收眼，出图后才出现 */
        const resultBar = document.createElement("div");
        resultBar.className = "myref-btns myref-resultbar";
        const bSave = document.createElement("button");
        bSave.className = "primary";
        bSave.textContent = "保存到相册";
        const bCopy = document.createElement("button");
        bCopy.textContent = "复制图片";
        resultBar.appendChild(bSave);
        resultBar.appendChild(bCopy);
        box.insertBefore(resultBar, hintLine.nextSibling);

        bSave.onclick = () => { if (resultUrl) saveImage(resultUrl); };
        bCopy.onclick = async () => {
          if (!resultUrl) return;
          try {
            const blob = await (await fetch(resultUrl)).blob();
            if (navigator.clipboard && window.ClipboardItem) {
              await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
              toast("已复制图片");
            } else {
              toast("这台设备不支持复制图片，请点结果图保存");
            }
          } catch (e) { toast("复制失败，点结果图保存吧"); }
        };

        function status(kind, msg) {
          st.className = "myref-st show " + kind;
          st.textContent = msg;
        }

        const note = document.createElement("div");
        note.className = "myref-note";
        note.textContent = "出图会填进第三格，点它就能保存到相册，不会发进聊天。参考图只存在本机。";
        box.appendChild(note);

        function currentRef() { return getRef(); }

        let busy = false;
        go.onclick = async () => {
          if (busy) return;
          const prompt = (ta.value || "").trim();
          if (!prompt) { status("err", "先写一句画面要求"); return; }
          const myRef = currentRef();
          if (!myRef) { status("err", "先点左上角上传「我的参考图」"); return; }

          busy = true;
          go.disabled = true;
          go.textContent = "生成中…";
          try {
            const t0 = Date.now();
            status("info", "读取生图配置…");
            const cfg = await resolveConfig();
            if (!cfg.apiKey || !cfg.baseUrl || !cfg.model) {
              throw new Error("没读到生图配置：去小手机「设置 → 图片生成」填好 Key/Base URL/模型，或在本插件设置里手填。");
            }

            let refData = myRef;
            let basePrompt = prompt;

            /* 可选：先调一次聊天 API 写成英文提示词 */
            if (aiOn) {
              status("info", "AI 正在写提示词…");
              try {
                const written = await ctx.ai.chat({
                  system: "你是生图提示词工程师。把用户的中文画面描述改写成一段英文生图提示词，必须包含：主体与外貌、动作与表情、构图与景别、光线、镜头与质感。只输出提示词本身，不要解释、不要引号、不要编号、不要 Markdown。",
                  prompt: prompt,
                  temperature: 0.7,
                  maxTokens: 320,
                });
                const clean = String(written || "").trim().replace(/^["“]|["”]$/g, "");
                if (clean) {
                  basePrompt = clean;
                  ta.value = clean;
                  status("info", "提示词已改写，开始生图…");
                } else {
                  status("info", "AI 没写出来，用你原来的描述继续…");
                }
              } catch (e) {
                status("info", "写提示词失败（" + ((e && e.message) || e) + "），用你原来的描述继续…");
              }
            }

            let suffix = "\n\n以参考图里这个人为主体，保持面部特征、发型、肤色、体型一致，生成一张新的真实照片。";
            const extraImg = getExtra();
            if (extraImg) {
              status("info", "把两张参考图合成一张…");
              refData = await compose(myRef, extraImg);
              suffix = "\n\n参考图是左右两张人物照片拼在一起：左边的人（我）和右边的人都要出现在同一张画面里，各自保持面部特征、发型、肤色一致，重新构图为一张自然的双人合照。";
            }

            /* 兜底：体积超过 700KB 再压一次，避免被网关掐断 */
            if (dataUrlBytes(refData) > 700 * 1024) {
              status("info", "参考图偏大，压缩一下…");
              refData = await shrink(refData, 720, 0.76);
            }
            status("info", "已提交（参考图 " + Math.round(dataUrlBytes(refData) / 1024) + "KB，出图通常 30–90 秒）…");

            let result = null;
            const finalPrompt = basePrompt + suffix;
            const useSize = sel.value;
            const useQuality = qsel.value || "medium";

            /* ① 先浏览器直连中转：不受站内函数 120 秒限制，和原装同一套逻辑 */
            status("info", "直连中转生图…");
            try {
              result = await directGenerate(cfg, refData, finalPrompt, useSize, useQuality, (sec) => {
                try { status("info", "直连出图中…已等 " + sec + " 秒"); } catch (e) {}
              });
            } catch (e) {
              const msg = (e && e.message) || String(e);
              if (!(e && e.cors)) throw e;   /* 中转自己报的错，直接给用户看 */
              status("info", "直连被拦（CORS），改走站内通道…");
            }

            /* ② 直连不通才走站内代理 */
            if (!result) {
              result = await postGenerate({
                provider: "openai",
                apiKey: cfg.apiKey,
                baseUrl: cfg.baseUrl,
                model: cfg.model,
                prompt: finalPrompt,
                size: useSize,
                quality: useQuality,
                referenceImageDataUrl: refData,
              }, (sec, bytes, chunks, httpStatus) => {
                try {
                  if (sec === 0) {
                    status("info", "已连上（HTTP " + httpStatus + "），等待服务端吐结果…");
                  } else {
                    status("info", "还在出图…已等 " + sec + " 秒 · 已收 " + bytes + " 字节/" + chunks + " 块");
                  }
                } catch (e) {}
              });
            }

            if (!result || result.error) throw new Error((result && result.error) || "接口没有返回图片");
            if (!result.b64) throw new Error("接口返回里没有 b64 字段，收到的是：" + JSON.stringify(result).slice(0, 200));

            status("info", "拿到结果（" + Math.round((result.b64 || "").length * 0.75 / 1024) + "KB），正在渲染…");
            resultUrl = "data:" + (result.mimeType || "image/png") + ";base64," + result.b64;
            status("ok", "生成完成（用时 " + Math.round((Date.now() - t0) / 1000) + " 秒），点右边结果图可保存。");
            const old = tOut.querySelector("img");
            if (old) old.remove();
            const ri = document.createElement("img");
            ri.src = resultUrl;
            ri.alt = "";
            tOut.textContent = "";
            tOut.appendChild(ri);
            tOut.classList.add("has-result");
            resultBar.classList.add("show");
          } catch (e) {
            let msg = e.message || String(e);
            if (msg.indexOf("服务端返回空") >= 0) {
              msg += "\n排查顺序：①先只放左边一张图试，能出说明带参考图没问题，问题在双图合成后体积；②两张都出不来，多半是这家中转不支持 /v1/images/edits（带参考图改图接口）；③都不行就换个尺寸或稍后再试。";
            }
            status("err", "失败：" + msg + "\n已用时 " + Math.round((Date.now() - t0) / 1000) + " 秒。");
          } finally {
            busy = false;
            go.disabled = false;
            go.textContent = "生成我的照片";
          }
        };

        el.appendChild(box);
      });
    }

    /* ───────── 聊天页右上角入口（插在「…」左边） ───────── */
    ctx.ui.slot("chat.header", (el, props) => {
      if (props && props.sessionId) slotSessionId = props.sessionId;
      const ICON = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="16" rx="4.5"/><circle cx="10" cy="10" r="2.6"/><path d="M5.8 17.2c1.2-2.2 2.7-3.2 4.2-3.2s3 1 4.2 3.2"/><path d="M19.4 3.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/></svg>';
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "myref-head-btn";
      btn.innerHTML = ICON;
      btn.setAttribute("aria-label", "user也要参考图");
      btn.title = "user也要参考图";
      btn.onclick = (e) => { e.stopPropagation(); openGenerator(); };

      function place() {
        const root = el.closest(".chat-room-wrapper") || document;
        const right = root.querySelector(".page-header-right");
        if (right) {
          if (btn.parentElement !== right || btn.nextElementSibling === null) {
            right.insertBefore(btn, right.firstChild);
          }
        } else if (btn.parentElement !== el) {
          el.appendChild(btn);
        }
      }
      place();
      const t = setInterval(place, 800);
      return () => {
        clearInterval(t);
        try { btn.remove(); } catch (e) {}
      };
    });

    /* ───────── 聊天输入栏入口 ───────── */
    ctx.ui.slot("chat.inputToolbar", (el) => {
      const btn = document.createElement("div");
      btn.className = "myref-pill";
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="16" rx="4.5"/><circle cx="10" cy="10" r="2.6"/><path d="M5.8 17.2c1.2-2.2 2.7-3.2 4.2-3.2s3 1 4.2 3.2"/><path d="M19.4 3.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/></svg><span>参考图</span>';
      btn.onclick = () => openGenerator();
      el.appendChild(btn);
      return () => { try { btn.remove(); } catch (e) {} };
    });

    /* ───────── 插件管理页：参考图与配置状态 ───────── */
    ctx.ui.slot("settings.section", (el) => {
      const box = document.createElement("div");
      box.className = "myref-set";

      const h = document.createElement("div");
      h.className = "myref-set-title";
      h.textContent = "user也要参考图";
      box.appendChild(h);

      const row = document.createElement("div");
      row.style.cssText = "display:flex;gap:10px;align-items:center;";
      const thumb = document.createElement("div");
      thumb.className = "myref-set-thumb";
      row.appendChild(thumb);

      const info = document.createElement("div");
      info.className = "myref-set-info";
      row.appendChild(info);
      box.appendChild(row);

      function paint() {
        const url = getRef();
        thumb.innerHTML = url ? "" : "＋ 上传图片";
        if (url) {
          const img = document.createElement("img");
          img.src = url;
          img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
          thumb.appendChild(img);
        }
        info.textContent = url
          ? "已设置（" + Math.round(dataUrlBytes(url) / 1024) + "KB）。点图片可更换。"
          : "还没设置。点左边上传一张正脸单人照，聊天页右上角点人像图标就能用。";
      }
      paint();

      thumb.onclick = () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = () => {
          const f = input.files && input.files[0];
          if (!f) return;
          readFile(f).then((u) => shrink(u, 900, 0.86)).then((small) => {
            setRef(small);
            paint();
            toast("参考图已保存");
          }).catch((e) => toast("处理失败：" + e.message));
        };
        input.click();
      };

      el.appendChild(box);
      return () => { try { box.remove(); } catch (e) {} };
    });

    ctx.system.log("[我的参考图] 已启用");
  },
};
