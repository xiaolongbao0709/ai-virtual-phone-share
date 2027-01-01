/* =====================================================================
 * 网易云音乐 · 小手机聊天插件（apiVersion 1）
 * 仿 Apple Music 版面：推荐 / 一起听 / 我的
 * 支持：填写网易云 API 地址、扫码登录、账号歌单、邀请角色一起听、
 *      悬浮球常驻、关闭界面不断歌、登录态持久化不重复扫码
 * ---------------------------------------------------------------------
 * 依赖：一个可访问的 NeteaseCloudMusicApi 服务（自己部署或别人的地址）
 *       例：http://localhost:3000  /  https://xxx.vercel.app
 * ===================================================================== */

const DEF_API = "http://localhost:3000";
const K = { cookie: "nm.cookie", profile: "nm.profile", uid: "nm.uid", room: "nm.room", last: "nm.last", tj: "nm.tj", plan: "nm.plan", daily: "nm.daily", like: "nm.like", hist: "nm.hist", ach: "nm.ach", sleep: "nm.sleep", stats: "nm.stats" };

/* ---------------------------- 通用小工具 ---------------------------- */

const esc = (s) =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fTime = (ms) => {
  const t = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
};

const fNum = (n) => {
  n = Number(n) || 0;
  if (n >= 1e8) return (n / 1e8).toFixed(1) + "亿";
  if (n >= 1e4) return Math.round(n / 1e4) + "万";
  return String(n);
};

const artistOf = (s) => {
  if (!s) return "未知歌手";
  const arr = s.ar || s.artists;
  if (Array.isArray(arr) && arr.length) return arr.map((a) => a.name).filter(Boolean).join(" / ");
  if (s.artist) return String(s.artist);
  return "未知歌手";
};

const coverOf = (s) => (s && ((s.al && s.al.picUrl) || s.picUrl || s.coverImgUrl)) || "";

const ICON = {
  rec: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.3 6.2 6.1 3.4c.4.2.4.9 0 1.1l-6.1 3.4c-.4.2-.9-.1-.9-.6V8.8c0-.5.5-.8.9-.6z"/></svg>',
  together:
    '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 3a8 8 0 0 0-8 8v4.5A2.5 2.5 0 0 0 6.5 18H8v-6.5H6.2V11a5.8 5.8 0 1 1 11.6 0v.5H16V18h1.5A2.5 2.5 0 0 0 20 15.5V11a8 8 0 0 0-8-8z"/></svg>',
  mine: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 12a4.2 4.2 0 1 0 0-8.4A4.2 4.2 0 0 0 12 12zm0 1.9c-4 0-7.2 2.1-7.2 4.6V20h14.4v-1.5c0-2.5-3.2-4.6-7.2-4.6z"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 4.4v15.2L20 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6.5 4h4v16h-4zM13.5 4h4v16h-4z"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5l9 7-9 7zM17 5h2v14h-2z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18 5v14l-9-7zM5 5h2v14H5z"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 16.5 5.5 10l1.4-1.4L12 13.7l5.1-5.1L18.5 10z"/></svg>',
  glasses:
    '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M4 11h2a3 3 0 1 1 0 6H4v-6zm14 0h2v6h-2a3 3 0 1 1 0-6zM9 13h6v2H9z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><rect x="3" y="5.4" width="18" height="1.6" rx=".8"/><rect x="3" y="11.2" width="18" height="1.6" rx=".8"/><rect x="3" y="17" width="18" height="1.6" rx=".8"/><circle cx="8.4" cy="6.2" r="2.5"/><circle cx="16" cy="12" r="2.5"/><circle cx="10.5" cy="17.8" r="2.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M10.5 3a7.5 7.5 0 1 0 4.6 13.4l4.2 4.2 1.4-1.4-4.2-4.2A7.5 7.5 0 0 0 10.5 3zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z"/></svg>',
  queue: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M3 5.6h11.6v1.7H3zM3 10.4h11.6v1.7H3zM3 15.2h7.4v1.7H3z"/><path d="M18.6 8.2v7.1a2.2 2.2 0 1 1-1.5-2.1V6.4l4.2-1v1.7z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 3.3c-5 0-9 3.3-9 7.4 0 2.3 1.3 4.4 3.3 5.7l-.7 3.2 3.5-1.8c.9.2 1.9.4 2.9.4 5 0 9-3.3 9-7.5S17 3.3 12 3.3z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M17 3.5l4 3.4-4 3.4v-2.2h-2.3c-.8 0-1.5.4-2 1l-4 6.2a4.4 4.4 0 0 1-3.6 1.9H2v-2h3.1c.8 0 1.5-.4 2-1l4-6.2a4.4 4.4 0 0 1 3.6-1.9H17V3.5zM2 8.2h3.1c.9 0 1.7.5 2.2 1.2l.9 1.3-1.2 1.9-1.1-1.7a.6.6 0 0 0-.5-.3H2v-2.4zm12.8 7.6H17v-2.2l4 3.4-4 3.4v-2.2h-2.6a4.4 4.4 0 0 1-3.6-1.9l-.8-1.2 1.2-1.9.9 1.4c.5.6 1.2 1 2 1z"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 4h10a3 3 0 0 1 3 3v5h-2V7a1 1 0 0 0-1-1H7V4z"/><path d="M15.5 2.2 19 5.4l-3.5 3.2V2.2z"/><path d="M17 20H7a3 3 0 0 1-3-3v-5h2v5a1 1 0 0 0 1 1h10v2z"/><path d="M8.5 21.8 5 18.6l3.5-3.2v6.4z"/></svg>',
  one: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 4h10a3 3 0 0 1 3 3v5h-2V7a1 1 0 0 0-1-1H7V4z"/><path d="M15.5 2.2 19 5.4l-3.5 3.2V2.2z"/><path d="M17 20H7a3 3 0 0 1-3-3v-5h2v5a1 1 0 0 0 1 1h10v2z"/><path d="M8.5 21.8 5 18.6l3.5-3.2v6.4z"/><path d="M11.4 9h1.7v6h-1.6v-4.2l-1.3.6-.3-1.3z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 20.3 4.6 13a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9A4.6 4.6 0 1 1 19.4 13z"/></svg>',
  note: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9 18.2a2.6 2.6 0 1 1-1.4-2.3V4.5l10-2v3.3l-8.1 1.6v8.6c0 .9-.2 1.5-.5 2.2z"/></svg>',
};

/* -------------------------------- 样式 -------------------------------- */

const CSS = `
#nm-root{position:fixed;inset:0;z-index:2147483001;display:flex;flex-direction:column;background:#000;color:#fff;
 font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Helvetica Neue",Arial,sans-serif;
 opacity:0;transform:scale(.985);transition:opacity .22s ease,transform .22s ease;overflow:hidden;-webkit-tap-highlight-color:transparent}
#nm-root.on{opacity:1;transform:scale(1)}
#nm-bg{position:absolute;inset:-15%;background-size:cover;background-position:center;filter:blur(60px) saturate(1.6);opacity:.42;transition:background-image .5s ease;pointer-events:none}
#nm-bg:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.88))}
.nm-top{position:relative;z-index:2;display:flex;align-items:flex-end;justify-content:space-between;gap:10px;
 padding:calc(env(safe-area-inset-top,0px) + 16px) 18px 6px}
.nm-title{font-size:30px;line-height:1.1;font-weight:800;letter-spacing:-.6px}
.nm-actions{display:flex;gap:8px;padding-bottom:4px}
.nm-ico{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 background:rgba(255,255,255,.13);backdrop-filter:blur(12px);color:#fff}
.nm-ico:active{transform:scale(.92)}
.nm-body{position:relative;z-index:2;flex:1;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:2px 16px 190px}
.nm-body::-webkit-scrollbar{display:none}
.nm-h2{font-size:20px;font-weight:800;letter-spacing:-.3px;margin:18px 2px 10px}
.nm-h3{font-size:14px;font-weight:600;opacity:.6;margin:14px 2px 8px}
.nm-row{display:flex;gap:12px;overflow-x:auto;padding:2px 2px 6px;scroll-snap-type:x mandatory}
.nm-row::-webkit-scrollbar{display:none}
.nm-card{flex:0 0 132px;scroll-snap-align:start}
.nm-card .cv{width:132px;height:132px;border-radius:10px;background:#222 center/cover no-repeat;box-shadow:0 8px 20px rgba(0,0,0,.45)}
.nm-card .nm-nm{font-size:12.5px;margin-top:7px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.nm-card .nm-ct{font-size:11px;opacity:.5;margin-top:2px}
.nm-hero{position:relative;border-radius:14px;overflow:hidden;padding:16px;background:linear-gradient(135deg,#fa233b,#c0392b);box-shadow:0 10px 26px rgba(250,35,59,.28)}
.nm-hero .t{font-size:15px;font-weight:700}
.nm-hero .s{font-size:12px;opacity:.8;margin-top:3px}
.nm-hero .go{position:absolute;right:14px;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center}
.nm-song{display:flex;align-items:center;gap:11px;padding:7px 2px;border-radius:10px}
.nm-song:active{background:rgba(255,255,255,.07)}
.nm-song .cv{width:46px;height:46px;border-radius:6px;background:#26262a center/cover no-repeat;flex:0 0 auto}
.nm-song .info{flex:1;min-width:0}
.nm-song .n{font-size:14.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-song .a{font-size:12px;opacity:.52;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-song .d{font-size:11px;opacity:.35;flex:0 0 auto}
.nm-song.on .n{color:#fa233b}
.nm-list-head{display:flex;align-items:center;gap:8px;margin:6px 0 10px}
.nm-back{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.13);display:flex;align-items:center;justify-content:center;transform:rotate(90deg)}
.nm-loading{font-size:13px;opacity:.45;padding:24px 2px;text-align:center}
.nm-empty{font-size:13px;opacity:.45;padding:30px 10px;text-align:center;line-height:1.7}
.nm-logincard{margin-top:14px;border-radius:16px;padding:18px;background:linear-gradient(150deg,#fa233b,#b9182c);
 display:flex;align-items:center;gap:14px;box-shadow:0 12px 28px rgba(0,0,0,.45)}
.nm-logincard .t{font-size:15px;font-weight:700}
.nm-logincard .s{font-size:12px;opacity:.82;margin-top:4px;line-height:1.5}
.nm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:999px;padding:9px 18px;
 font-size:13px;font-weight:600;background:rgba(255,255,255,.96);color:#111;white-space:nowrap}
.nm-btn.ghost{background:rgba(255,255,255,.12);color:#fff}
.nm-btn.red{background:#fa233b;color:#fff}
.nm-btn:active{opacity:.8}
.nm-mini{position:relative;overflow:hidden;display:flex;align-items:center;gap:10px;background:rgba(30,30,33,.95);border:1px solid rgba(255,255,255,.10);border-radius:14px;padding:7px 10px;margin-bottom:8px}
.nm-mini .cv{width:38px;height:38px;border-radius:6px;background:#2a2a2e center/cover no-repeat;flex:0 0 auto}
.nm-mini .info{flex:1;min-width:0}
.nm-mini .n{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-mini .a{font-size:11px;opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.nm-mbtn{width:32px;height:32px;display:flex;align-items:center;justify-content:center;color:#fff}
.nm-prog{position:absolute;left:0;right:0;top:0;height:2px;background:rgba(255,255,255,.15);border-radius:14px 14px 0 0;overflow:hidden}
.nm-prog i{display:block;height:100%;width:0;background:#fa233b;transition:width .25s linear}
.nm-bottom{position:absolute;left:0;right:0;bottom:0;z-index:6;padding:0 10px calc(env(safe-area-inset-bottom,0px) + 8px);
 background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.88) 45%)}
.nm-tabs{display:flex;gap:4px;background:rgba(28,28,30,.86);backdrop-filter:blur(26px);border-radius:16px;padding:6px;border:1px solid rgba(255,255,255,.07)}
.nm-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;padding:6px 0 5px;border-radius:12px;
 color:rgba(255,255,255,.5);transition:.18s}
.nm-tab.on{background:rgba(255,255,255,.15);color:#fff}
.nm-tab.on svg{color:#fa233b}
.nm-player{position:absolute;inset:0;z-index:9;background:#08080a;transform:translateY(100%);transition:transform .34s cubic-bezier(.32,.8,.28,1);
 display:flex;flex-direction:column;overflow:hidden}
.nm-player.on{transform:translateY(0)}
.nm-player .bg{position:absolute;inset:-20%;background-size:cover;background-position:center;filter:blur(70px) saturate(1.7);opacity:.5}
.nm-player .gl{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.9))}
.nm-player .inner{position:relative;z-index:2;flex:1;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top,0px) + 8px) 24px calc(env(safe-area-inset-bottom,0px) + 28px)}
.nm-player .ptop{display:flex;align-items:center;justify-content:space-between;font-size:11px;letter-spacing:.12em;opacity:.7;text-transform:uppercase}
.nm-artwrap{flex:0 0 auto;display:flex;align-items:center;justify-content:center;padding:0}
.nm-spacer{flex:1 1 auto;min-height:8px}
.nm-player .cover{width:min(64vw,252px);height:min(64vw,252px);border-radius:12px;margin:0;background:#1c1c1f center/cover no-repeat;
 box-shadow:0 26px 60px rgba(0,0,0,.65);transition:transform .4s}
.nm-player.paused .cover{transform:scale(.86)}
.nm-player .pleft{display:flex;align-items:center;gap:3px;padding:6px 0}
.nm-player .pright{display:flex;align-items:center;gap:14px}
.nm-player .ptool{font-size:11.5px;letter-spacing:.04em;opacity:.72;padding:6px 0}
.nm-pager{display:flex;width:200%;flex:1;min-height:0;transition:transform .34s cubic-bezier(.32,.8,.28,1);touch-action:pan-y}
.nm-pager.p2{transform:translateX(-50%)}
.nm-pane{width:50%;flex:0 0 50%;display:flex;flex-direction:column;justify-content:center;min-width:0;min-height:0}
.nm-dots{display:flex;justify-content:center;gap:6px;padding:2px 0 10px}
.nm-dots i{width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.24);transition:.25s}
.nm-dots i.on{width:16px;border-radius:3px;background:#fff}
.nm-disc{width:min(80vw,318px);height:min(80vw,318px);border-radius:50%;position:relative;flex:0 0 auto;
 display:flex;align-items:center;justify-content:center;overflow:hidden;
 background:
  radial-gradient(circle at 50% 50%,#111114 0 46%,#1d1d22 46.6% 47.2%,#0c0c0f 47.8% 58%,#1b1b20 58.6% 59.2%,#0b0b0e 59.8% 72%,#202026 72.6% 73.2%,#0d0d10 73.8% 100%);
 box-shadow:0 26px 52px rgba(0,0,0,.62),inset 0 0 0 1px rgba(255,255,255,.07),inset 0 0 40px rgba(0,0,0,.85);
 animation:nm-spin 24s linear infinite;animation-play-state:paused}
.nm-player:not(.paused) .nm-disc{animation-play-state:running}
.disc-cover{width:54%;height:54%;border-radius:50%;background:#1c1c20 center/cover no-repeat;position:relative;
 box-shadow:0 0 0 5px rgba(0,0,0,.62),0 0 0 6px rgba(255,255,255,.08),0 10px 24px rgba(0,0,0,.5)}
.disc-hole{position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;
 background:#0a0a0c;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55);z-index:2}
.nm-ask{position:absolute;inset:0;z-index:14;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55);backdrop-filter:blur(6px)}
.nm-ask.on{display:flex}
.nm-ask .card{width:min(78%,320px);border-radius:18px;padding:20px 18px;background:#1f1f22;border:1px solid rgba(255,255,255,.1);box-shadow:0 24px 50px rgba(0,0,0,.6);text-align:center}
.nm-ask .who{font-size:12px;letter-spacing:.06em;color:#ff6b7d}
.nm-ask .song{font-size:16px;font-weight:700;margin:8px 0 4px;color:#fff}
.nm-ask .tip{font-size:12px;color:rgba(255,255,255,.55);margin-top:6px}
.nm-ask .tip b{color:#fff}
.nm-ask .row{display:flex;gap:10px;margin-top:16px}
.nm-ask .row .nm-btn{flex:1}
.nm-player .nm-meta{padding-top:30px}
.nm-player .nm-hint{font-size:11px;color:rgba(255,255,255,.32);margin-top:14px;letter-spacing:.02em}
.nm-player .pn{font-size:23px;font-weight:800;letter-spacing:-.3px;margin-top:0;padding-top:24px;line-height:1.3}
.nm-player .pa{font-size:14px;color:rgba(255,255,255,.6);margin-top:5px}
.nm-lrc{flex:1 1 auto;min-height:120px;margin-top:4px;overflow:hidden;position:relative;display:flex;flex-direction:column;
 justify-content:center;gap:2px;-webkit-mask-image:linear-gradient(180deg,transparent,#000 20%,#000 80%,transparent);
 mask-image:linear-gradient(180deg,transparent,#000 20%,#000 80%,transparent)}
.nm-lrc .ln{font-size:14.5px;line-height:1.42;color:rgba(255,255,255,.34);transition:.35s;text-align:center;padding:5px 8px}
.nm-lrc .ln .tr{font-size:11px;line-height:1.4;margin-top:2px;color:rgba(255,255,255,.3)}
.nm-lrc .ln.on{color:#fff;font-weight:700;font-size:17px}
.nm-lrc .ln.on .tr{font-weight:400;color:rgba(255,255,255,.6);margin-top:3px}
.nm-bar{position:relative;height:16px;display:flex;align-items:center;margin-top:12px}
.nm-bar .tr{position:relative;width:100%;height:4px;border-radius:2px;background:rgba(255,255,255,.2);overflow:hidden}
.nm-bar .tr i{position:absolute;left:0;top:0;bottom:0;width:0;background:#fff;border-radius:2px}
.nm-time{display:flex;justify-content:space-between;font-size:10.5px;opacity:.45;margin-top:-6px}
.nm-ctrl{display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding:0 2px}
.nm-ctrl .grp{display:flex;align-items:center;gap:6px;flex:1 1 0;min-width:0}
.nm-ctrl .grp:last-child{justify-content:flex-end}
.nm-ctrl .b.on{color:#ff2d55;opacity:1}
.nm-ctrl .b{width:38px;height:44px;display:flex;align-items:center;justify-content:center;opacity:.86}
.nm-ctrl .big{width:62px;height:62px;flex:0 0 62px;border-radius:50%;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(0,0,0,.4)}
.nm-ctrl .big:active{transform:scale(.94)}
.nm-ctrl .sm{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center}
.nm-prow{display:flex;align-items:center;justify-content:space-between;margin-top:16px;gap:10px}
.nm-room{margin-top:14px;border-radius:16px;padding:16px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08)}
.nm-room .top{display:flex;align-items:center;gap:10px}
.nm-av{width:44px;height:44px;border-radius:50%;background:#333 center/cover no-repeat;display:flex;align-items:center;justify-content:center;
 font-size:16px;font-weight:700;color:#fff;flex:0 0 auto}
.nm-room .nm{font-size:15px;font-weight:700}
.nm-room .nm-rst{font-size:11.5px;color:rgba(255,255,255,.5);margin-top:3px}
.nm-note{font-size:11.5px;opacity:.45;line-height:1.6;margin-top:10px}
.nm-eq{display:flex;align-items:flex-end;gap:2px;height:14px}
.nm-eq i{width:2.5px;background:#fa233b;border-radius:2px;animation:nm-eq 1s ease-in-out infinite;height:4px}
.nm-eq i:nth-child(2){animation-delay:.2s}.nm-eq i:nth-child(3){animation-delay:.4s}.nm-eq i:nth-child(4){animation-delay:.6s}
@keyframes nm-eq{0%,100%{height:4px}50%{height:14px}}
.nm-eq.pause i{animation:none;height:4px}
.nm-sheet{position:absolute;inset:0;z-index:11;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);display:none;align-items:flex-end}
.nm-sheet.on{display:flex}
.nm-sheet .panel{width:100%;max-height:88%;overflow-y:auto;background:#1b1b1d;border-radius:20px 20px 0 0;padding:18px 18px calc(env(safe-area-inset-bottom,0px) + 20px);
 transform:translateY(100%);transition:transform .28s cubic-bezier(.32,.8,.28,1)}
.nm-sheet.on .panel{transform:translateY(0)}
.nm-sheet .nm-shd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.nm-sheet .nm-shd b{font-size:16px}
.nm-sheet .nm-hx{font-size:13px;color:#fa233b}
.nm-label{font-size:11.5px;opacity:.5;margin:16px 0 6px;letter-spacing:.02em}
.nm-input{width:100%;box-sizing:border-box;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);border-radius:11px;
 padding:11px 13px;color:#fff;font-size:14px;outline:none}
.nm-qr{margin:16px auto 4px;width:184px;height:184px;border-radius:12px;background:#fff center/contain no-repeat;display:flex;
 align-items:center;justify-content:center;color:#111;font-size:12px;flex-direction:column;gap:8px}
.nm-qr img{width:176px;height:176px;display:block}
.nm-qst{text-align:center;font-size:12.5px;opacity:.75;margin-top:12px;line-height:1.6}
.nm-me{display:flex;align-items:center;gap:14px;margin-top:8px}
.nm-me .av{width:62px;height:62px;border-radius:50%;background:#333 center/cover no-repeat;flex:0 0 auto}
.nm-me .nm{font-size:19px;font-weight:800}
.nm-me .id{font-size:11px;opacity:.45;margin-top:4px}
.nm-set-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 0;font-size:14px;border-bottom:1px solid rgba(255,255,255,.06)}
.nm-set-row > span{white-space:nowrap;flex:0 0 auto;font-size:13px;opacity:.8}
.nm-set-row .nm-seg{flex:0 1 auto;max-width:76%;margin-left:auto}
.nm-sess{display:flex;align-items:center;gap:12px;padding:9px 2px}
.nm-sess .info{flex:1;min-width:0}
.nm-sess .n{font-size:14.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-sess .s{font-size:11.5px;opacity:.45;margin-top:2px}
.nm-sess .go{font-size:12px;padding:6px 13px;border-radius:999px;background:rgba(250,35,59,.16);color:#ff5c74;font-weight:600}
.nm-ball{position:fixed;right:14px;bottom:110px;width:52px;height:52px;border-radius:50%;z-index:2147482900;
 display:flex;align-items:center;justify-content:center;overflow:visible;touch-action:none;
 background:rgba(22,22,25,.72);backdrop-filter:blur(18px) saturate(1.5);
 box-shadow:0 12px 26px rgba(0,0,0,.42),inset 0 0 0 1px rgba(255,255,255,.16);
 transition:transform .16s ease,opacity .25s ease;opacity:.97}
.nm-ball:active{transform:scale(.93)}
.nm-ball .art{position:absolute;left:2px;top:2px;width:calc(100% - 4px);height:calc(100% - 4px);border-radius:50%;object-fit:cover;
 animation:nm-spin 14s linear infinite;animation-play-state:paused;opacity:0;transition:opacity .3s;pointer-events:none}
.nm-ball.has-art .art{opacity:1}
.nm-ball:not(.has-art){background:radial-gradient(circle at 34% 28%,rgba(250,35,59,.5),rgba(24,24,27,.96) 72%)}
.nm-ball.playing .art{animation-play-state:running}
.nm-ball .veil{position:absolute;inset:0;border-radius:50%;pointer-events:none;
 background:radial-gradient(circle at 32% 24%,rgba(255,255,255,.22),rgba(255,255,255,0) 58%)}
.nm-ball .prog{position:absolute;left:0;top:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none;z-index:3}
.nm-ball .prog circle{fill:none;stroke-width:1.8}
.nm-ball .prog .tr{stroke:rgba(255,255,255,.28)}
.nm-ball .prog .pg{stroke:#fa233b;stroke-linecap:round;stroke-dasharray:150.8;stroke-dashoffset:150.8;transition:stroke-dashoffset .5s linear}
.nm-ball .hole{position:absolute;width:9px;height:9px;border-radius:50%;background:rgba(10,10,12,.72);
 box-shadow:0 0 0 1.5px rgba(255,255,255,.6) inset;display:none;pointer-events:none}
.nm-ball .ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;opacity:.95;pointer-events:none}
.nm-ball .badge{position:absolute;right:-3px;bottom:-3px;width:19px;height:19px;border-radius:50%;
 background:#fa233b;color:#fff;display:none;align-items:center;justify-content:center;border:2px solid #0a0a0c;
 box-shadow:0 2px 6px rgba(0,0,0,.45)}
.nm-ball .badge svg{width:9px;height:9px;margin-left:1px}
.nm-ball.paused .badge{display:flex}
.nm-ball.hide{opacity:0;pointer-events:none;transform:scale(.6)}
.nm-ball[data-style="vinyl"]{background:radial-gradient(circle at 50% 50%,#0d0d0f 29%,#27272b 30%,#121214 61%,#2d2d31 62%,#0e0e10 100%)}
.nm-ball[data-style="vinyl"] .art{left:25%;top:25%;width:50%;height:50%}
.nm-ball[data-style="vinyl"] .hole{display:block}
.nm-ball[data-style="vinyl"] .veil{opacity:0}
.nm-ball[data-style="minimal"]{background:#fff;
 box-shadow:0 10px 24px rgba(0,0,0,.22),0 2px 6px rgba(0,0,0,.1),inset 0 0 0 1px rgba(0,0,0,.07)}
.nm-ball[data-style="minimal"] .art{opacity:0}
.nm-ball[data-style="minimal"] .veil{opacity:0}
.nm-ball[data-style="minimal"] .ph{color:#fa233b}
.nm-ball[data-style="minimal"] .prog .tr{stroke:rgba(0,0,0,.12)}
.nm-ball[data-style="minimal"] .badge{border-color:#fff}
.nm-seg{display:flex;gap:2px;background:rgba(255,255,255,.08);padding:3px;border-radius:10px}
.nm-seg b{flex:0 1 auto;padding:6px 7px;border-radius:7px;font-size:12px;font-weight:500;color:rgba(255,255,255,.7);white-space:nowrap;text-align:center}
.nm-seg b.on{background:#fff;color:#111;font-weight:700}
.nm-prevwrap{display:flex;align-items:center;gap:12px;margin-top:16px;padding:14px;border-radius:14px;background:rgba(255,255,255,.05)}
.nm-prevwrap span{font-size:11.5px;opacity:.5;line-height:1.6}
.nm-since{font-size:11px;color:rgba(255,255,255,.4);margin-top:4px}
.nm-planline{margin-top:12px;padding:9px 12px;border-radius:11px;background:rgba(250,35,59,.13);color:#ff7183;font-size:12px;text-align:center}
.nm-planline.off{background:rgba(255,255,255,.06);color:rgba(255,255,255,.5)}
.nm-tools{display:flex;gap:6px;margin-top:12px}
.nm-tool{flex:1 1 0;min-width:0;text-align:center;padding:8px 4px;border-radius:11px;background:rgba(255,255,255,.08);font-size:11.5px;color:rgba(255,255,255,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-ball .ph i{display:block;width:2.5px;height:7px;border-radius:2px;background:#fff;margin:0 1px;opacity:.92}
.nm-ball .ph i:nth-child(2){height:11px}
.nm-ball.playing .ph i{animation:nmwave .9s ease-in-out infinite}
.nm-ball.playing .ph i:nth-child(2){animation-delay:.15s}
.nm-ball.playing .ph i:nth-child(3){animation-delay:.3s}
@keyframes nmwave{0%,100%{transform:scaleY(.45)}50%{transform:scaleY(1.25)}}
.nm-ball .ph em{display:block;width:6px;height:6px;border-radius:50%;background:#fff;box-shadow:0 0 0 0 rgba(255,255,255,.55)}
.nm-ball.playing .ph em{animation:nmpulse 1.4s ease-out infinite}
@keyframes nmpulse{0%{box-shadow:0 0 0 0 rgba(255,255,255,.55)}70%{box-shadow:0 0 0 9px rgba(255,255,255,0)}100%{box-shadow:0 0 0 0 rgba(255,255,255,0)}}
.nm-ball .ph svg{width:42%;height:42%}
.nm-ball.playing[data-icon="heart"] .ph svg{animation:nmpulseHeart 1.1s ease-in-out infinite}
@keyframes nmpulseHeart{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
.nm-achrow{display:flex;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.nm-achrow .bd{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.07);display:flex;align-items:center;justify-content:center;font-size:14px;color:rgba(255,255,255,.35)}
.nm-achrow.on .bd{background:rgba(250,35,59,.9);color:#fff}
.nm-achrow .n{font-size:14px;font-weight:600}
.nm-achrow .s{font-size:11.5px;color:rgba(255,255,255,.45);margin-top:2px}
.nm-achrow .pb{height:4px;border-radius:2px;background:rgba(255,255,255,.09);margin-top:7px;overflow:hidden}
.nm-achrow .pb i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#fa233b,#ff7a8a)}
.nm-achrow .v{font-size:11px;color:rgba(255,255,255,.42);white-space:nowrap}
.nm-achgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}
.nm-achcard{position:relative;border-radius:16px;padding:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07);overflow:hidden}
.nm-achcard.on{background:linear-gradient(155deg,rgba(250,35,59,.22),rgba(250,35,59,.04));border-color:rgba(250,35,59,.42)}
.nm-achcard .ic{width:34px;height:34px;border-radius:11px;background:rgba(255,255,255,.07);display:flex;align-items:center;justify-content:center;font-size:17px;line-height:1;opacity:.5}
.nm-achcard.on .ic{background:rgba(250,35,59,.22);opacity:1}
.nm-achcard .n{font-size:12.5px;font-weight:600;margin-top:9px;letter-spacing:.2px}
.nm-achcard .s{font-size:10.5px;color:rgba(255,255,255,.42);margin-top:3px;line-height:1.45;min-height:28px}
.nm-achcard .pb{height:3px;border-radius:2px;background:rgba(255,255,255,.1);overflow:hidden;margin-top:8px}
.nm-achcard .pb i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#fa233b,#ff7a8a)}
.nm-achcard .v{font-size:10px;color:rgba(255,255,255,.4);margin-top:5px}
.nm-achcard .ok{position:absolute;right:10px;top:10px;width:18px;height:18px;border-radius:50%;background:linear-gradient(160deg,#ff3b5c,#e0133a);color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}
.nm-achnext{margin:2px 0 12px;padding:12px 14px;border-radius:14px;background:rgba(250,35,59,.1);border:1px solid rgba(250,35,59,.2);font-size:11.5px;color:rgba(255,255,255,.68);line-height:1.5}
.nm-achnext b{color:#ff5773}
.nm-cmt{padding:13px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.nm-cmt-u{display:flex;align-items:center;gap:9px}
.nm-cmt-av{width:32px;height:32px;border-radius:50%;background:#3a3a40 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:13px;color:#fff;flex:0 0 auto}
.nm-cmt-n{font-size:12.5px;color:rgba(255,255,255,.74);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-cmt-n i{font-style:normal;font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(250,35,59,.2);color:#ff7183;margin-left:4px}
.nm-cmt-t{font-size:10.5px;color:rgba(255,255,255,.32);margin-top:2px}
.nm-cmt-l{font-size:11px;color:rgba(255,255,255,.34);flex:0 0 auto}
.nm-cmt-c{font-size:13.5px;line-height:1.62;margin-top:7px;color:rgba(255,255,255,.9);padding-left:41px}
.nm-cmt-head{font-size:12px;color:rgba(255,255,255,.45);margin:2px 0 4px}
.nm-chips{display:flex;gap:7px;flex-wrap:wrap}
.nm-chips b{padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.08);font-size:12.5px;font-weight:500;color:rgba(255,255,255,.72)}
.nm-chips b.on{background:rgba(250,35,59,.92);color:#fff;font-weight:600}
.nm-planwhen{margin-top:14px;font-size:12px;color:rgba(255,255,255,.5)}
.nm-planwhen b{color:#fff}
.nm-seg2{display:flex;gap:4px;background:rgba(255,255,255,.07);padding:4px;border-radius:12px;margin:10px 0 14px}
.nm-seg2 b{flex:1;text-align:center;padding:8px 0;border-radius:9px;font-size:13px;font-weight:500;color:rgba(255,255,255,.6);transition:.2s}
.nm-seg2 b.on{background:rgba(255,255,255,.92);color:#111;font-weight:600}
.nm-prevstage{margin:12px 0 4px;border-radius:16px;padding:22px 16px;display:flex;justify-content:center;
 background:radial-gradient(circle at 1px 1px, rgba(255,255,255,.08) 1px, transparent 0) 0 0/18px 18px, rgba(255,255,255,.045);
 box-shadow:inset 0 0 0 1px rgba(255,255,255,.05)}
.nm-prevwrap{display:flex;align-items:center;gap:16px;margin:0;padding:0;background:none;border-radius:0}
.nm-prevtext b{display:block;font-size:13.5px;margin-bottom:3px}
.nm-prevtext span{font-size:11.5px;opacity:.5;line-height:1.5}
.nm-prev{position:relative!important;right:auto!important;bottom:auto!important;left:auto!important;top:auto!important;
 margin:0!important;opacity:1!important;transform:none!important;flex:0 0 auto}

/* ---------- 一起听 2.0 ---------- */
.nm-tw{margin-top:12px}
.nm-hero{position:relative;border-radius:20px;overflow:hidden;padding:16px 16px 14px;
 background:linear-gradient(158deg,rgba(250,35,59,.26),rgba(255,255,255,.055) 58%,rgba(255,255,255,.03));
 border:1px solid rgba(255,255,255,.1);box-shadow:0 12px 28px rgba(0,0,0,.34)}
.nm-hero .bg{position:absolute;inset:-28%;background-position:center;background-size:cover;filter:blur(30px) saturate(1.25);opacity:.34;pointer-events:none}
.nm-hero .gt{position:relative;display:flex;align-items:center;gap:12px}
.nm-hero .av{width:54px;height:54px;border-radius:50%;background:#333 center/cover no-repeat;display:flex;align-items:center;justify-content:center;
 font-size:20px;font-weight:700;color:#fff;flex:0 0 auto;box-shadow:0 0 0 2px rgba(255,255,255,.2),0 8px 20px rgba(0,0,0,.45)}
.nm-hero .nm{font-size:17.5px;font-weight:800;letter-spacing:-.2px}
.nm-hero .st{display:flex;align-items:center;gap:6px;font-size:11.5px;color:rgba(255,255,255,.62);margin-top:5px}
.nm-hero .sdot{width:5.5px;height:5.5px;border-radius:50%;background:#32d15c;box-shadow:0 0 7px rgba(50,209,92,.9)}
.nm-hero .sdot.off{background:rgba(255,255,255,.32);box-shadow:none}
.nm-stats{position:relative;display:flex;margin-top:14px;background:rgba(0,0,0,.26);border-radius:14px;overflow:hidden}
.nm-stats > div{flex:1;padding:10px 4px;text-align:center}
.nm-stats > div+div{box-shadow:inset 1px 0 0 rgba(255,255,255,.07)}
.nm-stats b{display:block;font-size:13.5px;font-weight:700;letter-spacing:-.2px}
.nm-stats span{display:block;font-size:9.5px;color:rgba(255,255,255,.42);margin-top:3px}
.nm-np{position:relative;display:flex;align-items:center;gap:10px;margin-top:10px;padding:9px 10px;border-radius:13px;background:rgba(255,255,255,.09)}
.nm-np .cv{width:36px;height:36px;border-radius:8px;background:#26262a center/cover no-repeat;flex:0 0 auto}
.nm-np .i{flex:1;min-width:0}
.nm-np .n{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-np .a{font-size:10.5px;color:rgba(255,255,255,.46);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-twc{margin-top:12px;border-radius:16px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.07);overflow:hidden}
.nm-twrow{display:flex;align-items:center;gap:11px;padding:12px 13px}
.nm-twrow+.nm-twrow{box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.nm-twrow .ic{width:30px;height:30px;border-radius:9px;background:rgba(250,35,59,.18);color:#ff6f82;display:flex;align-items:center;justify-content:center;flex:0 0 auto}
.nm-twrow .ic svg{width:17px;height:17px}
.nm-twrow .tx{flex:1;min-width:0}
.nm-twrow b{display:block;font-size:12.5px;font-weight:600}
.nm-twrow span{display:block;font-size:10.5px;color:rgba(255,255,255,.46);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-twrow em{font-style:normal;color:rgba(255,255,255,.28);font-size:16px;line-height:1}
.nm-twrow.off .ic{background:rgba(255,255,255,.07);color:rgba(255,255,255,.5)}
.nm-twgrid{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin-top:12px}
.nm-twgrid .c{padding:10px 1px 8px;border-radius:13px;background:rgba(255,255,255,.06);text-align:center;color:rgba(255,255,255,.84)}
.nm-twgrid .c svg{width:18px;height:18px;margin:0 auto 5px;display:block;opacity:.92}
.nm-twgrid .c span{font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.nm-cta{display:flex;gap:8px;margin-top:12px}
.nm-cta .m{flex:1.4;text-align:center;padding:12px 0;border-radius:13px;background:#fa233b;font-size:13.5px;font-weight:600;color:#fff;
 box-shadow:0 10px 22px rgba(250,35,59,.34)}
.nm-cta .m:active{transform:scale(.97)}
.nm-cta .g{flex:1;text-align:center;padding:12px 0;border-radius:13px;background:rgba(255,255,255,.08);font-size:13.5px;color:rgba(255,255,255,.86)}
.nm-twfoot{display:flex;align-items:center;justify-content:space-between;margin:14px 4px 2px;font-size:11.5px;color:rgba(255,255,255,.4)}
.nm-twfoot .q{display:flex;align-items:center;gap:5px}
.nm-pickhero{margin:4px 2px 16px}
.nm-pickhero b{display:block;font-size:23px;font-weight:800;letter-spacing:-.6px;line-height:1.28}
.nm-pickhero span{display:block;font-size:11.5px;color:rgba(255,255,255,.45);margin-top:7px;line-height:1.5}
.nm-picklist{border-radius:18px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);overflow:hidden}
.nm-pick{display:flex;align-items:center;gap:12px;padding:11px 13px}
.nm-pick+.nm-pick{box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.nm-pick .av{width:40px;height:40px;border-radius:50%;background:#333 center/cover no-repeat;display:flex;align-items:center;justify-content:center;
 font-size:15px;font-weight:700;color:#fff;flex:0 0 auto}
.nm-pick .in{flex:1;min-width:0}
.nm-pick .n{font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-pick .s{font-size:10.5px;color:rgba(255,255,255,.42);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-pick .go{font-size:12px;padding:6px 14px;border-radius:999px;background:rgba(250,35,59,.96);color:#fff;font-weight:600;flex:0 0 auto}
.nm-empty{border-radius:16px;background:rgba(255,255,255,.04);padding:26px 16px;text-align:center;font-size:12px;color:rgba(255,255,255,.4)}
@keyframes nm-spin{to{transform:rotate(360deg)}}
`;

/* ------------------------------ 插件主体 ------------------------------ */

export default {
  manifest: {
    id: "netease-music-apple",
    name: "网易云音乐",
    apiVersion: 1,
    version: "1.6.0",
    author: "可丽饼",
    description: "仿 Apple Music 版面的网易云播放器：填地址扫码登录、看自己歌单、邀请角色一起听",
    permissions: ["chat.read", "ai"],
    settings: [
      { key: "apiBase", label: "网易云 API 地址（NeteaseCloudMusicApi，如 http://localhost:3000）", type: "text", default: DEF_API },
      { key: "homepage", label: "网易云主页链接或 UID（不登录也能看公开歌单）", type: "text", default: "" },
      {
        key: "level",
        label: "音质",
        type: "select",
        default: "exhigh",
        options: [
          { value: "standard", label: "标准" },
          { value: "higher", label: "较高" },
          { value: "exhigh", label: "极高" },
          { value: "lossless", label: "无损" },
        ],
      },
      { key: "ball", label: "显示悬浮球", type: "boolean", default: true },
      {
        key: "charLang",
        label: "一起听时角色用什么语言说话",
        type: "select",
        default: "zh",
        options: [{ value: "zh", label: "中文" }, { value: "en", label: "English" }],
      },
      { key: "charControl", label: "允许角色自己切歌/暂停", type: "boolean", default: true },
      { key: "taSwitch", label: "允许 TA 主动想切歌（会先问你）", type: "boolean", default: true },
      { key: "lyricTrans", label: "歌词显示翻译", type: "boolean", default: true },
    ],
  },

  setup(ctx) {
    /* 样式必须第一时间注入，否则界面是「有结构没样式」的一堆黑字 */
    (function injectStyles() {
      try {
        if (ctx.ui && typeof ctx.ui.injectCSS === "function") {
          ctx.ui.injectCSS(CSS);
          return;
        }
      } catch (e) {}
      try {
        if (document.getElementById("nm-style")) return;
        const st = document.createElement("style");
        st.id = "nm-style";
        st.textContent = CSS;
        (document.head || document.documentElement).appendChild(st);
      } catch (e) {}
    })();

    /* 全局单例：宿主如果把这个插件在同一页面里挂了两次，也只共用一份状态和一个音频对象，不会出现两份声音 */
    const GS = typeof globalThis !== "undefined" ? globalThis : window;

    /* ----------------------------- 状态 ----------------------------- */
    const S = GS.__nmState || (GS.__nmState = {
      apiBase: "",
      cookie: "",
      profile: null,
      uid: "",
      tab: "rec",
      view: "tab", // tab | playlist
      queue: [],
      idx: -1,
      cur: null,
      playing: false,
      loadingSong: false,
      audioId: null, /* 音频元素里真正装着的歌 id，用来防止“显示 A 却在放 B” */
      lrc: [],
      lrcIdx: -1,
      room: null,
      page: 0, // 播放页第几屏：0 唱片 1 歌词
      liked: new Set(),
      comments: [],
      mode: "loop", // loop | single | shuffle
      cache: {},
      authFail: false,
      passMap: {}, // 每首歌完整播完的遍数
      passReady: false, // 当前歌已听满两遍，等 TA 来问
    });

    const REG = new Map();
    let REGN = 0;
    const reg = (o) => {
      const k = "r" + ++REGN;
      REG.set(k, o);
      return k;
    };
    const cached = (k, ms, fn) => {
      const hit = S.cache[k];
      if (hit && Date.now() - hit.t < ms) return hit.v;
      const v = fn();
      S.cache[k] = { t: Date.now(), v };
      return v;
    };

    const setting = (k, d) => {
      if (k === "lyricTrans" && typeof S.lyricTransOff === "boolean") return !S.lyricTransOff;
      const v = ctx.system.settings.get(k);
      return v === undefined || v === null || v === "" ? d : v;
    };

    /* 音频对象：宿主环境万一禁用 Audio，也不能让整个插件挂掉 */
    let audio;
    try {
      audio = GS.__nmAudio || new Audio();
      GS.__nmAudio = audio;
      audio.preload = "auto";
      audio.volume = 1;
    } catch (e) {
      audio = {
        src: "",
        paused: true,
        duration: 0,
        currentTime: 0,
        addEventListener: function () {},
        play: function () {
          return Promise.resolve();
        },
        pause: function () {},
      };
    }

    let root = null;
    let ball = null;
    let ballTimer = null;
    let rootTimer = null;
    const toast = (t) => {
      try {
        ctx.ui.toast(t);
      } catch (e) {}
    };

    /* ---------------------------- 网络层 ---------------------------- */
    function withTimeout(p, ms) {
      return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("请求超时，检查 API 地址是否可用")), ms))]);
    }

    async function req(path, params, opt) {
      opt = opt || {};
      const base = (S.apiBase || "").replace(/\/+$/, "");
      if (!base) throw new Error("还没填网易云 API 地址");
      const p = Object.assign({}, params || {});
      if (opt.auth !== false && S.cookie) p.cookie = S.cookie;
      p.timestamp = Date.now();
      const qs = Object.keys(p)
        .filter((k) => p[k] !== undefined && p[k] !== null && p[k] !== "")
        .map((k) => k + "=" + encodeURIComponent(p[k]))
        .join("&");
      const url = base + path + (qs ? (path.indexOf("?") >= 0 ? "&" : "?") + qs : "");
      const fetcher = (ctx.system && ctx.system.fetch) || window.fetch.bind(window);
      let res;
      try {
        res = await withTimeout(fetcher(url, { method: "GET" }), 16000);
      } catch (e) {
        if (String(e && e.message).indexOf("超时") >= 0) throw e;
        throw new Error("连不上 " + base + "（服务没启动或没开 CORS）");
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (e) {
        throw new Error("接口返回的不是 JSON，检查地址是否写错");
      }
      if (json && (json.code === 301 || json.code === -462)) {
        S.authFail = true;
        throw new Error("登录已失效，重新扫码一下");
      }
      if (json && (json.code === 460 || json.code === -460)) {
        throw new Error("被网易云风控了（460），过一会儿再试");
      }
      return json;
    }

    /* ---------------------------- 账号 ---------------------------- */
    function nickname() {
      return (S.profile && (S.profile.nickname || S.profile.userName)) || "";
    }
    function avatarUrl() {
      return (S.profile && (S.profile.avatarUrl || S.profile.avatar)) || "";
    }
    const logged = () => !!(S.cookie && S.profile);

    async function loadAccount() {
      const r = await req("/user/account");
      if (r && r.profile) {
        S.profile = r.profile;
        S.uid = String(r.profile.userId || "");
        ctx.system.storage.set(K.profile, S.profile);
        ctx.system.storage.set(K.uid, S.uid);
        return true;
      }
      return false;
    }

    function uidFromHomepage() {
      const raw = String(setting("homepage", "") || "").trim();
      if (!raw) return "";
      if (/^\d{5,}$/.test(raw)) return raw;
      const m = raw.match(/[?&#]id=(\d+)/) || raw.match(/(\d{5,})/);
      return m ? m[1] : "";
    }

    async function ensureApi() {
      S.apiBase = String(setting("apiBase", DEF_API) || DEF_API).trim();
      if (!/^https?:\/\//i.test(S.apiBase)) S.apiBase = "http://" + S.apiBase;
      return S.apiBase;
    }

    /* ---------------------------- 播放器 ---------------------------- */
    function setCur(song) {
      S.cur = song;
      try {
        ctx.system.storage.set(K.last, {
          id: song.id,
          name: song.name,
          ar: song.ar || song.artists,
          al: song.al || { picUrl: song.picUrl },
          dt: song.dt,
          pos: 0,
          at: Date.now(),
        });
      } catch (e) {}
      if (root) {
        const bg = root.querySelector("#nm-bg");
        if (bg) bg.style.backgroundImage = "url(" + coverOf(song) + ")";
      }
      const pbg = root && root.querySelector(".nm-player .bg");
      if (pbg) pbg.style.backgroundImage = "url(" + coverOf(song) + ")";
      syncRoomPrompt();
    }

    let playToken = 0;
    let skipTries = 0;
    let errTries = {};
    /* 想不想放（用户意图）与“被浏览器拦了”——后台起播被拦时靠这两条自动接上 */
    let wantPlay = false;
    let blockedPlay = false;

    /* 任何一次落到插件里的手势、或者切回前台，都把该放的歌接着放起来 */
    function audioResume() {
      if (!wantPlay || !S.cur || !S.cur.id) return;
      const id = String(S.cur.id);
      if (!audio.src || String(S.audioId) !== id) {
        playSong(S.cur, null, -1);
        return;
      }
      if (!audio.paused) return;
      audio.play()
        .then(() => {
          blockedPlay = false;
        })
        .catch(() => {});
    }

    /* 把音频元素彻底清空：避免“上一步的歌”留在 src 里，被误当成当前歌播放 */
    function clearAudio() {
      try {
        audio.pause();
      } catch (e) {}
      try {
        audio.removeAttribute("src");
        audio.load();
      } catch (e) {}
      S.audioId = null;
    }

    /* 这首放不了就自动找下一首，最多连跳 3 首，防止一条坏队列无限转 */
    function autoSkip(why) {
      if (S.queue.length > 1 && skipTries < 3) {
        skipTries++;
        S.idx = (S.idx + 1) % S.queue.length;
        toast(why + "，自动换下一首");
        setTimeout(() => {
          if (S.queue[S.idx]) playSong(S.queue[S.idx], null, -1);
        }, 700);
      } else {
        skipTries = 0;
        toast(why + "，先停在这儿，稍后点播放再试");
      }
    }

    async function playSong(song, list, index, resumePos) {
      if (!song) return;
      const token = ++playToken;
      if (list) {
        S.queue = list;
        S.idx = index >= 0 ? index : 0;
      }
      setCur(song);
      histPush(song);
      bumpStat("songs", 1);
      try {
        const hh = new Date().getHours();
        if (hh < 5) bumpStat("night", 1);
        else if (hh < 9) bumpStat("early", 1);
      } catch (e) {}
      markDay();
      S.comments = [];
      if (S.cur && S.cur.id) {
        loadComments(song.id).then((l) => {
          if (S.cur && String(S.cur.id) === String(song.id)) {
            S.comments = l;
            syncRoomPrompt();
          }
        }).catch(() => {});
      }
      S.lrc = [];
      S.lrcIdx = -1;
      S.loadingSong = true;
      renderAll();
      try {
        const r = await req("/song/url/v1", { id: song.id, level: setting("level", "exhigh") });
        if (token !== playToken) return; /* 已经点到别的歌了，丢弃这次结果 */
        const d = (r && r.data && r.data[0]) || null;
        S.loadingSong = false;
        if (!d || !d.url) {
          clearAudio();
          renderAll();
          autoSkip("《" + song.name + "》没有可播的音源（VIP 或没版权）");
          return;
        }
        audio.src = d.url;
        S.audioId = String(song.id);
        skipTries = 0;
        wantPlay = true;
        if (resumePos > 2) {
          const seekBack = () => {
            try {
              const dd = audio.duration || 0;
              audio.currentTime = dd > 1 ? Math.min(resumePos, dd - 1) : resumePos;
            } catch (e) {}
          };
          if (audio.readyState >= 1) seekBack();
          else audio.addEventListener("loadedmetadata", seekBack, { once: true });
        }
        try {
          await audio.play();
          blockedPlay = false;
        } catch (e) {
          /* 后台（聊天页里）起播常被浏览器拦掉：记下来，等你一碰插件就自动接上 */
          blockedPlay = true;
          toast("《" + song.name + "》已排好，打开插件会自动开始放");
          [1200, 3000, 6000].forEach((ms) => {
            ctx.system.timers.setTimeout(() => {
              if (!blockedPlay || !wantPlay || audio.src !== d.url || !audio.paused) return;
              audio.play().then(() => {
                blockedPlay = false;
              }).catch(() => {});
            }, ms);
          });
        }
        loadLyric(song.id);
      } catch (e) {
        if (token !== playToken) return;
        S.loadingSong = false;
        clearAudio();
        renderAll();
        autoSkip(e.message || "播放失败");
        return;
      }
      renderAll();
    }

    function parseLrc(raw) {
      const out = [];
      String(raw || "").split("\n").forEach((line) => {
        const m = line.match(/^\[(\d+):(\d+)(?:[.:](\d+))?\]\s*(.*)$/);
        if (!m) return;
        const t = (+m[1] * 60 + +m[2] + (+(m[3] || 0) * 10) / 1000) * 1000;
        const txt = String(m[4] || "").trim();
        if (txt) out.push({ t, txt });
      });
      out.sort((a, b) => a.t - b.t);
      return out;
    }

    async function loadLyric(id) {
      try {
        const r = await req("/lyric", { id });
        const out = parseLrc(r && r.lrc && r.lrc.lyric);
        const tr = parseLrc(r && r.tlyric && r.tlyric.lyric);
        const roma = parseLrc(r && r.romalrc && r.romalrc.lyric);
        const pick = (arr, t) => {
          let best = null;
          for (let k = 0; k < arr.length; k++) {
            if (Math.abs(arr[k].t - t) < 700) {
              best = arr[k];
              break;
            }
          }
          return best ? best.txt : "";
        };
        out.forEach((l) => {
          l.tr = pick(tr, l.t);
          l.ro = l.tr ? "" : pick(roma, l.t);
        });
        S.lrc = out;
        S.hasTr = out.some((l) => l.tr || l.ro);
        renderLrc();
      } catch (e) {}
    }

    let posSavedAt = 0;
    let pendingSeek = 0;
    function savePos() {
      if (!S.cur || !audio.src) return;
      const now = Date.now();
      if (now - posSavedAt < 4000) return;
      posSavedAt = now;
      try {
        ctx.system.storage.set(K.last, {
          id: S.cur.id,
          name: S.cur.name,
          ar: S.cur.ar,
          al: S.cur.al,
          dt: S.cur.dt,
          pos: audio.currentTime || 0,
          at: now,
        });
      } catch (e) {}
    }

    /* 播放记忆：下次打开接着上次那首和进度（不自动播，等你按） */
    async function restoreLast() {
      let last = null;
      try {
        last = ctx.system.storage.get(K.last);
      } catch (e) {}
      if (!last || !last.id) return;
      S.cur = { id: last.id, name: last.name, ar: last.ar || [], al: last.al || {}, dt: last.dt || 0 };
      S.queue = [S.cur];
      S.idx = 0;
      renderAll();
      loadLyric(last.id);
      try {
        const r = await req("/song/url/v1", { id: last.id, level: setting("level", "exhigh") });
        const d = r && r.data && r.data[0];
        if (d && d.url) {
          pendingSeek = last.pos || 0;
          audio.src = d.url;
          S.audioId = String(last.id);
          const seek = () => {
            try {
              const d = audio.duration || 0;
              if (last.pos && d > 1) audio.currentTime = Math.max(0, Math.min(last.pos, d - 0.8));
            } catch (e) {}
            try {
              const cur = root && root.querySelector("#nm-sd-cur");
              if (cur) cur.textContent = fTime((audio.currentTime || 0) * 1000);
              const dur = root && root.querySelector("#nm-sd-dur");
              if (dur) dur.textContent = fTime((audio.duration || last.dt || 0) * 1000);
              const fill = root && root.querySelector("#nm-sd-fill");
              if (fill && audio.duration) fill.style.width = Math.min(100, ((audio.currentTime || 0) / audio.duration) * 100) + "%";
            } catch (e) {}
          };
          if (audio.readyState >= 2) seek();
          else {
            audio.addEventListener("loadedmetadata", seek, { once: true });
            audio.addEventListener("canplay", seek, { once: true });
          }
        }
      } catch (e) {}
      renderAll();
      if (root) renderMini();
    }

    function next(auto) {
      if (!S.queue.length) return;
      if (S.mode === "shuffle") {
        let n = S.idx;
        if (S.queue.length > 1) while (n === S.idx) n = Math.floor(Math.random() * S.queue.length);
        S.idx = n;
      } else if (S.mode === "single" && auto) {
        /* 单曲循环原地重播 */
      } else {
        S.idx = (S.idx + 1) % S.queue.length;
      }
      playSong(S.queue[S.idx], null, -1);
    }

    function prev() {
      if (!S.queue.length) return;
      S.idx = (S.idx - 1 + S.queue.length) % S.queue.length;
      playSong(S.queue[S.idx], null, -1);
    }

    let lastToggleAt = 0;
    function togglePlay() {
      /* 一次点击被宿主触发了两次时会“暂停又立刻播放”，这里挡掉 320ms 内的重复 */
      const now = Date.now();
      if (now - lastToggleAt < 320) return;
      lastToggleAt = now;
      const curId = S.cur && S.cur.id ? String(S.cur.id) : "";
      const loaded = !!audio.src && curId && String(S.audioId) === curId;
      /* 音频里的歌和屏幕上显示的不是同一首（音源没取到/换歌失败过），一律重新加载当前这首 */
      if (!loaded) {
        if (!S.queue.length) {
          if (S.cur && S.cur.id) playSong(S.cur, null, -1);
          else toast("先去挑一首歌");
          return;
        }
        const i = S.idx >= 0 ? S.idx : 0;
        playSong(S.queue[i], null, -1);
        return;
      }
      if (audio.paused) {
        wantPlay = true;
        audio.play().catch(() => {});
      } else {
        pauseNow();
      }
    }

    /* 停下：同时作废还在路上的“取音源 + 自动播放”，避免刚点暂停又自己响起来 */
    function pauseNow() {
      wantPlay = false;
      blockedPlay = false;
      playToken++;
      try {
        audio.pause();
      } catch (e) {}
    }

    audio.addEventListener("play", () => {
      if (pendingSeek > 1 && (audio.duration || 0) > 1) {
        try {
          audio.currentTime = Math.min(pendingSeek, audio.duration - 0.8);
        } catch (e) {}
      }
      pendingSeek = 0;
      S.playing = true;
      renderAll();
    });
    audio.addEventListener("pause", () => {
      S.playing = false;
      renderAll();
    });
    audio.addEventListener("ended", (ev) => {
      /* 同一个音频被挂了两份监听时，只让第一份处理 */
      if (ev) {
        if (ev.__nmSeen) return;
        ev.__nmSeen = true;
      }
      try {
        if (S.cur) {
          const id = String(S.cur.id);
          const n = (S.passMap[id] || 0) + 1;
          S.passMap[id] = n;
          if (n === 2) bumpStat("dbl", 1);
          if (n >= 2) S.passReady = true;
        }
      } catch (e) {}
      next(true);
    });
    audio.addEventListener("error", (ev) => {
      if (ev) {
        if (ev.__nmSeen) return;
        ev.__nmSeen = true;
      }
      if (!audio.src) return;
      const id = S.cur && S.cur.id ? String(S.cur.id) : "";
      const pos = audio.currentTime || 0;
      /* 音源链接有有效期，放着放着会断：同一首只重取一次，接着原位置放 */
      if (id && String(S.audioId) === id && (errTries[id] || 0) < 1) {
        errTries[id] = 1;
        clearAudio();
        toast("音源断了，重新取一下");
        playSong(S.cur, null, -1, pos);
        return;
      }
      clearAudio();
      renderAll();
      autoSkip("这首歌的链接失效了");
    });
    /* 网络卡住（连接断了但没报错）时，9 秒内没恢复就重连一次，接着原位置放 */
    let stallT = null;
    const killStall = () => {
      if (!stallT) return;
      try {
        ctx.system.timers.clearTimeout(stallT);
      } catch (e) {}
      stallT = null;
    };
    audio.addEventListener("waiting", (ev) => {
      if (ev) {
        if (ev.__nmSeen) return;
        ev.__nmSeen = true;
      }
      killStall();
      stallT = ctx.system.timers.setTimeout(() => {
        stallT = null;
        if (!S.playing || !audio.src || audio.readyState >= 3) return;
        const id = S.cur && S.cur.id ? String(S.cur.id) : "";
        if (!id || String(S.audioId) !== id) return;
        if ((errTries[id] || 0) >= 1) return;
        errTries[id] = 1;
        const pos = audio.currentTime || 0;
        clearAudio();
        toast("网络卡住了，重新连一下");
        playSong(S.cur, null, -1, pos);
      }, 9000);
    });
    audio.addEventListener("playing", killStall);

    /* ---------- 后台起播被拦的兜底：一有手势就解锁并接上 ---------- */
    const SILENT_WAV = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
    let unlocked = !!GS.__nmUnlocked;
    try {
      const un = GS.__nmUnlock || new Audio(SILENT_WAV);
      GS.__nmUnlock = un;
      un.volume = 0.02;
      un.addEventListener("ended", () => {
        try {
          un.pause();
        } catch (e) {}
      });
      const wake = () => {
        if (!unlocked) {
          unlocked = true;
          try {
            un.play().then(() => {
              GS.__nmUnlocked = true;
            }).catch(() => {
              unlocked = false;
            });
          } catch (e) {
            unlocked = false;
          }
        }
        audioResume();
      };
      document.addEventListener("pointerdown", wake, true);
      document.addEventListener("touchstart", wake, true);
      document.addEventListener("keydown", wake, true);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) audioResume();
      });
    } catch (e) {}
    audio.addEventListener("timeupdate", () => {
      const d = audio.duration || 0;
      const t = audio.currentTime || 0;
      if (pendingSeek && t > 1.2) pendingSeek = 0;
      if (root) {
        const bar = root.querySelector("#nm-sd-bar i");
        if (bar && d) bar.style.width = (t / d) * 100 + "%";
        const tc = root.querySelector("#nm-sd-cur");
        if (tc) tc.textContent = fTime(t * 1000);
        const td = root.querySelector("#nm-sd-dur");
        if (td && d) td.textContent = fTime(d * 1000);
        const mb = root.querySelector("#nm-mini-bar i");
        if (mb && d) mb.style.width = (t / d) * 100 + "%";
      }
      updateBallProgress();
      savePos();
      if (S.lrc.length) {
        let i = -1;
        for (let k = 0; k < S.lrc.length; k++) {
          if (S.lrc[k].t <= t * 1000 + 120) i = k;
          else break;
        }
        if (i !== S.lrcIdx) {
          S.lrcIdx = i;
          renderLrc();
        }
      }
    });

    /* --------------------------- 会话/角色名 --------------------------- */
    function charCard(s) {
      if (!s) return null;
      const ids = [s.characterId, s.charId, s.characterID, s.agentId, s.contactId, s.peerId];
      for (const id of ids) {
        if (!id) continue;
        try {
          const c = ctx.data.characters.get(id);
          if (c) return c;
        } catch (e) {}
      }
      return null;
    }

    function sessionName(s) {
      if (!s) return "对方";
      const bad = ["聊天", "群聊", "新聊天", "未命名"];
      const keys = ["name", "title", "contactName", "remark", "characterName", "charName", "peerName", "displayName", "nickname"];
      for (const k of keys) {
        const v = s[k];
        if (v && String(v).trim() && bad.indexOf(String(v).trim()) < 0) return String(v).trim();
      }
      const c = charCard(s);
      if (c && (c.name || c.nickname)) return c.name || c.nickname;
      try {
        const list = ctx.data.contacts.list() || [];
        const cid = s.contactId || s.peerId;
        const hit = list.find((x) => x && (x.id === cid || x.contactId === cid || x.userId === cid));
        if (hit && (hit.name || hit.nickname)) return hit.name || hit.nickname;
      } catch (e) {}
      if (s.contact && (s.contact.name || s.contact.nickname)) return s.contact.name || s.contact.nickname;
      return "对方";
    }

    function sessionAvatar(s) {
      const c = charCard(s);
      const cand = [
        s && (s.avatar || s.avatarUrl || s.peerAvatar),
        c && (c.avatar || c.avatarUrl || c.portrait),
        s && s.contact && (s.contact.avatar || s.contact.avatarUrl),
      ];
      for (const x of cand) if (x) return x;
      return "";
    }

    /* ------------------------------ 外壳 ------------------------------ */
    function shellHtml() {
      return `
  <div id="nm-bg"></div>
  <div class="nm-top">
    <div class="nm-title" id="nm-title">现在就听</div>
    <div class="nm-actions">
      <div class="nm-ico" data-act="search">${ICON.search}</div>
      <div class="nm-ico" data-act="settings">${ICON.gear}</div>
      <div class="nm-ico" data-act="close">${ICON.down}</div>
    </div>
  </div>
  <div class="nm-body" id="nm-body"></div>
  <div class="nm-bottom">
    <div class="nm-mini" id="nm-mini">
      <div class="nm-prog"><i id="nm-mini-bar"></i></div>
      <div class="cv" id="nm-mini-cv"></div>
      <div class="info" data-act="open-player">
        <div class="n" id="nm-mini-n">还没在听歌</div>
        <div class="a" id="nm-mini-a">挑一首吧</div>
      </div>
      <div class="nm-mbtn" data-act="toggle" id="nm-mini-btn">${ICON.play}</div>
      <div class="nm-mbtn" data-act="next">${ICON.next}</div>
    </div>
    <div class="nm-tabs">
      <div class="nm-tab on" data-act="tab" data-v="rec">${ICON.rec}<span>推荐</span></div>
      <div class="nm-tab" data-act="tab" data-v="together">${ICON.together}<span>一起听</span></div>
      <div class="nm-tab" data-act="tab" data-v="mine">${ICON.mine}<span>我的</span></div>
    </div>
  </div>
  <div class="nm-player" id="nm-player">
    <div class="bg"></div><div class="gl"></div>
    <div class="inner">
      <div class="ptop">
        <div data-act="close-player" class="pleft">${ICON.down}<span>正在播放</span></div>
        <div class="pright">
          <div class="ptool" data-act="toggle-room">一起听</div>
        </div>
      </div>
      <div class="nm-pager" id="nm-pager">
        <div class="nm-pane">
          <div class="nm-artwrap"><div class="nm-disc"><div class="disc-cover" id="nm-pcv"></div><i class="disc-hole"></i></div></div>
          <div class="nm-meta"><div class="pn" id="nm-pn">还没选歌</div><div class="pa" id="nm-pa">网易云音乐</div><div class="nm-hint">往左滑看歌词 · 底部能看评论</div></div>
          <div class="nm-spacer" style="flex:0 0 auto;height:4px"></div>
        </div>
        <div class="nm-pane">
          <div class="nm-lrc" id="nm-lrc"></div>
        </div>
      </div>
      <div class="nm-dots"><i class="on" data-act="page" data-v="0"></i><i data-act="page" data-v="1"></i></div>
      <div class="nm-bar" id="nm-sd-bar"><div class="tr"><i id="nm-sd-fill"></i></div></div>
      <div class="nm-time"><span id="nm-sd-cur">0:00</span><span id="nm-sd-dur">0:00</span></div>
      <div class="nm-ctrl">
        <div class="grp">
          <div class="b" data-act="mode" id="nm-mode-btn">${ICON.repeat}</div>
          <div class="b" data-act="open-queue">${ICON.queue}</div>
          <div class="b" data-act="prev">${ICON.prev}</div>
        </div>
        <div class="big" data-act="toggle" id="nm-big">${ICON.play}</div>
        <div class="grp">
          <div class="b" data-act="next">${ICON.next}</div>
          <div class="b" data-act="like" id="nm-like">${ICON.heart}</div>
          <div class="b" data-act="open-cmt" id="nm-cmt-btn">${ICON.comment}</div>
        </div>
      </div>
    </div>
  </div>
  <div class="nm-sheet" id="nm-sheet"><div class="panel" id="nm-panel"></div></div>
  <div class="nm-ask" id="nm-ask"></div>`;
    }

    function mountRoot() {
      if (root && root.isConnected) return root;
      root = document.getElementById("nm-root") || document.createElement("div");
      root.id = "nm-root";
      root.innerHTML = shellHtml();
      document.body.appendChild(root);
      root.addEventListener("click", onRootClick);
      const bar = root.querySelector("#nm-sd-bar");
      if (bar) bar.addEventListener("pointerdown", onSeek);
      const pager = root.querySelector("#nm-pager");
      if (pager) {
        let sx = 0;
        let sy = 0;
        let tracking = false;
        pager.addEventListener("pointerdown", (ev) => {
          sx = ev.clientX;
          sy = ev.clientY;
          tracking = true;
        });
        pager.addEventListener("pointerup", (ev) => {
          if (!tracking) return;
          tracking = false;
          const dx = ev.clientX - sx;
          const dy = ev.clientY - sy;
          if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
          setPage(dx < 0 ? 1 : 0);
        });
        pager.addEventListener("pointercancel", () => {
          tracking = false;
        });
      }
      requestAnimationFrame(() => root && root.classList.add("on"));
      renderBody();
      renderAll();
      return root;
    }

    function openRoot() {
      mountRoot();
      if (!root) return;
      root.style.display = "flex";
      requestAnimationFrame(() => {
        if (root) root.classList.add("on");
      });
      renderBody();
      renderAll();
      if (ball) updateBall();
      /* 点开插件本身就算一次手势：被拦在后台的播放立刻接上，不用再点播放键 */
      audioResume();
    }

    function closeRoot() {
      if (!root) return;
      closeSheet();
      closePlayer();
      root.classList.remove("on");
      if (ball) updateBall();
      /* 只隐藏不销毁：音乐继续放，回来还是原样 */
      setTimeout(() => {
        if (root && !root.classList.contains("on")) root.style.display = "none";
      }, 240);
    }

    function openPlayer() {
      if (root) {
        root.querySelector("#nm-player").classList.add("on");
        renderPlayer();
      }
    }
    function closePlayer() {
      if (root) root.querySelector("#nm-player").classList.remove("on");
    }

    function openSheet(html) {
      if (!root) return;
      const sh = root.querySelector("#nm-sheet");
      const pn = root.querySelector("#nm-panel");
      pn.innerHTML = html;
      pn.style.transform = "";
      sh.classList.add("on");
    }
    function closeSheet() {
      if (!root) return;
      const sh = root.querySelector("#nm-sheet");
      if (sh) sh.classList.remove("on");
    }

    /* ----------------------------- 渲染 ----------------------------- */
    const TAB_TITLE = { rec: "现在就听", together: "一起听", mine: "我的音乐" };

    function renderTabState() {
      if (!root) return;
      root.querySelectorAll(".nm-tab").forEach((el) => el.classList.toggle("on", el.dataset.v === S.tab));
      const t = root.querySelector("#nm-title");
      if (t) t.textContent = S.view === "tab" ? TAB_TITLE[S.tab] || "现在就听" : S.view === "liked" ? "我喜欢的音乐" : (S.viewData && S.viewData.name) || "歌单";
    }

    function renderMini() {
      if (!root) return;
      const cv = root.querySelector("#nm-mini-cv");
      const n = root.querySelector("#nm-mini-n");
      const a = root.querySelector("#nm-mini-a");
      const btn = root.querySelector("#nm-mini-btn");
      const c = S.cur;
      if (cv) cv.style.backgroundImage = c && coverOf(c) ? "url(" + coverOf(c) + "?param=100y100)" : "";
      if (n) n.textContent = c ? c.name : "还没在听歌";
      if (a) a.textContent = c ? artistOf(c) + (S.playing ? " · 播放中" : " · 已暂停") : "挑一首吧";
      if (btn) btn.innerHTML = S.playing ? ICON.pause : ICON.play;
      if (ball) updateBall();
    }

    function setPage(n) {
      S.page = n === 1 ? 1 : 0;
      if (!root) return;
      const pager = root.querySelector("#nm-pager");
      if (pager) pager.classList.toggle("p2", S.page === 1);
      root.querySelectorAll(".nm-dots i").forEach((el) => el.classList.toggle("on", Number(el.dataset.v) === S.page));
    }

    function renderPlayer() {
      if (!root) return;
      const likeBtn = root.querySelector("#nm-like");
      if (likeBtn) {
        const on = S.cur ? isLiked(S.cur.id) : false;
        likeBtn.innerHTML = ICON.heart;
        likeBtn.classList.toggle("on", on);
      }
      setPage(S.page);
      const cv = root.querySelector("#nm-pcv");
      const n = root.querySelector("#nm-pn");
      const a = root.querySelector("#nm-pa");
      const big = root.querySelector("#nm-big");
      const pl = root.querySelector("#nm-player");
      const bg = root.querySelector(".nm-player .bg");
      const c = S.cur;
      if (cv) {
        cv.style.backgroundImage = c && coverOf(c) ? "url(" + coverOf(c) + "?param=600y600)" : "";
        cv.innerHTML = c ? "" : `<div style="display:flex;height:100%;align-items:center;justify-content:center;opacity:.2;color:#fff">${ICON.note}</div>`;
      }
      if (bg) bg.style.backgroundImage = c && coverOf(c) ? "url(" + coverOf(c) + "?param=300y300)" : "";
      if (n) n.textContent = c ? c.name : "还没选歌";
      if (a) a.textContent = c ? artistOf(c) : S.loadingSong ? "正在取音源…" : "网易云音乐";
      if (big) big.innerHTML = S.playing ? ICON.pause : ICON.play;
      if (pl) pl.classList.toggle("paused", !S.playing);
      const mode = root.querySelector("#nm-mode-btn");
      if (mode) mode.innerHTML = S.mode === "loop" ? ICON.repeat : S.mode === "single" ? ICON.one : ICON.shuffle;
      if (S.lrc.length) renderLrc();
    }

    function renderLrc() {
      if (!root) return;
      const box = root.querySelector("#nm-lrc");
      if (!box) return;
      if (!S.cur) {
        box.innerHTML = `<div style="font-size:12px;opacity:.4;text-align:center;padding-top:16px">网易云音乐</div>`;
        return;
      }
      if (!S.lrc.length) {
        box.innerHTML = `<div style="font-size:12px;opacity:.4;text-align:center;padding-top:16px">纯音乐 / 暂无歌词</div>`;
        return;
      }
      const i = Number.isFinite(S.lrcIdx) ? Math.max(0, S.lrcIdx) : 0;
      const arr = [S.lrc[i - 3], S.lrc[i - 2], S.lrc[i - 1], S.lrc[i], S.lrc[i + 1], S.lrc[i + 2], S.lrc[i + 3]].filter(Boolean);
      const showTr = setting("lyricTrans", true) !== false;
      box.innerHTML = arr
        .map((l) => {
          const on = l === S.lrc[i];
          const sub = showTr ? l.tr || l.ro || "" : "";
          return (
            '<div class="ln' + (on ? " on" : "") + '">' +
            '<div class="mn">' + esc(l.txt) + "</div>" +
            (sub && sub !== l.txt ? '<div class="tr">' + esc(sub) + "</div>" : "") +
            "</div>"
          );
        })
        .join("");
    }

    function renderAll() {
      if (!root) return;
      renderMini();
      renderPlayer();
      renderTabState();
    }

    function renderBody() {
      if (!root) return;
      const body = root.querySelector("#nm-body");
      if (!body) return;
      body.scrollTop = 0;
      renderTabState();
      if (S.view === "playlist") return renderPlaylist(body);
      if (S.view === "liked") return renderLiked(body);
      if (S.tab === "rec") return renderRec(body);
      if (S.tab === "together") return renderTogether(body);
      return renderMine(body);
    }

    function card(k, pic, name, sub) {
      const bg = pic ? "background-image:url(" + pic + "?param=300y300)" : "";
      return `<div class="nm-card" data-act="playlist" data-k="${k}">
        <div class="cv" style="${bg}"></div>
        <div class="nm-nm">${esc(name)}</div><div class="nm-ct">${esc(sub || "")}</div></div>`;
    }

    function songRow(s, o) {
      const key = reg(Object.assign({ type: "song", song: s }, o || {}));
      const on = S.cur && String(S.cur.id) === String(s.id);
      const bg = coverOf(s) ? "background-image:url(" + coverOf(s) + "?param=120y120)" : "";
      return `<div class="nm-song ${on ? "on" : ""}" data-act="song" data-k="${key}">
        <div class="cv" style="${bg}"></div>
        <div class="info"><div class="n">${esc(s.name)}</div><div class="a">${esc(artistOf(s))}</div></div>
        <div class="d">${fTime(s.dt || s.duration || 0)}</div></div>`;
    }

    /* ------------------------------ 推荐 ------------------------------ */
    async function renderRec(body) {
      await ensureApi();
      let head = "";
      if (!logged()) {
        head = `<div class="nm-logincard">
          <div style="flex:1">
            <div class="t">登录网易云账号</div>
            <div class="s">扫码后能看到自己的歌单、每日推荐，跟角色一起听也更准</div>
          </div>
          <div class="nm-btn" data-act="login">扫码</div>
        </div>`;
      }
      body.innerHTML = `${head}
        <div id="nm-rec-pl"><div class="nm-loading">正在加载推荐…</div></div>
        <div id="nm-rec-daily"></div>`;

      try {
        const r = await req("/personalized", { limit: 12 });
        const list = (r && r.result) || [];
        const box = body.querySelector("#nm-rec-pl");
        if (box) {
          if (!list.length) box.innerHTML = `<div class="nm-empty">没拿到推荐歌单<br>检查一下 API 地址对不对</div>`;
          else
            box.innerHTML =
              `<div class="nm-h2">推荐歌单</div><div class="nm-row">` +
              list.map((it) => card(reg({ type: "playlist", id: String(it.id), name: it.name }), it.picUrl, it.name, fNum(it.playCount) + " 次播放")).join("") +
              `</div>`;
        }
      } catch (e) {
        const box = body.querySelector("#nm-rec-pl");
        if (box) box.innerHTML = `<div class="nm-empty">${esc(e.message || "加载失败")}</div>`;
      }

      if (logged()) {
        try {
          const r = await req("/recommend/songs");
          const songs = (r && r.data && r.data.dailySongs) || [];
          const box = body.querySelector("#nm-rec-daily");
          if (box && songs.length) {
            box.innerHTML =
              `<div class="nm-h2">每日推荐</div>
               <div class="nm-hero" data-act="daily-play">
                 <div class="t">今天的 30 首</div><div class="s">按你的口味挑的 · 点这里从头听</div>
                 <div class="go">${ICON.play}</div>
               </div>
               <div style="margin-top:8px" id="nm-daily-list">${songs.slice(0, 6).map((s, i) => songRow(s, { list: songs, index: i })).join("")}</div>
               <div class="nm-btn ghost" style="margin:10px 0 0" data-act="daily-more">查看全部 ${songs.length} 首</div>`;
            REG.set("daily", songs);
          }
        } catch (e) {}
      }
    }

    /* ------------------------------ 一起听 ------------------------------ */

    /* 累计时长：按会话分别记账，换人/退出/重进都不清零 */
    function tjAll() {
      try {
        return ctx.system.storage.get(K.tj) || {};
      } catch (e) {
        return {};
      }
    }
    function tjGet(sid) {
      const rec = tjAll()[sid];
      return rec && typeof rec === "object" ? rec : { total: 0, last: 0, visits: 0 };
    }
    function tjSave(map) {
      try {
        ctx.system.storage.set(K.tj, map);
      } catch (e) {}
    }

    /* 把「从 since 到现在」这一段结算进累计，然后从现在重新计时 */
    function tjSettle(maxMs) {
      if (!S.room || !S.room.sessionId || !S.room.since) return;
      const now = Date.now();
      let el = now - S.room.since;
      S.room.since = now;
      if (maxMs && el > maxMs) el = maxMs;
      if (el > 5000) {
        const map = tjAll();
        const rec = map[S.room.sessionId] || { total: 0, last: 0, visits: 0 };
        /* 一起听次数＝「场次」：中间断掉超过一小时，回来就算新的一场 */
        if (!rec.last || now - rec.last > 60 * 60000) rec.visits = (rec.visits || 0) + 1;
        rec.total = (rec.total || 0) + el;
        rec.last = now;
        map[S.room.sessionId] = rec;
        tjSave(map);
      }
      try {
        ctx.system.storage.set(K.room, S.room);
      } catch (e) {}
    }

    function tjLive(sid) {
      const rec = tjGet(sid);
      let t = rec.total || 0;
      if (S.room && S.room.sessionId === sid && S.room.since) t += Math.max(0, Date.now() - S.room.since);
      return t;
    }

    function durText(ms) {
      const m = Math.floor((ms || 0) / 60000);
      if (m < 1) return "不到 1 分钟";
      if (m < 60) return m + " 分钟";
      const h = Math.floor(m / 60);
      const mm = m % 60;
      return h + " 小时" + (mm ? " " + mm + " 分" : "");
    }

    function sinceText() {
      if (!S.room) return "";
      const ms = Math.max(0, Date.now() - (S.room.startAt || S.room.since || Date.now()));
      const total = tjLive(S.room.sessionId);
      const totalTxt = total >= 60000 ? " · 累计 " + durText(total) : "";
      return "本次 " + durText(ms) + totalTxt;
    }

    /* ------------------------------ 定时播放 / 约定 ------------------------------ */
    let plan = null;
    let planDraft = { at: 0, kind: "current", tell: true };

    function planSave() {
      try {
        if (!plan) ctx.system.storage.remove(K.plan);
        else ctx.system.storage.set(K.plan, plan);
      } catch (e) {}
    }

    function hhmm(ts) {
      const d = new Date(ts);
      const p2 = (n) => (n < 10 ? "0" + n : "" + n);
      return p2(d.getHours()) + ":" + p2(d.getMinutes());
    }

    function planLabel(p) {
      if (!p) return "";
      const soon = p.at - Date.now();
      const when = soon > 0 && soon < 3600000 ? "还有 " + Math.max(1, Math.round(soon / 60000)) + " 分钟" : hhmm(p.at);
      const what = p.song && p.song.name ? "《" + p.song.name + "》" : "每日推荐";
      return hhmm(p.at) + " 放" + what;
    }

    function clearPlan(cancelTell) {
      const old = plan;
      plan = null;
      planSave();
      if (cancelTell && old && old.sessionId) {
        genLine(sessionOf(old.sessionId), "你们原本约好 " + hhmm(old.at) + " 一起听歌，现在取消了。用一句话说明，20 字内。").then((t) => {
          if (t) ctx.data.messages.push({ sessionId: old.sessionId, role: "assistant", content: t });
        });
      }
      return old;
    }

    function sessionOf(sid) {
      try {
        const got = ctx.data.sessions && ctx.data.sessions.get ? ctx.data.sessions.get(sid) : null;
        if (got) return got;
        const list = (ctx.data.sessions.list() || []).filter((x) => x && x.id === sid);
        if (list.length) return list[0];
      } catch (e) {}
      return { id: sid, name: (plan && plan.name) || "TA" };
    }

    async function firePlan() {
      const p = plan;
      if (!p) return;
      plan = null;
      planSave();
      let song = p.kind === "current" ? p.song : null;
      let list = song ? [song] : [];
      if (!song) {
        try {
          const r = await req("/recommend/songs");
          const songs = (r && r.data && r.data.dailySongs) || [];
          if (songs.length) {
            song = songs[0];
            list = songs;
          }
        } catch (e) {}
      }
      if (song) {
        try {
          await playSong(song, list, 0);
          bumpStat("plans", 1);
          toast("到点了，开始放《" + song.name + "》");
        } catch (e) {
          toast("到点了，但这首没放出来（检查音源）");
        }
      } else {
        toast("到点了，没找到能放的歌");
      }
      if (p.sessionId) {
        try {
          const t = await genLine(sessionOf(p.sessionId), "现在正是你们约好的时间，耳机该戴上了。用一句话提醒对方到点了，20 字左右，别解释。");
          if (t) ctx.data.messages.push({ sessionId: p.sessionId, role: "assistant", content: t });
        } catch (e) {}
      }
      if (root) {
        renderBody();
        renderAll();
      }
    }

    function checkPlan() {
      if (!plan) return;
      if (Date.now() >= plan.at) firePlan();
      else if (root && root.classList.contains("on")) {
        const el = root.querySelector("#nm-room-plan");
        if (el) el.textContent = "已约定 " + planLabel(plan);
      }
    }

    /* ---------------------- 红心 / 记录 / 成就 / 睡眠 / 评论 ---------------------- */
    function likeStore() {
      try {
        return new Set((ctx.system.storage.get(K.like) || []).map(String));
      } catch (e) {
        return new Set();
      }
    }
    function likeSave(set) {
      try {
        ctx.system.storage.set(K.like, Array.from(set));
      } catch (e) {}
    }
    function isLiked(id) {
      return S.liked.has(String(id));
    }

    async function loadLikes() {
      if (!logged() || !S.uid) return;
      try {
        const r = await req("/likelist", { uid: S.uid, timestamp: Date.now() });
        const ids = (r && r.ids) || [];
        S.liked = new Set(ids.map(String));
        likeSave(S.liked);
        if (root) renderPlayer();
      } catch (e) {}
    }

    async function toggleLike(song, silent) {
      const cur = song || S.cur;
      if (!cur) {
        if (!silent) toast("先放一首歌");
        return false;
      }
      if (!logged()) {
        if (!silent) toast("登录后才能点红心");
        return false;
      }
      const id = String(cur.id);
      const want = !S.liked.has(id);
      try {
        const r = await req("/like", { id, like: want, timestamp: Date.now() });
        if (r && r.code && r.code !== 200) throw new Error(r.message || "网易云没同意");
      } catch (e) {
        if (!silent) toast(e.message || "点红心失败");
        return false;
      }
      if (want) S.liked.add(id);
      else S.liked.delete(id);
      likeSave(S.liked);
      bumpStat("likes", 1);
      if (root) renderPlayer();
      if (!silent) toast(want ? "已加到我喜欢的音乐" : "红心取消了");
      return want;
    }

    function statGet() {
      const raw = (() => {
        try {
          return ctx.system.storage.get(K.stats) || {};
        } catch (e) {
          return {};
        }
      })();
      return Object.assign({ songs: 0, likes: 0, ms: 0, days: {} }, raw);
    }
    function statSet(o) {
      try {
        ctx.system.storage.set(K.stats, o);
      } catch (e) {}
    }
    function bumpStat(k, n) {
      const o = statGet();
      o[k] = (o[k] || 0) + (n || 1);
      statSet(o);
    }
    function dayKey(d) {
      const x = d || new Date();
      const p2 = (n) => (n < 10 ? "0" + n : "" + n);
      return x.getFullYear() + "-" + p2(x.getMonth() + 1) + "-" + p2(x.getDate());
    }
    function markDay() {
      const o = statGet();
      const k = dayKey();
      if (!o.days[k]) {
        o.days[k] = 1;
        statSet(o);
      }
    }
    function daysCount() {
      return Object.keys(statGet().days || {}).length;
    }
    function streakDays() {
      const days = statGet().days || {};
      let n = 0;
      const d = new Date();
      while (days[dayKey(d)]) {
        n++;
        d.setDate(d.getDate() - 1);
      }
      return n;
    }

    function histLoad() {
      try {
        return ctx.system.storage.get(K.hist) || [];
      } catch (e) {
        return [];
      }
    }
    function histPush(song) {
      if (!song) return;
      const list = histLoad().filter((x) => String(x.id) !== String(song.id));
      list.unshift({ id: song.id, name: song.name, ar: artistOf(song), cover: coverOf(song), at: Date.now() });
      try {
        ctx.system.storage.set(K.hist, list.slice(0, 80));
      } catch (e) {}
    }

    function sumTj() {
      const m = tjAll();
      let s = 0;
      Object.keys(m).forEach((k) => {
        s += (m[k] && m[k].total) || 0;
      });
      return s;
    }
    function visitsTotal() {
      const m = tjAll();
      let n = 0;
      Object.keys(m).forEach((k) => {
        n += (m[k] && m[k].visits) || 0;
      });
      return n;
    }
    function hoursText(ms) {
      const h = (ms || 0) / 3600000;
      if (h >= 1) return h.toFixed(h >= 10 ? 0 : 1) + " 小时";
      return Math.max(1, Math.round((ms || 0) / 60000)) + " 分钟";
    }

    const ACH = [
      { id: "first", icon: "🎧", name: "耳机分你一半", desc: "第一次和他一起听", unitText: "次", v: () => visitsTotal(), t: 1, unit: "n" },
      { id: "h5", icon: "⏳", name: "五小时没摘", desc: "累计一起听满 5 小时", v: () => sumTj(), t: 5 * 3600e3, unit: "ms" },
      { id: "h20", icon: "🌙", name: "一整夜都在放", desc: "累计满 20 小时", v: () => sumTj(), t: 20 * 3600e3, unit: "ms" },
      { id: "h50", icon: "🔗", name: "耳机线缠一起", desc: "累计满 50 小时", v: () => sumTj(), t: 50 * 3600e3, unit: "ms" },
      { id: "h100", icon: "🛏️", name: "双耳同居", desc: "累计满 100 小时", v: () => sumTj(), t: 100 * 3600e3, unit: "ms" },
      { id: "dbl", icon: "🔁", name: "同一首听两遍", desc: "让一首歌完整听两遍 3 次", unitText: "次", v: () => statGet().dbl || 0, t: 3, unit: "n" },
      { id: "no3", icon: "✋", name: "我说再听会儿", desc: "拦下他换歌 3 次", unitText: "次", v: () => statGet().no || 0, t: 3, unit: "n" },
      { id: "pick5", icon: "🎼", name: "歌单被他翻烂", desc: "他主动点歌 5 次", unitText: "次", v: () => statGet().picks || 0, t: 5, unit: "n" },
      { id: "talk10", icon: "💬", name: "耳机里聊十句", desc: "点「让 TA 说两句」10 次", unitText: "次", v: () => statGet().talks || 0, t: 10, unit: "n" },
      { id: "night", icon: "🌃", name: "凌晨还醒着", desc: "凌晨 0–5 点听过 10 首", unitText: "首", v: () => statGet().night || 0, t: 10, unit: "n" },
      { id: "early", icon: "🌅", name: "清晨第一首", desc: "早上 5–9 点听过 3 首", unitText: "首", v: () => statGet().early || 0, t: 3, unit: "n" },
      { id: "sleep3", icon: "😴", name: "被哄睡三回", desc: "睡眠定时到点停了 3 次", unitText: "次", v: () => statGet().sleeps || 0, t: 3, unit: "n" },
      { id: "plan3", icon: "📌", name: "守约三回", desc: "每天固定到点自动开听 3 次", unitText: "次", v: () => statGet().plans || 0, t: 3, unit: "n" },
      { id: "lk20", icon: "❤️", name: "二十颗红心", desc: "给他点过 20 次红心", unitText: "次", v: () => statGet().likes || 0, t: 20, unit: "n" },
      { id: "s100", icon: "🎵", name: "一百首一起听", desc: "一起听过 100 首", unitText: "首", v: () => statGet().songs || 0, t: 100, unit: "n" },
      { id: "d7", icon: "📅", name: "连着七天", desc: "连续 7 天打开听歌", unitText: "天", v: () => streakDays(), t: 7, unit: "n" },
    ];
    function achGet() {
      try {
        return ctx.system.storage.get(K.ach) || {};
      } catch (e) {
        return {};
      }
    }
    function achSave(o) {
      try {
        ctx.system.storage.set(K.ach, o);
      } catch (e) {}
    }
    function achCheck() {
      const got = achGet();
      let fresh = null;
      ACH.forEach((a) => {
        if (got[a.id]) return;
        if ((a.v() || 0) >= a.t) {
          got[a.id] = Date.now();
          fresh = a;
        }
      });
      if (fresh) {
        achSave(got);
        toast("解锁成就 · " + fresh.name);
        if (S.room && S.room.sessionId) {
          genLine(sessionOf(S.room.sessionId), "你们刚解锁一个一起听成就：" + fresh.name + "（" + fresh.desc + "）。用一句话提一下，别夸张，20 字左右。")
            .then((t) => {
              if (t) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: t });
            })
            .catch(() => {});
        }
      }
    }

    /* 睡眠定时：到点渐弱再暂停 */
    let sleepT = null;
    function sleepLoad() {
      try {
        return ctx.system.storage.get(K.sleep) || null;
      } catch (e) {
        return null;
      }
    }
    function sleepSave(v) {
      try {
        if (!v) ctx.system.storage.remove(K.sleep);
        else ctx.system.storage.set(K.sleep, v);
      } catch (e) {}
    }
    function sleepLabel() {
      if (!sleepT) return "";
      const m = Math.round((sleepT.at - Date.now()) / 60000);
      return m > 0 ? m + " 分钟后停" : "马上停";
    }
    async function sleepFire() {
      const t = sleepT;
      sleepT = null;
      sleepSave(null);
      if (!t) return;
      try {
        const v0 = audio.volume;
        for (let i = 0; i < 12; i++) {
          audio.volume = Math.max(0, v0 * (1 - i / 12));
          await new Promise((r) => setTimeout(r, 800));
        }
      } catch (e) {}
      try {
        pauseNow();
        audio.volume = 1;
      } catch (e) {}
      bumpStat("sleeps", 1);
      toast("该睡了，音乐停了");
      if (S.room && S.room.sessionId) {
        genLine(sessionOf(S.room.sessionId), "放歌放到了睡觉时间，音乐停了。用一句话道晚安，20 字左右。")
          .then((x) => {
            if (x) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: x });
          })
          .catch(() => {});
      }
      if (root) renderMini();
    }

    /* 每日定时听：和一次性约定分开 */
    let dailyPlan = null;
    function dailyLoad() {
      try {
        return ctx.system.storage.get(K.daily) || null;
      } catch (e) {
        return null;
      }
    }
    function dailySave() {
      try {
        if (!dailyPlan) ctx.system.storage.remove(K.daily);
        else ctx.system.storage.set(K.daily, dailyPlan);
      } catch (e) {}
    }
    function dailyLabel() {
      if (!dailyPlan || !dailyPlan.on) return "没开";
      const p2 = (n) => (n < 10 ? "0" + n : "" + n);
      return "每天 " + p2(dailyPlan.h) + ":" + p2(dailyPlan.m);
    }
    async function fireDaily() {
      const d = dailyPlan;
      if (!d || !d.on) return;
      d.lastDay = dayKey();
      dailySave();
      let song = null;
      let list = [];
      try {
        const r = await req("/recommend/songs");
        const songs = (r && r.data && r.data.dailySongs) || [];
        if (songs.length) {
          song = songs[0];
          list = songs;
        }
      } catch (e) {}
      if (song) {
        try {
          await playSong(song, list, 0);
        } catch (e) {}
      }
      toast("每天这个时候的歌，开始放了");
      if (S.room && S.room.sessionId) {
        genLine(sessionOf(S.room.sessionId), "这是你们每天固定听歌的时间，音乐刚起来。用一句话打个招呼，20 字左右。")
          .then((x) => {
            if (x) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: x });
          })
          .catch(() => {});
      }
      if (root) {
        renderBody();
        renderAll();
      }
    }
    function checkDaily() {
      if (!dailyPlan || !dailyPlan.on) return;
      const now = new Date();
      const target = new Date();
      target.setHours(dailyPlan.h || 0, dailyPlan.m || 0, 0, 0);
      if (now.getTime() < target.getTime()) return;
      if (now.getTime() - target.getTime() > 3 * 3600e3) return; /* 错过太久就算了 */
      if (dailyPlan.lastDay === dayKey(now)) return;
      fireDaily();
    }

    /* 评论：TA 也看得到 */
    let cmtCache = { id: "", list: [], total: 0, offset: 0 };

    /* 真实评论：/comment/music 会带 hotComments + comments，分页靠 offset */
    async function loadComments(id, opt) {
      const more = !!(opt && opt.more);
      if (!id) return cmtCache.list;
      if (!more && String(cmtCache.id) === String(id) && cmtCache.list.length) return cmtCache.list;
      if (!more) cmtCache = { id: String(id), list: [], total: 0, offset: 0 };
      try {
        const r = await req("/comment/music", { id, limit: 20, offset: cmtCache.offset });
        const out = [];
        const map = (c, hot) => {
          if (!c) return;
          out.push({
            user: (c.user && (c.user.nickname || c.user.userName)) || "网易云用户",
            avatar: (c.user && (c.user.avatarUrl || c.user.avatar)) || "",
            content: String(c.content || "").slice(0, 200),
            liked: c.likedCount || 0,
            time: c.time || 0,
            hot: !!hot,
          });
        };
        if (!more) (r && r.hotComments || []).forEach((c) => map(c, true));
        (r && r.comments || []).forEach((c) => map(c, false));
        const seen = {};
        const merged = [];
        cmtCache.list.concat(out).forEach((c) => {
          const k = c.user + "|" + c.content;
          if (seen[k]) return;
          seen[k] = 1;
          merged.push(c);
        });
        cmtCache.list = merged;
        cmtCache.offset = cmtCache.offset + 20;
        cmtCache.total = Number((r && (r.total || (r.more && 999))) || cmtCache.list.length);
        return cmtCache.list;
      } catch (e) {
        return cmtCache.list;
      }
    }

    function cmtTime(ms) {
      if (!ms) return "";
      const d = new Date(Number(ms));
      const p2 = (n) => (n < 10 ? "0" + n : "" + n);
      const now = new Date();
      if (d.getFullYear() === now.getFullYear()) return p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes());
      return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
    }

    function cmtPromptText() {
      if (!S.comments || !S.comments.length) return "";
      const arr = S.comments.slice(0, 3).map((c) => "「" + c.content.replace(/\s+/g, " ").slice(0, 60) + "」");
      return "这首歌底下有人留言：" + arr.join("、") + "。聊到的时候可以自然提一句别人的留言，别整段复述。";
    }

    /* TA 主动切歌：先弹窗问，超时自动同意 */
    let askT = null;
    function askSwitch() {
      if (askT) return;
      if (!S.room || !S.cur || !S.playing) return;
      if (!root || !root.classList.contains("on")) return;
      if (setting("taSwitch", true) === false) return;
      const pool = S.queue.filter((x) => String(x.id) !== String(S.cur.id));
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      if (!pick) return;
      askT = { song: pick, left: 15, timer: null };
      renderAsk();
      askT.timer = ctx.system.timers.setInterval(() => {
        if (!askT) return;
        askT.left -= 1;
        const n = root && root.querySelector("#nm-ask-n");
        if (n) n.textContent = askT.left + "s";
        if (askT.left <= 0) answerAsk(true, true);
      }, 1000);
    }
    function renderAsk() {
      if (!root) return;
      const box = root.querySelector("#nm-ask");
      if (!box) return;
      if (!askT) {
        box.classList.remove("on");
        return;
      }
      const nm = (S.room && S.room.name) || "TA";
      box.innerHTML =
        '<div class="card">' +
        '<div class="who">' + esc(nm) + " 想换一首</div>" +
        '<div class="song">《' + esc(askT.song.name) + "》 · " + esc(artistOf(askT.song)) + "</div>" +
        '<div class="tip">这首听腻了，换不换？<b id="nm-ask-n">' + askT.left + "s</b> 后自动换</div>" +
        '<div class="row"><div class="nm-btn ghost" data-act="ask-no">再听会儿</div><div class="nm-btn red" data-act="ask-yes">换</div></div></div>';
      box.classList.add("on");
    }
    function answerAsk(yes, auto) {
      if (!askT) return;
      const picked = askT.song;
      if (askT.timer) {
        try {
          ctx.system.timers.clearInterval(askT.timer);
        } catch (e) {}
      }
      askT = null;
      renderAsk();
      if (!yes) {
        bumpStat("no", 1);
        return;
      }
      const idx = S.queue.findIndex((x) => String(x.id) === String(picked.id));
      playSong(picked, S.queue, idx >= 0 ? idx : 0);
      if (S.room && S.room.sessionId) {
        const nm = S.room.name || "TA";
        ctx.data.messages
          .push({
            sessionId: S.room.sessionId,
            role: "assistant",
            content: auto ? "这首听久了吧，我给你换了《" + picked.name + "》" : "换这首，《" + picked.name + "》。",
          });
        void nm;
      }
    }

    /* 让 TA 点歌 */
    async function taPickSong(mood) {
      if (!S.room) {
        toast("先跟谁一起听");
        return;
      }
      toast("TA 正在翻歌单…");
      const m = mood || "随便";
      let kw = "";
      try {
        kw = await ctx.ai.chat({
          system: "你是挑歌的人。只输出一个中文或英文的搜索关键词，不要解释，不要引号。",
          prompt: "对方想听「" + m + "」这一类。给一个能搜到歌的关键词，3-8 个字。",
          temperature: 0.9,
          maxTokens: 30,
        });
      } catch (e) {}
      kw = String(kw || "").trim().replace(/["“”'‘’]/g, "").split("\n")[0].slice(0, 16);
      if (!kw) kw = m === "随便" ? "深夜" : m;
      try {
        const r = await req("/search", { keywords: kw, limit: 10, type: 1 });
        const songs = (r && r.result && r.result.songs) || [];
        if (!songs.length) {
          toast("TA 没翻到合适的，换你说");
          return;
        }
        const pick = songs[Math.floor(Math.random() * Math.min(3, songs.length))];
        await playSong(pick, songs, songs.indexOf(pick));
        bumpStat("picks", 1);
        const line = await genLine(sessionOf(S.room.sessionId), "你刚刚给对方挑了《" + pick.name + "》—" + artistOf(pick) + "。用一句话说说为什么挑这首，20 字左右，别解释怎么挑的。");
        if (line) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: line });
      } catch (e) {
        toast(e.message || "点歌失败");
      }
    }

    const TW_ICON = {
      users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="9.2" cy="9" r="3.3"/><circle cx="16.4" cy="15" r="2.6"/><path d="M3.6 19.2c0-2.8 2.4-4.7 5.4-4.7"/></svg>',
      note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M9.4 17.4V6.6l8.2-1.8v10.6"/><circle cx="7.2" cy="17.8" r="2.3"/><circle cx="15.4" cy="15.8" r="2.3"/></svg>',
      moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.3A8.2 8.2 0 1 1 9.7 4 6.6 6.6 0 0 0 20 14.3z"/></svg>',
      hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.8 12a8.2 8.2 0 1 0 2.7-6"/><path d="M3.8 3.8v3.4h3.4"/><path d="M12 8.2V12l3 1.8"/></svg>',
      star: '<svg viewBox="0 0 24 24"><path d="M12 2.9l2.9 6.1 6.7.9-4.9 4.7 1.2 6.7-5.9-3.2-5.9 3.2 1.2-6.7L2.4 9.9l6.7-.9z" fill="currentColor"/></svg>',
      alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.4" r="6.8"/><path d="M12 10.2v3.2l2.2 1.3"/><path d="M5.2 5 7.6 3.2M18.8 5 16.4 3.2"/></svg>',
      cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.6" y="5" width="16.8" height="15.4" rx="3"/><path d="M3.6 9.8h16.8M8.4 3.2v3.2M15.6 3.2v3.2"/></svg>',
    };

    async function renderTogether(body) {
      if (S.room) {
        const c = S.cur;
        const rec = tjGet(S.room.sessionId) || {};
        const live = tjLive(S.room.sessionId);
        const nowMs = Math.max(0, Date.now() - (S.room.startAt || S.room.since || Date.now()));
        const av = S.room.avatar;
        const cov = c ? coverOf(c) : "";
        body.innerHTML = `
          <div class="nm-tw">
            <div class="nm-hero">
              <div class="bg" style="${av ? "background-image:url(" + av + ")" : ""}"></div>
              <div class="gt">
                <div class="av" style="${av ? "background-image:url(" + av + ")" : ""}">${av ? "" : esc(String(S.room.name || "对").slice(0, 1))}</div>
                <div style="flex:1;min-width:0">
                  <div class="nm">${esc(S.room.name)}</div>
                  <div class="st"><i class="sdot ${S.playing ? "" : "off"}"></i>${S.playing ? "一起听中" : "耳机挂着，没在放"}</div>
                </div>
                <div class="nm-eq ${S.playing ? "" : "pause"}"><i></i><i></i><i></i><i></i></div>
              </div>
              <div class="nm-stats">
                <div><b>${durText(live)}</b><span>累计</span></div>
                <div><b id="nm-tw-live">${durText(nowMs)}</b><span>本次</span></div>
                <div><b>${Math.max(1, rec.visits || 0)}</b><span>一起听场次</span></div>
              </div>
              <div class="nm-np">
                <div class="cv" style="${cov ? "background-image:url(" + cov + "?param=120y120)" : ""}"></div>
                <div class="i">
                  <div class="n">${c ? esc(c.name) : "还没放歌"}</div>
                  <div class="a">${c ? esc(artistOf(c)) : "去推荐里挑一首"}</div>
                </div>
                <div class="nm-eq ${S.playing ? "" : "pause"}" style="height:12px"><i></i><i></i><i></i></div>
              </div>
            </div>

            <div class="nm-twc">
              <div class="nm-twrow ${plan ? "" : "off"}" data-act="open-plan">
                <div class="ic">${TW_ICON.alarm}</div>
                <div class="tx"><b>约一次</b><span>${plan ? planLabel(plan) : "还没约，点这里定个时间"}</span></div>
                <em>›</em>
              </div>
              <div class="nm-twrow ${dailyPlan && dailyPlan.on ? "" : "off"}" data-act="open-plan">
                <div class="ic">${TW_ICON.cal}</div>
                <div class="tx"><b>每天固定</b><span>${dailyPlan && dailyPlan.on ? dailyLabel() + (sleepT ? " · " + sleepLabel() : "") : "还没设，点这里每天到点自动听"}</span></div>
                <em>›</em>
              </div>
            </div>

            <div class="nm-twgrid">
              <div class="c" data-act="open-swap">${TW_ICON.users}<span>换人</span></div>
              <div class="c" data-act="open-tapick">${TW_ICON.note}<span>TA 点歌</span></div>
              <div class="c" data-act="open-sleep">${TW_ICON.moon}<span>睡眠</span></div>
              <div class="c" data-act="open-hist">${TW_ICON.hist}<span>记录</span></div>
              <div class="c" data-act="open-ach">${TW_ICON.star}<span>成就</span></div>
            </div>

            <div class="nm-cta">
              <div class="m" data-act="room-talk">让 TA 说两句</div>
              <div class="g" data-act="room-next">换一首</div>
            </div>

            <div class="nm-twfoot">
              <span data-act="room-leave">结束一起听</span>
              <span class="q">队列 ${S.queue.length} 首</span>
            </div>
          </div>

          <div class="nm-h3">一起听的队列</div>
          <div>${S.queue.length ? S.queue.slice(0, 40).map((s, i) => songRow(s, { list: S.queue, index: i })).join("") : `<div class="nm-empty">队列是空的，先去推荐里挑几首</div>`}</div>`;
        return;
      }

      let sessions = [];
      try {
        sessions = (ctx.data.sessions.list() || []).filter((s) => s && !s.isGroup);
      } catch (e) {}
      sessions.sort((a, b) => Number(b.updatedAt || b.lastMessageAt || 0) - Number(a.updatedAt || a.lastMessageAt || 0));

      body.innerHTML = `
        <div class="nm-pickhero">
          <b>把耳机分他一半</b>
          <span>选一个人，一起听正在放的这首歌</span>
        </div>
        <div class="nm-picklist">${sessions.length ? sessions.slice(0, 15).map((s) => {
          const key = reg({ type: "session", session: s });
          const nm = sessionName(s);
          const av = sessionAvatar(s);
          const rec = tjGet(s.id || s.sessionId) || {};
          const total = rec.total || 0;
          const sub = total > 60000 ? "一起听过 " + durText(total) : S.cur ? "现在可以听《" + S.cur.name + "》" : "还没一起听过";
          return `<div class="nm-pick" data-act="invite" data-k="${key}">
            <div class="av" style="${av ? "background-image:url(" + av + ")" : ""}">${av ? "" : esc(nm.slice(0, 1))}</div>
            <div class="in"><div class="n">${esc(nm)}</div><div class="s">${esc(sub)}</div></div>
            <div class="go">邀请</div>
          </div>`;
        }).join("") : `<div class="nm-empty">还没有单聊会话，先去聊天列表找个人</div>`}</div>
        <div class="nm-twc" style="margin-top:14px">
          <div class="nm-twrow" data-act="open-plan">
            <div class="ic">${TW_ICON.alarm}</div>
            <div class="tx"><b>约一次</b><span>定个时间，到点一起听</span></div>
            <em>›</em>
          </div>
          <div class="nm-twrow" data-act="open-plan">
            <div class="ic">${TW_ICON.cal}</div>
            <div class="tx"><b>每天固定</b><span>每天到点自动放</span></div>
            <em>›</em>
          </div>
        </div>
        <div class="nm-note" style="margin-top:16px">角色可以在聊天里用 [一起听:下一首] 这类命令控制播放，命令不会显示在正文里。</div>`;
    }

    /* ------------------------------- 我的 ------------------------------- */
    async function renderMine(body) {
      await ensureApi();
      if (!logged()) {
        const uid = uidFromHomepage();
        body.innerHTML = `
          <div class="nm-logincard" style="margin-top:16px">
            <div style="flex:1"><div class="t">还没登录</div><div class="s">扫码登录后能看到你的歌单、喜欢的歌，播放也更完整</div></div>
            <div class="nm-btn" data-act="login">扫码登录</div>
          </div>
          <div class="nm-note">也可以在插件设置里填自己的网易云主页链接（形如 https://music.163.com/#/user/home?id=123456），不登录也能看公开歌单。</div>
          <div id="nm-mine-pl"></div>`;
        if (uid) {
          try {
            const r = await req("/user/playlist", { uid, limit: 100 }, { auth: false });
            const list = (r && r.playlist) || [];
            const box = body.querySelector("#nm-mine-pl");
            if (box && list.length)
              box.innerHTML =
                `<div class="nm-h2">TA 的公开歌单</div>` +
                list.slice(0, 12).map((p) => {
                  const key = reg({ type: "playlist", id: String(p.id), name: p.name });
                  return `<div class="nm-song" data-act="playlist" data-k="${key}">
                    <div class="cv" style="${p.coverImgUrl || p.picUrl ? "background-image:url(" + (p.coverImgUrl || p.picUrl) + "?param=120y120)" : ""}"></div>
                    <div class="info"><div class="n">${esc(p.name)}</div><div class="a">${p.trackCount || 0} 首 · 播放 ${fNum(p.playCount)}</div></div></div>`;
                }).join("");
          } catch (e) {}
        }
        return;
      }

      body.innerHTML = `
        <div class="nm-me">
          <div class="av" style="${avatarUrl() ? "background-image:url(" + avatarUrl() + "?param=200y200)" : ""}"></div>
          <div><div class="nm">${esc(nickname())}</div><div class="id">UID ${esc(S.uid)} · 网易云音乐</div></div>
        </div>
        <div id="nm-liked-card" style="margin-top:16px"><div class="nm-loading">正在读收藏…</div></div>
        <div id="nm-mine-pl"><div class="nm-loading">正在读歌单…</div></div>
        <div class="nm-prow" style="margin-top:22px">
          <div class="nm-btn ghost" data-act="settings">插件设置</div>
          <div class="nm-btn ghost" data-act="logout">退出登录</div>
        </div>`;

      try {
        const like = await req("/likelist", { uid: S.uid });
        const ids = (like && like.ids) || [];
        const box = body.querySelector("#nm-liked-card");
        if (box)
          box.innerHTML = `<div class="nm-song" data-act="liked"><div class="cv" style="background:linear-gradient(135deg,#fa233b,#ff7a8a);display:flex;align-items:center;justify-content:center">${ICON.heart}</div>
            <div class="info"><div class="n">我喜欢的音乐</div><div class="a">${ids.length} 首</div></div></div>`;
        REG.set("liked", ids);
      } catch (e) {
        const box = body.querySelector("#nm-liked-card");
        if (box) box.innerHTML = `<div class="nm-note">读不到收藏列表（可能 API 版本不支持）</div>`;
      }

      try {
        const r = await req("/user/playlist", { uid: S.uid, limit: 100 });
        const list = ((r && r.playlist) || []).filter((p) => !/我喜欢的音乐/.test(p.name || ""));
        const box = body.querySelector("#nm-mine-pl");
        if (box) {
          box.innerHTML =
            `<div class="nm-h2">我的歌单</div>` +
            (list.length
              ? list.map((p) => {
                  const key = reg({ type: "playlist", id: String(p.id), name: p.name });
                  return `<div class="nm-song" data-act="playlist" data-k="${key}">
                    <div class="cv" style="${p.coverImgUrl || p.picUrl ? "background-image:url(" + (p.coverImgUrl || p.picUrl) + "?param=120y120)" : ""}"></div>
                    <div class="info"><div class="n">${esc(p.name)}</div><div class="a">${p.trackCount || 0} 首 · 播放 ${fNum(p.playCount)}</div></div></div>`;
                }).join("")
              : `<div class="nm-empty">还没有自建歌单</div>`);
        }
      } catch (e) {
        const box = body.querySelector("#nm-mine-pl");
        if (box) box.innerHTML = `<div class="nm-empty">${esc(e.message || "歌单加载失败")}</div>`;
      }
    }

    /* ----------------------------- 歌单详情 ----------------------------- */
    async function openPlaylist(id, name) {
      S.view = "playlist";
      S.viewData = { id, name };
      renderBody();
    }

    async function renderPlaylist(body) {
      const vd = S.viewData || {};
      body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
        <div style="font-size:18px;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(vd.name || "歌单")}</div></div>
        <div class="nm-loading">正在加载歌曲…</div>`;
      try {
        let songs = [];
        const r = await req("/playlist/track/all", { id: vd.id, limit: 600 });
        songs = (r && r.songs) || [];
        if (!songs.length) {
          const d = await req("/playlist/detail", { id: vd.id });
          songs = (d && d.playlist && d.playlist.tracks) || [];
        }
        REG.set("pl_" + vd.id, songs);
        body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
            <div style="font-size:18px;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(vd.name || "歌单")}</div></div>
          <div class="nm-note" style="margin:0 2px 10px">${songs.length} 首 · 点任意一首从头开始放</div>
          <div class="nm-prow" style="margin:0 2px 8px"><div class="nm-btn red" data-act="pl-play-all" data-k="pl_${vd.id}">全部播放</div></div>
          <div>${songs.map((s, i) => songRow(s, { list: songs, index: i })).join("")}</div>`;
      } catch (e) {
        body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
          <div style="font-size:18px;font-weight:800">${esc(vd.name || "歌单")}</div></div>
          <div class="nm-empty">${esc(e.message || "加载失败")}</div>`;
      }
    }

    async function renderLiked(body) {
      S.view = "liked";
      body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
        <div style="font-size:18px;font-weight:800">我喜欢的音乐</div></div><div class="nm-loading">正在读取…</div>`;
      try {
        const like = await req("/likelist", { uid: S.uid });
        const ids = ((like && like.ids) || []).slice(0, 300);
        if (!ids.length) {
          body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
            <div style="font-size:18px;font-weight:800">我喜欢的音乐</div></div><div class="nm-empty">还没有收藏的歌</div>`;
          return;
        }
        const det = await req("/song/detail", { ids: ids.join(",") });
        const songs = (det && det.songs) || [];
        REG.set("likedSongs", songs);
        body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
            <div style="font-size:18px;font-weight:800">我喜欢的音乐</div></div>
          <div class="nm-note" style="margin:0 2px 10px">${songs.length} 首</div>
          <div class="nm-prow" style="margin:0 2px 8px"><div class="nm-btn red" data-act="pl-play-all" data-k="likedSongs">全部播放</div></div>
          <div>${songs.map((s, i) => songRow(s, { list: songs, index: i })).join("")}</div>`;
      } catch (e) {
        body.innerHTML = `<div class="nm-empty">${esc(e.message || "加载失败")}</div>`;
      }
    }

    /* ------------------------------ 设置页 ------------------------------ */
    let setTab = "ball";

    function segHtml(key, opts, def) {
      const cur = String(ballOpt(key, def === undefined ? opts[0].v : def));
      return (
        '<div class="nm-seg">' +
        opts
          .map(
            (o) =>
              '<b class="' + (String(o.v) === cur ? "on" : "") + '" data-act="ball-opt" data-k2="' + key + '" data-v="' + o.v + '">' + o.t + "</b>"
          )
          .join("") +
        "</div>"
      );
    }

    function ballPaneHtml() {
      return `
        <div class="nm-prevstage">
          <div class="nm-prevwrap">
            <div class="nm-ball nm-prev" id="nm-prev" data-style="${ballOpt("style", "disc")}">
              <svg class="prog" viewBox="0 0 52 52"><circle class="tr" cx="26" cy="26" r="24.2"></circle><circle class="pg" cx="26" cy="26" r="24.2"></circle></svg>
              <img class="art" alt="" /><div class="veil"></div><div class="hole"></div>
              <div class="ph"></div>
            </div>
            <div class="nm-prevtext"><b>实时预览</b><span>就是聊天页那个球，改完立刻生效</span></div>
          </div>
        </div>
        <div class="nm-set-row"><span>样式</span>${segHtml("style", [
          { v: "disc", t: "封面唱片" },
          { v: "vinyl", t: "黑胶" },
          { v: "minimal", t: "极简" },
        ])}</div>
        <div class="nm-set-row"><span>大小</span>${segHtml("size", [
          { v: 44, t: "小" },
          { v: 52, t: "中" },
          { v: 60, t: "大" },
        ], 52)}</div>
        <div class="nm-set-row"><span>位置</span>${segHtml("pos", [
          { v: "right", t: "右下" },
          { v: "mid", t: "右中" },
          { v: "left", t: "左下" },
        ])}</div>
        <div class="nm-set-row"><span>中间图案</span>${segHtml("icon", BALL_ICON_LIST)}</div>
        <div class="nm-set-row" style="border:0"><span>播放进度环</span>${segHtml("prog", [
          { v: true, t: "显示" },
          { v: false, t: "隐藏" },
        ])}</div>
        <div class="nm-note">球可以直接拖动，拖到哪就停在哪；手指按住上下滑不会误触，松手才算点击。</div>`;
    }

    function acctPaneHtml() {
      const api = esc(String(setting("apiBase", DEF_API)));
      const hp = esc(String(setting("homepage", "")));
      const lv = setting("level", "exhigh");
      const pf = S.profile || {};
      return `
        <div class="nm-set-row" style="border:0;padding-top:4px">
          <span style="font-size:13px;opacity:.7">${logged() ? "已登录 · " + esc(pf.nickname || "网易云用户") : "未登录"}</span>
          <div style="display:flex;gap:8px">
            <div class="nm-btn ghost" style="padding:7px 13px;font-size:12px" data-act="login">扫码登录</div>
            ${logged() ? '<div class="nm-btn ghost" style="padding:7px 13px;font-size:12px" data-act="logout">退出</div>' : ""}
          </div>
        </div>
        <div class="nm-label">网易云 API 地址（NeteaseCloudMusicApi）</div>
        <input class="nm-input" id="nm-set-api" value="${api}" placeholder="http://localhost:3000" />
        <div class="nm-label">你的网易云主页链接 / UID（可不填）</div>
        <input class="nm-input" id="nm-set-home" value="${hp}" placeholder="https://music.163.com/#/user/home?id=123456" />
        <div class="nm-label">音质</div>
        <select class="nm-input" id="nm-set-level">
          <option value="standard" ${lv === "standard" ? "selected" : ""}>标准</option>
          <option value="higher" ${lv === "higher" ? "selected" : ""}>较高</option>
          <option value="exhigh" ${lv === "exhigh" ? "selected" : ""}>极高</option>
          <option value="lossless" ${lv === "lossless" ? "selected" : ""}>无损</option>
        </select>
        <div class="nm-set-row" style="border:0;padding:12px 0 2px">
          <span>歌词翻译</span>
          <div class="nm-seg"><b class="${setting("lyricTrans", true) !== false ? "on" : ""}" data-act="toggle-trans" data-v="1">显示</b><b class="${setting("lyricTrans", true) !== false ? "" : "on"}" data-act="toggle-trans" data-v="0">隐藏</b></div>
        </div>
        <div class="nm-btn red" style="margin-top:16px" data-act="save-api">保存</div>
        <div class="nm-note">API 地址是你自己部署的 NeteaseCloudMusicApi（Node 版）根地址，结尾不要带斜杠。插件所有请求都走它：扫码、歌单、音源、歌词。</div>`;
    }

    function openSettings() {
      openSheet(`
        <div class="nm-shd"><b>插件设置</b><div class="nm-hx" data-act="sheet-close">完成</div></div>
        <div class="nm-seg2">
          <b class="${setTab === "ball" ? "on" : ""}" data-act="set-tab" data-v="ball">悬浮球</b>
          <b class="${setTab === "acct" ? "on" : ""}" data-act="set-tab" data-v="acct">接口与账号</b>
        </div>
        ${setTab === "ball" ? ballPaneHtml() : acctPaneHtml()}
      `);
      if (setTab === "ball") renderBallPreview();
    }

    function parseHM(str) {
      const m = String(str || "").match(/(\d{1,2})\s*[:：点时]\s*(\d{1,2})?/);
      if (!m) return 0;
      const h = Math.min(23, parseInt(m[1], 10));
      const mi = m[2] ? Math.min(59, parseInt(m[2], 10)) : 0;
      const d = new Date();
      d.setHours(h, mi, 0, 0);
      if (d.getTime() <= Date.now() + 30000) d.setDate(d.getDate() + 1);
      return d.getTime();
    }

    function openPlan() {
      const base = plan || { at: Date.now() + 30 * 60000, kind: S.cur ? "current" : "daily", tell: true };
      planDraft = { at: base.at, kind: base.kind || "daily", tell: base.tell !== false };
      renderPlanSheet();
    }

    let planMode = "once";

    function renderPlanSheet() {
      const head = '<div class="nm-shd"><b>约定一起听</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>';
      const tabs =
        '<div class="nm-seg2"><b class="' +
        (planMode === "once" ? "on" : "") +
        '" data-act="plan-mode" data-v="once">约一次</b><b class="' +
        (planMode === "daily" ? "on" : "") +
        '" data-act="plan-mode" data-v="daily">每天固定</b></div>';

      if (planMode === "daily") {
        const d = dailyPlan || { on: false, h: 22, m: 0 };
        const p2 = (n) => (n < 10 ? "0" + n : "" + n);
        const quick = [
          [21, 0],
          [22, 0],
          [23, 0],
          [0, 0],
          [0, 30],
        ]
          .map(([h, m]) => {
            const hit = d.on && d.h === h && d.m === m;
            return '<b class="' + (hit ? "on" : "") + '" data-act="daily-set" data-v="' + h + ":" + m + '">' + p2(h) + ":" + p2(m) + "</b>";
          })
          .join("");
        openSheet(
          head +
            tabs +
            '<div class="nm-note">每天到点自动开始放每日推荐，只算这一次一次性约定之外的另一套规则，两个互不影响。</div>' +
            '<div class="nm-label">几点</div>' +
            '<div class="nm-chips">' + quick + "</div>" +
            '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
            '<input class="nm-input" id="nm-daily-hh" placeholder="也可以写 22:30" style="flex:1" />' +
            '<div class="nm-btn ghost" style="padding:11px 14px" data-act="daily-custom">用这个</div></div>' +
            '<div class="nm-planwhen">现在 ' +
            (d.on ? "开着 · <b>每天 " + p2(d.h) + ":" + p2(d.m) + "</b>" : "没开") +
            "</div>" +
            (d.on ? '<div class="nm-btn ghost" style="margin-top:12px" data-act="daily-off">关掉每日</div>' : "")
        );
        return;
      }

      const d = planDraft;
      const soon = Math.max(0, Math.round((d.at - Date.now()) / 60000));
      const quick = [10, 30, 60, 120]
        .map((m) => {
          const hit = Math.abs(d.at - (Date.now() + m * 60000)) < 45000;
          return '<b class="' + (hit ? "on" : "") + '" data-act="plan-at" data-v="' + m + '">' + m + " 分钟后</b>";
        })
        .join("");
      openSheet(
        head +
          tabs +
          '<div class="nm-note">到点插件会自己开始放歌' +
          (S.room ? "，并在 TA 的聊天里提醒一句" : "（现在还没和谁一起听，就只放歌）") +
          "。</div>" +
          '<div class="nm-label">什么时候</div>' +
          '<div class="nm-chips">' + quick + "</div>" +
          '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
          '<input class="nm-input" id="nm-plan-hh" placeholder="也可以写时间，例如 22:30" style="flex:1" />' +
          '<div class="nm-btn ghost" style="padding:11px 14px" data-act="plan-custom">用这个</div></div>' +
          '<div class="nm-label">放什么</div>' +
          '<div class="nm-chips">' +
          '<b class="' + (d.kind === "current" ? "on" : "") + '" data-act="plan-kind" data-v="current">当前这首' + (S.cur ? "《" + esc(S.cur.name) + "》" : "") + "</b>" +
          '<b class="' + (d.kind === "daily" ? "on" : "") + '" data-act="plan-kind" data-v="daily">每日推荐第一首</b></div>' +
          '<div class="nm-label">到点让 TA 提醒你吗</div>' +
          '<div class="nm-chips">' +
          '<b class="' + (d.tell ? "on" : "") + '" data-act="plan-tell" data-v="1">让 TA 说一句</b>' +
          '<b class="' + (!d.tell ? "on" : "") + '" data-act="plan-tell" data-v="0">不用，静静放</b></div>' +
          '<div class="nm-planwhen">已选 <b>' + hhmm(d.at) + "</b>" + (soon > 0 ? " · 还有 " + soon + " 分钟" : " · 时间已过") + "</div>" +
          '<div class="nm-btn red" style="margin-top:14px" data-act="plan-save">定下来</div>' +
          (plan ? '<div class="nm-btn ghost" style="margin-top:10px" data-act="plan-cancel">取消已定的 ' + hhmm(plan.at) + "</div>" : "")
      );
    }

    function openSwap() {
      let list = [];
      try {
        list = (ctx.data.sessions.list() || []).filter((x) => x && !x.isGroup);
      } catch (e) {}
      list.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      openSheet(
        '<div class="nm-shd"><b>换成谁</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">换人不会把已听的时长清零，两个人的账各自记着。</div>' +
          (list.length
            ? list
                .slice(0, 20)
                .map((x) => {
                  const k = reg({ type: "session", session: x });
                  const nm = sessionName(x);
                  const av = sessionAvatar(x);
                  const cur = S.room && S.room.sessionId === (x.id || x.sessionId);
                  const rec = tjGet(x.id || x.sessionId);
                  return (
                    '<div class="nm-sess" data-act="swap" data-k="' + k + '">' +
                    '<div class="nm-av" style="' + (av ? "background-image:url(" + av + ")" : "") + '">' + (av ? "" : esc(nm.slice(0, 1))) + "</div>" +
                    '<div class="info"><div class="n">' + esc(nm) + '</div><div class="s">' + (rec.total > 60000 ? "一起听过 " + durText(rec.total) : "还没一起听过") + "</div></div>" +
                    '<div class="go">' + (cur ? "正在听" : "换成 TA") + "</div></div>"
                  );
                })
                .join("")
            : '<div class="nm-empty">还没有单聊会话</div>')
      );
    }

    function openQueue() {
      const list = S.queue || [];
      openSheet(
        '<div class="nm-shd"><b>播放队列 · ' + list.length + '</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">' + (S.mode === "shuffle" ? "现在是随机，点哪首就从哪首开始顺着放。" : "点哪首就直接跳到那首。") + "</div>" +
          (list.length
            ? list.slice(0, 60).map((s, i) => songRow(s, { list: list, index: i })).join("")
            : '<div class="nm-empty">队列是空的</div>')
      );
    }

    function openTaPick() {
      const moods = ["随便", "深夜", "爵士", "韩语", "中文老歌", "摇滚", "轻柔钢琴", "City Pop"];
      openSheet(
        '<div class="nm-shd"><b>让 TA 点歌</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">TA 会自己去找一首合适的，放完还会说一句为什么挑这首。</div>' +
          '<div class="nm-chips">' +
          moods.map((m) => '<b data-act="tapick" data-v="' + m + '">' + m + "</b>").join("") +
          "</div>" +
          (S.room ? "" : '<div class="nm-note">现在没在跟谁一起听，点歌会先放歌，不会有人说话。</div>')
      );
    }

    function openSleep() {
      const opts = [15, 30, 45, 60, 90];
      openSheet(
        '<div class="nm-shd"><b>睡眠定时</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">到点会先把音量慢慢降下来再暂停，不会一刀切。</div>' +
          '<div class="nm-chips">' +
          opts.map((m) => '<b data-act="sleep-set" data-v="' + m + '">' + m + " 分钟</b>").join("") +
          "</div>" +
          '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
          '<input class="nm-input" id="nm-sleep-n" placeholder="自己写分钟数，例如 25" style="flex:1" />' +
          '<div class="nm-btn ghost" style="padding:11px 14px" data-act="sleep-custom">开始</div></div>' +
          '<div class="nm-planwhen">' + (sleepT ? "还剩 <b>" + Math.max(0, Math.round((sleepT.at - Date.now()) / 60000)) + " 分钟</b>" : "现在没设") + "</div>" +
          (sleepT ? '<div class="nm-btn ghost" style="margin-top:12px" data-act="sleep-off">取消定时</div>' : "")
      );
    }

    function openAch() {
      const got = achGet();
      const card = (a) => {
        const v = Math.max(0, a.v() || 0);
        const pct = Math.min(100, Math.round((v / a.t) * 100));
        const val = a.unit === "ms" ? hoursText(v) + " / " + hoursText(a.t) : v + " / " + a.t;
        const on = !!got[a.id];
        return (
          '<div class="nm-achcard' + (on ? " on" : "") + '">' +
          (on ? '<div class="ok">✓</div>' : "") +
          '<div class="ic">' + a.icon + "</div>" +
          '<div class="n">' + esc(a.name) + "</div>" +
          '<div class="s">' + esc(a.desc) + "</div>" +
          '<div class="pb"><i style="width:' + pct + '%"></i></div>' +
          '<div class="v">' + val + "</div></div>"
        );
      };
      const unlocked = ACH.filter((a) => got[a.id]).length;
      let next = null;
      let nextPct = -1;
      ACH.forEach((a) => {
        if (got[a.id]) return;
        const r = a.t ? Math.max(0, a.v() || 0) / a.t : 0;
        if (r > nextPct) {
          nextPct = r;
          next = a;
        }
      });
      let tip = "";
      if (next) {
        const rest = Math.max(0, next.t - (next.v() || 0));
        const restTxt = next.unit === "ms" ? hoursText(rest) : Math.max(1, Math.ceil(rest)) + (next.unitText || "次");
        tip = '<div class="nm-achnext">离你最近的一个：<b>' + esc(next.name) + "</b>，还差 " + restTxt + "。</div>";
      }
      openSheet(
        '<div class="nm-shd"><b>成就 · ' + unlocked + "/" + ACH.length + '</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">累计一起听 ' + hoursText(sumTj()) + "，一共 " + visitsTotal() + " 场，连着 " + streakDays() + " 天。</div>" +
          tip +
          '<div class="nm-achgrid">' + ACH.map(card).join("") + "</div>"
      );
    }

    function openHist() {
      const hist = histLoad();
      const week = Date.now() - 7 * 24 * 3600e3;
      const cnt = {};
      const name = {};
      hist.filter((x) => (x.at || 0) > week).forEach((x) => {
        cnt[x.ar || "未知"] = (cnt[x.ar || "未知"] || 0) + 1;
        name[x.name] = (name[x.name] || 0) + 1;
      });
      const topA = Object.keys(cnt)
        .sort((a, b) => cnt[b] - cnt[a])
        .slice(0, 3)
        .map((k) => k + " · " + cnt[k] + " 次")
        .join("、");
      const topS = Object.keys(name)
        .sort((a, b) => name[b] - name[a])
        .slice(0, 3)
        .map((k) => "《" + k + "》")
        .join("、");
      openSheet(
        '<div class="nm-shd"><b>听歌记录</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">' +
          (topA ? "这周听最多的是 " + esc(topA) + (topS ? "；循环最多 " + esc(topS) : "") : "这周还没听歌") +
          "。一共听过 " + (statGet().songs || 0) + " 首。</div>" +
          (hist.length
            ? hist
                .slice(0, 40)
                .map((x) => {
                  const song = { id: x.id, name: x.name, ar: [{ name: x.ar }], al: { picUrl: x.cover }, dt: 0 };
                  const k = reg({ song, list: [song], index: 0 });
                  const t = new Date(x.at || Date.now());
                  const p2 = (n) => (n < 10 ? "0" + n : "" + n);
                  return (
                    '<div class="nm-song" data-act="song" data-k="' + k + '">' +
                    '<div class="cv" style="background-image:url(' + (x.cover || "") + '"></div>' +
                    '<div class="info"><div class="n">' + esc(x.name) + '</div><div class="a">' + esc(x.ar || "") + " · " + p2(t.getMonth() + 1) + "/" + p2(t.getDate()) + " " + p2(t.getHours()) + ":" + p2(t.getMinutes()) + "</div></div></div>"
                  );
                })
                .join("")
            : '<div class="nm-empty">还没有播放记录</div>')
      );
    }

    async function openComments(more) {
      if (!S.cur) {
        toast("先放一首歌");
        return;
      }
      const id = S.cur.id;
      const name = S.cur.name;
      const sh = root && root.querySelector("#nm-sheet");
      const opened = sh && sh.classList.contains("on");
      if (!opened || !more) {
        openSheet(
          '<div class="nm-shd"><b>评论 · ' + esc(name) + '</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
            '<div class="nm-loading">正在读网易云评论…</div>'
        );
      }
      const list = await loadComments(id, { more: !!more });
      S.comments = list;
      syncRoomPrompt();
      if (!root) return;
      const box = root.querySelector("#nm-sheet");
      if (!box || !box.classList.contains("on")) return;
      const total = cmtCache.total && cmtCache.total > list.length ? cmtCache.total : list.length;
      root.querySelector("#nm-panel").innerHTML =
        '<div class="nm-shd"><b>评论</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
        '<div class="nm-cmt-head">《' + esc(name) + '》 · 共 ' + fNum(total) + ' 条</div>' +
        (list.length
          ? '<div class="nm-note">来自网易云音乐，热门评论排在前面；TA 也看得到这些。</div>' +
            list
              .map((c) => {
                const av = c.avatar ? c.avatar + "?param=80y80" : "";
                return (
                  '<div class="nm-cmt">' +
                  '<div class="nm-cmt-u">' +
                  '<div class="nm-cmt-av" style="' + (av ? "background-image:url(" + av + ")" : "") + '">' + (av ? "" : esc(String(c.user).slice(0, 1))) + "</div>" +
                  '<div style="flex:1;min-width:0"><div class="nm-cmt-n">' + esc(c.user) + (c.hot ? " <i>热</i>" : "") + "</div>" +
                  '<div class="nm-cmt-t">' + cmtTime(c.time) + "</div></div>" +
                  '<div class="nm-cmt-l">♡ ' + fNum(c.liked) + "</div></div>" +
                  '<div class="nm-cmt-c">' + esc(c.content) + "</div></div>"
                );
              })
              .join("") +
            (list.length < total ? '<div class="nm-btn ghost" style="margin:14px 0 4px" data-act="cmt-more">再看 20 条</div>' : '<div class="nm-note">到底了</div>')
          : '<div class="nm-empty">这首歌还没有评论，或者你的 API 没开 /comment/music</div>');
    }

    function openHist() {
      const hist = histLoad();
      const week = Date.now() - 7 * 24 * 3600e3;
      const cnt = {};
      const name = {};
      hist.filter((x) => (x.at || 0) > week).forEach((x) => {
        cnt[x.ar || "未知"] = (cnt[x.ar || "未知"] || 0) + 1;
        name[x.name] = (name[x.name] || 0) + 1;
      });
      const topA = Object.keys(cnt)
        .sort((a, b) => cnt[b] - cnt[a])
        .slice(0, 3)
        .map((k) => k + " · " + cnt[k] + " 次")
        .join("、");
      const topS = Object.keys(name)
        .sort((a, b) => name[b] - name[a])
        .slice(0, 3)
        .map((k) => "《" + k + "》")
        .join("、");
      openSheet(
        '<div class="nm-shd"><b>听歌记录</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">' +
          (topA ? "这周听最多的是 " + esc(topA) + (topS ? "；循环最多 " + esc(topS) : "") : "这周还没听歌") +
          "。一共听过 " + (statGet().songs || 0) + " 首。</div>" +
          (hist.length
            ? hist
                .slice(0, 40)
                .map((x) => {
                  const song = { id: x.id, name: x.name, ar: [{ name: x.ar }], al: { picUrl: x.cover }, dt: 0 };
                  const k = reg({ song, list: [song], index: 0 });
                  const t = new Date(x.at || Date.now());
                  const p2 = (n) => (n < 10 ? "0" + n : "" + n);
                  return (
                    '<div class="nm-song" data-act="song" data-k="' + k + '">' +
                    '<div class="cv" style="background-image:url(' + (x.cover || "") + '"></div>' +
                    '<div class="info"><div class="n">' + esc(x.name) + '</div><div class="a">' + esc(x.ar || "") + " · " + p2(t.getMonth() + 1) + "/" + p2(t.getDate()) + " " + p2(t.getHours()) + ":" + p2(t.getMinutes()) + "</div></div></div>"
                  );
                })
                .join("")
            : '<div class="nm-empty">还没有播放记录</div>')
      );
    }

    async function commitPlan() {
      const d = planDraft;
      if (!d.at || d.at < Date.now() + 5000) {
        toast("这个时间已经过了");
        return;
      }
      const cur = S.cur;
      plan = {
        at: d.at,
        kind: d.kind,
        song:
          d.kind === "current" && cur
            ? { id: cur.id, name: cur.name, ar: cur.ar, al: cur.al, dt: cur.dt }
            : null,
        sessionId: d.tell && S.room ? S.room.sessionId : "",
        name: S.room ? S.room.name : "",
      };
      planSave();
      const t = hhmm(plan.at);
      const what = plan.song ? "《" + plan.song.name + "》" : "每日推荐里的歌";
      closeSheet();
      toast("定了，" + t + " 自动开始");
      if (root) renderBody();
      if (d.tell && plan.sessionId) {
        try {
          const line = await genLine(
            sessionOf(plan.sessionId),
            "你和对方约好了 " + t + " 一起听" + what + "。用一两句话应下来，像随口答应的口气，20 字左右，别提功能。"
          );
          if (line) ctx.data.messages.push({ sessionId: plan.sessionId, role: "assistant", content: line });
        } catch (e) {}
      }
    }

    async function saveSettings() {
      if (!root) return;
      const api = (root.querySelector("#nm-set-api") || {}).value || "";
      const hp = (root.querySelector("#nm-set-home") || {}).value || "";
      const lv = (root.querySelector("#nm-set-level") || {}).value || "exhigh";
      ctx.system.settings.set("apiBase", api.trim());
      ctx.system.settings.set("homepage", hp.trim());
      ctx.system.settings.set("level", lv);
      S.cache = {};
      await ensureApi();
      closeSheet();
      toast("已保存");
      renderBody();
    }

    function logout() {
      S.cookie = "";
      S.profile = null;
      S.uid = "";
      S.authFail = false;
      ctx.system.storage.remove(K.cookie);
      ctx.system.storage.remove(K.profile);
      ctx.system.storage.remove(K.uid);
      S.cache = {};
      toast("已退出登录");
      renderBody();
      renderMini();
    }

    /* ------------------------------ 扫码登录 ------------------------------ */
    let qrTimer = null;
    let qrKey = "";
    let qrActive = false;

    function stopQr() {
      qrActive = false;
      if (qrTimer) {
        try {
          ctx.system.timers.clearInterval(qrTimer);
        } catch (e) {}
        qrTimer = null;
      }
    }

    function openLogin() {
      openSheet(`
        <div class="nm-shd"><b>扫码登录</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>
        <div class="nm-qr" id="nm-qr"><div style="font-size:12px;color:#666">正在生成二维码…</div></div>
        <div class="nm-qst" id="nm-qst">用网易云音乐 App 扫一扫</div>
        <div style="display:flex;gap:10px;margin-top:16px"><div class="nm-btn red" style="flex:1" data-act="qr-refresh">刷新二维码</div></div>
        <div class="nm-note">登录态存在插件自己的存储里，关掉界面、退出插件、重启应用都不用重新扫。想换号就先退出登录。</div>`);
      startQr();
    }

    async function startQr() {
      stopQr();
      await ensureApi();
      const box = root && root.querySelector("#nm-qr");
      const st = root && root.querySelector("#nm-qst");
      if (st) st.textContent = "正在生成二维码…";
      try {
        const k = await req("/login/qr/key", {}, { auth: false });
        qrKey = (k && k.data && (k.data.unikey || k.data.key)) || (k && k.unikey) || "";
        if (!qrKey) throw new Error("没拿到二维码 key，检查 API 版本");
        const c = await req("/login/qr/create", { key: qrKey, qrimg: true, qrurl: true }, { auth: false });
        const d = (c && c.data) || {};
        if (box) {
          box.innerHTML = d.qrimg
            ? `<img src="${d.qrimg}" alt="qr">`
            : `<div style="font-size:12px;color:#555;line-height:1.6;padding:12px">二维码没返回<br>给 API 加上 qrimg 参数支持</div>`;
        }
        if (st) st.textContent = "打开网易云音乐 App → 扫一扫";
        qrActive = true;
        qrTimer = ctx.system.timers.setInterval(pollQr, 2300);
      } catch (e) {
        if (box) box.innerHTML = `<div style="font-size:12px;color:#444;line-height:1.7;padding:12px;text-align:center">生成二维码失败<br>${esc(e.message || "")}</div>`;
        if (st) st.textContent = "先确认 API 地址能打开";
      }
    }

    async function pollQr() {
      if (!qrActive || !qrKey) return;
      const st = root && root.querySelector("#nm-qst");
      try {
        const r = await req("/login/qr/check", { key: qrKey, noCookie: true }, { auth: false });
        const code = r && r.code;
        if (code === 800) {
          stopQr();
          if (st) st.textContent = "二维码过期了，点下面刷新";
        } else if (code === 801) {
          if (st) st.textContent = "等你在手机上确认…";
        } else if (code === 802) {
          if (st) st.textContent = "已扫描，请在手机上点确认";
        } else if (code === 803) {
          stopQr();
          if (st) st.textContent = "登录成功";
          S.cookie = (r && r.cookie) || "";
          ctx.system.storage.set(K.cookie, S.cookie);
          let ok = false;
          try {
            ok = await loadAccount();
          } catch (e) {}
          S.cache = {};
          closeSheet();
          toast(ok ? "登录成功 · " + nickname() : "登录成功");
          renderBody();
          renderMini();
        }
      } catch (e) {}
    }

    /* ------------------------------- 搜索 ------------------------------- */
    function openSearch() {
      openSheet(`
        <div class="nm-shd"><b>搜索</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>
        <input class="nm-input" id="nm-q" placeholder="歌名 / 歌手 / 专辑" />
        <div style="display:flex;gap:10px;margin-top:12px"><div class="nm-btn red" style="flex:1" data-act="do-search">搜索</div></div>
        <div id="nm-sres" style="margin-top:10px"></div>`);
      setTimeout(() => {
        const el = root && root.querySelector("#nm-q");
        if (el) {
          el.focus();
          el.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter") doSearch();
          });
        }
      }, 80);
    }

    async function doSearch() {
      const el = root && root.querySelector("#nm-q");
      const kw = el ? el.value.trim() : "";
      const box = root && root.querySelector("#nm-sres");
      if (!kw) return;
      if (box) box.innerHTML = `<div class="nm-loading">搜索中…</div>`;
      try {
        const r = await req("/search", { keywords: kw, limit: 30, type: 1 });
        const songs = (r && r.result && r.result.songs) || [];
        if (box)
          box.innerHTML = songs.length
            ? songs.map((s, i) => songRow(s, { list: songs, index: i })).join("")
            : `<div class="nm-empty">没搜到</div>`;
      } catch (e) {
        if (box) box.innerHTML = `<div class="nm-empty">${esc(e.message || "搜索失败")}</div>`;
      }
    }

    /* ----------------------------- 播放模式 ----------------------------- */
    function cycleMode() {
      S.mode = S.mode === "loop" ? "single" : S.mode === "single" ? "shuffle" : "loop";
      toast(S.mode === "loop" ? "顺序播放" : S.mode === "single" ? "单曲循环" : "随机播放");
      renderPlayer();
    }

    function onSeek(ev) {
      const bar = ev.currentTarget;
      const rect = bar.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      if (audio.duration) audio.currentTime = audio.duration * p;
    }

    /* ---------------------------- 一起听逻辑 ---------------------------- */
    function charSystem(s) {
      const c = charCard(s);
      const nm = sessionName(s);
      let persona = "";
      if (c) {
        const txt = c.description || c.persona || c.personality || c.systemPrompt || c.prompt || c.backstory || "";
        if (txt) persona = String(txt).slice(0, 700);
      }
      const langRule =
        setting("charLang", "zh") === "en"
          ? "只用英文回复，口语、简短。"
          : "只用简体中文回复（即使角色是外国人、名字是英文，也用中文），不允许出现整段英文。";
      return (
        "你叫" + nm + (persona ? "。" + persona : "") +
        "。你正和对方各戴一只耳机一起听歌，现在要随手回一句话，像在微信里打字。" +
        "硬性要求：只写你要说的那一两句（20~45 字）；不要标题、小标题、加粗、星号、井号、编号、分点；" +
        "不要写“我在想怎么回应”“我在琢磨该说什么”这类自我分析；不要用旁白写小说，最多一个短动作；不要提角色、扮演、设定。" +
        langRule
      );
    }

    /* 把模型写飘的回复洗回“聊天口吻” */
    function cleanReply(t) {
      let x = String(t || "").trim();
      if (!x) return "";
      x = x.replace(/```[\s\S]*?```/g, " ");
      x = x.replace(/\*\*|__/g, "");
      x = x
        .split("\n")
        .filter((l) => !/^\s*#{1,6}\s/.test(l))
        .join("\n");
      x = x.replace(/^\s*[-*•]\s+/gm, "");
      x = x.replace(/\s*\n\s*/g, " ");
      x = x.replace(/^["“'‘]+|["”'’]+$/g, "");
      x = x.replace(/\s{2,}/g, " ").trim();
      if (x.length > 110) x = x.slice(0, 108).replace(/[，,、\s]+$/, "") + "…";
      return x;
    }

    function looksEnglish(s) {
      const str = String(s || "");
      const letters = (str.match(/[A-Za-z]/g) || []).length;
      const han = (str.match(/[\u4e00-\u9fa5]/g) || []).length;
      return letters > 12 && letters > han * 2;
    }

    async function genLine(session, prompt) {
      const sys = charSystem(session);
      let out = "";
      try {
        out = await ctx.ai.chat({ system: sys, prompt: prompt, temperature: 1.0, maxTokens: 220 });
      } catch (e) {
        return "";
      }
      let clean = cleanReply(out);
      if (clean && looksEnglish(clean) && setting("charLang", "zh") !== "en") {
        try {
          const again = await ctx.ai.chat({
            system: sys + "\n重点：这次只能输出简体中文，一句话，不许出现英文单词。",
            prompt: prompt,
            temperature: 0.9,
            maxTokens: 160,
          });
          const c2 = cleanReply(again);
          if (c2 && !looksEnglish(c2)) clean = c2;
        } catch (e) {}
      }
      return clean;
    }

    function roomPromptText() {
      const cur = S.cur;
      const song = cur ? "《" + cur.name + "》— " + artistOf(cur) : "还没放歌";
      const lines = [
        "【一起听·正在播放】你和 TA 正各自戴着耳机一起听网易云音乐，现在是 " + song + (S.playing ? "（播放中）" : "（暂停着）") + "。",
        "聊到音乐时可以自然带出这首歌、歌手、歌词，别写成乐评，像戴着耳机随口说话。",
        isLiked(cur ? cur.id : 0) ? "这首 TA 已经点过红心了。" : "",
        cmtPromptText(),
      ];
      if (setting("charControl", true) !== false) {
        lines.push(
          "需要动播放时，在回复最后单独写一条命令，正文不要解释命令本身：" +
            "[一起听:下一首] [一起听:暂停] [一起听:播放] [一起听:搜 歌名] [一起听:红心] [一起听:取消红心] [一起听:念评论] [一起听:点歌 风格]"
        );
      }
      return lines.filter(Boolean).join("\n");
    }

    function syncRoomPrompt() {
      if (!S.room || !S.room.sessionId) return;
      try {
        ctx.prompts.set(roomPromptText(), { sessionId: S.room.sessionId });
      } catch (e) {}
    }

    async function invite(s) {
      if (!s) return;
      const sid = s.id || s.sessionId;
      if (!sid) return;
      const name = sessionName(s);
      const prev = S.room;
      tjSettle(12 * 3600 * 1000);
      const same = !!(prev && prev.sessionId === sid);
      const now0 = Date.now();
      S.room = {
        sessionId: sid,
        name,
        avatar: sessionAvatar(s),
        since: same ? prev.since || now0 : now0,
        startAt: same ? prev.startAt || prev.since || now0 : now0,
      };
      if (!same) {
        const map = tjAll();
        const rec = map[sid] || { total: 0, last: 0, visits: 0 };
        rec.visits = (rec.visits || 0) + 1;
        rec.last = now0;
        rec.name = name;
        map[sid] = rec;
        tjSave(map);
      }
      ctx.system.storage.set(K.room, S.room);
      syncRoomPrompt();
      S.tab = "together";
      S.view = "tab";
      renderBody();
      renderAll();
      toast("已把耳机分给 " + name);

      /* 还没在放歌就先给 TA 放一首，别让房间空着 */
      if (!S.cur) {
        try {
          const r = await req("/recommend/songs");
          const songs = (r && r.data && r.data.dailySongs) || [];
          if (songs.length) await playSong(songs[0], songs, 0);
          else {
            const p2 = await req("/personalized", { limit: 1 });
            const pl = (p2 && p2.result && p2.result[0]) || null;
            if (pl && pl.id) {
              const d = await req("/playlist/track/all", { id: pl.id, limit: 30 });
              const list = (d && d.songs) || [];
              if (list.length) await playSong(list[0], list, 0);
            }
          }
        } catch (e) {}
      }

      if (root) {
        renderBody();
        renderAll();
      }

      /* 邀请后不再自动发话，安静地开始听 */
    }

    async function roomTalk() {
      if (!S.room) return;
      const cur = S.cur;
      if (!cur) {
        toast("先放一首歌");
        return;
      }
      toast("TA 正在听…");
      const prompt =
        "你们正一起听《" + cur.name + "》——" + artistOf(cur) + "，现在放到 " + fTime((audio.currentTime || 0) * 1000) +
        "。对方没说话，只是等你开口。用一到两句话随口说说这首歌，别写成分析，也别问“你怎么看”。";
      try {
        const clean = await genLine(S.room, prompt);
        if (clean) {
          bumpStat("talks", 1);
          ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: clean });
        } else toast("TA 走神了，再说一次");
      } catch (e) {
        toast("TA 走神了，再说一次");
      }
    }

    function leaveRoom() {
      if (!S.room) return;
      tjSettle();
      const sid = S.room.sessionId;
      try {
        ctx.prompts.set("", { sessionId: sid });
      } catch (e) {}
      if (plan && plan.sessionId === sid) {
        plan.sessionId = "";
        planSave();
      }
      S.room = null;
      ctx.system.storage.remove(K.room);
      toast("结束了一起听");
      renderBody();
    }

    async function searchAndPlay(kw) {
      try {
        const r = await req("/search", { keywords: kw, limit: 10, type: 1 });
        const songs = (r && r.result && r.result.songs) || [];
        if (!songs.length) {
          toast("没搜到《" + kw + "》");
          return;
        }
        playSong(songs[0], songs, 0);
        toast("放给你听：" + songs[0].name);
      } catch (e) {
        toast(e.message || "搜索失败");
      }
    }

    /* ----------------------------- 事件分发 ----------------------------- */
    function onRootClick(e) {
      const sheet = root && root.querySelector("#nm-sheet");
      if (sheet && e.target === sheet) {
        closeSheet();
        return;
      }
      const el = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
      if (!el || !root || !root.contains(el)) return;
      const act = el.dataset.act;
      const key = el.dataset.k;
      const item = key ? REG.get(key) : null;

      if (act === "close") closeRoot();
      else if (act === "tab") {
        S.tab = el.dataset.v;
        S.view = "tab";
        S.viewData = null;
        renderBody();
        renderTabState();
      } else if (act === "playlist") {
        if (item && item.id) openPlaylist(item.id, item.name);
        else if (item && item.name) openPlaylist(item.id, item.name);
      } else if (act === "song") {
        if (item && item.song) playSong(item.song, item.list || null, item.index >= 0 ? item.index : -1);
      } else if (act === "toggle") togglePlay();
      else if (act === "next") next(false);
      else if (act === "prev") prev();
      else if (act === "open-player") openPlayer();
      else if (act === "close-player") closePlayer();
      else if (act === "mode") cycleMode();
      else if (act === "back") {
        S.view = "tab";
        S.viewData = null;
        renderBody();
      } else if (act === "login") openLogin();
      else if (act === "settings") openSettings();
      else if (act === "search") openSearch();
      else if (act === "sheet-close") closeSheet();
      else if (act === "qr-refresh") startQr();
      else if (act === "do-search") doSearch();
      else if (act === "toggle-trans") {
        const on = el.dataset.v === "1";
        S.lyricTransOff = !on;
        try {
          ctx.system.settings.set("lyricTrans", on);
        } catch (e) {}
        const seg = el.parentNode;
        if (seg && seg.querySelectorAll) seg.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b === el));
        renderLrc();
        toast(on ? "歌词显示翻译" : "歌词只看原文");
      }
      else if (act === "save-api") saveSettings();
      else if (act === "logout") logout();
      else if (act === "invite") {
        if (item && item.session) invite(item.session);
      } else if (act === "room-talk") roomTalk();
      else if (act === "room-next") next(false);
      else if (act === "room-leave") leaveRoom();
      else if (act === "toggle-room") {
        S.tab = "together";
        S.view = "tab";
        renderBody();
        renderTabState();
        closePlayer();
      } else if (act === "page") {
        setPage(Number(el.dataset.v));
      } else if (act === "like") {
        toggleLike(null);
      } else if (act === "open-queue") {
        openQueue();
      } else if (act === "open-cmt") {
        openComments(false);
      } else if (act === "cmt-more") {
        openComments(true);
      } else if (act === "ask-yes") {
        answerAsk(true, false);
      } else if (act === "ask-no") {
        answerAsk(false, false);
        if (S.room && S.room.sessionId) {
          ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: "行，那这首再听会儿。" });
        }
      } else if (act === "open-swap") {
        openSwap();
      } else if (act === "swap") {
        if (item && item.session) {
          invite(item.session);
          closeSheet();
        }
      } else if (act === "open-tapick") {
        openTaPick();
      } else if (act === "tapick") {
        closeSheet();
        taPickSong(el.dataset.v || "随便");
      } else if (act === "open-sleep") {
        openSleep();
      } else if (act === "sleep-set") {
        sleepT = { at: Date.now() + Number(el.dataset.v) * 60000 };
        sleepSave(sleepT);
        closeSheet();
        toast("到点会慢慢停下来");
        if (root) renderBody();
      } else if (act === "sleep-custom") {
        const box = root && root.querySelector("#nm-sleep-n");
        const n = parseInt(String((box && box.value) || "").replace(/[^0-9]/g, ""), 10);
        if (!n || n < 1) {
          toast("写个分钟数，比如 25");
          return;
        }
        sleepT = { at: Date.now() + Math.min(600, n) * 60000 };
        sleepSave(sleepT);
        closeSheet();
        toast(n + " 分钟后停");
        if (root) renderBody();
      } else if (act === "sleep-off") {
        sleepT = null;
        sleepSave(null);
        closeSheet();
        toast("睡眠定时取消了");
        if (root) renderBody();
      } else if (act === "open-ach") {
        openAch();
      } else if (act === "open-hist") {
        openHist();
      } else if (act === "plan-mode") {
        planMode = el.dataset.v === "daily" ? "daily" : "once";
        renderPlanSheet();
      } else if (act === "daily-set") {
        const parts = String(el.dataset.v || "22:0").split(":");
        dailyPlan = { on: true, h: Number(parts[0]) || 0, m: Number(parts[1]) || 0, lastDay: dailyPlan && dailyPlan.lastDay };
        dailySave();
        renderPlanSheet();
        if (root) renderBody();
        toast("每天 " + (dailyPlan.h < 10 ? "0" + dailyPlan.h : dailyPlan.h) + ":" + (dailyPlan.m < 10 ? "0" + dailyPlan.m : dailyPlan.m) + " 自动听");
      } else if (act === "daily-custom") {
        const box = root && root.querySelector("#nm-daily-hh");
        const ts = parseHM(box ? box.value : "");
        if (!ts) {
          toast("时间写成 22:30 这样");
          return;
        }
        const dd = new Date(ts);
        dailyPlan = { on: true, h: dd.getHours(), m: dd.getMinutes() };
        dailySave();
        renderPlanSheet();
        if (root) renderBody();
      } else if (act === "daily-off") {
        dailyPlan = null;
        dailySave();
        renderPlanSheet();
        if (root) renderBody();
        toast("每日定时关掉了");
      } else if (act === "open-plan") {
        openPlan();
      } else if (act === "plan-at") {
        planDraft.at = Date.now() + Number(el.dataset.v) * 60000;
        renderPlanSheet();
      } else if (act === "plan-custom") {
        const box = root && root.querySelector("#nm-plan-hh");
        const ts = parseHM(box ? box.value : "");
        if (!ts) {
          toast("时间写成 22:30 这样");
          return;
        }
        planDraft.at = ts;
        renderPlanSheet();
      } else if (act === "plan-kind") {
        planDraft.kind = el.dataset.v === "daily" ? "daily" : "current";
        renderPlanSheet();
      } else if (act === "plan-tell") {
        planDraft.tell = el.dataset.v === "1";
        renderPlanSheet();
      } else if (act === "plan-save") {
        commitPlan();
      } else if (act === "plan-cancel") {
        clearPlan(true);
        closeSheet();
        toast("取消了约定");
        if (root) renderBody();
      } else if (act === "set-tab") {
        setTab = el.dataset.v === "acct" ? "acct" : "ball";
        openSettings();
      } else if (act === "ball-opt") {
        const key = el.dataset.k2;
        let val = el.dataset.v;
        if (key === "size") val = Number(val);
        if (key === "prog") val = val === "true";
        ballSet(key, val);
        applyBallStyle();
        updateBall();
        const seg = el.parentNode;
        if (seg && seg.querySelectorAll) {
          seg.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b === el));
        }
      } else if (act === "liked") openLiked();
      else if (act === "pl-play-all") {
        const songs = REG.get(key);
        if (songs && songs.length) playSong(songs[0], songs, 0);
      } else if (act === "daily-play") {
        const songs = REG.get("daily");
        if (songs && songs.length) playSong(songs[0], songs, 0);
      } else if (act === "daily-more") {
        const songs = REG.get("daily") || [];
        openSheet(
          `<div class="nm-shd"><b>每日推荐</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>` +
            (songs.length ? songs.map((s, i) => songRow(s, { list: songs, index: i })).join("") : `<div class="nm-empty">没有数据</div>`)
        );
      }
    }

    function openLiked() {
      S.view = "liked";
      S.viewData = null;
      renderBody();
    }

    /* ------------------------------ 悬浮球 ------------------------------ */
    const BALL_POS = {
      right: { right: "14px", bottom: "110px" },
      mid: { right: "14px", top: "50%", bottom: "auto" },
      left: { left: "14px", bottom: "110px" },
    };

    const BALL_ICONS = {
      note: ICON.note,
      wave: '<i></i><i></i><i></i>',
      heart: ICON.heart,
      star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2l2.7 5.7 6.2.8-4.6 4.3 1.2 6.1-5.5-3-5.5 3 1.2-6.1L3.1 9.7l6.2-.8z"/></svg>',
      none: '',
      ring: '<em></em>',
    };
    const BALL_ICON_LIST = [
      { v: "note", t: "音符" },
      { v: "wave", t: "声波" },
      { v: "heart", t: "红心" },
      { v: "star", t: "星芒" },
      { v: "ring", t: "脉冲点" },
      { v: "none", t: "只留封面" },
    ];

    function ballIconKey() {
      const k = String(ballOpt("icon", "note"));
      return Object.prototype.hasOwnProperty.call(BALL_ICONS, k) ? k : "note";
    }

    function paintBallIcon(el) {
      if (!el) return;
      const ph = el.querySelector(".ph");
      if (!ph) return;
      const k = ballIconKey();
      el.dataset.icon = k;
      if (!ph.dataset.cur || ph.dataset.cur !== k) {
        ph.dataset.cur = k;
        ph.innerHTML = k === "none" ? "" : BALL_ICONS[k];
      }
      ph.style.display = k === "none" ? "none" : "flex";
    }

    function ballOpt(k, d) {
      const v = ctx.system.storage.get("nm.ball." + k);
      return v === undefined || v === null ? d : v;
    }
    function ballSet(k, v) {
      ctx.system.storage.set("nm.ball." + k, v);
    }

    function applyBallStyle() {
      if (!ball) return;
      const size = Number(ballOpt("size", 52)) || 52;
      const style = ballOpt("style", "disc");
      const pos = ballOpt("pos", "right");
      const prog = ballOpt("prog", true) !== false;
      ball.style.width = size + "px";
      ball.style.height = size + "px";
      ball.dataset.style = style;
      ball.style.left = "";
      ball.style.top = "";
      ball.style.right = "";
      ball.style.bottom = "";
      ball.style.marginTop = "";
      const preset = BALL_POS[pos] || BALL_POS.right;
      for (const k in preset) ball.style[k] = preset[k];
      if (pos === "mid") ball.style.marginTop = -size / 2 + "px";
      const progEl = ball.querySelector(".prog");
      if (progEl) progEl.style.display = prog ? "block" : "none";
      paintBallIcon(ball);
      renderBallPreview();
    }

    function updateBallProgress() {
      if (!ball) return;
      const pg = ball.querySelector(".prog .pg");
      if (!pg) return;
      const d = audio.duration || 0;
      const p = d ? Math.min(1, (audio.currentTime || 0) / d) : 0;
      pg.style.strokeDashoffset = String(2 * Math.PI * 24 * (1 - p));
    }

    function updateBall() {
      if (!ball) return;
      const img = ball.querySelector(".art");
      const ph = ball.querySelector(".ph");
      const badge = ball.querySelector(".badge");
      const src = S.cur && coverOf(S.cur) ? coverOf(S.cur) + "?param=160y160" : "";
      if (img) {
        if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
        if (!src) img.removeAttribute("src");
      }
      paintBallIcon(ball);
      const hasArt = !!src;
      ball.classList.toggle("has-art", hasArt);
      if (ph) ph.style.display = ballIconKey() === "none" ? "none" : "flex";
      ball.classList.toggle("playing", !!S.playing);
      ball.classList.toggle("paused", !S.playing);
      if (badge) badge.innerHTML = ICON.play;
      updateBallProgress();
      const off = setting("ball", true) === false || !!(root && root.classList.contains("on"));
      ball.classList.toggle("hide", off);
    }

    function bindBallDrag() {
      let dragging = false;
      let moved = false;
      let sx = 0;
      let sy = 0;
      let bl = 0;
      let bt = 0;

      ball.addEventListener("pointerdown", (ev) => {
        const r = ball.getBoundingClientRect();
        ball.style.left = r.left + "px";
        ball.style.top = r.top + "px";
        ball.style.right = "auto";
        ball.style.bottom = "auto";
        ball.style.marginTop = "";
        dragging = true;
        moved = false;
        sx = ev.clientX;
        sy = ev.clientY;
        bl = r.left;
        bt = r.top;
        try {
          ball.setPointerCapture(ev.pointerId);
        } catch (e) {}
        ev.preventDefault();
      });

      ball.addEventListener("pointermove", (ev) => {
        if (!dragging) return;
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
        if (!moved) return;
        const size = ball.offsetWidth || 52;
        const w = window.innerWidth;
        const h = window.innerHeight;
        ball.style.left = Math.min(w - size - 4, Math.max(4, bl + dx)) + "px";
        ball.style.top = Math.min(h - size - 4, Math.max(4, bt + dy)) + "px";
      });

      const up = () => {
        if (!dragging) return;
        dragging = false;
        if (!moved) {
          if (root && root.classList.contains("on")) closeRoot();
          else openRoot();
        }
      };
      ball.addEventListener("pointerup", up);
      ball.addEventListener("pointercancel", up);
    }

    function mountBall() {
      const exist = document.getElementById("nm-ball");
      if (exist) {
        ball = exist;
        applyBallStyle();
        return;
      }
      ball = document.createElement("div");
      ball.id = "nm-ball";
      ball.className = "nm-ball";
      ball.innerHTML =
        '<svg class="prog" viewBox="0 0 52 52"><circle class="tr" cx="26" cy="26" r="24.2"></circle>' +
        '<circle class="pg" cx="26" cy="26" r="24.2"></circle></svg>' +
        '<img class="art" alt="" />' +
        '<div class="veil"></div><div class="hole"></div>' +
        '<div class="ph"></div>' +
        '<div class="badge">' + ICON.play + "</div>";
      document.body.appendChild(ball);
      applyBallStyle();
      updateBall();
      bindBallDrag();
    }

    function renderBallPreview() {
      const el = root && root.querySelector("#nm-prev");
      if (!el) return;
      const size = Number(ballOpt("size", 52)) || 52;
      el.style.width = size + "px";
      el.style.height = size + "px";
      el.dataset.style = ballOpt("style", "disc");
      el.classList.toggle("playing", !!S.playing);
      paintBallIcon(el);
      const art = el.querySelector(".art");
      const src = S.cur && coverOf(S.cur) ? coverOf(S.cur) + "?param=160y160" : "";
      if (art) {
        if (src) art.setAttribute("src", src);
        else art.removeAttribute("src");
      }
      el.classList.toggle("has-art", !!src);
      const ph = el.querySelector(".ph");
      if (ph) ph.style.display = ballIconKey() === "none" ? "none" : "flex";
      const pg = el.querySelector(".pg");
      if (pg) pg.style.strokeDashoffset = String(2 * Math.PI * 24 * (1 - (audio.duration ? Math.min(1, (audio.currentTime || 0) / audio.duration) : 0.32)));
      const progEl = el.querySelector(".prog");
      if (progEl) progEl.style.display = ballOpt("prog", true) === false ? "none" : "block";
    }

    /* ------------------------------- 钩子 ------------------------------- */
    const CMD_RE = /\[一起听[:：]\s*([^\]]{1,40})\]/g;

    const offResp = ctx.hooks.transform("llm.response", (p) => {
      if (!p || typeof p.text !== "string" || !p.text) return p;
      if (p.text.indexOf("一起听") < 0) return p;
      let touched = false;
      p.text = p.text
        .replace(CMD_RE, (all, body) => {
          const b = String(body || "").trim();
          if (!b) return "";
          touched = true;
          if (/下一首|切歌|换一首|next/i.test(b)) {
            next(false);
            return "";
          }
          if (/暂停|停一下|pause/i.test(b)) {
            pauseNow();
            return "";
          }
          if (/^播放|继续|放吧|play/i.test(b)) {
            wantPlay = true;
            if (audio.src && audio.paused && S.cur && String(S.audioId) === String(S.cur.id)) audio.play().catch(() => {});
            else if (S.queue.length) playSong(S.queue[Math.max(0, S.idx)], null, -1);
            else if (S.cur && S.cur.id) playSong(S.cur, null, -1);
            return "";
          }
          if (/取消红心|取消喜欢/.test(b)) {
            if (S.cur && isLiked(S.cur.id)) toggleLike(S.cur.id);
            return "";
          }
          if (/^红心|喜欢这首|收藏这首|like/i.test(b)) {
            if (S.cur && !isLiked(S.cur.id)) toggleLike(S.cur.id);
            return "";
          }
          if (/念评论|读评论|评论说/.test(b)) {
            const c = S.comments && S.comments.length ? S.comments[Math.floor(Math.random() * Math.min(3, S.comments.length))] : null;
            return c ? "有人说「" + String(c.content).replace(/\s+/g, " ").slice(0, 50) + "」，我也这么觉得。" : "";
          }
          const pk = b.match(/^点歌\s*[:：]?\s*(.*)$/);
          if (pk) {
            taPickSong((pk[1] || "随便").trim());
            return "";
          }
          const m = b.match(/^(?:搜|搜索|放|来一首|想听)\s*[:：]?\s*(.+)$/);
          if (m && m[1]) {
            searchAndPlay(m[1].trim());
            return "";
          }
          return "";
        })
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (touched && !p.text) p.text = "好，换给你。";
      return p;
    });

    const offOpen = ctx.hooks.on("session.opened", (p) => {
      if (S.room && p && p.sessionId === S.room.sessionId) syncRoomPrompt();
    });

    const offReady = ctx.hooks.on("app.ready", () => {
      if (setting("ball", true) !== false) mountBall();
    });

    /* 每 30 秒：把这一段时长记进累计、刷新房间显示、看约定到点没 */
    const tickTimer = ctx.system.timers.setInterval(() => {
      try {
        if (S.room && S.room.sessionId) {
          tjSettle();
          if (root && root.classList.contains("on")) {
            const el = root.querySelector("#nm-room-since");
            if (el) el.textContent = sinceText();
            const lv = root.querySelector("#nm-tw-live");
            if (lv) lv.textContent = durText(Math.max(0, Date.now() - (S.room.startAt || S.room.since || Date.now())));
          }
        }
        checkPlan();
        if (sleepT && Date.now() >= sleepT.at) sleepFire();
        checkDaily();
        achCheck();
      } catch (e) {}
    }, 30000);

    /* 每分钟一次：TA 主动想切歌（有冷却、只在你正听且界面开着时） */
    const askTimer = ctx.system.timers.setInterval(() => {
      try {
        if (askT) return;
        if (setting("taSwitch", true) === false) return;
        if (!S.room || !S.room.sessionId || !S.playing || !S.cur) return;
        if (!root || !root.classList.contains("on")) return;
        if (!root.querySelector("#nm-ask")) return;
        if (!S.passReady) return;
        S.passReady = false;
        try {
          if (S.cur) S.passMap[String(S.cur.id)] = 0;
        } catch (e) {}
        ctx.system.storage.set("nm.lastAsk", Date.now());
        askSwitch();
      } catch (e) {}
    }, 60000);

    let offCfg = null;
    try {
      if (ctx.system.settings && typeof ctx.system.settings.onChange === "function") {
        offCfg = ctx.system.settings.onChange(() => {
          if (setting("ball", true) !== false && !document.getElementById("nm-ball")) bootBall();
          if (ball) updateBall();
        });
      }
    } catch (e) {}

    /* ------------------------------ 初始化 ------------------------------ */
    function bootBall(tries) {
      try {
        if (setting("ball", true) === false) return;
        if (!document.body) {
          ctx.system.timers.setTimeout(() => bootBall((tries || 0) + 1), 400);
          return;
        }
        mountBall();
        updateBall();
      } catch (e) {
        if (ctx.system.log) ctx.system.log("浮球挂载失败：" + (e && e.message));
        if ((tries || 0) < 5) ctx.system.timers.setTimeout(() => bootBall((tries || 0) + 1), 600);
      }
    }
    bootBall();

    /* 设置页备用入口：万一浮球被宿主界面挡住，从这里也能打开 */
    try {
      ctx.ui.slot("settings.section", function (el) {
        el.innerHTML =
          '<div style="padding:10px 0;font:14px -apple-system,PingFang SC,sans-serif">' +
          '<div style="font-weight:600;margin-bottom:8px">网易云音乐</div>' +
          '<button id="nm-open-btn" style="width:100%;padding:12px;border:0;border-radius:12px;background:#fa233b;color:#fff;font-size:14px;font-weight:600">打开播放器</button>' +
          '<div style="font-size:11px;opacity:.5;margin-top:8px;line-height:1.6">聊天页右下角也有一个悬浮球，点它同样能打开；关掉界面音乐不会停。</div></div>';
        const b = el.querySelector("#nm-open-btn");
        if (b) b.addEventListener("click", () => openRoot());
      });
    } catch (e) {}

    (async function init() {
      try {
        await ensureApi();
      } catch (e) {}
      try {
        S.cookie = ctx.system.storage.get(K.cookie) || "";
        S.profile = ctx.system.storage.get(K.profile) || null;
        S.uid = ctx.system.storage.get(K.uid) || "";
        S.room = ctx.system.storage.get(K.room) || null;
      } catch (e) {}
      if (S.cookie && !S.profile) {
        try {
          await loadAccount();
        } catch (e) {}
      }
      if (S.room && S.room.sessionId) {
        /* 关掉 App 的那段时间不算一起听，重新从此刻计时 */
        S.room.since = Date.now();
        S.room.startAt = Date.now();
        try {
          ctx.system.storage.set(K.room, S.room);
        } catch (e) {}
        syncRoomPrompt();
      }
      try {
        const p = ctx.system.storage.get(K.plan);
        if (p && p.at) {
          if (p.at < Date.now() - 2 * 3600 * 1000) planSave();
          else plan = p;
        }
      } catch (e) {}
      try {
        sleepT = sleepLoad();
        if (sleepT && sleepT.at < Date.now()) {
          sleepT = null;
          sleepSave(null);
        }
        dailyPlan = dailyLoad();
        achCheck();
      } catch (e) {}
      if (S.cookie && S.uid) {
        try {
          await loadLikes();
        } catch (e) {}
      }
      try {
        await restoreLast();
      } catch (e) {}
      bootBall();
      ctx.system.timers.setTimeout(() => {
        try {
          checkPlan();
        } catch (e) {}
      }, 1500);
      /* 第一次装完自动弹一次，免得以为没装上 */
      try {
        if (!ctx.system.storage.get("nm.seen")) {
          ctx.system.storage.set("nm.seen", 1);
          ctx.system.timers.setTimeout(() => {
            if (root && root.classList.contains("on")) return;
            openRoot();
          }, 900);
        }
      } catch (e) {}
    })();

    /* ------------------------------- 清理 ------------------------------- */
    return function cleanup() {
      stopQr();
      try {
        ctx.system.timers.clearInterval(askTimer);
        ctx.system.timers.clearInterval(tickTimer);
      } catch (e) {}
      try {
        offResp && offResp();
        offOpen && offOpen();
        offReady && offReady();
        offCfg && offCfg();
      } catch (e) {}
      try {
        tjSettle();
      } catch (e) {}
      try {
        audio.pause();
        audio.src = "";
      } catch (e) {}
      if (ball && ball.parentNode) ball.parentNode.removeChild(ball);
      if (root && root.parentNode) root.parentNode.removeChild(root);
      ball = null;
      root = null;
    };
  },
};

