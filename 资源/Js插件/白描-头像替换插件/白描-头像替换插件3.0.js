/*
 * 白描-头像替换插件（w-float 小手机插件，apiVersion 1）
 * 作者：容翊
 * 版本：2.5.10
 *
 * 设计原则：
 *  1. 不修改、不写入角色卡（不碰 ai_phone_characters_v1 / saveCharacters）；角色卡档案/编辑页不覆盖。
 *  2. 自定义头像只存在插件私有存储 ctx.system.storage（卸载即清除）。
 *  3. 只在页面显示层覆盖：全局 MutationObserver（新增节点同步增量替换，防换页闪烁）+ 头像身份识别。
 *  4. 入口只有一个可折叠 / 可隐藏的悬浮球；插件管理页设置区另有入口；设置里可彻底关闭悬浮球。
 *  5. 支持上传本地图片、圆形/方形裁剪、缩放、拖动、双指捏合；支持“拾取页面头像”直接点选。
 *  6. 覆盖聊天消息、会话/联系人列表、群聊里的个人头像、个人名片、朋友圈、我的/主页等所有头像位。
 *  7. 群头像保持宿主原本的“成员头像拼接”，不提供整群替换（避免把拼接格子改成同一张图）；
 *     群里每个成员 / 我的个人头像仍随各自身份全局同步。
 *
 * 本文件为单文件 ES Module，仅 export default { manifest, setup }，无外部 import。
 */

/* ============================ 纯工具函数（顶层不碰 DOM） ============================ */

function normSrc(s) {
  if (!s) return "";
  s = String(s);
  if (s.indexOf("data:") === 0 || s.indexOf("blob:") === 0) return s;
  try { return new URL(s, location.href).href; } catch (e) { return s; }
}

function hashStr(s) {
  s = String(s || "");
  var h = 5381;
  for (var i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; }
  return "h" + (h >>> 0).toString(36);
}

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function safeParse(s, fb) {
  if (!s) return fb;
  try { var v = JSON.parse(s); return v == null ? fb : v; } catch (e) { return fb; }
}

/* 裁剪几何：视口为正方形 view×view，图片以 cover 方式铺满，zoom 为相对 cover 的放大倍数。 */
function cropGeometry(natW, natH, view, zoom, tx, ty) {
  var base = Math.max(view / natW, view / natH);
  var dispScale = base * zoom;
  var dispW = natW * dispScale;
  var dispH = natH * dispScale;
  var maxTx = Math.max(0, (dispW - view) / 2);
  var maxTy = Math.max(0, (dispH - view) / 2);
  tx = clamp(tx, -maxTx, maxTx);
  ty = clamp(ty, -maxTy, maxTy);
  var srcSide = view / dispScale;
  var sx = (natW - srcSide) / 2 - tx / dispScale;
  var sy = (natH - srcSide) / 2 - ty / dispScale;
  sx = clamp(sx, 0, Math.max(0, natW - srcSide));
  sy = clamp(sy, 0, Math.max(0, natH - srcSide));
  return { base: base, dispScale: dispScale, dispW: dispW, dispH: dispH, maxTx: maxTx, maxTy: maxTy,
           srcSide: srcSide, sx: sx, sy: sy, tx: tx, ty: ty };
}

/* ============================ 样式（ins 雾蓝 · 通透毛玻璃） ============================ */

var CSS = `
:root{
  /* 黑白极简：纯黑主色 · 白底 · 极少中性灰（仅次要文字/细分隔） */
  --ac-black:#111111;
  --ac-text:#111111;
  --ac-text-2:#5c5c5c;
  --ac-muted:#9b9b9b;
  --ac-line:#111111;
  --ac-line-soft:#e3e3e3;
  --ac-bg:#ffffff;
  --ac-bg-2:#f4f4f4;
  --ac-card:#ffffff;
  --ac-radius:0px;
  --ac-radius-sm:0px;
  --ac-shadow:none;
  --ac-shadow-2:none;
  --ac-shadow-lg:0 20px 60px rgba(0,0,0,.28);
}
/* 悬浮入口：正方形黑块 */
.ac-fab{position:fixed;right:18px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:2147483000;
  width:56px;height:56px;border-radius:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  background:#111;color:#fff;border:1px solid #111;
  box-shadow:0 6px 18px rgba(0,0,0,.22);
  cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC","Microsoft YaHei",sans-serif;line-height:1;
  transition:transform .14s ease,width .2s ease,height .2s ease,background .15s;}
.ac-fab:hover{background:#000;}
.ac-fab:active{transform:scale(.94);}
.ac-fab .ac-fab-ico{display:flex;align-items:center;justify-content:center;}
.ac-fab .ac-fab-ico svg{width:22px;height:22px;}
.ac-fab .ac-fab-txt{font-size:10px;margin-top:1px;font-weight:600;letter-spacing:1px;}
.ac-fab .ac-fab-mini{display:none;align-items:center;justify-content:center;}
.ac-fab .ac-fab-mini svg{width:20px;height:20px;}
.ac-fab.is-collapsed{width:42px;height:42px;background:#fff;color:#111;border:1px solid #111;box-shadow:0 4px 12px rgba(0,0,0,.16);}
.ac-fab.is-collapsed .ac-fab-ico,.ac-fab.is-collapsed .ac-fab-txt,.ac-fab.is-collapsed .ac-fab-fold{display:none;}
.ac-fab.is-collapsed .ac-fab-mini{display:flex;}
.ac-fab-fold{position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:0;padding:0;
  display:flex;align-items:center;justify-content:center;border:1px solid #111;
  background:#fff;color:#111;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.18);}
.ac-fab-fold svg{width:10px;height:10px;}
.ac-fab-fold:active{transform:scale(.85);background:#111;color:#fff;}
/* 拾取条 */
.ac-pickbar{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translateX(-50%);
  z-index:2147483001;display:flex;align-items:center;gap:10px;max-width:92vw;padding:10px 12px 10px 16px;border-radius:0;
  background:#111;color:#fff;font-size:13px;line-height:1.4;font-weight:500;
  box-shadow:0 12px 30px rgba(0,0,0,.30);border:1px solid #111;animation:ac-drop .28s ease;}
.ac-pickbar button{border:1px solid #fff;border-radius:0;padding:6px 15px;font-size:12px;font-weight:600;
  background:#fff;color:#111;cursor:pointer;font-family:inherit;}
@keyframes ac-drop{from{opacity:0;transform:translate(-50%,-12px)}to{opacity:1;transform:translate(-50%,0)}}
/* 面板 */
.ac-panel{width:100%;max-width:none;margin:0 auto;padding:18px 18px calc(20px + env(safe-area-inset-bottom,0px));
  box-sizing:border-box;color:var(--ac-text);background:#fff;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC","Microsoft YaHei","Segoe UI",Roboto,sans-serif;font-size:14px;
  animation:ac-rise .28s ease;}
@keyframes ac-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.ac-head{display:flex;align-items:center;gap:10px;margin-bottom:14px;}
.ac-title{font-size:17px;font-weight:800;flex:1;display:flex;align-items:center;gap:9px;color:#111;letter-spacing:.5px;}
.ac-badge{font-size:10px;font-weight:600;color:#111;background:#fff;border:1px solid #111;padding:3px 8px;border-radius:0;white-space:nowrap;letter-spacing:.5px;}
.ac-x{border:1px solid #111;background:#fff;color:#111;width:33px;height:33px;border-radius:0;font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .12s,color .12s;flex:none;font-family:inherit;}
.ac-x:active{background:#111;color:#fff;}
.ac-back{border:1px solid #111;background:#fff;color:#111;padding:8px 13px;border-radius:0;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;font-family:inherit;font-weight:600;transition:background .12s,color .12s;}
.ac-back svg{width:15px;height:15px;}
.ac-back:active{background:#111;color:#fff;}
.ac-tip{font-size:11.5px;line-height:1.7;color:var(--ac-text-2);margin:2px 2px 13px;padding:10px 13px;
  background:#f7f7f7;border:1px solid var(--ac-line-soft);border-radius:0;}
/* 功能要点（分条概括） */
.ac-feats{list-style:none;margin:2px 2px 13px;padding:12px 14px;border-radius:0;background:#fff;border:1px solid #111;}
.ac-feat{display:flex;align-items:flex-start;gap:9px;font-size:12px;line-height:1.6;color:var(--ac-text-2);padding:3px 0;}
.ac-feat-ic{flex:0 0 auto;width:16px;height:16px;margin-top:1px;border-radius:0;display:inline-flex;align-items:center;justify-content:center;background:#111;color:#fff;}
.ac-feat-ic svg{width:10px;height:10px;}
.ac-feat b{color:#111;font-weight:700;}
/* 按钮组 */
.ac-actions{display:flex;gap:9px;margin:10px 0 12px;flex-wrap:wrap;}
.ac-actions-main{margin:2px 0 9px;}
.ac-actions-sub{margin:-2px 0 13px;}
.ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid #111;
  background:#fff;color:#111;border-radius:0;padding:11px 15px;font-size:13.5px;cursor:pointer;
  font-family:inherit;font-weight:600;transition:background .12s,color .12s,transform .1s;}
.ac-btn svg{width:16px;height:16px;}
.ac-btn:active{transform:scale(.98);background:#f0f0f0;}
.ac-btn-grow{flex:1 1 auto;}
.ac-btn-icon{flex:0 0 48px;width:48px;padding:11px 0;}
.ac-btn-icon svg{width:17px;height:17px;}
.ac-btn-primary{background:#111;border-color:#111;color:#fff;font-weight:700;}
.ac-btn-primary:active{background:#000;}
.ac-btn-sm{padding:7px 14px;font-size:12.5px;border-radius:0;}
.ac-btn-ghost{background:#fff;border-color:#111;color:#111;}
.ac-btn-ghost:active{background:#111;color:#fff;}
.ac-btn-toggle{width:100%;background:#fff;border-color:#111;color:#111;}
.ac-btn-toggle:active{background:#111;color:#fff;}
.ac-btn-toggle.is-show{background:#111;color:#fff;}
/* 搜索 */
.ac-search{width:100%;box-sizing:border-box;padding:12px 14px 12px 40px;border-radius:0;border:1px solid #111;
  background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%23111111' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-3.5-3.5'/%3E%3C/svg%3E") no-repeat 14px center;
  color:#111;font-size:13.5px;margin:4px 0 13px;font-family:inherit;outline:none;transition:box-shadow .12s;}
.ac-search::placeholder{color:#9b9b9b;}
.ac-search:focus{border-color:#111;box-shadow:0 0 0 2px rgba(0,0,0,.12);}
.ac-list{display:flex;flex-direction:column;gap:9px;max-height:52vh;overflow-y:auto;padding-right:3px;-webkit-overflow-scrolling:touch;}
.ac-list::-webkit-scrollbar{width:4px;}
.ac-list::-webkit-scrollbar-thumb{background:#c9c9c9;border-radius:0;}
.ac-list::-webkit-scrollbar-track{background:transparent;}
.ac-group-title{font-size:11px;font-weight:800;color:#111;margin:12px 3px 2px;letter-spacing:1.6px;
  display:flex;align-items:center;gap:8px;text-transform:uppercase;}
.ac-group-title::before{content:"";width:7px;height:7px;border-radius:0;background:#111;}
.ac-group-title.is-me::before{background:#111;}
.ac-row{display:flex;align-items:center;gap:12px;padding:10px 11px;border-radius:0;
  background:#fff;border:1px solid #e3e3e3;
  transition:border-color .12s,transform .1s;}
.ac-row:hover{border-color:#111;}
.ac-row:active{transform:scale(.995);}
.ac-thumb{position:relative;width:50px;height:50px;border-radius:0;overflow:hidden;flex:0 0 auto;
  background:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;
  color:#111;border:1px solid #111;}
.ac-thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
.ac-thumb .ac-thumb-fb{font-size:19px;}
.ac-row-main{flex:1;min-width:0;}
.ac-row-name{font-size:14px;font-weight:700;color:#111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.2px;}
.ac-row-sub{font-size:11px;color:#9b9b9b;margin-top:3px;}
.ac-row-sub.is-custom{color:#111;font-weight:700;}
.ac-row-actions{display:flex;gap:6px;flex:0 0 auto;}
@media (max-width:430px){
  .ac-panel{padding:15px 14px calc(18px + env(safe-area-inset-bottom,0px));}
  .ac-row{gap:9px;padding:9px 10px;}
  .ac-thumb{width:44px;height:44px;}
  .ac-thumb .ac-thumb-fb{font-size:17px;}
  .ac-row-name{font-size:13.5px;}
  .ac-row-sub{font-size:10.5px;margin-top:2px;}
  .ac-btn-sm{padding:6px 11px;font-size:12px;}
  .ac-row-actions{gap:5px;}
  .ac-feats{padding:11px 12px;}
  .ac-feat{font-size:12.5px;}
}
.ac-empty{text-align:center;color:#9b9b9b;font-size:13px;line-height:1.9;padding:34px 10px;}
/* 裁剪器 */
.ac-stage-wrap{display:flex;justify-content:center;margin:10px 0 14px;}
.ac-stage{position:relative;width:320px;max-width:86vw;height:320px;max-height:86vw;aspect-ratio:1/1;overflow:hidden;
  touch-action:none;cursor:grab;border:2px solid #111;
  background:repeating-conic-gradient(#ececec 0% 25%,#f7f7f7 0% 50%) 50%/22px 22px;
  box-shadow:0 0 0 1px #111,0 14px 34px rgba(0,0,0,.18);}
.ac-stage:active{cursor:grabbing;}
.ac-stage.ac-shape-circle{border-radius:50%;}
.ac-stage.ac-shape-square{border-radius:0;}
.ac-stage-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;user-select:none;-webkit-user-drag:none;pointer-events:none;}
.ac-stage-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#8a8a8a;font-size:13px;pointer-events:none;font-weight:500;}
.ac-shape{display:flex;gap:9px;justify-content:center;margin:4px 0 13px;}
.ac-seg{border:1px solid #111;background:#fff;color:#111;padding:8px 24px;border-radius:0;
  font-size:13px;cursor:pointer;font-family:inherit;font-weight:600;transition:background .12s,color .12s,transform .1s;}
.ac-seg:active{transform:scale(.96);}
.ac-seg.active{background:#111;border-color:#111;color:#fff;font-weight:700;}
.ac-zoom{display:flex;align-items:center;gap:12px;margin:2px 4px 13px;font-size:12.5px;color:var(--ac-text-2);font-weight:600;}
.ac-zoom input{flex:1;-webkit-appearance:none;appearance:none;height:4px;border-radius:0;background:#e3e3e3;outline:none;}
.ac-zoom input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:18px;height:18px;border-radius:0;
  background:#111;border:1px solid #111;cursor:pointer;}
.ac-zoom input::-moz-range-thumb{width:16px;height:16px;border-radius:0;background:#111;border:1px solid #111;cursor:pointer;}
.ac-entry-btn{width:100%;box-sizing:border-box;border:1px solid #111;
  background:#fff;color:#111;border-radius:0;
  padding:13px 16px;font-size:14px;cursor:pointer;font-family:inherit;font-weight:700;display:inline-flex;align-items:center;
  justify-content:center;gap:8px;transition:background .12s,color .12s,transform .1s;}
.ac-entry-btn svg{width:17px;height:17px;}
.ac-entry-btn:active{transform:scale(.98);background:#111;color:#fff;}
/* 全局覆盖层（无 img 的背景图/占位容器用） */
.ac-ov-img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;object-fit:cover!important;
  border-radius:inherit!important;z-index:6!important;pointer-events:none!important;display:block!important;}
[data-ac-ov-box]{position:relative!important;overflow:hidden!important;}
img[data-ac-ov="1"]{background:#f0f0f0!important;}
@media (max-width:360px){.ac-stage{width:280px;height:280px;}.ac-fab{width:52px;height:52px;}}
`;

/* ============================ 插件主体 ============================ */

export default {
  manifest: {
    id: "avatar-cropper-chat",
    name: "白描-头像替换插件",
    apiVersion: 1,
    version: "2.5.10",
    author: "容翊",
    description: "上传一次即自动同步角色/我的头像到聊天、朋友圈、群聊个人头像、微信风“我”页/我的主页；悬浮球可折叠常驻，方/圆裁剪、缩放移动，不改角色卡。角色与关联联系人合并一行；群列表保持成员拼接且不串号。",
    permissions: ["chat.read"],
    settings: [
      { key: "showFloat", label: "显示右下角悬浮球（建议开启；关闭后可在插件管理页点“显示右下角悬浮球”恢复）", type: "boolean", default: true },
      { key: "enableGlobal", label: "启用全局头像替换（关闭则只在面板里预览）", type: "boolean", default: true },
      { key: "myName", label: "我的昵称（选填，用于同步“我”的头像；留空则自动识别）", type: "text", default: "" },
      { key: "shape", label: "默认裁剪形状", type: "select", default: "circle",
        options: [{ value: "circle", label: "圆形" }, { value: "square", label: "方形" }] },
      { key: "outSize", label: "输出尺寸（px）", type: "select", default: "512",
        options: [{ value: "384", label: "384（省空间）" }, { value: "512", label: "512（推荐）" }, { value: "768", label: "768（高清）" }] }
    ]
  },

  setup: function (ctx) {
    var K_OV = "av_overrides_v1";
    var K_POS = "av_fab_pos_v1";
    var K_SET = "av_settings_v1";
    var K_IDENT = "ai_phone_user_identities_v1";

    var state = {
      overrides: {},
      fabPos: null,
      fabCollapsed: false,
      settings: { showFloat: true, enableGlobal: true, shape: "circle", outSize: "512", myName: "" },
      me: null,
      meIdentities: [],
      index: { srcMap: {}, nameMap: {}, chars: [], contacts: [], sessions: [], charContacts: {} },
      panelOpen: false, refreshList: null, routePatched: false,
      fab: null, pickBar: null, picking: false,
      observer: null, scanTimer: 0, rafPending: false, pendingAttr: null,
      modalClose: null, pendingCrop: null,
      unsubSettings: null,
      timers: [],
      destroyed: false
    };
    state.pendingAttr = new Set();

    /* ---------- 存储（兼容同步 / Promise 两种实现） ---------- */
    function sget(k) {
      try {
        var v = ctx.system.storage.get(k);
        if (v && typeof v.then === "function") return v;
        return Promise.resolve(v);
      } catch (e) { return Promise.resolve(null); }
    }
    function sset(k, v) {
      try {
        var r = ctx.system.storage.set(k, v);
        if (r && typeof r.catch === "function") r.catch(function () {});
      } catch (e) {}
    }
    function saveOverrides() { sset(K_OV, JSON.stringify(state.overrides)); }
    function saveFabPos() {
      try {
        if (state.fabPos) { state.fabPos.collapsed = !!state.fabCollapsed; sset(K_POS, JSON.stringify(state.fabPos)); }
      } catch (e) {}
    }

    /* ---------- 字段宽兜底 ---------- */
    function avatarOf(o) {
      if (!o || typeof o !== "object") return "";
      return o.avatar || o.avatarUrl || o.avatarDataUrl || o.headImg || o.headImage || o.photo || o.avatar_url || o.icon || "";
    }
    function nameOf(o) {
      if (!o || typeof o !== "object") return "";
      return o.name || o.nickname || o.nickName || o.displayName || o.authorName || o.userName || o.groupName || o.title || o.alias || o.memberName || "";
    }

    function srcKeyList(src) {
      var out = [];
      function add(s) { var k = "src:" + hashStr(s); if (s && out.indexOf(k) < 0) out.push(k); }
      var n = normSrc(src);
      if (!n) return out;
      add(n);
      if (/^https?:/i.test(n)) {
        var noHash = n.split("#")[0];
        add(noHash);
        var noQuery = noHash.split("?")[0];
        if (noQuery && noQuery !== noHash) add(noQuery);
      }
      return out;
    }

    /* 把一组已知身份 key 展开成同一身份的全部候选 key */
    /* 实时从页面 DOM 读取“我”的昵称（朋友圈封面 .feed-profile-name / 微信风“我”页大名字）。
       身份存储里可能没有当前马甲、启动时的两次 DOM 探测也可能错过朋友圈渲染，
       故在每次解析头像时按需读取并缓存 1s；读到后写入 state，封面滚走后仍可用于识别。 */
    var _selfNameCache = { t: 0, names: {} };
    function refreshSelfNameFromDom() {
      var now = Date.now();
      if (now - _selfNameCache.t < 1000) return _selfNameCache.names;
      var names = {};
      try {
        var fp = document.querySelector(".feed-profile-name");
        if (fp) {
          var t = (fp.textContent || "").replace(/\s+/g, " ").trim();
          if (t && t.length <= 20 && isLikelyName(t)) names[t] = 1;
        }
        var mp = document.querySelector(".user-profile-page-root .ts-22, .user-profile-page-root [class*='font-bold']");
        if (mp) {
          var t2 = (mp.textContent || "").replace(/\s+/g, " ").trim();
          if (t2 && t2.length <= 20 && isLikelyName(t2)) names[t2] = 1;
        }
      } catch (e) {}
      _selfNameCache.t = now;
      _selfNameCache.names = names;
      Object.keys(names).forEach(function (nm) {
        try {
          if (!state.me) state.me = { id: "me", name: nm, avatar: "" };
          else if (!state.me.name || state.me.name === "我") state.me.name = nm;
          state.meIdentities = state.meIdentities || [];
          if (!state.meIdentities.some(function (it) { return it.name === nm; })) {
            state.meIdentities.push({ id: "me-dom-live", name: nm, avatar: "" });
          }
        } catch (e) {}
      });
      return names;
    }

    function expandKeys(keys, name, avatar) {
      var out = [];
      function push(k) { if (k && out.indexOf(k) < 0) out.push(k); }
      (keys || []).forEach(push);
      if (name) push("name:" + name);
      srcKeyList(avatar || "").forEach(push);

      var idx = state.index || {};
      (keys || []).forEach(function (k) {
        var nm = /^name:(.+)$/.exec(k);
        if (nm && idx.nameMap && idx.nameMap[nm[1]]) push(idx.nameMap[nm[1]]);
      });
      var charIds = {}, contactIds = {}, userIds = {};
      (keys || []).forEach(function (k) {
        var m;
        if ((m = /^char:(.+)$/.exec(k))) charIds[m[1]] = 1;
        else if ((m = /^contact:(.+)$/.exec(k))) contactIds[m[1]] = 1;
        else if ((m = /^user:(.+)$/.exec(k))) userIds[m[1]] = 1;
      });

      Object.keys(charIds).forEach(function (cid) {
        var c = (idx.chars || []).filter(function (x) { return String(x.id) === String(cid); })[0];
        if (c) {
          push("char:" + c.id);
          if (c.name) push("name:" + c.name);
          srcKeyList(avatarOf(c)).forEach(push);
        }
        ((idx.charContacts && idx.charContacts[cid]) || []).forEach(function (ct) {
          push("contact:" + ct.id);
          var nm = nameOf(ct);
          if (nm) push("name:" + nm);
          srcKeyList(avatarOf(ct)).forEach(push);
        });
      });
      Object.keys(contactIds).forEach(function (cid) {
        var ct = (idx.contacts || []).filter(function (x) { return String(x.id) === String(cid); })[0];
        if (ct) {
          push("contact:" + ct.id);
          if (ct.characterId) {
            push("char:" + ct.characterId);
            var c = (idx.chars || []).filter(function (x) { return String(x.id) === String(ct.characterId); })[0];
            if (c && c.name) push("name:" + c.name);
          }
          var nm = nameOf(ct);
          if (nm) push("name:" + nm);
          srcKeyList(avatarOf(ct)).forEach(push);
        }
      });
      Object.keys(userIds).forEach(function (uid) {
        if (uid === "me" || uid === "self" || uid === "current") push("user:me");
      });
      // 朋友圈动态/评论等头像无 alt、无 data-id，只能靠邻近名字识别；
      // 若该名字命中“我”的任一昵称（插件设置昵称 / 当前我 / 全部身份卡马甲），反推为 user:me
      var myNameSet = {};
      if (state.settings && state.settings.myName) myNameSet[String(state.settings.myName).trim()] = 1;
      if (state.me && state.me.name) myNameSet[String(state.me.name).trim()] = 1;
      (state.meIdentities || []).forEach(function (it) { if (it && it.name) myNameSet[String(it.name).trim()] = 1; });
      // 实时合并朋友圈封面 / “我”页 DOM 里的当前昵称（不依赖启动时机与身份存储）
      try {
        var liveSelf = refreshSelfNameFromDom();
        Object.keys(liveSelf).forEach(function (ln) { myNameSet[ln] = 1; });
      } catch (e) {}
      var nameIsMe = (keys || []).some(function (k) {
        var mm = /^name:(.+)$/.exec(k);
        return !!mm && !!myNameSet[mm[1].trim()];
      });
      if (nameIsMe) push("user:me");
      // 仅当本身份就是“我”时，补充“我”的全部身份昵称/头像（绝不能串到角色 / 联系人）
      var isMe = !!userIds.me || !!userIds.self || !!userIds.current || nameIsMe ||
        (keys || []).some(function (k) { return /^user:(me|self|current)$/.test(k); });
      if (isMe) {
        if (state.settings && state.settings.myName) push("name:" + state.settings.myName);
        (state.meIdentities || []).forEach(function (it) {
          if (it.name) push("name:" + it.name);
          srcKeyList(it.avatar).forEach(push);
        });
        if (state.me) {
          if (state.me.name) push("name:" + state.me.name);
          srcKeyList(state.me.avatar).forEach(push);
        }
      }
      return out;
    }

    /* ---------- 探测“我”的资料 ----------
       宿主把“我”的身份存在 localStorage ai_phone_user_identities_v1（数组，元素含 name/avatarUrl）。
       群聊用 resolveUserIdentity(undefined,"group_chat")，聊天用 resolveUserIdentity(charId,"chat")，
       不同角色可能绑定不同马甲；这里把所有身份都映射到 user:me，保证无论宿主选哪个都能命中。 */
    function pushIdentity(list, o) {
      if (!o || typeof o !== "object") return;
      var nm = o.name || o.nickname || o.nickName || o.userName || o.displayName || "";
      var av = avatarOf(o);
      if (!nm && !av) return;
      list.push({ id: String(o.id || o.identityId || "me"), name: String(nm || ""), avatar: String(av || "") });
    }
    function readIdentitiesFromStorage() {
      var list = [];
      try {
        var raw = localStorage.getItem(K_IDENT);
        if (raw) {
          var v = JSON.parse(raw);
          if (Array.isArray(v)) v.forEach(function (o) { pushIdentity(list, o); });
          else pushIdentity(list, v);
        }
      } catch (e) {}
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var key = localStorage.key(i) || "";
          if (/character/i.test(key)) continue;
          if (/user|profile|account|identity|me/i.test(key)) {
            var r = localStorage.getItem(key);
            if (!r || (r.charAt(0) !== "[" && r.charAt(0) !== "{")) continue;
            try {
              var o = JSON.parse(r);
              if (Array.isArray(o)) o.forEach(function (x) { pushIdentity(list, x); });
              else pushIdentity(list, o);
            } catch (e) {}
          }
        }
      } catch (e) {}
      var seen = {}, out = [];
      list.forEach(function (it) {
        var k = it.name + "|" + it.avatar;
        if (!seen[k]) { seen[k] = 1; out.push(it); }
      });
      return out;
    }
    function mergeMeProfile(prof) {
      if (!prof || typeof prof !== "object") return;
      var nm = prof.name || prof.nickname || prof.userName || prof.displayName || "";
      var av = avatarOf(prof);
      if (!nm && !av) return;
      state.meIdentities = state.meIdentities || [];
      var exists = state.meIdentities.some(function (it) { return (it.name && it.name === nm) || (it.avatar && it.avatar === av); });
      if (!exists) state.meIdentities.push({ id: String(prof.id || "me"), name: String(nm || ""), avatar: String(av || "") });
      if (!state.me) state.me = { id: "me", name: nm, avatar: av };
      else { if (nm && !state.me.name) state.me.name = nm; if (av && !state.me.avatar) state.me.avatar = av; }
      try { rebuildIndex(); } catch (e) {}
      try { if (state.panelOpen && state.refreshList) state.refreshList(); } catch (e) {}
      scheduleScan();
    }
    function detectMe() {
      var ids = readIdentitiesFromStorage();
      if (ids.length) {
        state.meIdentities = ids;
        var first = ids[0];
        state.me = { id: "me", name: first.name || (state.settings.myName || ""), avatar: first.avatar || "" };
        if (state.settings.myName) state.me.name = state.settings.myName;
        try { rebuildIndex(); } catch (e) {}
        try { if (state.panelOpen && state.refreshList) state.refreshList(); } catch (e) {}
        scheduleScan();
      } else if (state.settings.myName) {
        state.me = state.me || { id: "me", name: state.settings.myName, avatar: "" };
        state.me.name = state.settings.myName;
      }
      // 补充：宿主 AiPhone.user.getProfile 是异步 RPC（可能需要 characterId），成功则合并
      try {
        var A = window.AiPhone || (typeof globalThis !== "undefined" && globalThis.AiPhone);
        if (A && A.user) {
          var p = null;
          try {
            if (typeof A.user.getProfile === "function") p = A.user.getProfile();
            else if (typeof A.user.profile === "function") p = A.user.profile();
            else if (A.user.profile && typeof A.user.profile === "object") p = A.user.profile;
          } catch (e) {}
          if (p && typeof p.then === "function") { p.then(mergeMeProfile).catch(function () {}); }
          else if (p) { mergeMeProfile(p); }
        }
      } catch (e) {}
    }

    /* 从当前页面 DOM 兜底识别“我”的昵称（身份存储读不到时，让面板“我的”行也能显示名字） */
    function detectMeNameFromDom() {
      try {
        if (state.me && state.me.name && state.me.name !== "我") return;
        var nm = "";
        var mp = document.querySelector(".user-profile-page-root");
        if (mp) {
          var t = mp.querySelector(".ts-22,[class*='font-bold']");
          if (t) nm = (t.textContent || "").trim();
        }
        if (!nm) {
          var fp = document.querySelector(".feed-profile-name");
          if (fp) nm = (fp.textContent || "").trim();
        }
        if (!nm) {
          var meImg = document.querySelector('img[alt="Me"]');
          if (meImg) {
            var box = meImg.closest(".chat-msg-wrapper,[class*='chat-msg']");
            if (box) {
              var un = box.querySelector("[class*='user-name'],[class*='msg-name'],[class*='chat-msg-name']");
              if (un) nm = (un.textContent || "").trim();
            }
          }
        }
        if (nm && isLikelyName(nm) && nm !== "我" && nm !== "你" && nm.length <= 20) {
          if (!state.me) state.me = { id: "me", name: nm, avatar: "" };
          else if (!state.me.name || state.me.name === "我") state.me.name = nm;
          var exists = (state.meIdentities || []).some(function (it) { return it.name === nm; });
          if (!exists) state.meIdentities.push({ id: "me-dom", name: nm, avatar: "" });
          try { rebuildIndex(); } catch (e) {}
          try { if (state.panelOpen && state.refreshList) state.refreshList(); } catch (e) {}
        }
      } catch (e) {}
    }

    /* ---------- 数据索引 ---------- */
    function rebuildIndex() {
      var idx = { srcMap: {}, nameMap: {}, chars: [], contacts: [], sessions: [], charContacts: {} };
      function finish() { try { buildIndexMaps(idx); state.index = idx; } catch (e) {} }
      try {
        var cs = ctx.data.characters.list();
        if (Array.isArray(cs)) idx.chars = cs;
        else if (cs && typeof cs.then === "function") cs.then(function (a) { idx.chars = a || []; finish(); }).catch(function () {});
      } catch (e) { idx.chars = []; }
      try {
        var ct = ctx.data.contacts.list();
        if (Array.isArray(ct)) idx.contacts = ct;
        else if (ct && typeof ct.then === "function") ct.then(function (a) { idx.contacts = a || []; finish(); }).catch(function () {});
      } catch (e) { idx.contacts = []; }
      try {
        var ss = ctx.data.sessions.list();
        if (Array.isArray(ss)) idx.sessions = ss;
        else if (ss && typeof ss.then === "function") ss.then(function (a) { idx.sessions = a || []; finish(); }).catch(function () {});
      } catch (e) { idx.sessions = []; }
      finish();
    }

    function buildIndexMaps(idx) {
      function addSrc(src, key, name, kind, id) {
        if (!src || !key) return;
        srcKeyList(src).forEach(function (k) {
          var h = k.slice(4);
          if (!idx.srcMap[h]) idx.srcMap[h] = { key: key, name: name || "", kind: kind || "", id: id || "" };
        });
      }
      idx.charContacts = {};
      idx.chars.forEach(function (c) {
        if (!c || !c.id) return;
        var key = "char:" + c.id;
        addSrc(avatarOf(c), key, c.name, "char", c.id);
        if (c.name && !idx.nameMap[c.name]) idx.nameMap[c.name] = key;
      });
      idx.contacts.forEach(function (c) {
        if (!c || !c.id) return;
        var key = "contact:" + c.id;
        var nm = nameOf(c);
        addSrc(avatarOf(c), key, nm, "contact", c.id);
        if (c.characterId) {
          addSrc(avatarOf(c), "char:" + c.characterId, nm, "char", c.characterId);
          if (!idx.charContacts[c.characterId]) idx.charContacts[c.characterId] = [];
          idx.charContacts[c.characterId].push(c);
        }
        if (nm && !idx.nameMap[nm]) idx.nameMap[nm] = key;
      });
      // 注意：不再为群会话建立 group 身份（群头像保持宿主的成员拼接，不做整群替换）
      // “我”：所有身份的昵称 / 头像都映射到 user:me
      (state.meIdentities || []).forEach(function (it) {
        if (it.name && !idx.nameMap[it.name]) idx.nameMap[it.name] = "user:me";
        if (it.avatar) addSrc(it.avatar, "user:me", it.name || "我", "user", "me");
      });
      if (state.me && state.me.name && !idx.nameMap[state.me.name]) idx.nameMap[state.me.name] = "user:me";
      if (state.settings && state.settings.myName && !idx.nameMap[state.settings.myName]) idx.nameMap[state.settings.myName] = "user:me";
    }

    /* ---------- React fiber 防御性识别 ---------- */
    function fiberOf(el) {
      try {
        var keys = Object.keys(el);
        for (var i = 0; i < keys.length; i++) {
          if (keys[i].indexOf("__reactFiber$") === 0 || keys[i].indexOf("__reactInternalInstance$") === 0) return el[keys[i]];
        }
      } catch (e) {}
      return null;
    }
    function pickObj(o) {
      if (!o || typeof o !== "object") return null;
      var id = null;
      var idKeys = ["id", "characterId", "userId", "accountId", "authorId", "contactId", "sessionId", "memberId", "peerId", "ownerId", "profileId"];
      for (var ii = 0; ii < idKeys.length; ii++) {
        if (o[idKeys[ii]] != null && o[idKeys[ii]] !== "") { id = o[idKeys[ii]]; break; }
      }
      var name = o.name || o.nickname || o.nickName || o.displayName || o.authorName || o.userName ||
        o.memberName || o.peerName || o.ownerName || "";
      var av = o.avatar || o.avatarUrl || o.avatarDataUrl || o.headImg || o.headImage || o.photo || o.avatar_url || o.icon || "";
      var kind = "";
      if (o.isMe === true || o.me === true || o.currentUser || o.isSelf) kind = "user";
      else if (o.characterId) kind = "char";
      else if (o.userId || o.accountId || o.ownerId) kind = "user";
      else if (o.contactId || o.memberId || o.peerId) kind = "contact";
      if (id == null && !(name && av)) return null;
      return { id: id == null ? "" : String(id), name: String(name || ""), avatar: String(av || ""), kind: kind };
    }
    function fiberInfo(el) {
      try {
        var f = fiberOf(el);
        if (!f) return null;
        var seen = new Set();
        for (var d = 0; f && d < 18; d++, f = f.return) {
          if (seen.has(f)) break; seen.add(f);
          var p = f.memoizedProps;
          if (p && typeof p === "object") {
            var cands = [p.character, p.contact, p.user, p.author, p.member, p.sender, p.peer,
              p.me, p.self, p.currentUser, p.userProfile, p.userInfo, p.authorInfo, p.memberInfo,
              p.peerInfo, p.account, p.profile, p.profileData, p.avatarInfo, p.item, p.entity,
              p.data, p.avatarData, p.session, p.message, p.msg, p.post, p.moment, p.owner, p.target, p.friend, p.buddy];
            for (var i = 0; i < cands.length; i++) {
              var hit = pickObj(cands[i]);
              if (hit) return hit;
            }
            var self = pickObj(p);
            if (self) return self;
          }
        }
      } catch (e) {}
      return null;
    }

    function isLikelyName(t) {
      if (!t) return false;
      t = String(t).trim();
      if (t.length < 1 || t.length > 20) return false;
      if (/^\d+$/.test(t)) return false;
      if (/(分钟|小时|天前|刚刚|昨天|前天|在线|离线|正在输入|条消息|未读|发送|收到|搜索|取消|确定|保存|更换|还原|头像|朋友圈|群聊|聊天|我的|设置|群主|管理员)/.test(t)) return false;
      return /[\u4e00-\u9fa5A-Za-z]/.test(t);
    }

    /* 判断一个 img 是否处于“多图拼接头像容器”（如群会话列表的 2×2 成员头像宫格）。
       拼接容器内的每个格子只代表一个成员，不能向上取到群名/会话名，否则会被误判成群身份。 */
    function mosaicAncestor(img) {
      if (!img || img.tagName !== "IMG") return null;
      var node = img.parentElement;
      for (var up = 0; node && up < 5; up++, node = node.parentElement) {
        if (node.nodeType !== 1) break;
        var cls = (typeof node.className === "string") ? node.className : "";
        var isAvatarCls = /avatar|head|portrait/i.test(cls);
        var isGrid = /grid-cols-2|grid-rows-2|grid-cols-3|mosaic|group-avatar/i.test(cls);
        if (isAvatarCls || isGrid) {
          var n = node.querySelectorAll("img:not(.ac-ov-img)").length;
          if (n >= 2 || isGrid) return node;
          return null; // 最近的是单头像框，不是拼接
        }
      }
      return null;
    }

    /* 宫格内某个成员格是否被外部插件隐藏（display/visibility/透明/零尺寸）。
       只看 img 自身与直接格子父级，不向上看宫格容器——整页切走时容器隐藏不算“格被藏”。 */
    function mosaicCellHidden(im) {
      if (!im) return true;
      var cs = null;
      try { cs = getComputedStyle(im); } catch (e) {}
      if (cs && (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0)) return true;
      var cell = im.parentElement;
      if (cell && cell.nodeType === 1) {
        var ccs = null;
        try { ccs = getComputedStyle(cell); } catch (e) {}
        if (ccs && (ccs.display === "none" || ccs.visibility === "hidden" || parseFloat(ccs.opacity) === 0)) return true;
        if (cell.offsetWidth === 0 && cell.offsetHeight === 0) return true;
      }
      return false;
    }

    /* 宫格内单个成员格的精确身份候选：只认该格自身 src 反查 / data-* / 格内名字，
       绝不按“第几个格子”猜身份（第三方插件可能隐藏、重排或移除宫格成员）。 */
    function mosaicCellKeys(im, box) {
      var keys = [];
      function push(k) { if (k && keys.indexOf(k) < 0) keys.push(k); }
      var src = im.getAttribute("data-ac-orig") || im.currentSrc || im.src || "";
      srcKeyList(src).forEach(function (k) {
        var hit = state.index.srcMap[k.slice(4)];
        if (hit) push(hit.key);
        push(k);
      });
      try {
        var cell = im.parentElement;
        [im, cell].forEach(function (node) {
          var ds = node && node.dataset ? node.dataset : {};
          [["characterId", "char"], ["charId", "char"], ["contactId", "contact"],
           ["userId", "user"], ["memberId", "contact"], ["authorId", "user"]].forEach(function (dp) {
            var v = ds[dp[0]];
            if (v != null && v !== "") push(dp[1] + ":" + v);
          });
        });
      } catch (e) {}
      var nm = nearbyName(im, box);
      if (nm) {
        var mapped = state.index.nameMap[nm];
        if (mapped) push(mapped);
        push("name:" + nm);
      }
      return keys;
    }

    function nearbyName(startEl, mosaicBox) {
      try {
        // 拼接格子：只在当前格子（img 直接父级）内找名字，绝不向上取群名 / 会话名
        if (mosaicBox) {
          var cell = (startEl && startEl.tagName === "IMG") ? startEl.parentElement : startEl;
          if (cell) {
            var t0 = (cell.textContent || "").trim();
            if (isLikelyName(t0)) return t0.slice(0, 24);
            var sub = cell.querySelectorAll ? cell.querySelectorAll("span,div,p,a,b,strong") : [];
            for (var s = 0; s < sub.length; s++) {
              if (sub[s].children && sub[s].children.length > 1) continue;
              var tx = (sub[s].textContent || "").trim();
              if (isLikelyName(tx)) return tx.slice(0, 24);
            }
          }
          return "";
        }
        var sel = ".chat-contact-name,.chat-msg-name,.feed-post-author-name,.feed-profile-name," +
          ".feed-profile-nickname,.chat-contact-card-name,.cp-name-badge,.wg-ms-name,.wg-sp-username," +
          ".chat-group-name,.group-member-name,.feed-comment-author,.my-profile-name,.profile-name," +
          ".user-name,.nickname,.author-name,.member-name,.avatar-name,.avatar-nickname," +
          ".chat-contact-nickname,.group-member-nickname,[class*='author-name'],[class*='nickname']," +
          "[class*='user-name'],[class*='member-name'],[class*='profile-name']";
        var container = startEl;
        for (var up = 0; container && up < 5; up++, container = container.parentElement) {
          var hits = container.querySelectorAll ? container.querySelectorAll(sel) : [];
          for (var i = 0; i < hits.length; i++) {
            var t = (hits[i].textContent || "").trim();
            if (isLikelyName(t)) return t.slice(0, 24);
          }
        }
        var p = startEl;
        for (var u = 0; p && u < 4; u++, p = p.parentElement) {
          var cand = p.querySelectorAll ? p.querySelectorAll("span,div,p,a,b,strong") : [];
          var best = "";
          for (var j = 0; j < cand.length; j++) {
            var el = cand[j];
            if (el.children && el.children.length > 1) continue;
            var tx2 = (el.textContent || "").trim();
            if (isLikelyName(tx2) && (!best || tx2.length < best.length)) best = tx2;
          }
          if (best) return best;
        }
      } catch (e) {}
      return "";
    }

    /* 角色卡档案 / 编辑 / 历史版本界面：不覆盖，避免动到角色卡本身 */
    /* 表情 / 贴纸 / 特效 / 颜文字选择面板：里面的缩略图是表情素材，不是任何角色头像，
       绝不能被全局替换（否则一整排表情都会变成当前聊天对象的脸）。
       宿主当前版本结构：面板根 h-[220px] flex flex-col，顶部 tab 用 .emoji-category-pill
       （贴纸包名/“特效”），下方 grid grid-cols-4/5/8，贴纸 img 为 w-9 h-9 object-contain。 */
    function inEmojiStickerPanel(el) {
      try {
        if (!el || !el.closest) return false;
        // 1) 语义 class 直接命中：sticker/emoji/kaomoji/meme 不会出现在头像 class 上，
        //    宽泛匹配可一次覆盖大面板(vT)、输入联想横条(.sticker-search-suggest)、最近/预览、贴纸消息等；
        //    face/expression 只匹配精确面板名，避免误伤 interface 等含 "face" 子串的 class
        if (el.closest('[class*="sticker"],[class*="emoji"],[class*="kaomoji"],[class*="meme"],' +
          '[class*="expression-panel"],[class*="face-panel"],[class*="face-picker"]')) return true;
        // 2) 宿主结构特征：向上找“固定高度的面板根”，其内含表情分类 tab 与一排缩略图
        var node = el;
        for (var up = 0; node && up < 12; up++, node = node.parentElement) {
          if (node.nodeType !== 1) break;
          var cls = (typeof node.className === "string") ? node.className : "";
          var looksLikePanelRoot = /h-\[220px\]|max-h-\[220px\]|h-\[2[0-9][0-9]px\]/.test(cls) ||
            /sticker|emoji|kaomoji|expression|face-picker|meme/i.test(cls);
          if (looksLikePanelRoot && node.querySelector && node.querySelector(".emoji-category-pill")) {
            var imgs = node.querySelectorAll("img");
            if (imgs.length >= 4) return true;
          }
        }
      } catch (e) {}
      return false;
    }

    // 朋友圈顶部封面背景大图 / 各类 banner 背景：整张背景图不是头像，绝不能替换（v2.5.9 修复背景图被换成头像）
    function isCoverLike(el) {
      if (!el || el.nodeType !== 1) return false;
      try {
        var cls = (typeof el.className === "string") ? el.className : "";
        if (/avatar/i.test(cls)) return false; // 头像自身（如 feed-profile-avatar-image）不排除
        if (/feed-cover|profile-cover|cover-image|cover-bg|cover-photo|cover-pic|cover-img|header-bg|profile-bg|banner-bg|page-bg|top-bg|story-cover/i.test(cls)) return true;
        if (el.tagName === "IMG") {
          // 大尺寸封面/配图且不在任何头像容器内 → 背景/配图，不替换（正常头像均 <200px 或位于 avatar 容器内）
          var w = el.clientWidth || el.width || 0, h = el.clientHeight || el.height || 0;
          if (w >= 200 && h >= 120 && !(el.closest && el.closest('[class*="avatar"]'))) return true;
        }
      } catch (e) {}
      return false;
    }

    // 元素当前是否真实可见：只挡 display:none / visibility:hidden 的缓存路由页（不做视口相交判断，
    // 避免长页面/滚动后下方或滚出视口的信息卡被误判；transform 离屏属边缘情况，由朋友圈硬排除等兜底）
    function isVisibleEl(el) {
      if (!el || !el.getBoundingClientRect) return false;
      try {
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        var p = el;
        for (var i = 0; i < 10 && p; i++, p = p.parentElement) {
          var cs = getComputedStyle(p);
          if (cs.display === "none" || cs.visibility === "hidden") return false;
        }
        return true;
      } catch (e) { return false; }
    }

    // 朋友圈动态/评论/资料头里的配图、九宫格、视频封面等内容媒体：不是头像，绝不替换（v2.5.10 修复动态配图被换成头像）
    function isContentMediaImage(el) {
      if (!el || el.nodeType !== 1 || el.tagName !== "IMG") return false;
      try {
        // 明确是头像（在 avatar 容器内 / 自身 class 含 avatar / alt 为头像语义）→ 放行
        if (el.closest && el.closest('[class*="avatar"]')) return false;
        if (/avatar/i.test(el.className || "")) return false;
        if (/^(user avatar|me|self|myself|current user|currentuser|我|我的|本人|自己|当前用户)$/i.test((el.alt || "").trim())) return false;
        // 朋友圈内容流内的非头像 img 一律视为配图/媒体
        if (el.closest && el.closest(".feed-post,.feed-comment,.feed-profile,.feed-moment,.feed-circle,.moments")) return true;
      } catch (e) {}
      return false;
    }

    function isExcluded(el) {
      if (!el || !el.closest) return false;
      if (isCoverLike(el)) return true;
      if (isContentMediaImage(el)) return true;
      if (el.closest("[data-ac-ui]")) return true;
      if (inEmojiStickerPanel(el)) return true;
      if (el.closest('[class*="char-archive"],[class*="character-library"],[class*="char-library"],' +
        '[class*="character-editor"],[class*="char-editor"],[class*="character-manage"],[class*="char-manage"],' +
        '[class*="char-polaroid"],[class*="char-flipper"],' +
        '[class*="ui-config-card"],' +
        '[aria-label="编辑角色卡"],[aria-label="保存角色卡"],[aria-label="角色卡历史版本"]')) return true;
      return false;
    }

    /* ---------- 微信风“我”tab 主页识别（真机新版顶部信息卡：圆角方头像 + 微信号 + 状态，
       不再是旧版 .user-profile-page-root 的圆形 User Avatar） ---------- */
    var _meTabCache = { t: 0, val: false };
    function detectMeTab() {
      var now = Date.now();
      if (now - _meTabCache.t < 300) return _meTabCache.val;
      var val = false;
      try {
        var txt = (document.body && (document.body.innerText || document.body.textContent)) || "";
        var hits = 0;
        ["朋友圈互动", "表情包仓储", "外观CSS", "回车发送", "浏览器后台通知", "语音/视频来电振动", "Pay and Services", "Pay & Services"].forEach(function (m) {
          if (txt.indexOf(m) >= 0) hits++;
        });
        // 页面有微信号，且至少出现一个“我”页独有功能项，才认定当前是“我”tab（别人资料页没有这些设置项）
        val = hits >= 1 && /微信号|wxid/i.test(txt);
      } catch (e) { val = false; }
      _meTabCache.t = now;
      _meTabCache.val = val;
      return val;
    }
    // 判断一个头像元素（img 或头像容器）是否属于“我”的资料/信息卡
    function isMeProfileNode(el) {
      if (!el || el.nodeType !== 1) return false;
      try {
        if (el.tagName === "IMG" && /^User Avatar$/i.test(el.alt || "")) return true;
        if (el.closest && el.closest(".user-profile-page-root")) return true;
        // 朋友圈场景（封面背景/资料头/动态/评论）不走“我”tab 信息卡兜底：
        // 朋友圈头像由 .feed-profile-avatar 与邻近名字等既有锚点处理，避免背景大图被误判成“我”
        if (el.closest && el.closest(".feed-profile,.feed-post,.feed-comment,.feed-moment,.feed-circle,.moments,.feed-cover-bg,.feed-cover-image,[class*='feed-cover']")) return false;
        var img = el.tagName === "IMG" ? el : (el.querySelector ? el.querySelector("img:not(.ac-ov-img)") : null);
        if (img && detectMeTab()) {
          var card = img;
          for (var up = 0; up < 7 && card; up++) {
            card = card.parentElement;
            if (!card) break;
            var t = card.textContent || "";
            if (/微信号|wxid/i.test(t) && t.length < 240) {
              // 别人的资料页也有微信号，但没有“我”页功能项（detectMeTab 已挡），再排除加好友/发消息
              if (/添加到通讯录|发消息|发送消息|添加朋友|添加到朋友/.test(t)) return false;
              // 命中的信息卡必须当前可见，挡住 SPA 缓存/离屏隐藏的“我”页（其文本仍在 innerText 里）
              if (!isVisibleEl(card)) return false;
              return true;
            }
          }
        }
      } catch (e) {}
      return false;
    }

    /* ---------- 识别一个头像元素，返回候选 key 列表 ---------- */
    function resolveTarget(el) {
      if (!el || el.nodeType !== 1) return null;
      if (el.tagName === "IMG" && el.classList && el.classList.contains("ac-ov-img")) return null;
      if (isExcluded(el)) return null;

      var container = el;
      var img = null;
      if (el.tagName === "IMG") {
        img = el;
        container = el.closest('[class*="avatar"]') || el.parentElement || el;
      } else {
        container = el.closest('[class*="avatar"]') || el;
        img = container.querySelector("img:not(.ac-ov-img)");
      }
      if (!container) return null;
      if (isExcluded(container)) return null;

      var mosaicBox = img ? mosaicAncestor(img) : null;
      var keys = [];
      function pushKey(k) { if (k && keys.indexOf(k) < 0) keys.push(k); }
      var name = "", kind = "", id = "", originalSrc = "";

      // 群会话 2×2 成员宫格：每个格子只代表一个成员，严格隔离。
      // 只认格子自身 src 精确反查 / 格子直接 data-* / 格子内名字；
      // 禁止 fiber 上溯到整个宫格容器（会串到群会话 contactId）、禁止 expandKeys 跨成员展开，杜绝“改一个、串两格”。
      if (mosaicBox && img) {
        var allMosaicImgs = Array.prototype.slice.call(mosaicBox.querySelectorAll("img:not(.ac-ov-img)"));
        var boxActive = mosaicBox.offsetWidth > 0 || mosaicBox.offsetHeight > 0;
        // 宫格在布局中、但当前格被其他插件隐藏（如“群聊身份绑定”隐藏无“我”群里的我的头像）→ 不覆盖，避免冲突
        if (boxActive && mosaicCellHidden(img)) return null;
        // 宫格内存在被隐藏的成员格 = 被外部插件改造过：禁用“首格恒为我”的位置兜底，只按各格自身信号识别
        var gridTampered = false;
        if (boxActive) {
          for (var hi = 0; hi < allMosaicImgs.length; hi++) {
            if (mosaicCellHidden(allMosaicImgs[hi])) { gridTampered = true; break; }
          }
        }
        var mKeys = mosaicCellKeys(img, mosaicBox);
        var mName = nearbyName(img, mosaicBox);
        var firstMosaicImg = allMosaicImgs[0] || null;
        if (firstMosaicImg === img) {
          var mHasEntity = mKeys.some(function (k) { return /^(char|contact|user):/.test(k); });
          // “我”在一个宫格里唯一：若另一个格子已被明确识别为 user:me，首格不再兜底，防止重排/串号
          var selfElsewhere = false;
          for (var oi = 0; oi < allMosaicImgs.length; oi++) {
            var otherImg = allMosaicImgs[oi];
            if (otherImg === img) continue;
            if (mosaicCellKeys(otherImg, mosaicBox).indexOf("user:me") >= 0) { selfElsewhere = true; break; }
          }
          // 仅原生规整宫格（无隐藏格、首格可见、首格无实体、宫格内无另一个“我”）才按宿主约定兜底首格=我
          if (!mHasEntity && !gridTampered && !mosaicCellHidden(img) && !selfElsewhere) {
            mKeys.push("user:me");
          }
        }
        if (mKeys.length) {
          return { container: img.parentElement || img, img: img, keys: mKeys, name: mName || "群成员", id: "", kind: "mosaic", originalSrc: img.getAttribute("data-ac-orig") || img.currentSrc || img.src || "", mosaic: true };
        }
        return null;
      }

      // “我”的头像锚点：微信风“我”页 / 聊天右侧我消息(alt=Me) / 朋友圈顶部我的资料头(.feed-profile-avatar)
      var meOverlay = false;
      try {
        var altRaw = img ? (img.alt || "") : "";
        var altIsMe = /^(user avatar|me|self|myself|current user|currentuser|我|我的|本人|自己|当前用户)$/i.test(altRaw.trim());
        var inMePage = (img && img.closest && img.closest(".user-profile-page-root")) ||
                       (container && container.closest && container.closest(".user-profile-page-root"));
        var inFeedProfile = (img && img.closest && img.closest(".feed-profile-avatar")) ||
                            (container && container.closest && container.closest(".feed-profile-avatar"));
        // 真机新版微信风“我”tab 信息卡（圆角方头像 + 微信号），不依赖固定 class/alt
        var inMeProfile = isMeProfileNode(img) || isMeProfileNode(container);
        if (altIsMe || inMePage || inFeedProfile || inMeProfile) pushKey("user:me");
        // “我”页大头像切页会被宿主反复重置 src，改用覆盖层显示，避免先闪原图/拉锯
        if (img && inMeProfile && !mosaicBox) meOverlay = true;
      } catch (e) {}

      // 1) 真实 img 的原始 src（已被替换的用 data-ac-orig），多规范化形式反查索引
      if (img) {
        originalSrc = img.getAttribute("data-ac-orig") || img.currentSrc || img.src || "";
        srcKeyList(originalSrc).forEach(function (k) {
          var h = k.slice(4);
          var hit = state.index.srcMap[h];
          if (hit) { pushKey(hit.key); name = name || hit.name; kind = kind || hit.kind; id = id || hit.id; }
          pushKey(k);
        });
      }

      // 2) DOM data-* / alt / aria-label / title 线索
      try {
        var probe = img || container;
        var ds = (probe && probe.dataset) ? probe.dataset : {};
        var dataPairs = [
          ["characterId", "char"], ["charId", "char"], ["contactId", "contact"],
          ["userId", "user"], ["authorId", "user"], ["memberId", "contact"],
          ["name", null], ["nickname", null], ["userName", null]
        ];
        dataPairs.forEach(function (dp) {
          var v = ds[dp[0]];
          if (v == null || v === "") return;
          if (dp[1]) pushKey(dp[1] + ":" + v);
          else { name = name || String(v); pushKey("name:" + v); }
        });
        ["alt", "ariaLabel", "title"].forEach(function (attr) {
          var v = probe.getAttribute ? probe.getAttribute(attr) : "";
          if (v && isLikelyName(v)) { name = name || v; pushKey("name:" + v); }
        });
      } catch (e) {}

      // 3) React fiber 身份
      var fi = fiberInfo(container) || (img ? fiberInfo(img) : null);
      if (fi) {
        if (fi.kind === "char" && fi.id) pushKey("char:" + fi.id);
        else if (fi.kind === "contact" && fi.id) pushKey("contact:" + fi.id);
        else if (fi.kind === "user") pushKey(fi.id ? "user:" + fi.id : "user:me");
        else if (fi.kind && fi.id) pushKey(fi.kind + ":" + fi.id);
        else if (fi.id) {
          if (state.index.chars.some(function (c) { return String(c.id) === fi.id; })) pushKey("char:" + fi.id);
          else if (state.index.contacts.some(function (c) { return String(c.id) === fi.id; })) pushKey("contact:" + fi.id);
          else pushKey("entity:" + fi.id);
        }
        if (fi.name) { name = name || fi.name; pushKey("name:" + fi.name); }
        if (fi.avatar) srcKeyList(fi.avatar).forEach(pushKey);
      }

      // 4) 邻近显示名（拼接格子不向上取群名）
      if (!name) {
        var nm = nearbyName(img || container, mosaicBox);
        if (nm) {
          name = nm;
          var mapped = state.index.nameMap[nm];
          if (mapped) pushKey(mapped);
          pushKey("name:" + nm);
        }
      } else {
        var mapped2 = state.index.nameMap[name];
        if (mapped2) pushKey(mapped2);
      }

      // 5) 统一展开
      keys = expandKeys(keys, name, originalSrc);
      if (!keys.length && originalSrc) keys = srcKeyList(originalSrc);
      if (!keys.length) return null;
      // 朋友圈社交展示位：已识别为“我”时，user:me 优先于同名角色/联系人，
      // 保证“我”的动态/评论/封面用我的头像，而不是同名角色卡的图
      try {
        if (img && img.closest && img.closest(".feed-post,.feed-comment,.feed-profile,.feed-moment,.feed-circle,.moments")) {
          if (keys.indexOf("user:me") >= 0) {
            keys = ["user:me"].concat(keys.filter(function (k) { return k !== "user:me"; }));
          }
        }
      } catch (e) {}
      return { container: container, img: img, keys: keys, name: name, id: id, kind: kind, originalSrc: originalSrc, meOverlay: meOverlay };
    }

    function findOverride(keys) {
      for (var i = 0; i < keys.length; i++) {
        if (state.overrides[keys[i]]) return { key: keys[i], data: state.overrides[keys[i]] };
      }
      return null;
    }

    /* ---------- “我”页大头像防闪：劫持 src / setAttribute（宿主重置原图也只渲染替换图） ---------- */
    function hijackMeImg(img, url) {
      try {
        if (!img || img.tagName !== "IMG" || !url) return false;
        var desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
        var nativeGet = desc && desc.get, nativeSet = desc && desc.set;
        if (!nativeSet) return false;
        if (!img.__acMeHijack) {
          var st = { url: url, origSrc: "" };
          var origSetAttr = img.setAttribute;
          Object.defineProperty(img, "src", {
            configurable: true, enumerable: true,
            get: function () { return nativeGet.call(img); },
            set: function (v) {
              try { st.origSrc = String(v); } catch (e) {}
              nativeSet.call(img, st.url);
            }
          });
          img.setAttribute = function (name, val) {
            if (String(name).toLowerCase() === "src") {
              try { st.origSrc = String(val); } catch (e) {}
              return origSetAttr.call(img, "src", st.url);
            }
            return origSetAttr.apply(img, arguments);
          };
          img.__acMeHijack = st;
        } else {
          img.__acMeHijack.url = url;
        }
        var curAttr = img.getAttribute("src") || "";
        if (curAttr && curAttr.indexOf("data:image/") !== 0) img.__acMeHijack.origSrc = curAttr;
        if (!img.getAttribute("data-ac-orig")) img.setAttribute("data-ac-orig", img.__acMeHijack.origSrc || "");
        img.setAttribute("data-ac-ov", "1");
        img.setAttribute("data-ac-me-hijack", "1");
        if (curAttr !== url) nativeSet.call(img, url);
        return true;
      } catch (e) { return false; }
    }
    function unhijackMeImg(img) {
      try {
        if (!img || !img.__acMeHijack) return;
        var orig = img.__acMeHijack.origSrc || img.getAttribute("data-ac-orig") || "";
        try { delete img.src; } catch (e) {}
        try { delete img.setAttribute; } catch (e) {}
        img.removeAttribute("data-ac-me-hijack");
        img.removeAttribute("data-ac-me-hide");
        img.removeAttribute("data-ac-ov");
        img.removeAttribute("data-ac-orig");
        try { img.style.opacity = ""; } catch (e) {}
        delete img.__acMeHijack;
        if (orig) { try { img.src = orig; } catch (e) {} }
      } catch (e) {}
    }

    /* ---------- 应用 / 还原单个头像 ---------- */
    function applyElement(t) {
      var ov = findOverride(t.keys);
      var container = t.container, img = t.img;
      if (ov) {
        var url = ov.data;
        if (img && t.meOverlay) {
          // “我”页大头像：劫持 src/setAttribute，宿主切页/重渲染无论怎么重置原图，实际渲染的都是替换图，
          // 从根上防闪；且不向 React 管理的头像框注入子节点（避免被重渲染清除而形成拉锯闪烁）
          var hijackOk = hijackMeImg(img, url);
          if (!hijackOk) {
            // 极端环境劫持失败时兜底：直接改 src
            if (img.getAttribute("data-ac-ov") !== "1") {
              img.setAttribute("data-ac-orig", img.src || "");
              img.setAttribute("data-ac-ov", "1");
            }
            if (img.src !== url) { try { img.src = url; } catch (e) {} }
            try { img.style.objectFit = "cover"; } catch (e) {}
          }
        } else if (img) {
          if (img.getAttribute("data-ac-ov") !== "1") {
            img.setAttribute("data-ac-orig", img.src || "");
            img.setAttribute("data-ac-ov", "1");
          }
          if (img.src !== url) { try { img.src = url; } catch (e) {} }
          try { img.style.objectFit = "cover"; } catch (e) {}
        } else {
          var inj = container.querySelector(":scope > img.ac-ov-img");
          if (!inj) {
            inj = document.createElement("img");
            inj.className = "ac-ov-img";
            inj.setAttribute("data-ac-ui", "1");
            container.appendChild(inj);
          }
          if (inj.src !== url) inj.src = url;
          container.setAttribute("data-ac-ov-box", "1");
          try {
            var cs = getComputedStyle(container);
            if (cs.position === "static") container.style.position = "relative";
            if (cs.overflow === "visible") container.style.overflow = "hidden";
          } catch (e) {}
        }
        if (!img && container.style && container.style.backgroundImage && container.style.backgroundImage !== "none") {
          if (!container.getAttribute("data-ac-orig-bg")) container.setAttribute("data-ac-orig-bg", container.style.backgroundImage);
          container.style.backgroundImage = 'url("' + url + '")';
          container.setAttribute("data-ac-bg", "1");
        }
      } else {
        if (img && img.__acMeHijack) {
          unhijackMeImg(img);
        } else if (img && img.getAttribute("data-ac-ov") === "1") {
          var orig = img.getAttribute("data-ac-orig");
          img.removeAttribute("data-ac-ov");
          img.removeAttribute("data-ac-orig");
          img.removeAttribute("data-ac-me-hide");
          img.removeAttribute("data-ac-me-hijack");
          try { img.style.opacity = ""; } catch (e) {}
          if (orig) { try { img.src = orig; } catch (e) {} }
        }
        if (img && img.parentElement) {
          var meInj = img.parentElement.querySelectorAll(":scope > img.ac-ov-img");
          for (var mi = 0; mi < meInj.length; mi++) { if (meInj[mi].parentNode) meInj[mi].parentNode.removeChild(meInj[mi]); }
        }
        var oldInj = container.querySelector(":scope > img.ac-ov-img");
        if (oldInj) oldInj.remove();
        if (container.getAttribute("data-ac-ov-box") === "1") container.removeAttribute("data-ac-ov-box");
        if (container.getAttribute("data-ac-bg") === "1") {
          var obg = container.getAttribute("data-ac-orig-bg");
          container.removeAttribute("data-ac-bg");
          container.removeAttribute("data-ac-orig-bg");
          if (obg) container.style.backgroundImage = obg;
        }
      }
    }

    function restoreOverrides() {
      try {
        var marked = document.querySelectorAll("[data-ac-ov]");
        for (var i = 0; i < marked.length; i++) {
          var im = marked[i];
          if (im.__acMeHijack) { unhijackMeImg(im); continue; }
          var orig = im.getAttribute("data-ac-orig");
          im.removeAttribute("data-ac-ov"); im.removeAttribute("data-ac-orig");
          im.removeAttribute("data-ac-me-hide"); im.removeAttribute("data-ac-me-hijack");
          try { im.style.opacity = ""; } catch (e) {}
          if (orig) { try { im.src = orig; } catch (e) {} }
        }
        var inj = document.querySelectorAll("img.ac-ov-img");
        for (var j = 0; j < inj.length; j++) { if (inj[j].parentNode) inj[j].parentNode.removeChild(inj[j]); }
        var boxes = document.querySelectorAll("[data-ac-ov-box]");
        for (var k = 0; k < boxes.length; k++) boxes[k].removeAttribute("data-ac-ov-box");
        var bgs = document.querySelectorAll("[data-ac-bg]");
        for (var m = 0; m < bgs.length; m++) {
          var bel = bgs[m], obg = bel.getAttribute("data-ac-orig-bg");
          bel.removeAttribute("data-ac-bg"); bel.removeAttribute("data-ac-orig-bg");
          if (obg) { try { bel.style.backgroundImage = obg; } catch (e) {} }
        }
      } catch (e) {}
    }

    function collectNodes(root) {
      var nodes = [];
      var imgs = (root || document).querySelectorAll ? (root || document).querySelectorAll("img") : [];
      for (var i = 0; i < imgs.length; i++) {
        var im = imgs[i];
        if (im.closest && im.closest("[data-ac-ui]")) continue;
        if (isExcluded(im)) continue;
        // 宿主“我”页头像：旧版靠 alt=User Avatar / .user-profile-page-root；
        // 真机新版微信风信息卡（圆角方头像+微信号）class 不含 avatar，靠 isMeProfileNode 兜底
        if (im.closest('[class*="avatar"]') || /avatar/i.test(im.className || "") || isMeProfileNode(im)) nodes.push(im);
      }
      var boxes = (root || document).querySelectorAll ? (root || document).querySelectorAll('[class*="avatar"]') : [];
      for (var j = 0; j < boxes.length; j++) {
        var b = boxes[j];
        if (b.closest && b.closest("[data-ac-ui]")) continue;
        if (isExcluded(b)) continue;
        if (b.querySelector("img:not(.ac-ov-img)")) continue;
        nodes.push(b);
      }
      return nodes;
    }

    // 自愈：旧版本可能已把朋友圈配图等内容图误换成头像（带 data-ac-ov 标记），
    // 升级后扫描到这类“非头像内容图”立即还原，不必等宿主重渲染
    function recoverMisplacedMedia() {
      try {
        var marked = document.querySelectorAll("img[data-ac-ov]");
        for (var i = 0; i < marked.length; i++) {
          var im = marked[i];
          if (!isContentMediaImage(im)) continue;
          if (im.__acMeHijack) { unhijackMeImg(im); continue; }
          var orig = im.getAttribute("data-ac-orig");
          im.removeAttribute("data-ac-ov");
          im.removeAttribute("data-ac-orig");
          im.removeAttribute("data-ac-me-hide");
          im.removeAttribute("data-ac-me-hijack");
          try { im.style.opacity = ""; } catch (e) {}
          if (orig) { try { im.src = orig; } catch (e) {} }
        }
      } catch (e) {}
    }

    function scanAll() {
      if (state.destroyed) return;
      if (state.settings.enableGlobal === false) { restoreOverrides(); return; }
      try {
        recoverMisplacedMedia();
        var nodes = collectNodes(document);
        var seen = new Set();
        for (var k = 0; k < nodes.length; k++) {
          var n = nodes[k];
          if (seen.has(n)) continue; seen.add(n);
          var t = resolveTarget(n);
          if (t) applyElement(t);
        }
      } catch (e) {}
    }

    /* 增量处理：新增节点在 MutationObserver 回调里同步处理（浏览器绘制前），消除换页“先原图后替换”的闪烁 */
    function processNode(node) {
      if (!node || node.nodeType !== 1) return;
      try {
        if (isExcluded(node)) return;
        var candidates = [];
        // 与 collectNodes 同一闸门：src 变化回调会对任意 img 调 processNode，
        // 必须先过“头像类”判定，避免朋友圈配图/图片消息等内容图被误当头像替换（v2.5.10）
        if (node.matches && node.matches("img")) {
          if (!isExcluded(node) && (node.closest('[class*="avatar"]') || /avatar/i.test(node.className || "") || isMeProfileNode(node))) candidates.push(node);
        } else if (node.matches && node.matches('[class*="avatar"]')) {
          candidates.push(node);
        }
        if (node.querySelectorAll) {
          var imgs = node.querySelectorAll("img");
          for (var i = 0; i < imgs.length; i++) {
            var im = imgs[i];
            if (im.closest && im.closest("[data-ac-ui]")) continue;
            if (isExcluded(im)) continue;
            // 与 collectNodes 对齐：旧版 User Avatar / .user-profile-page-root，
            // 新版微信风“我”tab 信息卡靠 isMeProfileNode（微信号+我页特征）兜底
            if (im.closest('[class*="avatar"]') || /avatar/i.test(im.className || "") || isMeProfileNode(im)) candidates.push(im);
          }
          var boxes = node.querySelectorAll('[class*="avatar"]');
          for (var j = 0; j < boxes.length; j++) {
            var b = boxes[j];
            if (b.closest && b.closest("[data-ac-ui]")) continue;
            if (isExcluded(b)) continue;
            if (b.querySelector("img:not(.ac-ov-img)")) continue;
            candidates.push(b);
          }
        }
        var seen = new Set();
        for (var c = 0; c < candidates.length; c++) {
          var n = candidates[c];
          if (seen.has(n)) continue; seen.add(n);
          var t = resolveTarget(n);
          if (t) applyElement(t);
        }
      } catch (e) {}
    }

    function scheduleScan() {
      if (state.scanTimer) clearTimeout(state.scanTimer);
      state.scanTimer = setTimeout(function () { state.scanTimer = 0; scanAll(); }, 60);
    }

    /* ---------- 悬浮球（可折叠 / 可隐藏） ---------- */
    var ICON_IMG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M21 16.5 15.5 11 5 20"/></svg>';
    var ICON_MINI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1.2-3.6 4-5.2 7-5.2s5.8 1.6 7 5.2"/></svg>';
    var ICON_FOLD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

    function renderFabInner(fab) {
      if (state.fabCollapsed) {
        fab.innerHTML = '<span class="ac-fab-mini">' + ICON_MINI + '</span>';
      } else {
        fab.innerHTML =
          '<span class="ac-fab-ico">' + ICON_IMG + '</span>' +
          '<span class="ac-fab-txt">头像</span>' +
          '<button class="ac-fab-fold" data-act="fold" type="button" aria-label="折叠悬浮球" title="折叠">' + ICON_FOLD + '</button>';
      }
    }
    function createFab() {
      if (state.fab || !document.body) return;
      var fab = document.createElement("div");
      fab.className = "ac-fab" + (state.fabCollapsed ? " is-collapsed" : "");
      fab.setAttribute("data-ac-ui", "1");
      renderFabInner(fab);
      if (state.fabPos && state.fabPos.x != null) {
        fab.style.left = state.fabPos.x + "px";
        fab.style.top = state.fabPos.y + "px";
        fab.style.right = "auto"; fab.style.bottom = "auto";
      }
      var sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false, pid = null;
      fab.addEventListener("pointerdown", function (e) {
        if (e.target.closest && e.target.closest("[data-act=fold]")) return; // 折叠按钮自己处理
        dragging = true; moved = false; pid = e.pointerId;
        var r = fab.getBoundingClientRect();
        ox = r.left; oy = r.top; sx = e.clientX; sy = e.clientY;
        try { fab.setPointerCapture(pid); } catch (err) {}
        e.preventDefault();
      });
      fab.addEventListener("pointermove", function (e) {
        if (!dragging || e.pointerId !== pid) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
        if (moved) {
          var nx = ox + dx, ny = oy + dy;
          var w = fab.offsetWidth || 52, h = fab.offsetHeight || 52;
          nx = clamp(nx, 4, Math.max(4, window.innerWidth - w - 4));
          ny = clamp(ny, 4, Math.max(4, window.innerHeight - h - 4));
          fab.style.left = nx + "px"; fab.style.top = ny + "px";
          fab.style.right = "auto"; fab.style.bottom = "auto";
        }
      });
      function end(e) {
        if (!dragging) return;
        dragging = false;
        try { fab.releasePointerCapture(pid); } catch (err) {}
        if (moved) {
          state.fabPos = { x: parseFloat(fab.style.left) || 0, y: parseFloat(fab.style.top) || 0, collapsed: !!state.fabCollapsed };
          saveFabPos();
        } else if (e.target.closest && e.target.closest("[data-act=fold]")) {
          // 折叠按钮的 click 会处理，这里不动作
        } else {
          if (state.fabCollapsed) setFabCollapsed(false);
          else openPanel();
        }
      }
      fab.addEventListener("pointerup", end);
      fab.addEventListener("pointercancel", end);
      fab.addEventListener("click", function (e) {
        var foldBtn = e.target.closest ? e.target.closest("[data-act=fold]") : null;
        if (foldBtn) { e.stopPropagation(); e.preventDefault(); setFabCollapsed(true); }
      });
      document.body.appendChild(fab);
      state.fab = fab;
    }
    function setFabCollapsed(c) {
      state.fabCollapsed = !!c;
      if (state.fab) {
        state.fab.classList.toggle("is-collapsed", state.fabCollapsed);
        renderFabInner(state.fab);
      }
      saveFabPos();
    }
    function setFabVisible(v) { if (state.fab) state.fab.style.display = v ? "flex" : "none"; }
    function hideFab() {
      state.settings.showFloat = false;
      setFabVisible(false);
      try { ctx.system.settings.set("showFloat", false); } catch (e) {}
      try { sset(K_SET, JSON.stringify(state.settings)); } catch (e) {}
      try { ctx.ui.toast("悬浮球已隐藏，可在插件管理页重新打开"); } catch (e) {}
    }

    function applyHostSettings(all) {
      if (!all || typeof all !== "object") return;
      if (all.showFloat !== undefined && all.showFloat !== null) state.settings.showFloat = all.showFloat !== false;
      if (all.enableGlobal !== undefined && all.enableGlobal !== null) state.settings.enableGlobal = all.enableGlobal !== false;
      if (all.shape) state.settings.shape = all.shape === "square" ? "square" : "circle";
      if (all.outSize) state.settings.outSize = String(all.outSize);
      if (all.myName !== undefined && all.myName !== null) {
        state.settings.myName = String(all.myName);
        if (state.me) state.me.name = state.settings.myName || state.me.name;
        else if (state.settings.myName) state.me = { id: "me", name: state.settings.myName, avatar: "" };
        try { rebuildIndex(); } catch (e) {}
      }
      setFabVisible(state.settings.showFloat !== false);
      scheduleScan();
    }

    /* ---------- 拾取模式 ---------- */
    function startPicking() {
      if (state.picking) return;
      state.picking = true;
      var bar = document.createElement("div");
      bar.className = "ac-pickbar";
      bar.setAttribute("data-ac-ui", "1");
      bar.innerHTML = '<span>点一下要修改的头像（聊天 / 朋友圈 / 群里的个人头像 / 我的主页都行）</span><button type="button" data-act="cancel">取消</button>';
      bar.querySelector("[data-act=cancel]").addEventListener("click", function (e) { e.stopPropagation(); stopPicking(); });
      document.body.appendChild(bar);
      state.pickBar = bar;
      document.addEventListener("pointerdown", onPickPointer, true);
      document.addEventListener("click", onPickClick, true);
      try { ctx.ui.toast("拾取中：点击页面上的头像", { durationMs: 0 }); } catch (e) {}
    }
    function stopPicking() {
      state.picking = false;
      document.removeEventListener("pointerdown", onPickPointer, true);
      document.removeEventListener("click", onPickClick, true);
      if (state.pickBar && state.pickBar.parentNode) state.pickBar.parentNode.removeChild(state.pickBar);
      state.pickBar = null;
    }
    function onPickPointer(e) {
      if (!state.picking) return;
      if (e.target.closest && e.target.closest("[data-ac-ui]")) return;
      e.preventDefault(); e.stopPropagation();
      var el = e.target.closest ? e.target.closest("img,[class*='avatar']") : null;
      if (!el) { try { ctx.ui.toast("请点在头像图片上"); } catch (err) {} return; }
      var info = resolveTarget(el);
      if (!info || !info.keys.length) {
        if (el.tagName === "IMG" && el.src) {
          info = { keys: ["src:" + hashStr(normSrc(el.src))], name: "页面头像", originalSrc: el.src };
        } else {
          try { ctx.ui.toast("没识别到这个头像，换一个或从列表选择"); } catch (err) {}
          return;
        }
      }
      stopPicking();
      state.pendingCrop = { keys: info.keys, name: info.name || "页面头像", avatar: info.originalSrc || "" };
      openPanel();
    }
    function onPickClick(e) {
      if (!state.picking) return;
      if (e.target.closest && e.target.closest("[data-ac-ui]")) return;
      e.preventDefault(); e.stopPropagation();
    }

    /* ---------- 管理面板 ---------- */
    function openPanel() {
      if (state.destroyed) return;
      try {
        ctx.ui.openModal(function (root, api) {
          state.modalClose = api && api.close;
          try {
            root.style.padding = "0";
            root.style.background = "#ffffff";
            root.style.borderRadius = "0";
            root.style.boxShadow = "0 20px 60px rgba(0,0,0,.28)";
            root.style.color = "#111111";
            var acMask = root.parentElement;
            if (acMask && acMask.style) {
              acMask.style.background = "rgba(0,0,0,.45)";
              acMask.style.backdropFilter = "blur(8px)";
              acMask.style.webkitBackdropFilter = "blur(8px)";
            }
          } catch (e) {}
          if (state.pendingCrop) {
            var t = state.pendingCrop; state.pendingCrop = null;
            openCropper(root, t);
          } else {
            renderList(root);
          }
        });
      } catch (e) {
        try { ctx.ui.toast("打开失败：" + (e && e.message ? e.message : e)); } catch (err) {}
      }
    }

    function collectItems() {
      var items = [];
      function add(item) { items.push(item); }

      // 我的头像（固定一行；昵称来自宿主身份数组 / 设置 / 拾取）
      var meName = (state.me && state.me.name) || state.settings.myName || "";
      add({
        keys: expandKeys(["user:me"], meName, (state.me && state.me.avatar) || ""),
        name: "我的头像" + (meName && meName !== "我" ? "（" + meName + "）" : ""),
        sub: "我的", avatar: (state.me && state.me.avatar) || "", kind: "user"
      });

      state.index.chars.forEach(function (c) {
        if (!c || !c.id) return;
        var nm = c.name || "未命名角色";
        add({ keys: expandKeys(["char:" + c.id], nm, avatarOf(c)), name: nm, sub: "角色", avatar: avatarOf(c), kind: "char" });
      });
      state.index.contacts.forEach(function (c) {
        if (!c || !c.id) return;
        // 已关联角色的联系人与该角色是同一个人，合并进“角色”行，列表不重复显示（上传角色头像仍会同步到该联系人）
        var linkedChar = c.characterId && state.index.chars.some(function (x) { return String(x.id) === String(c.characterId); });
        if (linkedChar) return;
        var nm = nameOf(c) || "联系人";
        var base = ["contact:" + c.id];
        if (c.characterId) base.push("char:" + c.characterId);
        add({ keys: expandKeys(base, nm, avatarOf(c)), name: nm, sub: "联系人", avatar: avatarOf(c), kind: "contact" });
      });

      // 别名归并：同一张图写入的多个 key 合并到同一行，保证列表不重复、还原能整组清除
      var usedKeys = {};
      items.forEach(function (it) {
        var ov = findOverride(it.keys);
        if (ov) {
          var data = ov.data;
          Object.keys(state.overrides).forEach(function (k) {
            if (state.overrides[k] === data && it.keys.indexOf(k) < 0) it.keys.push(k);
          });
        }
        it.keys.forEach(function (k) { usedKeys[k] = 1; });
      });

      // 其余自定义身份（朋友圈作者 / 我的主页等无角色 id 的）按图片值聚合
      var groups = {};
      var order = [];
      Object.keys(state.overrides).forEach(function (k) {
        if (usedKeys[k]) return;
        var data = state.overrides[k];
        if (!groups[data]) { groups[data] = { keys: [], name: "", sub: "拾取/其他", avatar: data, kind: "other" }; order.push(data); }
        groups[data].keys.push(k);
        if (!groups[data].name) {
          if (k.indexOf("name:") === 0) groups[data].name = k.slice(5);
          else if (k.indexOf("user:") === 0) groups[data].name = "我的 / 账号头像";
          else if (k.indexOf("entity:") === 0) groups[data].name = "其他身份";
          else if (k.indexOf("src:") === 0) groups[data].name = "拾取的头像";
          else groups[data].name = "其他头像";
        }
      });
      order.forEach(function (data) { add(groups[data]); });
      return items;
    }

    function renderList(root) {
      state.panelOpen = true; state.view = "list";
      state.refreshList = function () {
        try { if (state.view === "list" && root.isConnected) renderList(root); } catch (e) {}
      };
      var items = collectItems();
      var html =
        '<div class="ac-panel" data-ac-ui>' +
          '<div class="ac-head"><div class="ac-title">白描-头像替换插件 <span class="ac-badge">不改角色卡</span></div>' +
          '<button class="ac-x" data-act="close" type="button">×</button></div>' +
          '<ul class="ac-feats">' +
            '<li class="ac-feat"><span class="ac-feat-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span><b>上传一次</b>，聊天、朋友圈、群聊个人头像、我的主页自动同步</span></li>' +
            '<li class="ac-feat"><span class="ac-feat-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span><b>只换显示</b>，不写入角色卡，随时可还原</span></li>' +
            '<li class="ac-feat"><span class="ac-feat-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span><b>圆形 / 方形</b>裁剪，可缩放、拖动调整</span></li>' +
            '<li class="ac-feat"><span class="ac-feat-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span><span>群列表保持<b>成员拼接</b>，群内个人头像同步</span></li>' +
          '</ul>' +
          '<div class="ac-actions ac-actions-main">' +
            '<button class="ac-btn ac-btn-primary ac-btn-grow" data-act="pick" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h2.8l1.4-2.1h7.6l1.4 2.1H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.6" r="3.1"/></svg>拾取页面头像</button>' +
            '<button class="ac-btn ac-btn-icon" data-act="refresh" type="button" title="刷新列表" aria-label="刷新列表"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.2h-4.2"/></svg></button>' +
          '</div>' +
          '<div class="ac-actions ac-actions-sub">' +
            '<button class="ac-btn ac-btn-toggle' + (state.settings.showFloat === false ? ' is-show' : '') + '" data-act="togglefab" type="button">' + (state.settings.showFloat === false ? '显示右下角悬浮球' : '折叠悬浮球') + '</button>' +
          '</div>' +
          '<input class="ac-search" data-role="search" placeholder="搜索角色 / 联系人…" type="text">' +
          '<div class="ac-list" data-role="list"></div>' +
        '</div>';
      root.innerHTML = html;

      var listEl = root.querySelector('[data-role=list]');
      var searchEl = root.querySelector('[data-role=search]');

      function rowHtml(it) {
        var ov = findOverride(it.keys);
        var src = ov ? ov.data : it.avatar;
        var fb = escapeHtml((it.name || "?").slice(0, 1));
        var custom = !!ov;
        return '<div class="ac-row" data-keys=\'' + escapeHtml(JSON.stringify(it.keys)) + '\' data-name="' + escapeHtml(it.name) + '">' +
          '<div class="ac-thumb">' +
            '<span class="ac-thumb-fb">' + fb + '</span>' +
            (src ? '<img alt="" src="' + escapeHtml(src) + '">' : '') +
          '</div>' +
          '<div class="ac-row-main"><div class="ac-row-name">' + escapeHtml(it.name) + '</div>' +
          '<div class="ac-row-sub' + (custom ? ' is-custom' : '') + '">' + escapeHtml(it.sub) + (custom ? " · 已自定义" : " · 默认") + '</div></div>' +
          '<div class="ac-row-actions">' +
            '<button class="ac-btn ac-btn-sm ac-btn-primary" data-act="edit" type="button">更换</button>' +
            '<button class="ac-btn ac-btn-sm ac-btn-ghost" data-act="reset" type="button">还原</button>' +
          '</div></div>';
      }
      function paint(filter) {
        var f = (filter || "").trim().toLowerCase();
        var groups = { "我的": [], "角色": [], "联系人": [], "拾取/其他": [] };
        items.forEach(function (it) {
          if (f && it.name.toLowerCase().indexOf(f) < 0) return;
          var g = it.sub === "我的" ? "我的"
            : (it.sub === "角色" ? "角色"
            : (it.sub === "联系人" ? "联系人" : "拾取/其他"));
          groups[g].push(it);
        });
        var out = "";
        Object.keys(groups).forEach(function (g) {
          if (!groups[g].length) return;
          out += '<div class="ac-group-title' + (g === "我的" ? " is-me" : "") + '">' + g + "（" + groups[g].length + "）</div>";
          out += groups[g].map(rowHtml).join("");
        });
        listEl.innerHTML = out || '<div class="ac-empty">没有匹配的头像身份<br>可点上方“拾取页面头像”直接选择</div>';
      }
      paint("");

      searchEl.addEventListener("input", function () { paint(searchEl.value); });
      listEl.addEventListener("error", function (e) {
        if (e.target && e.target.tagName === "IMG") e.target.style.display = "none";
      }, true);

      root.querySelector('[data-act=close]').addEventListener("click", function () { if (state.modalClose) state.modalClose(); });
      root.querySelector('[data-act=refresh]').addEventListener("click", function () { rebuildIndex(); renderList(root); });
      var toggleFabBtn = root.querySelector('[data-act=togglefab]');
      if (toggleFabBtn) toggleFabBtn.addEventListener("click", function () {
        if (state.settings.showFloat === false) {
          state.settings.showFloat = true;
          try { ctx.system.settings.set("showFloat", true); } catch (e) {}
          try { sset(K_SET, JSON.stringify(state.settings)); } catch (e) {}
          if (!state.fab) { try { createFab(); } catch (e) {} }
          setFabVisible(true);
          try { ctx.ui.toast("悬浮球已显示在右下角"); } catch (e) {}
          if (state.modalClose) state.modalClose();
        } else {
          // 折叠成常驻小球（不彻底隐藏，避免找不到重新打开的入口）
          try { setFabCollapsed(true); } catch (e) {}
          if (state.modalClose) state.modalClose();
          try { ctx.ui.toast("已折叠，点右下角小球可展开"); } catch (e) {}
        }
      });
      root.querySelector('[data-act=pick]').addEventListener("click", function () {
        if (state.modalClose) state.modalClose();
        setTimeout(startPicking, 60);
      });

      listEl.addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("[data-act]") : null;
        if (!btn) return;
        var row = btn.closest(".ac-row");
        if (!row) return;
        var keys, name;
        try { keys = JSON.parse(row.getAttribute("data-keys") || "[]"); } catch (err) { keys = []; }
        name = row.getAttribute("data-name") || "";
        var act = btn.getAttribute("data-act");
        if (act === "edit") {
          var ov = findOverride(keys);
          var avatar = ov ? ov.data : "";
          if (!avatar) {
            var it = items.filter(function (x) { return x.keys.join("|") === keys.join("|"); })[0];
            avatar = it ? it.avatar : "";
          }
          openCropper(root, { keys: keys, name: name, avatar: avatar });
        } else if (act === "reset") {
          keys.forEach(function (k) { delete state.overrides[k]; });
          saveOverrides();
          scanAll();
          try { ctx.ui.toast("已恢复默认头像"); } catch (err) {}
          renderList(root);
        }
      });
    }

    /* ---------- 裁剪器 ---------- */
    function openCropper(root, target) {
      state.view = "crop";
      var crop = {
        keys: target.keys || [],
        name: target.name || "头像",
        avatar: target.avatar || "",
        img: null, natW: 0, natH: 0,
        zoom: 1, tx: 0, ty: 0,
        shape: state.settings.shape === "square" ? "square" : "circle",
        view: 320,
        pointers: {}, pinchDist: 0, pinchZoom: 1, dragX: 0, dragY: 0, dragTx: 0, dragTy: 0
      };

      root.innerHTML =
        '<div class="ac-panel ac-crop" data-ac-ui>' +
          '<div class="ac-head"><button class="ac-back" data-act="back" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>返回</button>' +
          '<div class="ac-title" style="font-size:15px;">更换头像 · <span data-role="cname"></span></div></div>' +
          '<div class="ac-stage-wrap"><div class="ac-stage ac-shape-' + crop.shape + '" data-role="stage">' +
            '<img class="ac-stage-img" data-role="img" alt="">' +
            '<div class="ac-stage-empty" data-role="empty">请选择图片</div>' +
          '</div></div>' +
          '<div class="ac-shape">' +
            '<button class="ac-seg' + (crop.shape === "circle" ? " active" : "") + '" data-shape="circle" type="button">圆形</button>' +
            '<button class="ac-seg' + (crop.shape === "square" ? " active" : "") + '" data-shape="square" type="button">方形</button>' +
          '</div>' +
          '<div class="ac-zoom"><span>缩放</span><input type="range" min="1" max="3" step="0.01" value="1" data-role="zoom"></div>' +
          '<div class="ac-actions">' +
            '<button class="ac-btn" data-act="choose" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M21 16.5 15.5 11 5 20"/></svg>选择图片</button>' +
            '<button class="ac-btn ac-btn-primary" data-act="save" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.6l4.3 4.3L19 7.2"/></svg>保存并应用</button>' +
          '</div>' +
          '<input type="file" accept="image/*" hidden data-role="file">' +
          '<div class="ac-tip">拖动移动 · 滚轮 / 双指捏合 / 滑块缩放。圆形输出透明底 PNG，方形输出白底 JPG。</div>' +
        '</div>';

      root.querySelector('[data-role=cname]').textContent = crop.name;
      var stage = root.querySelector('[data-role=stage]');
      var imgEl = root.querySelector('[data-role=img]');
      var emptyEl = root.querySelector('[data-role=empty]');
      var zoomEl = root.querySelector('[data-role=zoom]');
      var fileEl = root.querySelector('[data-role=file]');

      try {
        var w = root.clientWidth || 360;
        crop.view = Math.max(220, Math.min(340, w - 40));
        stage.style.width = crop.view + "px";
        stage.style.height = crop.view + "px";
        var cw = stage.clientWidth;
        if (cw && cw > 0 && Math.abs(cw - crop.view) > 1) {
          crop.view = cw;
          stage.style.width = crop.view + "px";
          stage.style.height = crop.view + "px";
        }
      } catch (e) {}

      function renderTransform() {
        if (!crop.img) return;
        var g = cropGeometry(crop.natW, crop.natH, crop.view, crop.zoom, crop.tx, crop.ty);
        crop.tx = g.tx; crop.ty = g.ty;
        imgEl.style.width = g.dispW + "px";
        imgEl.style.height = g.dispH + "px";
        imgEl.style.transform = "translate(-50%,-50%) translate(" + g.tx + "px," + g.ty + "px)";
      }
      function setZoom(z) {
        crop.zoom = clamp(z, 1, 3);
        zoomEl.value = String(crop.zoom);
        renderTransform();
      }
      function loadImage(src) {
        if (!src) return;
        var im = new Image();
        im.onload = function () {
          crop.img = im; crop.natW = im.naturalWidth || im.width; crop.natH = im.naturalHeight || im.height;
          crop.zoom = 1; crop.tx = 0; crop.ty = 0;
          imgEl.src = src;
          imgEl.style.display = "block";
          emptyEl.style.display = "none";
          zoomEl.value = "1";
          renderTransform();
        };
        im.onerror = function () { try { ctx.ui.toast("图片读取失败，请换一张"); } catch (e) {} };
        im.src = src;
      }

      if (target.avatar) loadImage(target.avatar);

      root.querySelector('[data-act=back]').addEventListener("click", function () { renderList(root); });
      root.querySelector('[data-act=choose]').addEventListener("click", function () { fileEl.click(); });
      fileEl.addEventListener("change", function () {
        var f = fileEl.files && fileEl.files[0];
        if (!f) return;
        if (!/^image\//.test(f.type)) { try { ctx.ui.toast("请选择图片文件"); } catch (e) {} return; }
        var rd = new FileReader();
        rd.onload = function () { loadImage(rd.result); };
        rd.onerror = function () { try { ctx.ui.toast("图片读取失败"); } catch (e) {} };
        rd.readAsDataURL(f);
        fileEl.value = "";
      });
      var shapeBtns = root.querySelectorAll("[data-shape]");
      Array.prototype.forEach.call(shapeBtns, function (b) {
        b.addEventListener("click", function () {
          crop.shape = b.getAttribute("data-shape");
          Array.prototype.forEach.call(shapeBtns, function (x) { x.classList.toggle("active", x === b); });
          stage.classList.toggle("ac-shape-circle", crop.shape === "circle");
          stage.classList.toggle("ac-shape-square", crop.shape === "square");
        });
      });
      zoomEl.addEventListener("input", function () { setZoom(parseFloat(zoomEl.value) || 1); });

      stage.addEventListener("wheel", function (e) {
        e.preventDefault();
        setZoom(crop.zoom * Math.exp(-e.deltaY * 0.0012));
      }, { passive: false });

      function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
      stage.addEventListener("pointerdown", function (e) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
        crop.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        var ids = Object.keys(crop.pointers);
        if (ids.length === 1) {
          crop.dragX = e.clientX; crop.dragY = e.clientY; crop.dragTx = crop.tx; crop.dragTy = crop.ty;
        } else if (ids.length === 2) {
          crop.pinchDist = dist(crop.pointers[ids[0]], crop.pointers[ids[1]]);
          crop.pinchZoom = crop.zoom;
        }
      });
      stage.addEventListener("pointermove", function (e) {
        if (!crop.pointers[e.pointerId]) return;
        crop.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        var ids = Object.keys(crop.pointers);
        if (ids.length === 1) {
          crop.tx = crop.dragTx + (e.clientX - crop.dragX);
          crop.ty = crop.dragTy + (e.clientY - crop.dragY);
          renderTransform();
        } else if (ids.length === 2 && crop.pinchDist > 0) {
          var d = dist(crop.pointers[ids[0]], crop.pointers[ids[1]]);
          setZoom(crop.pinchZoom * (d / crop.pinchDist));
        }
      });
      function pointerEnd(e) {
        delete crop.pointers[e.pointerId];
        var ids = Object.keys(crop.pointers);
        if (ids.length === 1) {
          crop.dragX = crop.pointers[ids[0]].x; crop.dragY = crop.pointers[ids[0]].y;
          crop.dragTx = crop.tx; crop.dragTy = crop.ty;
        }
      }
      stage.addEventListener("pointerup", pointerEnd);
      stage.addEventListener("pointercancel", pointerEnd);

      root.querySelector('[data-act=save]').addEventListener("click", function () {
        if (!crop.img) { try { ctx.ui.toast("请先选择图片"); } catch (e) {} return; }
        try {
          var out = parseInt(state.settings.outSize || "512", 10) || 512;
          var g = cropGeometry(crop.natW, crop.natH, crop.view, crop.zoom, crop.tx, crop.ty);
          var canvas = document.createElement("canvas");
          canvas.width = out; canvas.height = out;
          var c2 = canvas.getContext("2d");
          if (crop.shape === "circle") {
            c2.clearRect(0, 0, out, out);
            c2.save();
            c2.beginPath();
            c2.arc(out / 2, out / 2, out / 2, 0, Math.PI * 2);
            c2.closePath();
            c2.clip();
            c2.drawImage(crop.img, g.sx, g.sy, g.srcSide, g.srcSide, 0, 0, out, out);
            c2.restore();
          } else {
            c2.fillStyle = "#ffffff";
            c2.fillRect(0, 0, out, out);
            c2.drawImage(crop.img, g.sx, g.sy, g.srcSide, g.srcSide, 0, 0, out, out);
          }
          var dataUrl = crop.shape === "circle" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
          var allKeys = expandKeys(crop.keys, crop.name, crop.avatar || "");
          allKeys.forEach(function (k) { state.overrides[k] = dataUrl; });
          saveOverrides();
          scanAll();
          try { ctx.ui.toast("已保存，聊天 / 朋友圈 / 群里的个人头像 / 我的主页已同步"); } catch (e) {}
          renderList(root);
        } catch (err) {
          var msg = err && err.message ? err.message : String(err);
          if (/security|tainted|cross-origin/i.test(msg)) {
            try { ctx.ui.toast("这张网络图跨域无法裁剪，请先把图片保存到手机再上传"); } catch (e) {}
          } else {
            try { ctx.ui.toast("保存失败：" + msg); } catch (e) {}
          }
        }
      });
    }

    /* 清理 v2.2.x 遗留的“群头像”身份（群头像功能已移除，避免残留行 / 误替换） */
    function cleanupGroupOverrides() {
      try {
        var changed = false;
        Object.keys(state.overrides).forEach(function (k) {
          if (k.indexOf("group:") === 0) { delete state.overrides[k]; changed = true; }
        });
        (state.index.sessions || []).forEach(function (s) {
          if (s && s.isGroup) {
            var gn = s.groupName || s.alias || s.name || "";
            if (gn && state.overrides["name:" + gn]) { delete state.overrides["name:" + gn]; changed = true; }
          }
        });
        if (changed) saveOverrides();
      } catch (e) {}
    }

    /* ---------- 初始化 ---------- */
    function init() {
      try { ctx.ui.injectCSS(CSS); } catch (e) {}

      Promise.all([sget(K_OV), sget(K_POS), sget(K_SET)]).then(function (res) {
        if (state.destroyed) return;
        state.overrides = safeParse(res[0], {});
        state.fabPos = safeParse(res[1], null);
        if (state.fabPos && state.fabPos.collapsed) state.fabCollapsed = true;
        var savedSet = safeParse(res[2], null);
        if (savedSet && typeof savedSet === "object") {
          state.settings.showFloat = savedSet.showFloat !== false;
          state.settings.enableGlobal = savedSet.enableGlobal !== false;
          state.settings.shape = savedSet.shape === "square" ? "square" : "circle";
          state.settings.outSize = String(savedSet.outSize || "512");
          if (savedSet.myName) state.settings.myName = String(savedSet.myName);
        }
        try {
          applyHostSettings({
            showFloat: ctx.system.settings.get("showFloat"),
            enableGlobal: ctx.system.settings.get("enableGlobal"),
            shape: ctx.system.settings.get("shape"),
            outSize: ctx.system.settings.get("outSize"),
            myName: ctx.system.settings.get("myName")
          });
        } catch (e) {}

        rebuildIndex();
        try { detectMe(); } catch (e) {}
        try { setTimeout(detectMeNameFromDom, 900); setTimeout(detectMeNameFromDom, 2600); } catch (e) {}
        setTimeout(cleanupGroupOverrides, 350);
        createFab();
        setFabVisible(state.settings.showFloat !== false);

        // 增量 observer：新增节点同步处理（防换页闪烁），属性变化 rAF 合并
        try {
          state.observer = new MutationObserver(function (muts) {
            for (var i = 0; i < muts.length; i++) {
              var m = muts[i];
              if (m.addedNodes && m.addedNodes.length) {
                for (var j = 0; j < m.addedNodes.length; j++) {
                  var an = m.addedNodes[j];
                  if (an.nodeType === 1) {
                    // 新插入“微信号”信息卡时，立即让“我”tab 判定缓存失效，避免切 tab 后漏识别
                    try {
                      if (an.querySelector && an.querySelector("img") && /微信号|wxid/i.test(an.textContent || "")) _meTabCache.t = 0;
                    } catch (e) {}
                    processNode(an);
                  }
                }
              }
              if (m.type === "attributes" && m.target && m.target.nodeType === 1) {
                // src 被宿主重渲染重置（切页/身份刷新）时，在绘制前的微任务里立即改回，
                // 不等 rAF，避免大头像先闪一帧原图；style/class 变化仅 rAF 合并做增量处理
                if (m.attributeName === "src" && m.target.tagName === "IMG") {
                  try { processNode(m.target); } catch (e) {}
                } else {
                  state.pendingAttr.add(m.target);
                }
              }
            }
            if (state.pendingAttr.size && !state.rafPending) {
              state.rafPending = true;
              requestAnimationFrame(function () {
                state.rafPending = false;
                var targets = Array.from(state.pendingAttr);
                state.pendingAttr.clear();
                targets.forEach(processNode);
              });
            }
          });
          state.observer.observe(document.documentElement || document.body, {
            childList: true, subtree: true, attributes: true, attributeFilter: ["src", "style", "class"]
          });
        } catch (e) {}

        try { ctx.hooks.on("app.ready", function () { rebuildIndex(); try { detectMe(); } catch (e) {} try { detectMeNameFromDom(); } catch (e) {} scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("session.opened", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("message.persisted", function () { scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("plugins.changed", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}

        // SPA 路由切换补监听
        try {
          if (!state.routePatched) {
            state.routePatched = true;
            state._origPush = history.pushState;
            state._origReplace = history.replaceState;
            var fireRoute = function () {
              _meTabCache.t = 0; // 切页后重新判定是否“我”tab，避免缓存旧结果漏识别
              try { rebuildIndex(); } catch (e) {}
              scheduleScan();
              // 切页后宿主异步渲染/重置头像，250ms 后补扫一次，兜住晚到的 DOM
              setTimeout(function () { try { scheduleScan(); } catch (e) {} }, 250);
            };
            history.pushState = function () { var r = state._origPush.apply(this, arguments); fireRoute(); return r; };
            history.replaceState = function () { var r = state._origReplace.apply(this, arguments); fireRoute(); return r; };
            window.addEventListener("popstate", fireRoute);
            state._onPop = fireRoute;
          }
        } catch (e) {}

        state.timers.push(setInterval(function () {
          try { if (!document.hidden) scanAll(); } catch (e) {}
        }, 4000));

        try {
          var un = ctx.system.settings.onChange(function () {
            var a = arguments;
            if (typeof a[0] === "string") {
              var patch = {}; patch[a[0]] = a[1];
              applyHostSettings(patch);
            } else if (a[0] && typeof a[0] === "object") {
              applyHostSettings(a[0]);
            } else {
              try { applyHostSettings(ctx.system.settings.all()); } catch (e2) {}
            }
          });
          if (typeof un === "function") state.unsubSettings = un;
        } catch (e) {}

        scheduleScan();
        state.timers.push(setTimeout(scheduleScan, 300));
        state.timers.push(setTimeout(scheduleScan, 1100));
        try { ctx.ui.toast("头像悬浮球已就绪，点右下角圆球开始"); } catch (e) {}
      }).catch(function () {});

      // 插件管理页设置区入口（悬浮球被关闭后仍可从这里打开；不在聊天标题栏显示）
      try {
        ctx.ui.slot("settings.section", function (el) {
          el.innerHTML = "";
          var wrap = document.createElement("div");
          wrap.style.cssText = "display:flex;flex-direction:column;gap:9px;";
          var bOpen = document.createElement("button");
          bOpen.type = "button";
          bOpen.className = "ac-entry-btn";
          bOpen.innerHTML = ICON_IMG + "打开白描";
          bOpen.addEventListener("click", function () { openPanel(); });
          wrap.appendChild(bOpen);
          var bToggle = document.createElement("button");
          bToggle.type = "button";
          bToggle.className = "ac-entry-btn";
          function paintToggle() {
            var visible = state.settings.showFloat !== false;
            bToggle.innerHTML = visible ? "折叠 / 隐藏右下角悬浮球" : "显示右下角悬浮球";
            bToggle.style.background = visible ? "#ffffff" : "#111111";
            bToggle.style.color = visible ? "#111111" : "#ffffff";
          }
          paintToggle();
          bToggle.addEventListener("click", function () {
            if (state.settings.showFloat === false) {
              state.settings.showFloat = true;
              try { ctx.system.settings.set("showFloat", true); } catch (e) {}
              try { sset(K_SET, JSON.stringify(state.settings)); } catch (e) {}
              if (!state.fab) { try { createFab(); } catch (e) {} }
              setFabVisible(true);
              try { ctx.ui.toast("悬浮球已显示在右下角"); } catch (e) {}
            } else {
              hideFab();
            }
            paintToggle();
          });
          wrap.appendChild(bToggle);
          el.appendChild(wrap);
          return function () { el.innerHTML = ""; };
        });
      } catch (e) {}
    }

    init();

    /* ---------- 清理 ---------- */
    return function cleanup() {
      state.destroyed = true;
      try { if (state.scanTimer) clearTimeout(state.scanTimer); } catch (e) {}
      state.timers.forEach(function (t) { try { clearTimeout(t); } catch (e) {} try { clearInterval(t); } catch (e) {} });
      try { if (state.observer) state.observer.disconnect(); } catch (e) {}
      try {
        if (state.routePatched && state._origPush) {
          history.pushState = state._origPush;
          history.replaceState = state._origReplace;
          if (state._onPop) window.removeEventListener("popstate", state._onPop);
        }
      } catch (e) {}
      try { if (state.unsubSettings) state.unsubSettings(); } catch (e) {}
      try { stopPicking(); } catch (e) {}
      try { if (state.modalClose) state.modalClose(); } catch (e) {}
      try { if (state.fab && state.fab.parentNode) state.fab.parentNode.removeChild(state.fab); } catch (e) {}
      try { restoreOverrides(); } catch (e) {}
    };
  }
};
