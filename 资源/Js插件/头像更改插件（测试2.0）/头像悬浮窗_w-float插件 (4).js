/*
 * 头像悬浮窗 · 全局替换（w-float 小手机插件，apiVersion 1）
 * 作者：容翊
 * 版本：2.3.0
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
  --ac-primary:#8fb0cf; --ac-primary-deep:#6f91b5; --ac-primary-ink:#3f5570;
  --ac-primary-soft:#e7f0f8; --ac-primary-soft-2:#f3f8fc; --ac-primary-line:#d3e2ef;
  --ac-bg:#eaf1f8; --ac-bg-2:#e2ebf4; --ac-card:rgba(255,255,255,.72); --ac-card-solid:#ffffff;
  --ac-text:#3c4f68; --ac-text-2:#7c8ea6; --ac-muted:#a6b5c7;
  --ac-line:rgba(168,190,214,.30); --ac-line-2:rgba(168,190,214,.45);
  --ac-pink:#e2b6c2; --ac-pink-deep:#c98fa0; --ac-violet:#b6add0;
  --ac-radius:22px; --ac-radius-sm:15px;
  --ac-shadow:0 6px 18px rgba(96,128,164,.10);
  --ac-shadow-2:0 12px 30px rgba(96,128,164,.18);
  --ac-shadow-lg:0 26px 70px rgba(58,84,116,.28);
}
/* 悬浮球 */
.ac-fab{position:fixed;right:18px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:2147483000;
  width:58px;height:58px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  background:linear-gradient(150deg,rgba(166,192,216,.96) 0%,rgba(111,145,181,.96) 100%);color:#fff;
  box-shadow:0 12px 28px rgba(94,124,158,.42),inset 0 1px 0 rgba(255,255,255,.55),inset 0 -3px 8px rgba(60,86,116,.22);
  cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC","Microsoft YaHei",sans-serif;line-height:1;
  border:1.5px solid rgba(255,255,255,.8);transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .2s ease,width .22s ease,height .22s ease;}
.ac-fab:hover{box-shadow:0 15px 34px rgba(94,124,158,.52),inset 0 1px 0 rgba(255,255,255,.6);}
.ac-fab:active{transform:scale(.92);}
.ac-fab .ac-fab-ico{display:flex;align-items:center;justify-content:center;}
.ac-fab .ac-fab-ico svg{width:23px;height:23px;}
.ac-fab .ac-fab-txt{font-size:10px;margin-top:1px;font-weight:600;letter-spacing:1px;opacity:.96;}
.ac-fab .ac-fab-mini{display:none;align-items:center;justify-content:center;}
.ac-fab .ac-fab-mini svg{width:20px;height:20px;}
.ac-fab.is-collapsed{width:40px;height:40px;background:linear-gradient(150deg,rgba(196,214,232,.92),rgba(140,168,196,.92));
  box-shadow:0 8px 20px rgba(94,124,158,.34),inset 0 1px 0 rgba(255,255,255,.6);}
.ac-fab.is-collapsed .ac-fab-ico,.ac-fab.is-collapsed .ac-fab-txt,.ac-fab.is-collapsed .ac-fab-fold{display:none;}
.ac-fab.is-collapsed .ac-fab-mini{display:flex;}
.ac-fab-fold{position:absolute;top:-5px;right:-5px;width:20px;height:20px;border-radius:50%;padding:0;
  display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.9);
  background:rgba(255,255,255,.92);color:var(--ac-primary-deep);cursor:pointer;
  box-shadow:0 3px 8px rgba(74,104,138,.28);transition:transform .14s ease,background .15s;}
.ac-fab-fold svg{width:11px;height:11px;}
.ac-fab-fold:active{transform:scale(.85);background:#fff;}
/* 拾取条 */
.ac-pickbar{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translateX(-50%);
  z-index:2147483001;display:flex;align-items:center;gap:10px;max-width:92vw;padding:10px 12px 10px 16px;border-radius:999px;
  background:rgba(58,78,102,.9);color:#eef4fa;font-size:13px;line-height:1.4;font-weight:500;
  box-shadow:0 14px 34px rgba(40,60,86,.42);backdrop-filter:blur(16px) saturate(1.3);-webkit-backdrop-filter:blur(16px) saturate(1.3);
  border:1px solid rgba(255,255,255,.16);animation:ac-drop .28s cubic-bezier(.2,.8,.2,1);}
.ac-pickbar button{border:0;border-radius:999px;padding:6px 15px;font-size:12px;font-weight:600;
  background:linear-gradient(145deg,#a6c0d8,#6f91b5);color:#fff;cursor:pointer;
  box-shadow:0 4px 12px rgba(94,124,158,.4);font-family:inherit;}
@keyframes ac-drop{from{opacity:0;transform:translate(-50%,-12px)}to{opacity:1;transform:translate(-50%,0)}}
/* 面板 */
.ac-panel{width:100%;max-width:none;margin:0 auto;padding:18px 18px calc(20px + env(safe-area-inset-bottom,0px));
  box-sizing:border-box;color:var(--ac-text);
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC","Microsoft YaHei","Segoe UI",Roboto,sans-serif;font-size:14px;
  background:
    radial-gradient(120% 60% at 85% -8%, rgba(226,182,194,.16), transparent 60%),
    radial-gradient(120% 60% at -10% 0%, rgba(143,176,207,.20), transparent 55%),
    linear-gradient(180deg,#f6fafd 0%,#e9f1f8 100%);
  animation:ac-rise .32s cubic-bezier(.2,.8,.2,1);}
@keyframes ac-rise{from{opacity:0;transform:translateY(14px) scale(.99)}to{opacity:1;transform:none}}
.ac-head{display:flex;align-items:center;gap:10px;margin-bottom:12px;}
.ac-title{font-size:17px;font-weight:700;flex:1;display:flex;align-items:center;gap:9px;color:var(--ac-text);letter-spacing:.3px;}
.ac-badge{font-size:10px;font-weight:600;color:var(--ac-primary-ink);background:rgba(231,240,248,.9);
  border:1px solid var(--ac-primary-line);padding:3px 9px;border-radius:999px;white-space:nowrap;letter-spacing:.4px;}
.ac-x{border:1px solid var(--ac-line);background:rgba(255,255,255,.7);color:var(--ac-text-2);width:33px;height:33px;
  border-radius:50%;font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  transition:all .15s;flex:none;font-family:inherit;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}
.ac-x:active{transform:scale(.88);background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-back{border:1px solid var(--ac-line);background:rgba(255,255,255,.75);color:var(--ac-text-2);padding:8px 13px;border-radius:12px;
  font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;font-family:inherit;font-weight:600;
  box-shadow:var(--ac-shadow);transition:all .15s;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}
.ac-back svg{width:15px;height:15px;}
.ac-back:active{transform:scale(.95);background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-tip{font-size:11.5px;line-height:1.75;color:var(--ac-text-2);margin:2px 2px 13px;padding:10px 13px;
  background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.8);border-radius:14px;
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}
.ac-actions{display:flex;gap:9px;margin:10px 0 12px;flex-wrap:wrap;}
.ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--ac-line);
  background:rgba(255,255,255,.72);color:var(--ac-text);border-radius:14px;padding:10px 15px;font-size:13.5px;cursor:pointer;
  font-family:inherit;font-weight:600;box-shadow:var(--ac-shadow);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
  transition:transform .12s,background .15s,border-color .15s,box-shadow .15s;}
.ac-btn svg{width:16px;height:16px;}
.ac-btn:active{transform:scale(.97);background:var(--ac-primary-soft-2);}
.ac-btn-primary{background:linear-gradient(145deg,#9bb9d4,#6f91b5);border-color:transparent;color:#fff;font-weight:600;
  box-shadow:0 9px 22px rgba(94,124,158,.38),inset 0 1px 0 rgba(255,255,255,.35);}
.ac-btn-primary:active{background:linear-gradient(145deg,#8aa9c8,#6283a8);}
.ac-btn-sm{padding:7px 14px;font-size:12.5px;border-radius:11px;}
.ac-btn-ghost{background:transparent;border-color:var(--ac-line-2);color:var(--ac-text-2);box-shadow:none;}
.ac-btn-ghost:active{background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-search{width:100%;box-sizing:border-box;padding:12px 14px 12px 40px;border-radius:15px;border:1px solid rgba(255,255,255,.85);
  background:rgba(255,255,255,.66) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%239db2c8' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-3.5-3.5'/%3E%3C/svg%3E") no-repeat 14px center;
  color:var(--ac-text);font-size:13.5px;margin:4px 0 13px;font-family:inherit;box-shadow:var(--ac-shadow);outline:none;
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);transition:border-color .15s,box-shadow .15s,background .15s;}
.ac-search::placeholder{color:var(--ac-muted);}
.ac-search:focus{border-color:var(--ac-primary-line);background:rgba(255,255,255,.85);box-shadow:0 0 0 4px rgba(143,176,207,.16);}
.ac-list{display:flex;flex-direction:column;gap:10px;max-height:52vh;overflow-y:auto;padding-right:3px;-webkit-overflow-scrolling:touch;}
.ac-list::-webkit-scrollbar{width:5px;}
.ac-list::-webkit-scrollbar-thumb{background:rgba(168,190,214,.5);border-radius:99px;}
.ac-list::-webkit-scrollbar-track{background:transparent;}
.ac-group-title{font-size:11px;font-weight:700;color:var(--ac-text-2);margin:12px 3px 2px;letter-spacing:1.4px;
  display:flex;align-items:center;gap:8px;text-transform:uppercase;}
.ac-group-title::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--ac-primary);box-shadow:0 0 0 3px rgba(143,176,207,.18);}
.ac-group-title.is-me::before{background:var(--ac-pink-deep);box-shadow:0 0 0 3px rgba(226,182,194,.25);}
.ac-row{display:flex;align-items:center;gap:12px;padding:10px 11px;border-radius:18px;
  background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.85);box-shadow:var(--ac-shadow);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  transition:transform .14s cubic-bezier(.2,.8,.2,1),border-color .15s,box-shadow .15s;}
.ac-row:hover{transform:translateY(-1px);box-shadow:var(--ac-shadow-2);border-color:var(--ac-primary-line);}
.ac-row:active{transform:scale(.99);}
.ac-thumb{position:relative;width:50px;height:50px;border-radius:50%;overflow:hidden;flex:0 0 auto;
  background:linear-gradient(150deg,#eef4fa,#dde8f3);display:flex;align-items:center;justify-content:center;font-weight:700;
  color:var(--ac-primary-ink);border:2px solid rgba(255,255,255,.95);box-shadow:0 3px 10px rgba(96,128,164,.18),inset 0 1px 3px rgba(74,104,138,.10);}
.ac-thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
.ac-thumb .ac-thumb-fb{font-size:19px;}
.ac-row-main{flex:1;min-width:0;}
.ac-row-name{font-size:14px;font-weight:600;color:var(--ac-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.2px;}
.ac-row-sub{font-size:11px;color:var(--ac-muted);margin-top:3px;}
.ac-row-sub.is-custom{color:var(--ac-primary-deep);font-weight:600;}
.ac-row-actions{display:flex;gap:6px;flex:0 0 auto;}
.ac-empty{text-align:center;color:var(--ac-muted);font-size:13px;line-height:1.9;padding:34px 10px;}
/* 裁剪器 */
.ac-stage-wrap{display:flex;justify-content:center;margin:10px 0 14px;}
.ac-stage{position:relative;width:320px;max-width:86vw;height:320px;max-height:86vw;aspect-ratio:1/1;overflow:hidden;
  touch-action:none;cursor:grab;border:3px solid rgba(255,255,255,.98);
  background:repeating-conic-gradient(#d7e3f0 0% 25%,#e9f1f8 0% 50%) 50%/22px 22px;
  box-shadow:inset 0 2px 16px rgba(74,104,138,.16),0 0 0 1px rgba(111,145,181,.4),0 18px 40px rgba(74,104,138,.28);}
.ac-stage:active{cursor:grabbing;}
.ac-stage.ac-shape-circle{border-radius:50%;}
.ac-stage.ac-shape-square{border-radius:20px;}
.ac-stage-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;user-select:none;-webkit-user-drag:none;pointer-events:none;}
.ac-stage-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#8aa0b8;font-size:13px;pointer-events:none;font-weight:500;}
.ac-shape{display:flex;gap:9px;justify-content:center;margin:4px 0 13px;}
.ac-seg{border:1px solid var(--ac-line);background:rgba(255,255,255,.7);color:var(--ac-text-2);padding:8px 24px;border-radius:999px;
  font-size:13px;cursor:pointer;font-family:inherit;font-weight:600;box-shadow:var(--ac-shadow);transition:all .15s;backdrop-filter:blur(8px);}
.ac-seg:active{transform:scale(.95);}
.ac-seg.active{background:linear-gradient(145deg,#9bb9d4,#6f91b5);border-color:transparent;color:#fff;font-weight:600;
  box-shadow:0 7px 18px rgba(94,124,158,.4);}
.ac-zoom{display:flex;align-items:center;gap:12px;margin:2px 4px 13px;font-size:12.5px;color:var(--ac-text-2);font-weight:600;}
.ac-zoom input{flex:1;-webkit-appearance:none;appearance:none;height:5px;border-radius:99px;background:linear-gradient(90deg,var(--ac-primary-line),#e3edf6);outline:none;}
.ac-zoom input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:20px;height:20px;border-radius:50%;
  background:#fff;border:2px solid var(--ac-primary-deep);box-shadow:0 2px 9px rgba(74,104,138,.35);cursor:pointer;}
.ac-zoom input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--ac-primary-deep);
  box-shadow:0 2px 9px rgba(74,104,138,.35);cursor:pointer;}
.ac-entry-btn{width:100%;box-sizing:border-box;border:1px solid var(--ac-primary-line);
  background:linear-gradient(145deg,rgba(231,240,248,.95),rgba(219,231,243,.95));color:var(--ac-primary-ink);border-radius:16px;
  padding:13px 16px;font-size:14px;cursor:pointer;font-family:inherit;font-weight:600;display:inline-flex;align-items:center;
  justify-content:center;gap:8px;box-shadow:var(--ac-shadow);transition:transform .12s,box-shadow .15s;}
.ac-entry-btn svg{width:17px;height:17px;}
.ac-entry-btn:active{transform:scale(.98);box-shadow:var(--ac-shadow-2);}
/* 全局覆盖层（无 img 的背景图/占位容器用） */
.ac-ov-img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;object-fit:cover!important;
  border-radius:inherit!important;z-index:6!important;pointer-events:none!important;display:block!important;}
[data-ac-ov-box]{position:relative!important;overflow:hidden!important;}
img[data-ac-ov="1"]{background:var(--ac-primary-soft)!important;}
@media (max-width:360px){.ac-stage{width:280px;height:280px;}.ac-fab{width:52px;height:52px;}}
`;

/* ============================ 插件主体 ============================ */

export default {
  manifest: {
    id: "avatar-cropper-chat",
    name: "头像悬浮窗·全局替换",
    apiVersion: 1,
    version: "2.3.1",
    author: "容翊",
    description: "上传一次即自动同步该角色/我的头像在聊天、朋友圈、群聊个人头像、微信风“我”页/我的主页等所有位置；悬浮球可折叠/隐藏，方/圆裁剪、缩放移动，不改角色卡。角色与关联联系人合并为一行；群头像保持宿主原本的成员拼接。",
    permissions: ["chat.read"],
    settings: [
      { key: "showFloat", label: "显示右下角悬浮球（可折叠；关闭后可在插件管理页重新打开）", type: "boolean", default: true },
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
      // 仅当本身份就是“我”时，补充“我”的全部身份昵称/头像（绝不能串到角色 / 联系人）
      var isMe = !!userIds.me || !!userIds.self || !!userIds.current ||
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
    function isExcluded(el) {
      if (!el || !el.closest) return false;
      if (el.closest("[data-ac-ui]")) return true;
      if (el.closest('[class*="char-archive"],[class*="character-library"],[class*="char-library"],' +
        '[class*="character-editor"],[class*="char-editor"],[class*="character-manage"],[class*="char-manage"],' +
        '[aria-label="编辑角色卡"],[aria-label="保存角色卡"],[aria-label="角色卡历史版本"]')) return true;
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

      // 微信风“我”个人中心页（.user-profile-page-root）顶部头像必然是“我”，直接锁定 user:me
      try {
        if ((img && /^User Avatar$/i.test(img.alt || "")) ||
            (img && img.closest && img.closest(".user-profile-page-root")) ||
            (container && container.closest && container.closest(".user-profile-page-root"))) {
          pushKey("user:me");
        }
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
      return { container: container, img: img, keys: keys, name: name, id: id, kind: kind, originalSrc: originalSrc };
    }

    function findOverride(keys) {
      for (var i = 0; i < keys.length; i++) {
        if (state.overrides[keys[i]]) return { key: keys[i], data: state.overrides[keys[i]] };
      }
      return null;
    }

    /* ---------- 应用 / 还原单个头像 ---------- */
    function applyElement(t) {
      var ov = findOverride(t.keys);
      var container = t.container, img = t.img;
      if (ov) {
        var url = ov.data;
        if (img) {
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
        if (img && img.getAttribute("data-ac-ov") === "1") {
          var orig = img.getAttribute("data-ac-orig");
          img.removeAttribute("data-ac-ov");
          img.removeAttribute("data-ac-orig");
          if (orig) { try { img.src = orig; } catch (e) {} }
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
          var im = marked[i], orig = im.getAttribute("data-ac-orig");
          im.removeAttribute("data-ac-ov"); im.removeAttribute("data-ac-orig");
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
        // 宿主微信风“我”页头像：img 与父级 class 都不含 avatar，靠 alt="User Avatar" / 页面根识别
        var isMePageAvatar = /^User Avatar$/i.test(im.alt || "") ||
          (im.closest && im.closest(".user-profile-page-root"));
        if (im.closest('[class*="avatar"]') || /avatar/i.test(im.className || "") || isMePageAvatar) nodes.push(im);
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

    function scanAll() {
      if (state.destroyed) return;
      if (state.settings.enableGlobal === false) { restoreOverrides(); return; }
      try {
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
        if (node.matches && (node.matches("img") || node.matches('[class*="avatar"]'))) candidates.push(node);
        if (node.querySelectorAll) {
          var imgs = node.querySelectorAll("img");
          for (var i = 0; i < imgs.length; i++) {
            var im = imgs[i];
            if (im.closest && im.closest("[data-ac-ui]")) continue;
            if (isExcluded(im)) continue;
            if (im.closest('[class*="avatar"]') || /avatar/i.test(im.className || "")) candidates.push(im);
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
            root.style.background = "linear-gradient(180deg,#f6fafd 0%,#e9f1f8 100%)";
            root.style.borderRadius = "26px";
            root.style.boxShadow = "0 26px 70px rgba(58,84,116,.34)";
            root.style.color = "#3c4f68";
            var acMask = root.parentElement;
            if (acMask && acMask.style) {
              acMask.style.background = "rgba(86,112,142,.34)";
              acMask.style.backdropFilter = "blur(10px) saturate(1.2)";
              acMask.style.webkitBackdropFilter = "blur(10px) saturate(1.2)";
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
          '<div class="ac-head"><div class="ac-title">头像修改器 <span class="ac-badge">不改角色卡</span></div>' +
          '<button class="ac-x" data-act="close" type="button">×</button></div>' +
          '<div class="ac-tip">每个角色 / 我的头像只需上传一次，聊天、朋友圈、群聊里的个人头像、我的主页等位置会自动同步，无需逐个设置；不会写入角色卡。群头像保持宿主原本的成员拼接。个别界面没识别到，可用“拾取页面头像”点一下兜底。</div>' +
          '<div class="ac-actions">' +
            '<button class="ac-btn ac-btn-primary" data-act="pick" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h2.8l1.4-2.1h7.6l1.4 2.1H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.6" r="3.1"/></svg>拾取页面头像</button>' +
            '<button class="ac-btn" data-act="refresh" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.2h-4.2"/></svg>刷新</button>' +
            '<button class="ac-btn ac-btn-ghost" data-act="hidefab" type="button">隐藏悬浮球</button>' +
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
      root.querySelector('[data-act=hidefab]').addEventListener("click", function () {
        hideFab();
        if (state.modalClose) state.modalClose();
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
                  if (an.nodeType === 1) processNode(an);
                }
              }
              if (m.type === "attributes" && m.target && m.target.nodeType === 1) {
                state.pendingAttr.add(m.target);
              }
            }
            if (state.pendingAttr.size && !state.rafPending) {
              state.rafPending = true;
              requestAnimationFrame(function () {
                state.rafPending = false;
                var targets = Array.from(state.pendingAttr);
                state.pendingAttr.clear();
                targets.forEach(processNode);
                scheduleScan();
              });
            }
          });
          state.observer.observe(document.documentElement || document.body, {
            childList: true, subtree: true, attributes: true, attributeFilter: ["src", "style", "class"]
          });
        } catch (e) {}

        try { ctx.hooks.on("app.ready", function () { rebuildIndex(); try { detectMe(); } catch (e) {} scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("session.opened", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("message.persisted", function () { scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("plugins.changed", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}

        // SPA 路由切换补监听
        try {
          if (!state.routePatched) {
            state.routePatched = true;
            state._origPush = history.pushState;
            state._origReplace = history.replaceState;
            var fireRoute = function () { setTimeout(function () { try { rebuildIndex(); } catch (e) {} scheduleScan(); }, 60); };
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
          var b = document.createElement("button");
          b.type = "button";
          b.className = "ac-entry-btn";
          b.innerHTML = ICON_IMG + "打开头像修改器（悬浮球关闭时从这里进入）";
          b.addEventListener("click", function () { openPanel(); });
          el.appendChild(b);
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
