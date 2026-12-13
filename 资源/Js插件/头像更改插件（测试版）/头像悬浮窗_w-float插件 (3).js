/*
 * 头像悬浮窗 · 全局替换（w-float 小手机插件，apiVersion 1）
 * 作者：容翊
 *
 * 设计原则：
 *  1. 不修改、不写入角色卡（不碰 ai_phone_characters_v1 / saveCharacters）。
 *  2. 自定义头像只存在插件私有存储 ctx.system.storage（卸载即清除）。
 *  3. 只在页面显示层覆盖：全局 MutationObserver + 头像身份识别（原始 src / React fiber / 名字）。
 *  4. 可拖动悬浮球作为入口；插件设置里的“显示悬浮球”开关可随时关闭，关闭后仍可从插件管理页进入。
 *  5. 支持上传本地图片、圆形/方形裁剪、缩放、拖动、双指捏合；支持“拾取页面头像”直接点选。
 *  6. 覆盖聊天消息、会话/联系人列表、群聊个人头像、个人名片、朋友圈、我的/主页等所有头像位。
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

/* 裁剪几何：视口为正方形 view×view，图片以 cover 方式铺满，zoom 为相对 cover 的放大倍数。
   返回源裁剪矩形（natW/natH 像素坐标系）与显示尺寸、平移边界。 */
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

/* ============================ 样式 ============================ */

var CSS = `
:root{
  --ac-primary:#8aa6c4; --ac-primary-deep:#6b89ad; --ac-primary-ink:#435d7c;
  --ac-primary-soft:#e6eef7; --ac-primary-soft-2:#f1f6fb; --ac-primary-line:#ccdcec;
  --ac-bg:#e8eff7; --ac-bg-2:#dde7f2; --ac-card:#ffffff; --ac-card-2:#f2f6fa;
  --ac-text:#33425a; --ac-text-2:#5d6f86; --ac-muted:#93a3b8;
  --ac-line:#e1e9f2; --ac-line-2:#d2deeb; --ac-danger:#d98a8a;
  --ac-radius:18px; --ac-radius-sm:13px;
  --ac-shadow:0 2px 14px rgba(74,104,138,.08);
  --ac-shadow-2:0 8px 24px rgba(74,104,138,.18);
  --ac-shadow-lg:0 18px 50px rgba(58,84,116,.28);
}
.ac-fab{position:fixed;right:16px;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:2147483000;
  width:56px;height:56px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  background:linear-gradient(145deg,#9db7d1 0%,#6f8fb3 100%);color:#fff;
  box-shadow:0 10px 24px rgba(94,124,158,.45),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 6px rgba(60,86,116,.25);
  cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;
  font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1;
  border:1.5px solid rgba(255,255,255,.75);transition:transform .14s ease,box-shadow .2s ease;}
.ac-fab:hover{box-shadow:0 12px 28px rgba(94,124,158,.52),inset 0 1px 0 rgba(255,255,255,.5);}
.ac-fab .ac-fab-ico{display:flex;align-items:center;justify-content:center;}
.ac-fab .ac-fab-ico svg{width:23px;height:23px;}
.ac-fab .ac-fab-txt{font-size:10px;margin-top:1px;font-weight:600;letter-spacing:.5px;opacity:.95;}
.ac-fab:active{transform:scale(.92);}
.ac-pickbar{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translateX(-50%);
  z-index:2147483001;display:flex;align-items:center;gap:10px;max-width:92vw;padding:10px 12px 10px 16px;border-radius:999px;
  background:rgba(58,78,102,.92);color:#eef4fa;font-size:13px;line-height:1.4;
  box-shadow:0 12px 30px rgba(40,60,86,.4);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  border:1px solid rgba(255,255,255,.14);animation:ac-drop .26s cubic-bezier(.2,.8,.2,1);}
.ac-pickbar button{border:0;border-radius:999px;padding:6px 14px;font-size:12px;font-weight:600;
  background:linear-gradient(145deg,#9db7d1,#6f8fb3);color:#fff;cursor:pointer;
  box-shadow:0 4px 12px rgba(94,124,158,.4);font-family:inherit;}
@keyframes ac-drop{from{opacity:0;transform:translate(-50%,-12px)}to{opacity:1;transform:translate(-50%,0)}}
.ac-panel{width:100%;max-width:none;margin:0 auto;padding:16px 16px calc(18px + env(safe-area-inset-bottom,0px));
  box-sizing:border-box;color:var(--ac-text);
  font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Segoe UI",Roboto,sans-serif;font-size:14px;
  background:linear-gradient(180deg,#eef4fa 0%,#e5edf7 100%);
  animation:ac-rise .3s cubic-bezier(.2,.8,.2,1);}
@keyframes ac-rise{from{opacity:0;transform:translateY(12px) scale(.99)}to{opacity:1;transform:none}}
.ac-head{display:flex;align-items:center;gap:10px;margin-bottom:10px;}
.ac-title{font-size:16.5px;font-weight:800;flex:1;display:flex;align-items:center;gap:8px;color:var(--ac-text);letter-spacing:.2px;}
.ac-badge{font-size:10px;font-weight:700;color:var(--ac-primary-ink);background:var(--ac-primary-soft);
  border:1px solid var(--ac-primary-line);padding:3px 8px;border-radius:999px;white-space:nowrap;letter-spacing:.3px;}
.ac-x{border:1px solid var(--ac-line);background:var(--ac-card-2);color:var(--ac-text-2);width:32px;height:32px;
  border-radius:50%;font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  transition:all .15s;flex:none;font-family:inherit;}
.ac-x:active{transform:scale(.9);background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-back{border:1px solid var(--ac-line);background:var(--ac-card);color:var(--ac-text-2);padding:7px 12px;border-radius:11px;
  font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;font-family:inherit;font-weight:600;
  box-shadow:var(--ac-shadow);transition:all .15s;}
.ac-back svg{width:15px;height:15px;}
.ac-back:active{transform:scale(.96);background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-tip{font-size:11.5px;line-height:1.7;color:var(--ac-text-2);margin:2px 2px 12px;padding:9px 12px;
  background:rgba(255,255,255,.62);border:1px solid var(--ac-line);border-radius:13px;}
.ac-actions{display:flex;gap:9px;margin:10px 0;flex-wrap:wrap;}
.ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--ac-line);
  background:var(--ac-card);color:var(--ac-text);border-radius:13px;padding:10px 15px;font-size:13.5px;cursor:pointer;
  font-family:inherit;font-weight:600;box-shadow:var(--ac-shadow);
  transition:transform .12s,background .15s,border-color .15s,box-shadow .15s;}
.ac-btn svg{width:16px;height:16px;}
.ac-btn:active{transform:scale(.97);background:var(--ac-primary-soft-2);}
.ac-btn-primary{background:linear-gradient(145deg,#8fa9c6,#6b89ad);border-color:transparent;color:#fff;font-weight:700;
  box-shadow:0 8px 20px rgba(94,124,158,.38),inset 0 1px 0 rgba(255,255,255,.3);}
.ac-btn-primary:active{background:linear-gradient(145deg,#829fc0,#617fa4);}
.ac-btn-sm{padding:7px 13px;font-size:12.5px;border-radius:10px;}
.ac-btn-ghost{background:transparent;border-color:var(--ac-line-2);color:var(--ac-text-2);box-shadow:none;}
.ac-btn-ghost:active{background:var(--ac-primary-soft);color:var(--ac-primary-ink);}
.ac-search{width:100%;box-sizing:border-box;padding:11px 13px 11px 38px;border-radius:14px;border:1px solid var(--ac-line);
  background:var(--ac-card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%2393a3b8' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-3.5-3.5'/%3E%3C/svg%3E") no-repeat 13px center;
  color:var(--ac-text);font-size:13.5px;margin:4px 0 12px;font-family:inherit;box-shadow:var(--ac-shadow);outline:none;
  transition:border-color .15s,box-shadow .15s;}
.ac-search::placeholder{color:var(--ac-muted);}
.ac-search:focus{border-color:var(--ac-primary-line);box-shadow:0 0 0 3px var(--ac-primary-soft-2);}
.ac-list{display:flex;flex-direction:column;gap:9px;max-height:52vh;overflow-y:auto;padding-right:3px;-webkit-overflow-scrolling:touch;}
.ac-list::-webkit-scrollbar{width:5px;}
.ac-list::-webkit-scrollbar-thumb{background:var(--ac-line-2);border-radius:99px;}
.ac-group-title{font-size:11.5px;font-weight:800;color:var(--ac-text-2);margin:10px 2px 1px;letter-spacing:.6px;
  display:flex;align-items:center;gap:7px;}
.ac-group-title::before{content:"";width:4px;height:13px;border-radius:99px;background:linear-gradient(180deg,#9db7d1,#6f8fb3);}
.ac-row{display:flex;align-items:center;gap:11px;padding:9px 10px;border-radius:16px;background:rgba(255,255,255,.88);
  border:1px solid var(--ac-line);box-shadow:var(--ac-shadow);transition:transform .12s,border-color .15s,box-shadow .15s;}
.ac-row:active{transform:scale(.99);border-color:var(--ac-primary-line);}
.ac-thumb{position:relative;width:48px;height:48px;border-radius:50%;overflow:hidden;flex:0 0 auto;
  background:var(--ac-primary-soft);display:flex;align-items:center;justify-content:center;font-weight:800;
  color:var(--ac-primary-ink);border:1px solid var(--ac-primary-line);box-shadow:inset 0 1px 3px rgba(74,104,138,.12);}
.ac-thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
.ac-thumb .ac-thumb-fb{font-size:18px;}
.ac-row-main{flex:1;min-width:0;}
.ac-row-name{font-size:14px;font-weight:700;color:var(--ac-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ac-row-sub{font-size:11px;color:var(--ac-muted);margin-top:2px;}
.ac-row-sub.is-custom{color:var(--ac-primary-ink);font-weight:700;}
.ac-row-actions{display:flex;gap:6px;flex:0 0 auto;}
.ac-empty{text-align:center;color:var(--ac-muted);font-size:13px;line-height:1.8;padding:30px 10px;}
.ac-stage-wrap{display:flex;justify-content:center;margin:8px 0 12px;}
.ac-stage{position:relative;width:320px;max-width:86vw;height:320px;max-height:86vw;aspect-ratio:1/1;overflow:hidden;
  touch-action:none;cursor:grab;border:2.5px solid rgba(255,255,255,.96);
  background:repeating-conic-gradient(#d3e0ee 0% 25%,#e6eef7 0% 50%) 50%/22px 22px;
  box-shadow:inset 0 2px 14px rgba(74,104,138,.18),0 0 0 1px rgba(107,137,173,.45),0 14px 34px rgba(74,104,138,.30);}
.ac-stage:active{cursor:grabbing;}
.ac-stage.ac-shape-circle{border-radius:50%;}
.ac-stage.ac-shape-square{border-radius:18px;}
.ac-stage-img{position:absolute;left:50%;top:50%;max-width:none;max-height:none;user-select:none;-webkit-user-drag:none;pointer-events:none;}
.ac-stage-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#8aa0b8;font-size:13px;pointer-events:none;font-weight:600;}
.ac-shape{display:flex;gap:8px;justify-content:center;margin:4px 0 12px;}
.ac-seg{border:1px solid var(--ac-line);background:var(--ac-card);color:var(--ac-text-2);padding:8px 22px;border-radius:999px;
  font-size:13px;cursor:pointer;font-family:inherit;font-weight:600;box-shadow:var(--ac-shadow);transition:all .15s;}
.ac-seg:active{transform:scale(.95);}
.ac-seg.active{background:linear-gradient(145deg,#8fa9c6,#6b89ad);border-color:transparent;color:#fff;font-weight:700;
  box-shadow:0 6px 16px rgba(94,124,158,.4);}
.ac-zoom{display:flex;align-items:center;gap:11px;margin:2px 4px 12px;font-size:12.5px;color:var(--ac-text-2);font-weight:600;}
.ac-zoom input{flex:1;-webkit-appearance:none;appearance:none;height:5px;border-radius:99px;background:var(--ac-line);outline:none;}
.ac-zoom input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:19px;height:19px;border-radius:50%;
  background:#fff;border:2px solid var(--ac-primary-deep);box-shadow:0 2px 8px rgba(74,104,138,.35);cursor:pointer;}
.ac-zoom input::-moz-range-thumb{width:17px;height:17px;border-radius:50%;background:#fff;border:2px solid var(--ac-primary-deep);
  box-shadow:0 2px 8px rgba(74,104,138,.35);cursor:pointer;}
.ac-entry-btn{width:100%;box-sizing:border-box;border:1px solid var(--ac-primary-line);
  background:linear-gradient(145deg,var(--ac-primary-soft),#dbe7f3);color:var(--ac-primary-ink);border-radius:14px;
  padding:12px 15px;font-size:14px;cursor:pointer;font-family:inherit;font-weight:700;display:inline-flex;align-items:center;
  justify-content:center;gap:8px;box-shadow:var(--ac-shadow);transition:transform .12s,box-shadow .15s;}
.ac-entry-btn svg{width:17px;height:17px;}
.ac-entry-btn:active{transform:scale(.98);box-shadow:var(--ac-shadow-2);}
.ac-header-btn{border:1px solid var(--ac-line);background:rgba(255,255,255,.82);color:var(--ac-primary-ink);border-radius:999px;
  padding:6px 13px;font-size:12px;cursor:pointer;font-family:inherit;font-weight:700;display:inline-flex;align-items:center;gap:5px;
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:var(--ac-shadow);}
.ac-header-btn svg{width:14px;height:14px;}
.ac-header-btn:active{transform:scale(.94);}
.ac-ov-img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;object-fit:cover!important;
  border-radius:inherit!important;z-index:6!important;pointer-events:none!important;display:block!important;}
[data-ac-ov-box]{position:relative!important;overflow:hidden!important;}
@media (max-width:360px){.ac-stage{width:280px;height:280px;}.ac-fab{width:50px;height:50px;}}
`;

/* ============================ 插件主体 ============================ */

export default {
  manifest: {
    id: "avatar-cropper-chat",
    name: "头像悬浮窗·全局替换",
    apiVersion: 1,
    version: "2.2.0",
    author: "容翊",
    description: "上传一次即自动同步该角色在聊天、朋友圈、群聊、我的主页等所有位置的头像；支持群头像与“我的头像”，方/圆裁剪、缩放移动，不改角色卡。",
    permissions: ["chat.read"],
    settings: [
      { key: "showFloat", label: "显示右下角悬浮球（关闭后可在本页重新打开）", type: "boolean", default: true },
      { key: "enableGlobal", label: "启用全局头像替换（关闭则只在面板里预览）", type: "boolean", default: true },
      { key: "myName", label: "我的昵称（选填，用于同步“我”的头像；留空则自动识别或用拾取）", type: "text", default: "" },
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

    var state = {
      overrides: {},
      fabPos: null,
      settings: { showFloat: true, enableGlobal: true, shape: "circle", outSize: "512", myName: "" },
      me: null,
      index: { srcMap: {}, nameMap: {}, chars: [], contacts: [], sessions: [], charContacts: {} },
      panelOpen: false, refreshList: null, routePatched: false,
      fab: null, pickBar: null, picking: false,
      observer: null, scanTimer: 0,
      modalClose: null, pendingCrop: null,
      unsubSettings: null,
      timers: [],
      destroyed: false
    };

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

    /* ---------- 字段宽兜底（兼容不同版本宿主的字段命名） ---------- */
    function avatarOf(o) {
      if (!o || typeof o !== "object") return "";
      return o.avatar || o.avatarUrl || o.avatarDataUrl || o.headImg || o.headImage || o.photo || o.avatar_url || o.icon || "";
    }
    function nameOf(o) {
      if (!o || typeof o !== "object") return "";
      return o.name || o.nickname || o.displayName || o.authorName || o.userName || o.groupName || o.title || o.alias || o.memberName || "";
    }

    /* 一个原始头像 src 的多种规范化 key：data/blob 原样；http 额外去 hash/query，兼容尺寸/签名参数差异 */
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

    /* 把一组已知身份 key 展开成“同一身份的全部候选 key”，保证一次保存、聊天/朋友圈/群聊/我的等各界面都能命中 */
    function expandKeys(keys, name, avatar) {
      var out = [];
      function push(k) { if (k && out.indexOf(k) < 0) out.push(k); }
      (keys || []).forEach(push);
      if (name) push("name:" + name);
      srcKeyList(avatar || "").forEach(push);

      var idx = state.index || {};
      // name: 反查 nameMap，把“只有名字”的界面（朋友圈作者 / 我的主页等）关联到具体身份
      (keys || []).forEach(function (k) {
        var nm = /^name:(.+)$/.exec(k);
        if (nm && idx.nameMap && idx.nameMap[nm[1]]) push(idx.nameMap[nm[1]]);
      });
      var charIds = {}, contactIds = {}, groupIds = {}, userIds = {};
      (keys || []).forEach(function (k) {
        var m;
        if ((m = /^char:(.+)$/.exec(k))) charIds[m[1]] = 1;
        else if ((m = /^contact:(.+)$/.exec(k))) contactIds[m[1]] = 1;
        else if ((m = /^group:(.+)$/.exec(k))) groupIds[m[1]] = 1;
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
      Object.keys(groupIds).forEach(function (gid) {
        var s = (idx.sessions || []).filter(function (x) { return String(x.id) === String(gid); })[0];
        if (s) {
          push("group:" + s.id);
          var gn = s.groupName || s.alias || s.name || "";
          if (gn) push("name:" + gn);
          srcKeyList(avatarOf(s)).forEach(push);
        }
      });
      Object.keys(userIds).forEach(function (uid) {
        if (uid === "me" || uid === "self" || uid === "current") {
          push("user:me");
          if (state.me) {
            if (state.me.name) push("name:" + state.me.name);
            srcKeyList(state.me.avatar).forEach(push);
          }
        }
      });
      // 仅当本身份就是“我”（user:me/self/current，或名字经 nameMap 命中“我”）时，
      // 才补充“我”的昵称/头像；绝不能把“我”的身份串到角色 / 群 / 联系人上
      var isMe = !!userIds.me || !!userIds.self || !!userIds.current ||
        (keys || []).some(function (k) { return /^user:(me|self|current)$/.test(k); });
      if (isMe) {
        if (state.settings && state.settings.myName) push("name:" + state.settings.myName);
        if (state.me && state.me.name) push("name:" + state.me.name);
        if (state.me && state.me.avatar) srcKeyList(state.me.avatar).forEach(push);
      }
      return out;
    }

    /* 探测“我”的资料：优先宿主内部 AiPhone.user（插件与宿主同环境，可直接访问），其次本地存储，最后用设置里手填昵称 */
    function detectMe() {
      try {
        var A = window.AiPhone || (typeof globalThis !== "undefined" && globalThis.AiPhone);
        if (A && A.user) {
          var p = null;
          try {
            if (typeof A.user.getProfile === "function") p = A.user.getProfile();
            else if (typeof A.user.profile === "function") p = A.user.profile();
            else if (A.user.profile && typeof A.user.profile === "object") p = A.user.profile;
          } catch (e) {}
          if (p && typeof p.then === "function") { p.then(applyMeProfile).catch(function () {}); }
          else if (p) { applyMeProfile(p); }
        }
      } catch (e) {}
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var key = localStorage.key(i) || "";
          if (/user|profile|account|me/i.test(key) && !/character/i.test(key)) {
            var raw = localStorage.getItem(key);
            if (raw && raw.charAt(0) === "{") {
              var obj = JSON.parse(raw);
              if (obj && (obj.name || obj.nickname || obj.avatar || obj.avatarUrl)) { applyMeProfile(obj); break; }
            }
          }
        }
      } catch (e) {}
      if (state.settings.myName) {
        state.me = state.me || { id: "me", name: state.settings.myName, avatar: "" };
        state.me.name = state.settings.myName;
      }
    }
    function applyMeProfile(prof) {
      if (!prof || typeof prof !== "object") return;
      var nm = prof.name || prof.nickname || prof.userName || prof.displayName || "";
      var av = avatarOf(prof);
      var uid = prof.id || prof.userId || prof.accountId || "me";
      if (!nm && !av) return;
      state.me = {
        id: String(uid || "me"),
        name: nm || (state.me && state.me.name) || "",
        avatar: av || (state.me && state.me.avatar) || ""
      };
      try { rebuildIndex(); } catch (e) {}
      try { if (state.panelOpen && state.refreshList) state.refreshList(); } catch (e) {}
      scheduleScan();
    }

    /* ---------- 数据索引：原始头像 URL / 名字 -> 身份 ---------- */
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
          var h = k.slice(4); // 去掉 "src:" 前缀，srcMap 以 hash 为键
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
      idx.sessions.forEach(function (s) {
        if (!s || !s.id) return;
        if (s.isGroup) {
          var gk = "group:" + s.id;
          var gn = s.groupName || s.alias || s.name || "";
          addSrc(avatarOf(s), gk, gn, "group", s.id);
          if (gn && !idx.nameMap[gn]) idx.nameMap[gn] = gk;
        }
      });
      if (state.me && state.me.name && !idx.nameMap[state.me.name]) idx.nameMap[state.me.name] = "user:me";
      if (state.settings && state.settings.myName && !idx.nameMap[state.settings.myName]) idx.nameMap[state.settings.myName] = "user:me";
    }

    /* ---------- React fiber 防御性识别（可选，失败静默） ---------- */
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
      var idKeys = ["id", "characterId", "userId", "accountId", "authorId", "contactId", "sessionId", "groupId", "memberId", "peerId", "ownerId", "profileId"];
      for (var ii = 0; ii < idKeys.length; ii++) {
        if (o[idKeys[ii]] != null && o[idKeys[ii]] !== "") { id = o[idKeys[ii]]; break; }
      }
      var name = o.name || o.nickname || o.nickName || o.displayName || o.authorName || o.userName ||
        o.groupName || o.title || o.memberName || o.peerName || o.ownerName || "";
      var av = o.avatar || o.avatarUrl || o.avatarDataUrl || o.headImg || o.headImage || o.photo || o.avatar_url || o.icon || "";
      var kind = "";
      if (o.isGroup || o.groupName || o.groupId) kind = "group";
      else if (o.isMe === true || o.me === true || o.currentUser || o.isSelf) kind = "user";
      else if (o.characterId) kind = "char";
      else if (o.userId || o.accountId || o.ownerId) kind = "user";
      else if (o.contactId || o.memberId || o.peerId) kind = "contact";
      // 有 id 正常返回；没有 id 但有“名字 + 头像”也返回（朋友圈作者等可能只给 name/avatar）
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
              p.data, p.avatarData, p.session, p.group, p.groupInfo, p.message, p.msg, p.post,
              p.moment, p.owner, p.target, p.friend, p.buddy];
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
      if (/(分钟|小时|天前|刚刚|昨天|前天|在线|离线|正在输入|条消息|未读|发送|收到|搜索|取消|确定|保存|更换|还原|头像|朋友圈|群聊|聊天|我的|设置)/.test(t)) return false;
      return /[\u4e00-\u9fa5A-Za-z]/.test(t);
    }
    function nearbyName(container) {
      try {
        var sel = ".chat-contact-name,.chat-msg-name,.feed-post-author-name,.feed-profile-name," +
          ".feed-profile-nickname,.chat-contact-card-name,.cp-name-badge,.wg-ms-name,.wg-sp-username," +
          ".chat-group-name,.group-member-name,.feed-comment-author,.my-profile-name,.profile-name," +
          ".user-name,.nickname,.author-name,.member-name,.avatar-name,.avatar-nickname," +
          ".chat-contact-nickname,.group-member-nickname,[class*='author-name'],[class*='nickname']," +
          "[class*='user-name'],[class*='member-name'],[class*='profile-name']";
        var node = container;
        for (var up = 0; node && up < 5; up++, node = node.parentElement) {
          var hits = node.querySelectorAll ? node.querySelectorAll(sel) : [];
          for (var i = 0; i < hits.length; i++) {
            var t = (hits[i].textContent || "").trim();
            if (isLikelyName(t)) return t.slice(0, 24);
          }
        }
        // 兜底：向上 4 层找“近叶子、最短、像名字”的文本，避免取到整段消息或时间
        var p = container;
        for (var u = 0; p && u < 4; u++, p = p.parentElement) {
          var cand = p.querySelectorAll ? p.querySelectorAll("span,div,p,a,b,strong") : [];
          var best = "";
          for (var j = 0; j < cand.length; j++) {
            var el = cand[j];
            if (el.children && el.children.length > 1) continue;
            var tx = (el.textContent || "").trim();
            if (isLikelyName(tx) && (!best || tx.length < best.length)) best = tx;
          }
          if (best) return best;
        }
      } catch (e) {}
      return "";
    }

    /* ---------- 识别一个头像元素，返回候选 key 列表 ---------- */
    function resolveTarget(el) {
      if (!el || el.nodeType !== 1) return null;
      // 插件自己注入的覆盖图不单独作为目标，统一由其容器处理
      if (el.tagName === "IMG" && el.classList && el.classList.contains("ac-ov-img")) return null;
      if (el.closest && el.closest("[data-ac-ui]")) return null;

      var container = el;
      var img = null;
      if (el.tagName === "IMG") {
        img = el;
        container = el.closest('[class*="avatar"]') || el.parentElement || el;
      } else {
        container = el.closest('[class*="avatar"]') || el;
        // 只认“真实头像 img”，排除插件注入的 .ac-ov-img，避免拿覆盖后的图反查身份
        img = container.querySelector("img:not(.ac-ov-img)");
      }
      if (!container) return null;
      if (container.closest && container.closest("[data-ac-ui]")) return null;

      var keys = [];
      function pushKey(k) { if (k && keys.indexOf(k) < 0) keys.push(k); }
      var name = "", kind = "", id = "", originalSrc = "";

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

      // 2) DOM 上的 data-* / alt / aria-label / title 身份线索（不同宿主版本常带这些）
      try {
        var probe = img || container;
        var ds = (probe && probe.dataset) ? probe.dataset : {};
        var dataPairs = [
          ["characterId", "char"], ["charId", "char"], ["contactId", "contact"],
          ["groupId", "group"], ["sessionId", "group"], ["userId", "user"], ["authorId", "user"],
          ["memberId", "contact"], ["name", null], ["nickname", null], ["userName", null]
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

      // 3) React fiber 身份（最准）
      var fi = fiberInfo(container) || (img ? fiberInfo(img) : null);
      if (fi) {
        if (fi.kind === "char" && fi.id) pushKey("char:" + fi.id);
        else if (fi.kind === "contact" && fi.id) pushKey("contact:" + fi.id);
        else if (fi.kind === "group" && fi.id) pushKey("group:" + fi.id);
        else if (fi.kind === "user") pushKey(fi.id ? "user:" + fi.id : "user:me");
        else if (fi.kind && fi.id) pushKey(fi.kind + ":" + fi.id);
        else if (fi.id) {
          if (state.index.chars.some(function (c) { return String(c.id) === fi.id; })) pushKey("char:" + fi.id);
          else if (state.index.contacts.some(function (c) { return String(c.id) === fi.id; })) pushKey("contact:" + fi.id);
          else if (state.index.sessions.some(function (s) { return String(s.id) === fi.id; })) pushKey("group:" + fi.id);
          else pushKey("entity:" + fi.id);
        }
        if (fi.name) { name = name || fi.name; pushKey("name:" + fi.name); }
        if (fi.avatar) srcKeyList(fi.avatar).forEach(pushKey);
      }

      // 4) 邻近显示名（朋友圈作者 / 群成员 / 我的主页等）
      if (!name) {
        var nm = nearbyName(container);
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

      // 5) 统一展开成同一身份的全部候选 key（char/contact/group/user/name/src 互相关联）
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

    function scanAll() {
      if (state.destroyed) return;
      if (state.settings.enableGlobal === false) { restoreOverrides(); return; }
      try {
        var nodes = [];
        var imgs = document.querySelectorAll("img");
        for (var i = 0; i < imgs.length; i++) {
          var im = imgs[i];
          if (im.closest && im.closest("[data-ac-ui]")) continue;
          if (im.closest('[class*="avatar"]') || /avatar/i.test(im.className || "")) nodes.push(im);
        }
        var boxes = document.querySelectorAll('[class*="avatar"]');
        for (var j = 0; j < boxes.length; j++) {
          var b = boxes[j];
          if (b.closest && b.closest("[data-ac-ui]")) continue;
          // 有“真实头像 img”的容器交给 imgs 分支；仅含插件注入图的容器仍需处理，以便还原
          if (b.querySelector("img:not(.ac-ov-img)")) continue;
          nodes.push(b);
        }
        var seen = new Set();
        for (var k = 0; k < nodes.length; k++) {
          var n = nodes[k];
          if (seen.has(n)) continue; seen.add(n);
          var t = resolveTarget(n);
          if (t) applyElement(t);
        }
      } catch (e) {}
    }

    function scheduleScan() {
      if (state.scanTimer) clearTimeout(state.scanTimer);
      state.scanTimer = setTimeout(function () { state.scanTimer = 0; scanAll(); }, 120);
    }

    /* ---------- 悬浮球 ---------- */
    function createFab() {
      if (state.fab || !document.body) return;
      var fab = document.createElement("div");
      fab.className = "ac-fab";
      fab.setAttribute("data-ac-ui", "1");
      fab.innerHTML = '<span class="ac-fab-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M21 16.5 15.5 11 5 20"/></svg></span><span class="ac-fab-txt">头像</span>';
      if (state.fabPos && state.fabPos.x != null) {
        fab.style.left = state.fabPos.x + "px";
        fab.style.top = state.fabPos.y + "px";
        fab.style.right = "auto"; fab.style.bottom = "auto";
      }
      var sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false, pid = null;
      fab.addEventListener("pointerdown", function (e) {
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
          state.fabPos = { x: parseFloat(fab.style.left) || 0, y: parseFloat(fab.style.top) || 0 };
          sset(K_POS, JSON.stringify(state.fabPos));
        } else {
          openPanel();
        }
      }
      fab.addEventListener("pointerup", end);
      fab.addEventListener("pointercancel", end);
      document.body.appendChild(fab);
      state.fab = fab;
    }
    function setFabVisible(v) { if (state.fab) state.fab.style.display = v ? "flex" : "none"; }

    /* 应用宿主设置（init 与 onChange 共用；缺省字段保持现状） */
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
      bar.innerHTML = '<span>点一下要修改的头像（聊天 / 朋友圈 / 群 / 我的都行）</span><button type="button" data-act="cancel">取消</button>';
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
            root.style.background = "#e8eff7";
            root.style.borderRadius = "22px";
            root.style.boxShadow = "0 18px 50px rgba(58,84,116,.30)";
            root.style.color = "#33425a";
            var acMask = root.parentElement;
            if (acMask && acMask.style) {
              acMask.style.background = "rgba(74,104,138,.40)";
              acMask.style.backdropFilter = "blur(6px)";
              acMask.style.webkitBackdropFilter = "blur(6px)";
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

      // 我的头像（固定一行，不依赖角色数据；昵称来自宿主探测 / 设置 / 拾取）
      var meName = (state.me && state.me.name) || state.settings.myName || "";
      add({
        keys: expandKeys(["user:me"], meName, (state.me && state.me.avatar) || ""),
        name: "我的头像" + (meName ? "（" + meName + "）" : ""),
        sub: "我的", avatar: (state.me && state.me.avatar) || "", kind: "user"
      });

      state.index.chars.forEach(function (c) {
        if (!c || !c.id) return;
        var nm = c.name || "未命名角色";
        add({ keys: expandKeys(["char:" + c.id], nm, avatarOf(c)), name: nm, sub: "角色", avatar: avatarOf(c), kind: "char" });
      });
      state.index.sessions.forEach(function (s) {
        if (!s || !s.id || !s.isGroup) return;
        var gn = s.groupName || s.alias || s.name || "群聊";
        add({ keys: expandKeys(["group:" + s.id], gn, avatarOf(s)), name: gn, sub: "群聊", avatar: avatarOf(s), kind: "group" });
      });
      state.index.contacts.forEach(function (c) {
        if (!c || !c.id) return;
        var nm = nameOf(c) || "联系人";
        var base = ["contact:" + c.id];
        if (c.characterId) base.push("char:" + c.characterId);
        add({ keys: expandKeys(base, nm, avatarOf(c)), name: nm, sub: "联系人", avatar: avatarOf(c), kind: "contact" });
      });

      // 拾取保存时会把同一张图写入多个候选 key（char/src/name…），
      // 这里把“值相同”的别名归并到对应主 item，保证列表不重复、还原能整组清除。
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

      // 其余自定义身份（朋友圈作者 / 我的主页等无角色 id 的）：按图片值聚合成一行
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
          '<div class="ac-tip">每个角色 / 群 / 我的头像只需上传一次，聊天、朋友圈、群聊、我的主页等所有位置会自动同步，无需逐个设置；不会写入角色卡。个别界面若没识别到，可用“拾取页面头像”点一下兜底。</div>' +
          '<div class="ac-actions">' +
            '<button class="ac-btn ac-btn-primary" data-act="pick" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h2.8l1.4-2.1h7.6l1.4 2.1H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.6" r="3.1"/></svg>拾取页面头像</button>' +
            '<button class="ac-btn" data-act="refresh" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.2h-4.2"/></svg>刷新</button>' +
          '</div>' +
          '<input class="ac-search" data-role="search" placeholder="搜索角色 / 群名 / 联系人…" type="text">' +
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
        var groups = { "我的": [], "角色": [], "群聊": [], "联系人": [], "拾取/其他": [] };
        items.forEach(function (it) {
          if (f && it.name.toLowerCase().indexOf(f) < 0) return;
          var g = it.sub === "我的" ? "我的"
            : (it.sub === "角色" ? "角色"
            : (it.sub === "群聊" ? "群聊"
            : (it.sub === "联系人" ? "联系人" : "拾取/其他")));
          groups[g].push(it);
        });
        var out = "";
        Object.keys(groups).forEach(function (g) {
          if (!groups[g].length) return;
          out += '<div class="ac-group-title">' + g + "（" + groups[g].length + "）</div>";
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
          // 保存前再统一展开一次身份 key（列表进入 / 拾取进入都覆盖），一次写入、全站命中
          var allKeys = expandKeys(crop.keys, crop.name, crop.avatar || "");
          allKeys.forEach(function (k) { state.overrides[k] = dataUrl; });
          saveOverrides();
          scanAll();
          try { ctx.ui.toast("已保存，聊天 / 朋友圈 / 群聊 / 我的主页已同步"); } catch (e) {}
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

    /* ---------- 初始化 ---------- */
    function init() {
      try { ctx.ui.injectCSS(CSS); } catch (e) {}

      Promise.all([sget(K_OV), sget(K_POS), sget(K_SET)]).then(function (res) {
        if (state.destroyed) return;
        state.overrides = safeParse(res[0], {});
        state.fabPos = safeParse(res[1], null);
        var savedSet = safeParse(res[2], null);
        if (savedSet && typeof savedSet === "object") {
          state.settings.showFloat = savedSet.showFloat !== false;
          state.settings.enableGlobal = savedSet.enableGlobal !== false;
          state.settings.shape = savedSet.shape === "square" ? "square" : "circle";
          state.settings.outSize = String(savedSet.outSize || "512");
        }
        // manifest 声明的设置优先（宿主设置面板）
        try {
          applyHostSettings({
            showFloat: ctx.system.settings.get("showFloat"),
            enableGlobal: ctx.system.settings.get("enableGlobal"),
            shape: ctx.system.settings.get("shape"),
            outSize: ctx.system.settings.get("outSize")
          });
        } catch (e) {}

        rebuildIndex();
        try { detectMe(); } catch (e) {}
        createFab();
        setFabVisible(state.settings.showFloat !== false);

        try {
          state.observer = new MutationObserver(function () { scheduleScan(); });
          state.observer.observe(document.documentElement || document.body, {
            childList: true, subtree: true, attributes: true, attributeFilter: ["src", "style", "class"]
          });
        } catch (e) {}

        try { ctx.hooks.on("app.ready", function () { rebuildIndex(); try { detectMe(); } catch (e) {} scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("session.opened", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("message.persisted", function () { scheduleScan(); }); } catch (e) {}
        try { ctx.hooks.on("plugins.changed", function () { rebuildIndex(); scheduleScan(); }); } catch (e) {}

        // SPA 内路由切换（朋友圈 / 我的主页 / 群聊等）补一层监听，确保切页后立即重扫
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

        // 低频兜底扫描：覆盖 observer 漏掉的懒加载 / 异步 src 替换（页面隐藏时跳过）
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
        state.timers.push(setTimeout(scheduleScan, 400));
        state.timers.push(setTimeout(scheduleScan, 1300));
        try { ctx.ui.toast("头像悬浮球已就绪，点右下角圆球开始"); } catch (e) {}
      }).catch(function () {});

      // 备用入口：插件管理页设置区（悬浮球被关闭后仍可从这里打开）
      try {
        ctx.ui.slot("settings.section", function (el) {
          el.innerHTML = "";
          var b = document.createElement("button");
          b.type = "button";
          b.className = "ac-entry-btn";
          b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M21 16.5 15.5 11 5 20"/></svg>打开头像修改器（悬浮球关闭时从这里进入）';
          b.addEventListener("click", function () { openPanel(); });
          el.appendChild(b);
          return function () { el.innerHTML = ""; };
        });
      } catch (e) {}

      // 聊天标题栏入口（紧凑）
      try {
        ctx.ui.slot("chat.header", function (el) {
          el.innerHTML = "";
          var b = document.createElement("button");
          b.type = "button";
          b.className = "ac-header-btn";
          b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.6" cy="9.6" r="1.6"/><path d="M21 16.5 15.5 11 5 20"/></svg>头像';
          b.addEventListener("click", function () { openPanel(); });
          el.appendChild(b);
          return function () { el.innerHTML = ""; };
        });
      } catch (e) {}
    }

    init();

    /* ---------- 额外清理：移除手动挂载的悬浮球 / 监听 / 覆盖 ---------- */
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
      // 还原所有被覆盖的头像
      try { restoreOverrides(); } catch (e) {}
    };
  }
};
