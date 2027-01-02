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
const K = { cookie: "nm.cookie", profile: "nm.profile", uid: "nm.uid", room: "nm.room", last: "nm.last", tj: "nm.tj", plan: "nm.plan", daily: "nm.daily", like: "nm.like", hist: "nm.hist", ach: "nm.ach", sleep: "nm.sleep", stats: "nm.stats", mode: "nm.mode", queue: "nm.queue", prize: "nm.prize" };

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
  trash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9.3 3.6h5.4l.7 1.6h3.6v1.7H5v-1.7h3.6l.7-1.6zM6.6 8.2h10.8l-.8 11a1.8 1.8 0 0 1-1.8 1.6H9.2a1.8 1.8 0 0 1-1.8-1.6l-.8-11zm3 2.1.4 8.1h1.5l-.4-8.1H9.6zm4.8 0-.4 8.1h1.5l.4-8.1h-1.5z"/></svg>',
  refresh:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 4.5a7.5 7.5 0 0 1 6.6 3.9l1.4-2.1 1.2 1-2.6 4.2-4.5-1.9.5-1.6 2.4.9A5.7 5.7 0 0 0 12 6.2a5.8 5.8 0 1 0 5.2 8.4l1.6.8A7.5 7.5 0 1 1 12 4.5z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M15.6 3.4 20.6 8.4 9 20H4v-5zM4.9 17.2v1.9h1.9l8.5-8.5-1.9-1.9z"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9.5 18.2 3.8 12.5l1.4-1.4 4.3 4.3 9.3-9.3 1.4 1.4z"/></svg>',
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
.nm-bigcv{display:none;width:min(74vw,300px);height:min(74vw,300px);border-radius:18px;background:#1c1c1f center/cover no-repeat;box-shadow:0 28px 60px rgba(0,0,0,.66),0 0 0 1px rgba(255,255,255,.08);margin:0 auto}
.nm-player.min .nm-bigcv{display:block}
.nm-player.min .nm-disc{display:none}
.nm-player.min .nm-dots{display:none}
.nm-player.min .nm-hint{display:none}
.nm-player.min .cover{display:none}
.nm-lock{font-size:11px;color:rgba(255,255,255,.35);text-align:right;flex:1}
.nm-seg.wrap{flex-wrap:wrap;justify-content:flex-end;row-gap:6px}
.nm-seg b.lock{opacity:.42}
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
.nm-ask{position:absolute;inset:0;z-index:14;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.38);backdrop-filter:blur(3px);pointer-events:none}
.nm-ask .card{pointer-events:auto}
.nm-ask.on{display:flex}
.nm-ask .card{width:min(78%,320px);border-radius:18px;padding:20px 18px;background:#1f1f22;border:1px solid rgba(255,255,255,.1);box-shadow:0 24px 50px rgba(0,0,0,.6);text-align:center}
.nm-ask .who{font-size:12px;letter-spacing:.06em;color:#ff6b7d}
.nm-ask .song{font-size:16px;font-weight:700;margin:8px 0 4px;color:#fff}
.nm-ask .tip{font-size:12px;color:rgba(255,255,255,.55);margin-top:6px}
.nm-ask .tip b{color:#fff}
.nm-ask .row{display:flex;gap:10px;margin-top:16px}
.nm-ask .row .nm-btn{flex:1}
.nm-askf{position:fixed;z-index:2147483647;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 160px);width:min(88vw,340px);transform:translateX(-50%) translateY(10px);opacity:0;pointer-events:none;transition:opacity .2s ease,transform .2s ease;background:rgba(26,26,29,.97);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:13px 15px 12px;box-shadow:0 20px 46px rgba(0,0,0,.6);color:#fff;font-family:-apple-system,"PingFang SC",sans-serif}
.nm-askf.on{opacity:1;pointer-events:auto;transform:translateX(-50%) translateY(0)}
.nm-askf .t{font-size:11.5px;letter-spacing:.04em;color:#ff6b7d}
.nm-askf .s{font-size:14.5px;font-weight:700;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-askf .tip{font-size:11px;color:rgba(255,255,255,.52);margin-top:5px}
.nm-askf .tip b{color:#fff}
.nm-askf .r{display:flex;gap:8px;margin-top:11px}
.nm-askf .r b{flex:1;text-align:center;font-size:13px;font-weight:600;padding:9px 0;border-radius:11px;background:rgba(255,255,255,.1);color:#fff}
.nm-askf .r b.hot{background:linear-gradient(160deg,#ff3b5c,#d4122f)}
.nm-hdig{font-size:12px;color:rgba(255,255,255,.5);margin:0 2px 9px;line-height:1.5}
.nm-htip{display:inline-block;font-size:11.5px;color:#ff8a9a;background:rgba(250,35,59,.12);border:1px solid rgba(250,35,59,.22);border-radius:999px;padding:6px 12px;margin:0 2px 2px}
.nm-hrank{margin:0 2px;background:rgba(255,255,255,.05);border-radius:14px;padding:1px 14px}
.nm-hrank .r{display:flex;align-items:center;gap:11px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.07)}
.nm-hrank .r:last-child{border-bottom:0}
.nm-hrank .r>i{font-style:normal;width:14px;flex:0 0 14px;font-size:12px;font-weight:800;color:#ff5c74;text-align:center}
.nm-hrank .m{flex:1;min-width:0}
.nm-hrank .n{font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-hrank .a{font-size:11px;color:rgba(255,255,255,.45);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-hrank .c{font-size:11.5px;color:rgba(255,255,255,.55);flex:0 0 auto}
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
.nm-plus-entry .chat-plus-icon-box svg{width:24px;height:24px;display:block}
.nm-plus-entry{display:flex;flex-direction:column;align-items:center;gap:6px;background:transparent;border:0;font:inherit;color:inherit;cursor:pointer}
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
.nm-achcard .n{font-size:12.5px;font-weight:600;margin-top:9px;letter-spacing:.2px;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.nm-achcard .n .cyc{font-style:normal;font-size:9px;font-weight:500;padding:1px 5px;border-radius:6px;background:rgba(250,35,59,.28);color:#ffd7dd;letter-spacing:0}
.nm-achcard .s{font-size:10.5px;color:rgba(255,255,255,.42);margin-top:3px;line-height:1.45;min-height:28px}
.nm-achcard .pb{height:3px;border-radius:2px;background:rgba(255,255,255,.1);overflow:hidden;margin-top:8px}
.nm-achcard .pb i{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#fa233b,#ff7a8a)}
.nm-achcard .v{font-size:10px;color:rgba(255,255,255,.4);margin-top:5px}
.nm-achcard .rw{font-size:10px;color:#ffb4bf;margin-top:6px;line-height:1.4;padding-top:6px;border-top:1px dashed rgba(255,255,255,.12)}
.nm-achcard .pips{display:flex;gap:5px;margin-top:9px}
.nm-achcard .pips i{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9.5px;font-style:normal;background:rgba(255,255,255,.09);color:rgba(255,255,255,.45)}
.nm-achcard .pips i.on{background:linear-gradient(160deg,#ff3b5c,#e0133a);color:#fff}
.nm-achcard.done{border-color:rgba(255,212,121,.5)}
.nm-achcard .rw.got{color:#ffd479}
.nm-pzlist{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.nm-pz{display:flex;align-items:center;gap:11px;padding:11px 12px;border-radius:14px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07)}
.nm-pz.on{background:linear-gradient(140deg,rgba(250,35,59,.16),rgba(250,35,59,.03));border-color:rgba(250,35,59,.34)}
.nm-pz .i{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:19px;background:rgba(255,255,255,.07);flex:0 0 auto}
.nm-pz.on .i{background:rgba(250,35,59,.2)}
.nm-pz .tx{flex:1;min-width:0}
.nm-pz .n{font-size:13.5px;font-weight:600;display:flex;align-items:center;gap:6px}
.nm-pz .n em{font-style:normal;font-size:9px;color:#ffb4bf}
.nm-pz .d{font-size:11px;color:rgba(255,255,255,.45);margin-top:3px;line-height:1.4}
.nm-pz .f{font-size:10px;color:rgba(255,255,255,.3);margin-top:4px}
.nm-pz .b{flex:0 0 auto;padding:7px 13px;border-radius:20px;background:linear-gradient(140deg,#ff3b5c,#e0133a);font-size:11.5px;font-weight:600;color:#fff}
.nm-pz .b.used{background:rgba(255,255,255,.1);color:rgba(255,255,255,.45)}
.nm-achcard.on .rw{color:#ffd9de}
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
.nm-chk{width:25px;height:25px;flex:0 0 auto;border-radius:50%;border:1.5px solid rgba(255,255,255,.3);display:flex;align-items:center;justify-content:center;font-size:13px;color:transparent}
.nm-chk.on{background:#fa233b;border-color:#fa233b;color:#fff}
.nm-addpl{display:flex;justify-content:center;margin-top:14px;margin-bottom:2px}
.nm-addpl b{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;font-size:12px;font-weight:500;color:rgba(255,255,255,.5);letter-spacing:.2px}
.nm-chips{display:flex;gap:7px;flex-wrap:wrap}
.nm-chips b{padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.08);font-size:12.5px;font-weight:500;color:rgba(255,255,255,.72)}
.nm-chips b.on{background:rgba(250,35,59,.92);color:#fff;font-weight:600}
.nm-ib{width:33px;height:33px;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;
 display:flex;align-items:center;justify-content:center;flex:0 0 auto}
.nm-ib:active{transform:scale(.92)}
.nm-ib.on{background:rgba(250,35,59,.94);color:#fff}
.nm-ib.big{width:44px;height:44px;border-radius:12px}
.nm-planwhen{margin-top:14px;font-size:12px;color:rgba(255,255,255,.5)}
.nm-planwhen b{color:#fff}
.nm-sub{display:block;font-style:normal;font-size:11px;color:rgba(255,255,255,.38);margin-top:3px}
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
.nm-hero .nm-title{display:inline-block;font-style:normal;font-size:9.5px;font-weight:600;letter-spacing:.02em;margin-left:7px;padding:2px 7px;border-radius:20px;background:rgba(255,255,255,.2);color:#fff;vertical-align:1px}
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
.nm-twgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:12px}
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
.nm-endbtn{margin:16px 0 0;height:46px;border-radius:14px;display:flex;align-items:center;justify-content:center;
 background:rgba(255,255,255,.07);font-size:14px;font-weight:600;color:rgba(255,255,255,.72)}
.nm-endbtn:active{transform:scale(.98);background:rgba(255,255,255,.12)}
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
    version: "1.24.0",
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
      { key: "ball", label: "播放时显示悬浮球", type: "boolean", default: true },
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
    /* 队列存档只留必要字段，几十上百首也不占多少地方 */
    function slimSong(x) {
      if (!x) return null;
      const al = x.al || {};
      return {
        id: x.id,
        name: x.name || "",
        ar: x.ar || [],
        al: { picUrl: al.picUrl || x.picUrl || "" },
        dt: x.dt || 0,
      };
    }
    function saveQueue() {
      try {
        if (!S.queue || !S.queue.length) return;
        ctx.system.storage.set(K.queue, {
          at: Date.now(),
          idx: Math.max(0, S.idx || 0),
          mode: S.mode,
          list: S.queue.slice(0, 500).map(slimSong).filter(Boolean),
        });
      } catch (e) {}
    }
    function loadQueue() {
      try {
        const q = ctx.system.storage.get(K.queue);
        if (!q || !Array.isArray(q.list) || !q.list.length) return null;
        return q;
      } catch (e) {
        return null;
      }
    }
    function saveMode() {
      try {
        ctx.system.storage.set(K.mode, S.mode);
      } catch (e) {}
    }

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
    let userHold = 0; /* 用户手动按暂停的时刻 */
    let pausedByUser = false; /* 用户主动暂停着，没按播放之前谁都不许放 */

    /* ---------- 她在小手机里录音/录视频：先把歌让出来，录完自动接上 ---------- */
    let recHold = false;
    let recWasPlaying = false;
    let recBusy = 0; /* 正在录的 MediaRecorder 个数 */
    function recBegin() {
      if (recHold) return;
      recHold = true;
      recWasPlaying = !!(S.cur && S.cur.id && audio && !audio.paused);
      try {
        audio.pause();
      } catch (e) {}
      S.playing = false;
      try {
        updateBall();
      } catch (e) {}
    }
    function recEnd() {
      if (!recHold) return;
      if (recBusy > 0) return;
      recHold = false;
      const resume = recWasPlaying;
      recWasPlaying = false;
      if (resume && !pausedByUser && S.cur && S.cur.id) {
        if (audio && audio.src) {
          try {
            audio
              .play()
              .then(() => {
                S.playing = true;
                try {
                  updateBall();
                } catch (e) {}
              })
              .catch(() => recoverPlay("rec"));
          } catch (e) {}
        } else playSong(S.cur, null, -1);
      }
      try {
        updateBall();
      } catch (e) {}
      if (root) renderAll();
    }

    /* 任何一次落到插件里的手势、或者切回前台，都把该放的歌接着放起来 */
    function audioResume() {
      if (recHold) return;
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

    /* ---------- 熄屏 / 后台放一会儿自己停：发现停了就原地接上 ---------- */
    let audioUrl = ""; /* 当前这首的真实音源，用来原地重载 */
    let recoverLock = false;
    let recoverFails = 0;
    let keepGiveUp = false;
    let lastTickPos = 0;
    let lastTickAt = 0;
    let frozenCount = 0; /* 进度卡死连续几次了 */

    function reloadInPlace(pos) {
      if (!audioUrl || !wantPlay) return;
      try {
        audio.src = audioUrl;
        audio.load();
      } catch (e) {}
      const seek = () => {
        try {
          const dd = audio.duration || 0;
          audio.currentTime = dd > 1 ? Math.min(pos, dd - 0.9) : pos;
        } catch (e) {}
      };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener("loadedmetadata", seek, { once: true });
      try {
        audio.play().catch(() => {});
      } catch (e) {}
    }

    /* 不是用户按的暂停，就自己接上；连续接不上就原地重载，再不行才认输，等你回来再放 */
    function recoverPlay(why) {
      if (recHold) return;
      if (!wantPlay || keepGiveUp || !S.cur || !S.cur.id || !audioUrl) return;
      if (String(S.audioId) !== String(S.cur.id)) return;
      if (recoverLock) return;
      recoverLock = true;
      const pos = audio.currentTime || 0;
      const ok = () => {
        recoverLock = false;
        recoverFails = 0;
      };
      const fail = () => {
        recoverLock = false;
        recoverFails++;
        if (recoverFails >= 2) reloadInPlace(pos);
        if (recoverFails >= 8) {
          recoverFails = 0;
          keepGiveUp = true;
          try {
            audio.pause();
          } catch (e) {}
          S.playing = false;
          renderAll();
        }
      };
      try {
        audio.play().then(ok).catch(fail);
      } catch (e) {
        fail();
      }
    }

    /* 每 2 秒看一眼：该放却没在放、或者进度卡死了，都算它自己停了 */
    function keepWatch() {
      if (recHold) return;
      if (keepGiveUp) return;
      if (!wantPlay || !S.cur || !S.cur.id || !audioUrl) return;
      if (String(S.audioId) !== String(S.cur.id)) return;
      if (audio.ended) return;
      if (audio.paused) {
        lastTickAt = Date.now();
        recoverPlay("paused");
        return;
      }
      const t = audio.currentTime || 0;
      if (Math.abs(t - lastTickPos) > 0.2) {
        lastTickPos = t;
        lastTickAt = Date.now();
        frozenCount = 0;
        return;
      }
      if (!lastTickAt) {
        lastTickAt = Date.now();
        return;
      }
      if (Date.now() - lastTickAt > 12000) {
        lastTickAt = Date.now();
        frozenCount++;
        /* 卡了 24 秒还没动，就别硬 rescue 了，原地重载这段音源 */
        if (frozenCount >= 2) reloadInPlace(t);
        else recoverPlay("frozen");
      }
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
      saveQueue();
      setCur(song);
      histPush(song);
      bumpStat("songs", 1);
      try {
        const hh = new Date().getHours();
        if (hh < 5) bumpStat("night", 1);
        else if (hh < 9) bumpStat("early", 1);
        bumpHour(hh);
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
        audioUrl = d.url;
        S.audioId = String(song.id);
        skipTries = 0;
        wantPlay = true;
        pausedByUser = false;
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
      /* 播放模式也照上次的来 */
      try {
        const m = ctx.system.storage.get(K.mode);
        if (m === "loop" || m === "single" || m === "shuffle") S.mode = m;
      } catch (e) {}
      const q = loadQueue();
      if (!(last && last.id) && !(q && q.list && q.list.length)) {
        renderAll();
        return;
      }
      let cur = null;
      let list = null;
      if (q && q.list && q.list.length) {
        list = q.list.map(slimSong).filter(Boolean);
        const i = last && last.id ? list.findIndex((x) => String(x.id) === String(last.id)) : -1;
        if (i >= 0) {
          cur = list[i];
          S.idx = i;
        } else if (last && last.id) {
          cur = { id: last.id, name: last.name, ar: last.ar || [], al: last.al || {}, dt: last.dt || 0 };
          list.unshift(cur);
          S.idx = 0;
        } else {
          S.idx = Math.min(Math.max(0, q.idx || 0), list.length - 1);
          cur = list[S.idx];
        }
        S.queue = list;
      }
      if (!cur && last && last.id) {
        cur = { id: last.id, name: last.name, ar: last.ar || [], al: last.al || {}, dt: last.dt || 0 };
        S.queue = [cur];
        S.idx = 0;
      }
      if (!cur) {
        renderAll();
        return;
      }
      S.cur = cur;
      last = last && String(last.id) === String(cur.id) ? last : { id: cur.id, pos: 0 };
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
      if (now - lastToggleAt < 900) return;
      lastToggleAt = now;
      /* 只要现在是「该放」的状态，这一下就是暂停。
         不能看 audio.paused：熄屏被系统掐停、后台重连过之后它可能已经悄悄 paused，
         这时再按「播放键」反而会把它放起来，看着就像暂停失灵 */
      if (wantPlay) {
        pauseNow();
        return;
      }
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
      wantPlay = true;
      pausedByUser = false;
      userHold = 0;
      S.playing = true;
      renderAll();
      audio.play().catch(() => {});
    }

    /* 停下：同时作废还在路上的“取音源 + 自动播放”，避免刚点暂停又自己响起来 */
    function pauseNow() {
      wantPlay = false;
      blockedPlay = false;
      pausedByUser = true;
      userHold = Date.now();
      playToken++;
      S.playing = false;
      try {
        audio.pause();
      } catch (e) {}
      /* 暂停时把正在倒计时的换歌询问收掉，免得 15 秒一到它自己又放起来 */
      try {
        if (typeof askT !== "undefined" && askT) {
          if (askT.timer) ctx.system.timers.clearInterval(askT.timer);
          askT = null;
          renderAsk();
        }
      } catch (e) {}
      renderAll();
    }

    audio.addEventListener("play", () => {
      /* 用户按过暂停、又没按播放：不管过多久，谁想放起来（宿主、保活、误触、补发事件）都按回去 */
      if (!wantPlay && (pausedByUser || Date.now() - userHold < 2500)) {
        try {
          audio.pause();
        } catch (e) {}
        return;
      }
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
      if (wantPlay && !audio.ended && S.cur && String(S.audioId) === String(S.cur.id) && audioUrl) {
        recoverPlay("pause");
        return;
      }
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
          if (n >= 2) {
            S.passReady = true;
            S.passReadyId = id; /* 记住是哪首听满了，等它第三遍响起再问 */
          }
        }
      } catch (e) {}
      if (sleepT && sleepT.endOfSong) {
        sleepT = null;
        sleepSave(null);
        try {
          pauseNow();
        } catch (e) {}
        bumpStat("sleeps", 1);
        toast("该睡了，这首放完就停了");
        if (root) renderMini();
        return;
      }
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
    audio.addEventListener("playing", () => {
      killStall();
      recoverFails = 0;
      keepGiveUp = false;
      frozenCount = 0;
      lastTickAt = Date.now();
    });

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
        if (!document.hidden) {
          keepGiveUp = false;
          recoverFails = 0;
          audioResume();
        }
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
    <div class="nm-mini" id="nm-mini" data-act="open-player">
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
          <div class="nm-artwrap"><div class="nm-bigcv" id="nm-bigcv"></div><div class="nm-disc"><div class="disc-cover" id="nm-pcv"></div><i class="disc-hole"></i></div></div>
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
      <div class="nm-addpl"><b data-act="open-addpl">＋ 加入歌单</b></div>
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
      /* 底部播放条：手指往左滑是上一首，往右滑是下一首（松手在条子外面也算） */
      const mini = root.querySelector("#nm-mini");
      if (mini) {
        let sx = 0;
        let sy = 0;
        let tracking = false;
        let swipedAt = 0;
        const onUp = (ev) => {
          window.removeEventListener("pointerup", onUp, true);
          window.removeEventListener("pointercancel", onUp, true);
          if (!tracking) return;
          tracking = false;
          const dx = (ev.clientX || 0) - sx;
          const dy = (ev.clientY || 0) - sy;
          if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
          swipedAt = Date.now();
          if (dx < 0) prev();
          else next();
        };
        mini.addEventListener(
          "pointerdown",
          (ev) => {
            sx = ev.clientX;
            sy = ev.clientY;
            tracking = true;
            window.addEventListener("pointerup", onUp, true);
            window.addEventListener("pointercancel", onUp, true);
          },
          { passive: true }
        );
        /* 滑完那一下别再当成点击（防止顺带跳到播放页） */
        mini.addEventListener(
          "click",
          (ev) => {
            if (Date.now() - swipedAt < 450) {
              ev.stopPropagation();
              ev.preventDefault();
            }
          },
          true
        );
      }
      /* 往下拉一点就强制重读当前页（正常切页走缓存） */
      const bodyEl = root.querySelector("#nm-body");
      if (bodyEl) {
        let py = 0;
        let pulling = false;
        bodyEl.addEventListener(
          "touchstart",
          (ev) => {
            pulling = bodyEl.scrollTop <= 0;
            py = ev.touches[0] ? ev.touches[0].clientY : 0;
          },
          { passive: true }
        );
        bodyEl.addEventListener(
          "touchend",
          (ev) => {
            if (!pulling) return;
            pulling = false;
            const t = ev.changedTouches && ev.changedTouches[0];
            if (!t || t.clientY - py < 80) return;
            snapDrop(bodyKey());
            toast("正在刷新…");
            renderBody();
          },
          { passive: true }
        );
      }
      renderBody(true);
      renderAll();
      return root;
    }

    function openRoot() {
      try {
        tjTouchVisit();
      } catch (e) {}
      mountRoot();
      if (!root) return;
      root.style.display = "flex";
      requestAnimationFrame(() => {
        if (root) root.classList.add("on");
      });
      renderBody(true);
      renderAll();
      if (ball) updateBall();
      if (askT) renderAsk();
      /* 点开插件本身就算一次手势：被拦在后台的播放立刻接上，不用再点播放键 */
      audioResume();
      /* 顺手同步一次提示词，别让他记的还是上一轮的券 */
      try {
        refreshPrizePrompt();
      } catch (e) {}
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
      const min = ballOpt("player", "full") === "min";
      if (pl) pl.classList.toggle("min", min);
      const cv2 = root.querySelector("#nm-bigcv");
      if (cv2) cv2.style.backgroundImage = c && coverOf(c) ? "url(" + coverOf(c) + "?param=800y800)" : "";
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
      updateBall();
      if (!root) return;
      renderMini();
      renderPlayer();
      renderTabState();
    }

    /* --------- 页面快照：切页/重进插件直接用上次的画面，不重新联网 --------- */
    const SNAP = {};
    const SNAP_TTL = 15 * 60 * 1000; // 15 分钟内直接用缓存，下拉可强制刷新
    let snapKey = "";

    function bodyKey() {
      if (S.view === "playlist") return "pl:" + String((S.viewData && S.viewData.id) || "");
      if (S.view === "liked") return "liked";
      return "tab:" + S.tab;
    }
    function snapDrop(pre) {
      Object.keys(SNAP).forEach((k) => {
        if (!pre || k.indexOf(pre) === 0) delete SNAP[k];
      });
    }
    /* 离开前把当前画面存下来 */
    function snapTake() {
      if (!root || !snapKey) return;
      const b = root.querySelector("#nm-body");
      if (!b) return;
      SNAP[snapKey] = { html: b.innerHTML, scroll: b.scrollTop, at: Date.now() };
      const ks = Object.keys(SNAP);
      if (ks.length > 12) {
        ks.sort((x, y) => SNAP[x].at - SNAP[y].at);
        ks.slice(0, ks.length - 12).forEach((k) => delete SNAP[k]);
      }
    }

    function renderBody(useCache) {
      if (!root) return;
      const body = root.querySelector("#nm-body");
      if (!body) return;
      const key = bodyKey();
      const sn = SNAP[key];
      /* 一起听页要一直显示实时状态（在放没放、本次多久），不走缓存 */
      if (key === "tab:together") useCache = false;
      if (snapKey && snapKey === key) delete SNAP[key];
      else snapTake();
      if (useCache && sn && Date.now() - sn.at < SNAP_TTL) {
        snapKey = key;
        body.innerHTML = sn.html;
        renderTabState();
        requestAnimationFrame(() => {
          if (body) body.scrollTop = sn.scroll || 0;
        });
        return;
      }
      body.scrollTop = 0;
      snapKey = key;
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

    /* 隔超过一小时再回来，立刻算新的一场，不用等下一段时长攒够 */
    function tjTouchVisit() {
      if (!S.room || !S.room.sessionId) return false;
      const now = Date.now();
      const map = tjAll();
      const rec = map[S.room.sessionId] || { total: 0, last: 0, visits: 0 };
      if (rec.last && now - rec.last <= 60 * 60000) return false;
      rec.visits = (rec.visits || 0) + 1;
      rec.last = now;
      rec.name = rec.name || S.room.name || "";
      map[S.room.sessionId] = rec;
      tjSave(map);
      try {
        ctx.system.storage.set(K.room, S.room);
      } catch (e) {}
      return true;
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
        if (!rec.last || now - rec.last > 60 * 60000) {
          rec.visits = (rec.visits || 0) + 1;
          if (S.room) S.room.startAt = now; /* 断过一小时，这次连着听重新计 */
        }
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

    let sweeping = false;
    async function likeSweep() {
      if (sweeping) return;
      if (!logged()) {
        toast("登录后才能点红心");
        return;
      }
      const hist = histLoad().slice(0, 50);
      const todo = hist.filter((x) => x && x.id && !S.liked.has(String(x.id)));
      if (!todo.length) {
        toast("最近 50 首都已经点过了");
        return;
      }
      sweeping = true;
      toast("开始点红心，共 " + todo.length + " 首…");
      let okN = 0;
      for (const song of todo) {
        try {
          const r = await req("/like", { id: song.id, like: true, timestamp: Date.now() });
          if (!r || !r.code || r.code === 200) {
            S.liked.add(String(song.id));
            okN++;
          }
        } catch (e) {}
      }
      sweeping = false;
      likeSave(S.liked);
      bumpStat("likes", okN);
      toast("点好了 " + okN + " 首");
      if (root) renderPlayer();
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
    /* 听歌时段分布：只用来算「最常在几点听」，不进其他统计 */
    function bumpHour(h) {
      const o = statGet();
      const hs = o.hours || {};
      hs[h] = (hs[h] || 0) + 1;
      o.hours = hs;
      statSet(o);
    }
    function bestHour() {
      const hs = (statGet().hours || {});
      let total = 0;
      Object.keys(hs).forEach((k) => {
        total += hs[k] || 0;
      });
      if (total < 10) return null;
      let best = -1;
      let bestN = 0;
      for (let h = 0; h < 24; h++) {
        const n = (hs[h] || 0) + (hs[(h + 1) % 24] || 0) + (hs[(h + 2) % 24] || 0);
        if (n > bestN) {
          bestN = n;
          best = h;
        }
      }
      if (best < 0 || !bestN) return null;
      const p2 = (n) => (n < 10 ? "0" + n : "" + n);
      return p2(best) + ":00–" + p2((best + 3) % 24) + ":00";
    }

    /* 这一次「连着听」的时长（一次房间从开到现在的长度） */
    function sessNow() {
      if (!S.room || !S.room.sessionId) return 0;
      return Math.max(0, Date.now() - (S.room.startAt || S.room.since || Date.now()));
    }
    function maxSess() {
      return Math.max(0, statGet().maxSess || 0);
    }
    /* 记下最长的一次，给「一口气没摘」用 */
    function sessWatch() {
      try {
        const cur = sessNow();
        if (!cur) return;
        const o = statGet();
        if (cur > (o.maxSess || 0)) {
          o.maxSess = cur;
          statSet(o);
        }
      } catch (e) {}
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
      const old = histLoad();
      const prev = old.find((x) => String(x.id) === String(song.id));
      const list = old.filter((x) => String(x.id) !== String(song.id));
      const now = Date.now();
      /* 同一首 40 秒里被反复叫起来（缓冲重试、后台接回）只算一次，避免次数虚高 */
      const again = prev && now - (prev.at || 0) > 40000;
      list.unshift({
        id: song.id,
        name: song.name,
        ar: artistOf(song),
        cover: coverOf(song),
        n: prev ? (prev.n || 1) + (again ? 1 : 0) : 1,
        at: now,
      });
      try {
        ctx.system.storage.set(K.hist, list.slice(0, 300));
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
      if (h >= 1) {
        if (h >= 10) return Math.round(h) + " 小时";
        const r = Math.round(h * 10) / 10;
        return (Number.isInteger(r) ? String(r) : r.toFixed(1)) + " 小时";
      }
      return Math.max(1, Math.round((ms || 0) / 60000)) + " 分钟";
    }

    /* 每个成就分三段，越往后越难，奖品也越好；奖品全是恋爱兑换券，一人一张，兑了就作废 */
    const PRIZES = {
      /* 轻的：撒娇、亲亲、哄一哄 */
      p_visit_1: { n: "额头亲亲券", i: "😚", t: 1, d: "让对方亲一下你的额头，轻轻的，不许敷衍" },
      p_hour_1: { n: "抱抱券", i: "🤗", t: 1, d: "让对方抱你一会儿，别松太快" },
      p_pick_1: { n: "夸夸券", i: "🥰", t: 1, d: "让对方认真夸你，够三点，每点都要具体，不许空话" },
      p_talk_1: { n: "撒娇券", i: "🥺", t: 1, d: "让对方用撒娇的语气说一句，越不像他平常越好" },
      p_early_1: { n: "早安吻券", i: "☀️", t: 1, d: "醒来第一个吻归你，让对方说得像真的一样" },
      p_no_1: { n: "今天听你的券", i: "🎧", t: 1, d: "今天听什么你定，对方不许改、不许劝" },
      p_like_1: { n: "心跳券", i: "💓", t: 1, d: "让对方说一句让你心跳的话，直白一点" },
      p_dbl_1: { n: "为你点一首券", i: "🎵", t: 1, d: "让对方挑一首，专门放给你听，再说一句为什么挑这首" },

      /* 中间的：更近、更黏、带点情绪 */
      p_hour_2: { n: "长抱券", i: "🫂", t: 2, d: "抱满三分钟，先松手的算输" },
      p_visit_2: { n: "唇上亲亲券", i: "💋", t: 2, d: "十秒不放开的那种，你自己数着" },
      p_talk_2: { n: "十句情话券", i: "💌", t: 2, d: "让对方说十句情话，一句都不许重复" },
      p_like_2: { n: "吃醋券", i: "🍋", t: 2, d: "让对方认真吃一次醋，酸得有来由，不许假演" },
      p_song_1: { n: "专属称呼券", i: "🏷️", t: 2, d: "让对方给你起一个只有他能叫的称呼，之后就这么叫你" },
      p_night_1: { n: "晚安故事券", i: "📖", t: 2, d: "让对方讲个故事哄你睡，讲到你困为止" },
      p_night_2: { n: "夜里的悄悄话券", i: "🤫", t: 2, d: "让对方说点只在天黑才肯说的话" },
      p_sleep_1: { n: "睡前语音券", i: "🎙️", t: 2, d: "睡前来一段，只给你一个人听" },
      p_plan_1: { n: "和好券", i: "🤝", t: 2, d: "吵起来了就抽这张：不管谁有理，先说一句「我们和好吧」，再把话说完" },

      /* 狠一点的：真的越界一步 */
      p_talk_3: { n: "告白券", i: "💍", t: 3, d: "让对方认真说一次喜欢，不许含糊过去" },
      p_song_2: { n: "秘密交换券", i: "🔐", t: 3, d: "一人说一个秘密，谁都不许保留" },
      p_dbl_3: { n: "只写给你的歌单券", i: "📼", t: 3, d: "用掉这张，对方就能真的给你建一张歌单（最多 50 首，名字你起、歌他挑）；没这张他建不了，建完就作废" },
      p_streak_3: { n: "无条件答应一件券", i: "🎟️", t: 3, d: "你说一件，对方不能拒绝、不能讨价" },
      p_call_1: { n: "语音券", i: "📞", t: 3, d: "让对方现在主动打一次语音通话过来，别只发文字" },
      p_mess_1: { n: "捣蛋豁免券", i: "😈", t: 3, d: "用掉这张，今天你可以随便欺负对方一天，对方不能拒绝、不能翻脸、不能记仇" },
      p_cyc_1: { n: "免生气券", i: "😌", t: 3, d: "自己惹对方生气了用这张：这次对方不许发作，先听你把话说完" },
      p_cyc_2: { n: "免追问券", i: "🤐", t: 3, d: "有件事不想解释就用这张：对方不许再问，就此打住" },

      /* 最稀有的几张 */
      p_cyc_3: { n: "秘密券", i: "🔓", t: 4, d: "用这张，让对方交代一件一直瞒着你的事，不许打岔、不许含糊" },
      p_meet_1: { n: "见面券", i: "🚪", t: 4, d: "现在切线下：对方得马上出门来找你，把见面这段演出来，别再隔着屏幕" },
      p_sex_1: { n: "涩涩券", i: "🔞", t: 4, d: "自己开口申请一次和对方酿酿酱酱🤫，对方不许推托，气氛对的时候用" },
      p_any: { n: "万能券", i: "🃏", t: 4, d: "能顶上面任何一张券用，唯独不能顶另一张万能券" },
    };

    const ACH = [
      { id: "visits", icon: "🎧", name: "耳机分你一半", desc: "和他一起听的场次", unitText: "场", v: () => visitsTotal(), unit: "n",
        stages: [5, 30, 100, 300], prizes: ["p_visit_1", "p_visit_2", "p_plan_1", "p_cyc_1"] },
      { id: "hours", icon: "⏳", name: "十小时没摘", desc: "累计一起听的时长", v: () => sumTj(), unit: "ms",
        stages: [30 * 3600e3, 120 * 3600e3, 400 * 3600e3], prizes: ["p_hour_1", "p_hour_2", "p_night_1"] },
      { id: "dbl", icon: "🔁", name: "同一首听两遍", desc: "让一首歌完整听两遍", unitText: "次", v: () => statGet().dbl || 0, unit: "n",
        stages: [10, 40, 120], prizes: ["p_dbl_1", "p_song_1", "p_dbl_3"] },
      { id: "no", icon: "✋", name: "我说再听会儿", desc: "拦下他换歌", unitText: "次", v: () => statGet().no || 0, unit: "n",
        stages: [8, 30, 80], prizes: ["p_no_1", "p_talk_2", "p_streak_3"] },
      { id: "pick", icon: "🎼", name: "歌单被他翻烂", desc: "他主动点歌", unitText: "次", v: () => statGet().picks || 0, unit: "n",
        stages: [20, 80, 200], prizes: ["p_pick_1", "p_like_2", "p_song_2"] },
      { id: "talk", icon: "💬", name: "耳机里聊两句", desc: "一边听一边在聊天里跟他说话", unitText: "次", v: () => statGet().talks || 0, unit: "n",
        stages: [50, 200, 500, 1000], prizes: ["p_talk_1", "p_talk_3", "p_call_1", "p_cyc_2"] },
      { id: "night", icon: "🌃", name: "凌晨还醒着", desc: "凌晨 0–5 点听过的歌", unitText: "首", v: () => statGet().night || 0, unit: "n",
        stages: [40, 150, 400], prizes: ["p_night_2", "p_night_1", "p_sex_1"] },
      { id: "early", icon: "🌅", name: "清晨第一首", desc: "早上 5–9 点听过的歌", unitText: "首", v: () => statGet().early || 0, unit: "n",
        stages: [20, 80, 200], prizes: ["p_early_1", "p_like_1", "p_meet_1"] },
      { id: "sleep", icon: "😴", name: "被哄睡", desc: "睡眠定时到点停下", unitText: "次", v: () => statGet().sleeps || 0, unit: "n",
        stages: [10, 40, 100], prizes: ["p_sleep_1", "p_visit_2", "p_mess_1"] },
      { id: "plan", icon: "📌", name: "守约", desc: "每天固定到点自动开听", unitText: "次", v: () => statGet().plans || 0, unit: "n",
        stages: [15, 60, 150], prizes: ["p_plan_1", "p_talk_2", "p_call_1"] },
      { id: "like", icon: "❤️", name: "给他的红心", desc: "点过的红心", unitText: "次", v: () => statGet().likes || 0, unit: "n",
        stages: [100, 400, 1000], prizes: ["p_like_1", "p_like_2", "p_talk_3"] },
      { id: "songs", icon: "🎵", name: "一起听歌曲数", desc: "一起听过的歌", unitText: "首", v: () => statGet().songs || 0, unit: "n",
        stages: [500, 2000, 5000, 12000], prizes: ["p_song_1", "p_song_2", "p_mess_1", "p_cyc_3"] },
      { id: "marathon", icon: "🔋", name: "一口气没摘", desc: "一次连着听多久，中途没断", v: () => maxSess(), unit: "ms",
        stages: [3 * 3600e3], prizes: ["p_any"] },
      { id: "streak", icon: "📅", name: "连着听", desc: "连续打开听歌", unitText: "天", v: () => streakDays(), unit: "n",
        stages: [15, 60, 180], prizes: ["p_hour_1", "p_pick_1", "p_streak_3"] },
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
    /* 进度存成 {s: 到第几段, b: 本轮从哪个值起算, c: 已走完几轮}，老数据（纯数字）自动迁过来 */
    function achNorm(v) {
      if (v && typeof v === "object") return { s: Number(v.s) || 0, b: Number(v.b) || 0, c: Number(v.c) || 0, at: Number(v.at) || 0 };
      if (typeof v === "number") return { s: Math.max(0, Math.min(3, v)), b: 0, c: 0, at: 0 };
      return null;
    }
    function achRec(id) {
      return achNorm(achGet()[id]) || { s: 0, b: 0, c: 0, at: 0 };
    }
    /* 本轮已累计的量（减掉起算点） */
    function achProg(a) {
      const raw = Math.max(0, a.v() || 0);
      return Math.max(0, raw - achRec(a.id).b);
    }
    function achStage(id) {
      const a = ACH.find((x) => x.id === id);
      return a ? (achNorm(achGet()[id]) || {}).s || 0 : 0;
    }
    /* 券分你我两份：{mine:{pid:rec}, his:{pid:rec}}，老数据（平铺）算作我的 */
    function prizeGet() {
      try {
        const raw = ctx.system.storage.get(K.prize) || {};
        if (raw && (raw.mine || raw.his)) return { mine: raw.mine || {}, his: raw.his || {} };
        return { mine: raw || {}, his: {} };
      } catch (e) {
        return { mine: {}, his: {} };
      }
    }
    function prizeSave(o) {
      try {
        ctx.system.storage.set(K.prize, { mine: (o && o.mine) || {}, his: (o && o.his) || {} });
      } catch (e) {}
    }
    function prizeCount(owner) {
      const p = prizeGet();
      return Object.keys((p[owner || "mine"]) || {}).length;
    }
    function prizeStageOf(ach) {
      const v = Math.max(0, ach.v() || 0) - achRec(ach.id).b;
      let n = 0;
      for (let i = 0; i < ach.stages.length; i++) if (v >= ach.stages[i]) n = i + 1;
      return n;
    }
    /* 发券：两个人各得一张；谁手里已经有没用的那张，就不给他重复发 */
    function grantPrize(pri, pid, from, stage) {
      if (!pid || !PRIZES[pid]) return null;
      let got = false;
      ["mine", "his"].forEach((k) => {
        if (!pri[k]) pri[k] = {};
        const old = pri[k][pid];
        if (old && !old.used) return;
        pri[k][pid] = { at: Date.now(), used: 0, from: from || "", stage: stage || 0 };
        got = true;
      });
      return got ? pid : null;
    }
    function achCheck() {
      const got = achGet();
      const pri = prizeGet();
      let changed = false;
      const gained = [];
      ACH.forEach((a) => {
        const rec = achNorm(got[a.id]) || { s: 0, b: 0, c: 0, at: 0 };
        const raw = Math.max(0, a.v() || 0);
        const p = Math.max(0, raw - rec.b);
        let s = 0;
        for (let i = 0; i < a.stages.length; i++) if (p >= a.stages[i]) s = i + 1;
        if (s > rec.s) {
          for (let k = rec.s + 1; k <= s; k++) {
            const pid = grantPrize(pri, a.prizes[k - 1], a.name, k);
            if (pid) gained.push({ pid, stage: k, ach: a });
          }
          rec.s = s;
          changed = true;
        }
        /* 这一轮所有段都拿到 → 清空重算，进入下一轮轮回 */
        if (rec.s >= a.stages.length) {
          rec.c = (rec.c || 0) + 1;
          rec.b = raw;
          rec.s = 0;
          rec.at = Date.now();
          changed = true;
        }
        got[a.id] = rec;
      });
      /* 老数据只有我这边的券：补给他一份同样的（已经达成的段位） */
      ACH.forEach((a) => {
        const rec = achNorm(got[a.id]) || { s: 0 };
        for (let k = 1; k <= (rec.s || 0); k++) {
          const pid = a.prizes[k - 1];
          if (!pid) continue;
          const mineRec = (pri.mine || {})[pid];
          if (!mineRec) continue;
          if (!pri.his[pid]) {
            pri.his[pid] = { at: mineRec.at || Date.now(), used: 0, from: a.name, stage: k };
            changed = true;
          }
        }
      });
      if (changed) {
        achSave(got);
        prizeSave(pri);
      }
      if (gained.length) {
        const best = gained[gained.length - 1];
        const pz = PRIZES[best.pid];
        toast(gained.length > 1 ? "一口气拿到 " + gained.length + " 张券 · 最新一张「" + (pz ? pz.n : "券") + "」" : "拿到奖品 · " + (pz ? pz.n : "恋爱兑换券"));
        try {
          refreshPrizePrompt();
        } catch (e) {}
        if (S.room && S.room.sessionId && best.stage >= 2) {
          genLine(sessionOf(S.room.sessionId), "你刚挣到一张「" + (pz ? pz.n : "券") + "」。用一句话说一句，语气别夸张，20 字左右。")
            .then((t) => {
              if (t) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: t });
            })
            .catch(() => {});
        }
      }
    }

    /* 按名字找券（他说的名字要对得上手里那张） */
    function findPrizeByName(name, owner) {
      const q = String(name || "").replace(/[「」""\s券]/g, "");
      if (!q) return "";
      const pri = prizeGet()[owner || "his"] || {};
      let hit = "";
      Object.keys(pri).forEach((id) => {
        const pz = PRIZES[id];
        const rec = pri[id];
        if (!pz || !rec || rec.used) return;
        const full = String(pz.n).replace(/券$/, "");
        if (full.indexOf(q) >= 0 || q.indexOf(full) >= 0) hit = id;
      });
      return hit;
    }

    /* 兑奖：一张券只能用一次，用完在聊天里让他回应一句 */
    async function usePrize(pid, owner, opt) {
      const who = owner === "his" ? "his" : "mine";
      const pri = prizeGet();
      const rec = (pri[who] || {})[pid];
      const pz = PRIZES[pid];
      if (!rec || !pz) return;
      if (rec.used) {
        toast("这张已经用过了");
        return;
      }
      rec.used = Date.now();
      pri[who][pid] = rec;
      prizeSave(pri);
      refreshPrizePrompt();
      toast((who === "his" ? "他用掉了一张「" : "「") + pz.n + "」，等下次重新挣");
      if (S.room && S.room.sessionId && !(opt && opt.silent) && who === "mine") {
        genLine(sessionOf(S.room.sessionId), "她刚当着你的面兑现了一张「" + pz.n + "」（" + pz.d + "）。用一句话接住，中文口语，别超过 25 字。")
          .then((t) => {
            if (t) ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: t });
          })
          .catch(() => {});
      }
      if (root) {
        const sh = root.querySelector("#nm-sheet");
        if (sh && sh.classList.contains("on")) openPrize(who);
        else renderBody();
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
      if (sleepT.endOfSong) return "这首放完就停";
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
        const steps = 12;
        for (let i = 0; i < steps; i++) {
          audio.volume = Math.max(0, v0 * (1 - (i + 1) / steps));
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

    let qExp = false; /* 队列是否展开全部 */

    /* TA 主动切歌：先问一句，超时自动同意；播放器没开也会在聊天页浮一张小卡 */
    let askT = null;
    let askFloat = null;
    function askSwitch() {
      if (askT) return;
      if (!S.room || !S.cur || !S.playing) return;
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
        const fn = document.getElementById("nm-askf-n");
        if (fn) fn.textContent = askT.left + "s";
        if (askT.left <= 0) answerAsk(true, true);
      }, 1000);
    }

    /* 聊天页也能看见的换歌小卡：挂在 body 上，跟播放器开不开无关 */
    /* 宿主页面可能套了 transform / overflow 容器，挂在 body 里会被裁掉或被挡；
       直接挂到 documentElement 并每次显示时提到最后一个子节点，任何页面都在最上层 */
    function floatHost() {
      return document.documentElement || document.body;
    }
    function floatToTop() {
      const h = floatHost();
      if (!h || !askFloat) return;
      if (askFloat.parentNode !== h || h.lastElementChild !== askFloat) h.appendChild(askFloat);
    }
    function ensureAskFloat() {
      if (askFloat && document.getElementById("nm-askf")) return askFloat;
      askFloat = document.createElement("div");
      askFloat.id = "nm-askf";
      askFloat.className = "nm-askf";
      floatHost().appendChild(askFloat);
      askFloat.addEventListener("click", (ev) => {
        const b = ev.target && ev.target.closest ? ev.target.closest("[data-k]") : null;
        if (!b) return;
        ev.stopPropagation();
        ev.preventDefault();
        if (b.dataset.k === "yes") answerAsk(true, false);
        else noThanks();
      });
      return askFloat;
    }

    function noThanks() {
      if (!askT) return;
      answerAsk(false, false);
      if (S.room && S.room.sessionId) {
        ctx.data.messages.push({ sessionId: S.room.sessionId, role: "assistant", content: "行，那这首再听会儿。" });
      }
    }

    function renderAsk() {
      const opened = !!(root && root.classList.contains("on"));
      if (root) {
        const box = root.querySelector("#nm-ask");
        if (box) {
          if (askT) {
            const nm = (S.room && S.room.name) || "TA";
            box.innerHTML =
              '<div class="card">' +
              '<div class="who">' + esc(nm) + " 想换一首</div>" +
              '<div class="song">《' + esc(askT.song.name) + "》 · " + esc(artistOf(askT.song)) + "</div>" +
              '<div class="tip">这首听腻了，换不换？<b id="nm-ask-n">' + askT.left + "s</b> 后自动换</div>" +
              '<div class="row"><div class="nm-btn ghost" data-act="ask-no">再听会儿</div><div class="nm-btn red" data-act="ask-yes">换</div></div></div>';
            box.classList.add("on");
          } else box.classList.remove("on");
        }
      }
      if (askT && !opened) {
        const f = ensureAskFloat();
        floatToTop();
        const nm = (S.room && S.room.name) || "TA";
        f.innerHTML =
          '<div class="t">' + esc(nm) + " 想换一首</div>" +
          '<div class="s">《' + esc(askT.song.name) + "》 · " + esc(artistOf(askT.song)) + "</div>" +
          '<div class="tip">听腻了，换不换？<b id="nm-askf-n">' + askT.left + "s</b> 后自动换</div>" +
          '<div class="r"><b data-k="no">再听会儿</b><b data-k="yes" class="hot">换</b></div>';
        f.classList.add("on");
      } else if (askFloat) {
        askFloat.classList.remove("on");
      }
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

    /* ------------------------- 建歌单（真的建在他的网易云里） ------------------------- */
    const PL_MAX = 50;
    const PL_COUPON = "p_dbl_3"; /* 只写给你的歌单券：他不拿这张，就建不了歌单 */

    async function searchOneSong(name) {
      const kw = String(name || "").trim();
      if (!kw) return null;
      try {
        const r = await req("/search", { keywords: kw, limit: 5, type: 1 });
        const arr = (r && r.result && r.result.songs) || [];
        if (!arr.length) return null;
        const flat = (x) => String(x || "").replace(/\s+/g, "").toLowerCase();
        const exact = arr.find((x) => flat(x.name) === flat(kw));
        return exact || arr[0];
      } catch (e) {
        return null;
      }
    }

    async function createPl(name) {
      if (!logged()) throw new Error("先在「我的」里扫码登录");
      const nm = String(name || "").trim().slice(0, 30) || "新的歌单";
      const cr = await req("/playlist/create", { name: nm });
      const pid = cr && cr.playlist && cr.playlist.id ? cr.playlist.id : cr && cr.id;
      if (!pid) throw new Error((cr && (cr.message || cr.msg || cr.error)) || "建歌单失败，先重新登录一下");
      snapDrop("tab:mine");
      return { pid: String(pid), name: nm };
    }

    async function addTracks(pid, ids) {
      if (!ids || !ids.length) return;
      await req("/playlist/tracks", { op: "add", pid: pid, tracks: ids.join(",") });
      snapDrop("pl:"); /* 歌单内容变了，旧画面作废 */
    }

    /* 他建歌单：拿着「只写给你的歌单券」才建得成，建完这张就作废 */
    async function makePlaylist(name, songNames) {
      const nm = String(name || "").trim().slice(0, 30) || "只写给你的歌单";
      const list = (songNames || []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, PL_MAX);
      if (!list.length) throw new Error("歌单里还没有歌");
      const pl = await createPl(nm);
      const ids = [];
      const miss = [];
      for (let i = 0; i < list.length; i++) {
        const one = await searchOneSong(list[i]);
        if (one && one.id) ids.push(one.id);
        else miss.push(list[i]);
      }
      await addTracks(pl.pid, ids);
      return { pid: pl.pid, name: pl.name, added: ids.length, total: list.length, miss: miss };
    }

    /* 谁手里有这张歌单券（先看他的，再看她的） */
    function plCouponOwner() {
      const pri = prizeGet();
      const h = (pri.his || {})[PL_COUPON];
      if (h && !h.used) return "his";
      const m = (pri.mine || {})[PL_COUPON];
      if (m && !m.used) return "mine";
      return "";
    }

    /* 第一步：只起名字，建好再进去挑歌 */
    let plAddCur = false;
    function openPlNew(addCur) {
      plAddCur = !!addCur;
      openSheet(
        '<div class="nm-shd"><b>新建歌单</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">会真的建在你的网易云账号里，回 App 刷新一下就能看到。先起名，建好再一首一首挑进去' +
          (plAddCur ? "；正在听的这首会先放进去。" : "。") +
          "</div>" +
          '<input class="nm-input" id="nm-pl-name" placeholder="歌单名，比如「只写给你的」" style="margin-top:10px" />' +
          '<div class="nm-btn" style="margin-top:12px" data-act="pl-create">确定，添加歌曲</div>'
      );
    }

    /* 第二步：搜歌，或者从别的歌单里多选，最多 50 首 */
    let plCur = null;
    let plCount = 0;
    let plSel = {};
    let plList = [];
    let plEdit = false;
    let plDelArm = "";
    let plMineCache = [];

    /* 只拉歌单列表本身（不碰整页，点管理/删都不联网） */
    async function fetchMinePl() {
      const r = await req("/user/playlist", { uid: S.uid, limit: 100 });
      return ((r && r.playlist) || []).filter((p) => !/我喜欢的音乐/.test(p.name || ""));
    }

    /* 只重画「我的歌单」这一块 */
    function paintMinePl(box) {
      const el = box || (root && root.querySelector("#nm-mine-pl"));
      if (!el) return;
      const list = plMineCache || [];
      el.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;margin:18px 2px 8px">' +
        '<div class="nm-h2" style="margin:0">我的歌单</div>' +
        '<div style="display:flex;gap:8px"><div class="nm-ib" data-act="pl-refresh">' + ICON.refresh + '</div>' +
        '<div class="nm-ib' + (plEdit ? " on" : "") + '" data-act="pl-manage">' + (plEdit ? ICON.check : ICON.edit) + "</div></div></div>" +
        (list.length
          ? list
              .map((p) => {
                const key = reg({ type: "playlist", id: String(p.id), name: p.name });
                const cv = p.coverImgUrl || p.picUrl || "";
                const arm = plEdit && plDelArm === String(p.id);
                return (
                  '<div class="nm-song" data-act="playlist" data-k="' + key + '">' +
                  '<div class="cv" style="' + (cv ? "background-image:url(" + cv + "?param=120y120)" : "") + '"></div>' +
                  '<div class="info"><div class="n">' + esc(p.name) + '</div><div class="a">' + (p.trackCount || 0) + " 首 · 播放 " + fNum(p.playCount) + "</div></div>" +
                  (plEdit
                    ? '<div class="nm-ib' + (arm ? " on" : "") + '" data-act="pl-del" data-v="' + p.id + '" data-n="' + esc(p.name) + '">' + ICON.trash + "</div>"
                    : "") +
                  "</div>"
                );
              })
              .join("")
          : '<div class="nm-empty">还没有自建歌单</div>');
    }

    function openPlAdd() {
      plSel = {};
      plList = [];
      openSheet(
        '<div class="nm-shd"><b>添加歌曲</b><div class="nm-hx" data-act="pl-done">完成</div></div>' +
          '<div class="nm-note">《' +
          esc(plCur.name) +
          '》<span id="nm-pl-cnt">已经 ' +
          plCount +
          " 首</span>，最多 " +
          PL_MAX +
          ' 首。搜歌名点＋直接加，也可以从别的歌单里勾一批。</div>' +
          '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
          '<input class="nm-input" id="nm-pl-q" placeholder="搜歌名，比如 水泼落地难收回" style="flex:1" />' +
          '<div class="nm-ib big" data-act="pl-search">' + ICON.search + "</div></div>" +
          '<div class="nm-h2">从我的歌单里挑</div>' +
          '<div class="nm-chips" id="nm-pl-src"><b>读取中…</b></div>' +
          '<div id="nm-pl-res"></div>'
      );
      loadPlSources();
    }

    /* 歌单来源：我喜欢的音乐 + 我的自建歌单 */
    async function loadPlSources() {
      const box = root && root.querySelector("#nm-pl-src");
      if (!box) return;
      const chips = [{ k: "liked:0", n: "我喜欢的音乐" }];
      try {
        const r = await req("/user/playlist", { uid: S.uid, limit: 100 });
        ((r && r.playlist) || []).forEach((p) => {
          if (/我喜欢的音乐/.test(p.name || "")) return;
          chips.push({ k: "pl:" + p.id, n: p.name });
        });
      } catch (e) {}
      if (!box.isConnected) return;
      box.innerHTML = chips
        .slice(0, 14)
        .map((c) => '<b data-act="pl-src" data-v="' + c.k + '">' + esc(c.n) + "</b>")
        .join("");
    }

    async function loadPlSrc(key) {
      const box = root && root.querySelector("#nm-pl-res");
      if (box) box.innerHTML = '<div class="nm-loading">正在读歌单…</div>';
      let list = [];
      try {
        if (String(key).indexOf("liked") === 0) {
          let ids = [];
          try {
            const lk = await req("/likelist", { uid: S.uid });
            ids = ((lk && lk.ids) || []).slice(0, 200);
          } catch (e) {}
          if (!ids.length) ids = (REG.get("liked") || []).slice(0, 200);
          if (ids.length) {
            const r = await req("/song/detail", { ids: ids.join(",") });
            list = (r && r.songs) || [];
          }
        } else {
          const pid = String(key).split(":")[1];
          const r = await req("/playlist/track/all", { id: pid, limit: 200, offset: 0 });
          list = (r && r.songs) || [];
        }
      } catch (e) {
        if (box) box.innerHTML = '<div class="nm-empty">' + esc((e && e.message) || "读不到这个歌单") + "</div>";
        return;
      }
      paintPlPick(list);
    }

    function paintPlPick(list) {
      const box = root && root.querySelector("#nm-pl-res");
      if (!box) return;
      plSel = {};
      plList = list || [];
      if (!plList.length) {
        box.innerHTML = '<div class="nm-empty">这个歌单里没歌</div>';
        return;
      }
      box.innerHTML =
        '<div class="nm-h2">点一首勾一首 · 共 ' + plList.length + ' 首' + (plList.length >= 200 ? "（只读前 200 首）" : "") + "</div>" +
        plList
          .map((x, i) => {
            const cv = coverOf(x);
            return (
              '<div class="nm-song" data-act="pl-toggle" data-v="' + i + '">' +
              '<div class="cv" style="' + (cv ? "background-image:url(" + cv + "?param=120y120)" : "") + '"></div>' +
              '<div class="info"><div class="n">' + esc(x.name) + '</div><div class="a">' + esc(artistOf(x)) + "</div></div>" +
              '<div class="nm-chk" id="nm-pk-' + i + '">✓</div></div>'
            );
          })
          .join("") +
        '<div class="nm-btn" style="margin:14px 0 6px;width:100%" data-act="pl-add-sel" id="nm-pl-selbtn">加入所选</div>';
    }

    function plSelN() {
      return Object.keys(plSel).length;
    }

    function paintSelBtn() {
      const b = root && root.querySelector("#nm-pl-selbtn");
      if (!b) return;
      const n = plSelN();
      b.textContent = n ? "加入所选 · " + n + " 首" : "加入所选";
      b.style.opacity = n ? "1" : ".4";
    }

    function paintPlRes(list) {
      const box = root && root.querySelector("#nm-pl-res");
      if (!box) return;
      plSel = {};
      plList = [];
      if (!list || !list.length) {
        box.innerHTML = '<div class="nm-empty">没搜到，换个写法试试（歌名＋歌手更容易中）</div>';
        return;
      }
      REG.set("plres", list);
      box.innerHTML =
        '<div class="nm-h2">搜索结果 · ' + list.length + " 首</div>" +
        list
          .map((x, i) => {
            const cv = coverOf(x);
            return (
              '<div class="nm-song"><div class="cv" style="' + (cv ? "background-image:url(" + cv + "?param=120y120)" : "") + '"></div>' +
              '<div class="info"><div class="n">' + esc(x.name) + '</div><div class="a">' + esc(artistOf(x)) + "</div></div>" +
              '<div class="nm-btn ghost" style="width:36px;height:36px;padding:0;border-radius:50%;font-size:19px;font-weight:500;line-height:1" data-act="pl-add" data-v="' + i + '">＋</div></div>'
            );
          })
          .join("");
    }

    /* 正在听的这首，加到已有歌单或新建的歌单里 */
    async function openAddPl() {
      if (!S.cur) {
        toast("先放一首歌");
        return;
      }
      const name = S.cur.name;
      openSheet(
        '<div class="nm-shd"><b>加入歌单</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">把《' + esc(name) + '》加到哪张歌单里？</div>' +
          '<div class="nm-btn" style="margin-top:10px" data-act="addpl-new">＋ 新建一张歌单</div>' +
          '<div id="nm-addpl-list"><div class="nm-loading">正在读歌单…</div></div>'
      );
      const box = root && root.querySelector("#nm-addpl-list");
      try {
        const r = await req("/user/playlist", { uid: S.uid, limit: 100 });
        const list = ((r && r.playlist) || []).filter((p) => !/我喜欢的音乐/.test(p.name || ""));
        if (!box || !box.isConnected) return;
        box.innerHTML =
          '<div class="nm-h2">我的歌单</div>' +
          (list.length
            ? list
                .map((p) => {
                  const cv = p.coverImgUrl || p.picUrl || "";
                  return (
                    '<div class="nm-song" data-act="addpl-to" data-v="' + p.id + '" data-n="' + esc(p.name) + '">' +
                    '<div class="cv" style="' + (cv ? "background-image:url(" + cv + "?param=120y120)" : "") + '"></div>' +
                    '<div class="info"><div class="n">' + esc(p.name) + '</div><div class="a">' + (p.trackCount || 0) + " 首</div></div>" +
                    '<div class="nm-btn ghost" style="padding:7px 13px;font-size:12.5px">加入</div></div>'
                  );
                })
                .join("")
            : '<div class="nm-empty">还没有自建歌单，上面新建一张</div>');
      } catch (e) {
        if (box && box.isConnected) box.innerHTML = '<div class="nm-empty">' + esc((e && e.message) || "读不到歌单") + "</div>";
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
      gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.4" y="8.8" width="17.2" height="11.6" rx="2.4"/><path d="M3.4 12.6h17.2M12 8.8v11.6"/><path d="M12 8.8C10.4 5.4 8.8 4.2 7.5 5c-1.3.8-.6 2.6 1.4 3.2.7.2 1.9.6 3.1.6zm0 0c1.6-3.4 3.2-4.6 4.5-3.8 1.3.8.6 2.6-1.4 3.2-.7.2-1.9.6-3.1.6z"/></svg>',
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
              <div class="c" data-act="open-prize">${TW_ICON.gift}<span>奖品</span></div>
            </div>

            <div class="nm-endbtn" data-act="room-leave">结束一起听</div>

            <div class="nm-twfoot" style="justify-content:flex-end">
              <span class="q">队列 ${S.queue.length} 首</span>
            </div>
          </div>

          <div class="nm-h3">一起听的队列</div>
          <div>${S.queue.length ? (qExp ? S.queue : S.queue.slice(0, 40)).map((s, i) => songRow(s, { list: S.queue, index: i })).join("") : `<div class="nm-empty">队列是空的，先去推荐里挑几首</div>`}</div>
          ${S.queue.length > 40 ? (qExp ? '<div class="nm-btn ghost" style="margin:14px 0 4px" data-act="q-less">收起</div>' : '<div class="nm-btn ghost" style="margin:14px 0 4px" data-act="q-all">展开全部 ' + S.queue.length + ' 首</div>') : ''}`;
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
          <div class="nm-btn ghost" style="margin-top:14px" data-act="open-prize">我的奖品 · ${prizeCount("mine")}/${Object.keys(PRIZES).length} 张券</div>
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
        <div class="nm-btn ghost" style="margin-top:14px" data-act="open-prize">我的奖品 · ${prizeCount("mine")}/${Object.keys(PRIZES).length} 张券</div>
        <div class="nm-btn ghost" style="margin-top:10px" data-act="pl-new">＋ 新建歌单（同步到网易云）</div>
        <div id="nm-liked-card" style="margin-top:16px"><div class="nm-loading">正在读收藏…</div></div>
        <div id="nm-mine-pl"><div class="nm-loading">正在读歌单…</div></div>`;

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
        plMineCache = await fetchMinePl();
        const box = body.querySelector("#nm-mine-pl");
        if (box) paintMinePl(box);
      } catch (e) {
        const box = body.querySelector("#nm-mine-pl");
        if (box) box.innerHTML = `<div class="nm-empty">${esc(e.message || "歌单加载失败")}</div>`;
      }
    }

    /* ----------------------------- 歌单详情 ----------------------------- */
    /* 歌单有多少首就取多少首：按 offset 分批要，直到取完 */
    async function allTracks(id) {
      const step = 500;
      const seen = new Set();
      let out = [];
      for (let off = 0; off < 20000; off += step) {
        let r = null;
        try {
          r = await req("/playlist/track/all", { id, limit: step, offset: off });
        } catch (e) {
          break;
        }
        const arr = (r && r.songs) || [];
        const fresh = arr.filter((x) => x && x.id != null && !seen.has(String(x.id)));
        fresh.forEach((x) => seen.add(String(x.id)));
        out = out.concat(fresh);
        if (fresh.length < step || arr.length > step) break;
      }
      if (!out.length) {
        /* 老版本接口不给全：拿 detail 里的 trackIds 补齐缺的那部分 */
        const d = await req("/playlist/detail", { id });
        const pl = (d && d.playlist) || {};
        out = pl.tracks || [];
        const have = new Set(out.map((x) => String(x.id)));
        const miss = (pl.trackIds || []).map((t) => t && t.id).filter((x) => x != null && !have.has(String(x)));
        for (let i = 0; i < miss.length; i += 500) {
          try {
            const det = await req("/song/detail", { ids: miss.slice(i, i + 500).join(",") });
            out = out.concat((det && det.songs) || []);
          } catch (e) {}
        }
        const pos = {};
        (pl.trackIds || []).forEach((t, i) => { if (t) pos[String(t.id)] = i; });
        out.sort((a, b) => (pos[String(a.id)] ?? 1e9) - (pos[String(b.id)] ?? 1e9));
      }
      return out;
    }

    async function openPlaylist(id, name) {
      S.view = "playlist";
      S.viewData = { id, name };
      renderBody(true);
    }

    async function renderPlaylist(body) {
      const vd = S.viewData || {};
      body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
        <div style="font-size:18px;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(vd.name || "歌单")}</div></div>
        <div class="nm-loading">正在加载歌曲…</div>`;
      try {
        const songs = await allTracks(vd.id);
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
        const ids = (like && like.ids) || [];
        if (!ids.length) {
          body.innerHTML = `<div class="nm-list-head"><div class="nm-back" data-act="back">${ICON.down}</div>
            <div style="font-size:18px;font-weight:800">我喜欢的音乐</div></div><div class="nm-empty">还没有收藏的歌</div>`;
          return;
        }
        let songs = [];
        for (let i = 0; i < ids.length; i += 500) {
          const det = await req("/song/detail", { ids: ids.slice(i, i + 500).join(",") });
          songs = songs.concat((det && det.songs) || []);
        }
        const pos = {};
        ids.forEach((x, i) => { pos[String(x)] = i; });
        songs.sort((a, b) => (pos[String(a.id)] ?? 1e9) - (pos[String(b.id)] ?? 1e9));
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
        <div class="nm-set-row"><span>播放页</span>${segHtml("player", [
          { v: "full", t: "胶片" },
          { v: "min", t: "极简" },
        ])}</div>
        <div class="nm-set-row" style="border:0"><span>播放进度环</span>${segHtml("prog", [
          { v: true, t: "显示" },
          { v: false, t: "隐藏" },
        ])}</div>
        <div class="nm-note">球可以直接拖动，拖到哪就停在哪；手指按住上下滑不会误触，松手才算点击。</div>`;
    }

    const yn = (on) =>
      '<div class="nm-seg"><b class="' + (on ? "on" : "") + '" data-act="%A%" data-v="1">开</b>' +
      '<b class="' + (on ? "" : "on") + '" data-act="%A%" data-v="0">关</b></div>';

    function charPaneHtml() {
      const ta = setting("taSwitch", true) !== false;
      const cc = setting("charControl", true) !== false;
      return `
        <div class="nm-set-row">
          <span>TA 主动问换歌<em class="nm-sub">听满两遍，第三遍 20 秒来问</em></span>
          ${yn(ta).replace(/%A%/g, "toggle-taswitch")}
        </div>
        <div class="nm-set-row" style="border:0">
          <span>TA 自己切歌 / 暂停</span>
          ${yn(cc).replace(/%A%/g, "toggle-charc")}
        </div>
        <div class="nm-note">关掉「主动问换歌」他就不会再弹卡问你，歌会一直按队列放；关掉「自己切歌」他就只能用聊天里的话指挥，不能自己在插件里动。</div>`;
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
          <b class="${setTab === "charc" ? "on" : ""}" data-act="set-tab" data-v="charc">TA 的权限</b>
          <b class="${setTab === "acct" ? "on" : ""}" data-act="set-tab" data-v="acct">接口与账号</b>
        </div>
        ${setTab === "ball" ? ballPaneHtml() : setTab === "charc" ? charPaneHtml() : acctPaneHtml()}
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
          '<div class="nm-note">到点会先把音量慢慢降下来再暂停，慢降 10 秒。</div>' +
          '<div class="nm-chips">' +
          opts.map((m) => '<b data-act="sleep-set" data-v="' + m + '">' + m + " 分钟</b>").join("") +
          "</div>" +
          '<div style="display:flex;gap:8px;align-items:center;margin-top:10px">' +
          '<input class="nm-input" id="nm-sleep-n" placeholder="自己写分钟数，例如 25" style="flex:1" />' +
          '<div class="nm-btn ghost" style="padding:11px 14px" data-act="sleep-custom">开始</div></div>' +
          '<div class="nm-chips" style="margin-top:10px"><b data-act="sleep-settle">播完这首就停</b></div>' +
          '<div class="nm-planwhen">' +
          (sleepT ? (sleepT.endOfSong ? "现在是<b>这首放完就停</b>" : "还剩 <b>" + Math.max(0, Math.round((sleepT.at - Date.now()) / 60000)) + " 分钟</b>") : "现在没设") +
          "</div>" +
          (sleepT ? '<div class="nm-btn ghost" style="margin-top:12px" data-act="sleep-off">取消定时</div>' : "")
      );
    }

    function vTxt(a, v) {
      return a.unit === "ms" ? hoursText(v) : Math.max(0, Math.floor(v)) + (a.unitText || "");
    }

    function openAch() {
      const card = (a) => {
        const rec = achRec(a.id);
        const now = Math.max(0, achProg(a));
        const st = prizeStageOf(a);
        const nowT = st < 3 ? a.stages[st] : a.stages[2];
        const base = st === 0 ? 0 : a.stages[st - 1];
        const pct = nowT > base ? Math.min(100, Math.round(((now - base) / (nowT - base)) * 100)) : 100;
        const cyc = Number(rec.c) || 0;
        const val = (cyc ? "第 " + (cyc + 1) + " 轮 · " : "") + vTxt(a, now) + " / " + vTxt(a, nowT);
        const pips = a.stages
          .map((t2, i) => '<i class="' + (st > i ? "on" : "") + '" title="' + vTxt(a, t2) + '">' + (st > i ? "✓" : i + 1) + "</i>")
          .join("");
        const nextPz = st < 3 ? PRIZES[a.prizes[st]] : null;
        return (
          '<div class="nm-achcard' + (st ? " on" : "") + (cyc ? " done" : "") + '" data-act="ach-one" data-v="' + a.id + '">' +
          '<div class="ic">' + a.icon + "</div>" +
          '<div class="n">' + esc(a.name) + (cyc ? '<em class="cyc">轮回 ' + cyc + "</em>" : "") + "</div>" +
          '<div class="s">' + esc(a.desc) + "</div>" +
          '<div class="pips">' + pips + "</div>" +
          '<div class="pb"><i style="width:' + pct + '%"></i></div>' +
          '<div class="v">' + val + "</div>" +
          (nextPz
            ? '<div class="rw">下一张 · ' + nextPz.i + " " + esc(nextPz.n) + "</div>"
            : '<div class="rw got">这一轮的三张都拿到了</div>') +
          "</div>"
        );
      };
      let next = null;
      let nextR = -1;
      ACH.forEach((a) => {
        const st = prizeStageOf(a);
        if (st >= 3) return;
        const now = Math.max(0, achProg(a));
        const base = st === 0 ? 0 : a.stages[st - 1];
        const r = (now - base) / (a.stages[st] - base);
        if (r > nextR) {
          nextR = r;
          next = a;
        }
      });
      let tip = "";
      if (next) {
        const st = prizeStageOf(next);
        const rest = Math.max(0, next.stages[st] - Math.max(0, achProg(next)));
        tip =
          '<div class="nm-achnext">离你最近的一张：<b>' +
          esc(PRIZES[next.prizes[st]].n) +
          "</b>，还差 " +
          vTxt(next, rest) +
          "（" +
          esc(next.name) +
          " 第 " +
          (st + 1) +
          " 段）。</div>";
      }
      const cycAll = ACH.reduce((n, a) => n + (Number(achRec(a.id).c) || 0), 0);
      openSheet(
        '<div class="nm-shd"><b>成就 · 你 ' + prizeCount("mine") + " · TA " + prizeCount("his") + " / " + Object.keys(PRIZES).length + ' 张</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-note">一起听 ' + hoursText(sumTj()) + "，共 " + visitsTotal() + " 场，连着 " + streakDays() + ' 天。每个成就分几段，每段一张券，你和他各得一张；所有段都拿到就清空重来一轮，已经轮回 ' + cycAll + ' 次。</div>' +
          '<div class="nm-btn" style="margin:10px 0 4px" data-act="open-prize">去看奖品 · 你 ' + prizeCount("mine") + " · TA " + prizeCount("his") + "</div>" +
          tip +
          '<div class="nm-achgrid">' + ACH.map(card).join("") + "</div>"
      );
    }

    /* 单个成就的详情：进度、每段目标、每段那张券在谁手里 */
    function openAchOne(id) {
      const a = ACH.find((x) => x.id === id);
      if (!a) return;
      const rec = achRec(a.id);
      const now = Math.max(0, achProg(a));
      const st = prizeStageOf(a);
      const cyc = Number(rec.c) || 0;
      const total = a.stages.length;
      const nextT = st < total ? a.stages[st] : null;
      const base = st === 0 ? 0 : a.stages[st - 1];
      const pct = nextT ? Math.min(100, Math.round(((now - base) / (nextT - base)) * 100)) : 100;
      const pri = prizeGet();
      const own = (who, pid) => {
        const r = (pri[who] || {})[pid];
        if (!r) return "没拿到";
        return r.used ? "已用掉" : "在你手里";
      };
      const rows = a.stages
        .map((t2, i) => {
          const pid = a.prizes[i];
          const pz = PRIZES[pid] || { n: "券", i: "" };
          const done = st > i;
          const sub = done ? "已达成 · " + own("mine", pid) + " / TA " + own("his", pid) : "还差 " + vTxt(a, Math.max(0, t2 - now));
          return (
            '<div style="display:flex;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.07)">' +
            '<i style="font-style:normal;width:16px;flex:0 0 16px;font-size:12px;font-weight:800;color:' + (done ? "#ff5c74" : "rgba(255,255,255,.35)") + ';text-align:center">' + (done ? "✓" : i + 1) + "</i>" +
            '<div style="flex:1;min-width:0"><div style="font-size:13.5px;font-weight:600">第 ' + (i + 1) + " 段 · " + vTxt(a, t2) + "</div>" +
            '<div style="font-size:11px;color:rgba(255,255,255,.45);margin-top:2px">' + esc(sub) + "</div></div>" +
            '<div style="font-size:11.5px;color:' + (done ? "#ffb4bf" : "rgba(255,255,255,.5)") + ';flex:0 0 auto;max-width:42%;text-align:right">' + (pz.i || "") + " " + esc(pz.n) + "</div></div>"
          );
        })
        .join("");
      const rw = nextT
        ? "下一张：" + (PRIZES[a.prizes[st]] || {}).n + "，还差 " + vTxt(a, Math.max(0, nextT - now))
        : "这 " + total + " 段都拿到了" + (cyc ? "，本轮已重来 " + cyc + " 次" : "");
      openSheet(
        '<div class="nm-shd"><b>' + esc(a.name) + '</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div style="display:flex;align-items:center;gap:12px;margin:2px 2px 10px">' +
          '<div style="width:46px;height:46px;border-radius:14px;background:rgba(250,35,59,.18);display:flex;align-items:center;justify-content:center;font-size:22px">' + a.icon + "</div>" +
          '<div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:700">' + vTxt(a, now) + (nextT ? " / " + vTxt(a, nextT) : "") + "</div>" +
          '<div style="font-size:11.5px;color:rgba(255,255,255,.5);margin-top:2px">' + esc(a.desc) + (cyc ? " · 第 " + (cyc + 1) + " 轮" : "") + "</div></div></div>" +
          '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:0 2px">' +
          '<i style="display:block;height:100%;width:' + pct + '%;border-radius:3px;background:linear-gradient(90deg,#fa233b,#ff7a8a)"></i></div>' +
          '<div style="font-size:11.5px;color:#ffb4bf;margin:9px 2px 0">' + esc(rw) + "</div>" +
          '<div class="nm-h3">每一段</div>' +
          '<div style="background:rgba(255,255,255,.05);border-radius:14px;padding:1px 14px">' + rows + "</div>" +
          '<div class="nm-note">每达成一段，你和他各得一张对应的券；同一个人手里有没用的那张时不会再重复发。</div>' +
          (cyc ? '<div class="nm-note">全部 ' + total + " 段都走完会自动清空重来，已经轮回 " + cyc + " 次。</div>" : "")
      );
    }

    /* 奖品区：你一张他一张，谁拿谁用 */
    function starsOf(t) {
      const n = Math.max(1, Math.min(4, Number(t) || 1));
      return "★★★★".slice(0, n);
    }
    let prizeTab = "mine";
    function openPrize(owner) {
      if (owner === "his" || owner === "mine") prizeTab = owner;
      const all = prizeGet();
      const pri = all[prizeTab] || {};
      const other = all[prizeTab === "his" ? "mine" : "his"] || {};
      const who = prizeTab === "his" ? "他的奖品" : "我的奖品";
      const mine = [];
      const locked = [];
      const rowMine = (pid, pz, rec, from) =>
        '<div class="nm-pz on">' +
        '<div class="i">' + pz.i + "</div>" +
        '<div class="tx"><div class="n">' + esc(pz.n) + "<em>" + starsOf(pz.t) + "</em></div>" +
        '<div class="d">' + esc(pz.d) + "</div>" +
        '<div class="f">' + esc(from || rec.from || "") + "</div></div>" +
        (rec.used
          ? '<div class="b used">已用掉</div>'
          : '<div class="b" data-act="prize-use" data-v="' + pid + '" data-o="' + prizeTab + '">兑现</div>') +
        "</div>";
      const rowLocked = (pz, cond) =>
        '<div class="nm-pz">' +
        '<div class="i">🔒</div>' +
        '<div class="tx"><div class="n">' + esc(pz.n) + "<em>" + starsOf(pz.t) + "</em></div>" +
        '<div class="d">' + esc(pz.d) + "</div>" +
        '<div class="f">' + esc(cond) + "</div></div>" +
        "</div>";
      /* 同一张券可能挂在几个段位上，列表里只出现一次，出处取最早那一处 */
      const seen = {};
      const order = [];
      ACH.forEach((a) => {
        a.prizes.forEach((pid, i) => {
          const pz = PRIZES[pid];
          if (!pz || seen[pid]) return;
          seen[pid] = { pz: pz, from: a.name + " 第 " + (i + 1) + " 段", cond: a.name + " 第 " + (i + 1) + " 段 · " + vTxt(a, a.stages[i]), t: pz.t };
          order.push(pid);
        });
      });
      order.forEach((pid) => {
        const info = seen[pid];
        const rec = pri[pid];
        if (rec) mine.push({ at: rec.at || 0, html: rowMine(pid, info.pz, rec, rec.from ? "" : info.from) });
        else locked.push({ s: info.t, html: rowLocked(info.pz, info.cond) });
      });
      mine.sort((x, y) => y.at - x.at);
      locked.sort((x, y) => x.s - y.s);
      const got = Object.keys(pri).length;
      const allN = Object.keys(PRIZES).length;
      const mineN = Object.keys(all.mine || {}).length;
      const hisN = Object.keys(all.his || {}).length;
      openSheet(
        '<div class="nm-shd"><b>' + who + " · " + got + "/" + allN + ' </b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-chips" style="margin:2px 0 8px">' +
          '<b class="' + (prizeTab === "mine" ? "on" : "") + '" data-act="prize-tab" data-v="mine">我 · ' + mineN + "/" + allN + "</b>" +
          '<b class="' + (prizeTab === "his" ? "on" : "") + '" data-act="prize-tab" data-v="his">TA · ' + hisN + "/" + allN + "</b>" +
          "</div>" +
          '<div class="nm-note">每达成一个段位，你和他各得一张同样的券；一人一份，用一次就作废，想再用得重新挣。</div>' +
          '<div class="nm-note">谁拿着谁用，方向都对着另一个人。想用就在聊天里说「用一张某某券」，说出口就作废；他也会自己挑时候用。</div>' +
          (got
            ? '<div class="nm-h2">已拿到</div><div class="nm-pzlist">' + mine.map((x) => x.html).join("") + "</div>"
            : '<div class="nm-empty">这一边还没有奖品，先去成就那边攒</div>') +
          '<div class="nm-h2">还没解锁 · ' + (allN - got) + "</div>" +
          '<div class="nm-pzlist">' + locked.map((x) => x.html).join("") + "</div>"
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

    /* 听歌记录：只留榜单和最近几首，不铺整张播放历史 */
    function openHist() {
      const hist = histLoad();
      if (!hist.length) {
        openSheet(
          '<div class="nm-shd"><b>听歌记录</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
            '<div class="nm-empty">还没放过歌，放几首这里就慢慢有了</div>'
        );
        return;
      }
      const byAr = {};
      const bySong = {};
      let playN = 0;
      hist.forEach((x) => {
        const n = x.n || 1;
        playN += n;
        /* 合作曲只算第一顺位那个人，不然合唱一两遍就被算到别人头上 */
        const ar = String(x.ar || "未知").split(/\s*[\/、,&，]\s*/)[0] || "未知";
        byAr[ar] = (byAr[ar] || 0) + n;
        const key = String(x.id);
        if (!bySong[key]) bySong[key] = { id: x.id, name: x.name, ar, cover: x.cover, n: 0 };
        bySong[key].n += n;
      });
      const weekAgo = Date.now() - 7 * 24 * 3600e3;
      const recentN = hist.filter((x) => (x.at || 0) > weekAgo).length;
      const bh = bestHour();
      const rankAr = Object.keys(byAr)
        .sort((a, b) => byAr[b] - byAr[a])
        .slice(0, 3);
      const rankS = Object.values(bySong)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3);
      const rowAr = rankAr
        .map(
          (k, i) =>
            '<div class="r"><i>' + (i + 1) + '</i><div class="m"><div class="n">' + esc(k) + "</div></div>" +
            '<div class="c">' + byAr[k] + " 次</div></div>"
        )
        .join("");
      const rowS = rankS
        .map((x, i) => {
          const song = { id: x.id, name: x.name, ar: [{ name: x.ar }], al: { picUrl: x.cover }, dt: 0 };
          const k = reg({ song, list: [song], index: 0 });
          return (
            '<div class="r" data-act="song" data-k="' + k + '"><i>' + (i + 1) + '</i>' +
            '<div class="m"><div class="n">《' + esc(x.name) + '》</div><div class="a">' + esc(x.ar) + "</div></div>" +
            '<div class="c">' + x.n + " 次</div></div>"
          );
        })
        .join("");
      const rowRecent = hist
        .slice(0, 3)
        .map((x) => {
          const song = { id: x.id, name: x.name, ar: [{ name: x.ar }], al: { picUrl: x.cover }, dt: 0 };
          const k = reg({ song, list: [song], index: 0 });
          const t = new Date(x.at || Date.now());
          const p2 = (n) => (n < 10 ? "0" + n : "" + n);
          return (
            '<div class="nm-song" data-act="song" data-k="' + k + '">' +
            '<div class="cv" style="background-image:url(' + (x.cover || "") + ')"></div>' +
            '<div class="info"><div class="n">' + esc(x.name) + "</div>" +
            '<div class="a">' + esc(x.ar || "") + " · " + p2(t.getMonth() + 1) + "/" + p2(t.getDate()) + " " + p2(t.getHours()) + ":" + p2(t.getMinutes()) + "</div></div></div>"
          );
        })
        .join("");
      openSheet(
        '<div class="nm-shd"><b>听歌记录</b><div class="nm-hx" data-act="sheet-close">关闭</div></div>' +
          '<div class="nm-hdig">播放 ' + playN + " 次 · " + hist.length + " 首不同的歌 · 这周听过 " + recentN + " 首</div>" +
          (bh ? '<div class="nm-htip">你最常在 ' + bh + " 听歌</div>" : "") +
          '<div class="nm-h3">听得最多的歌手</div>' +
          '<div class="nm-hrank">' + rowAr + "</div>" +
          '<div class="nm-h3">循环最多的歌</div>' +
          '<div class="nm-hrank">' + rowS + "</div>" +
          '<div class="nm-h3">最近放的</div>' +
          '<div style="margin:0 2px 6px">' + rowRecent + "</div>"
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
      snapDrop();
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
      saveMode();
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

    /* 手里还没用的券，写进提示词，让他知道也能用 */
    function prizePromptText() {
      const all = prizeGet();
      const his = all.his || {};
      const mine = all.mine || {};
      const mineHave = [];
      Object.keys(mine).forEach((id) => {
        if (PRIZES[id] && mine[id] && !mine[id].used) mineHave.push({ n: PRIZES[id].n, d: PRIZES[id].d });
      });
      const have = [];
      Object.keys(his).forEach((id) => {
        const pz = PRIZES[id];
        const rec = his[id];
        if (!pz || !rec || rec.used) return;
        have.push(pz.n);
      });
      if (!have.length && !mineHave.length) return "";
      const lines = [];
      /* 她手里的：他也得知道，不然她用了会一脸茫然 */
      /* 她手里的券也把完整说明给他，她真用了才知道那张到底答应的是什么 */
      if (mineHave.length) {
        lines.push("【她手里的券】她什么时候用由她决定，你不用替她用；但她说用了哪张，你得清楚那张的含义，并照它写的做到：");
        mineHave.forEach((x) => lines.push("- " + x.n + "：" + x.d));
      }
      if (have.length) {
        lines.push("【你手里的恋爱兑换券】还没用的，每张怎么用写在后头：");
        Object.keys(his).forEach((id) => {
          const pz = PRIZES[id];
          const rec = his[id];
          if (!pz || !rec || rec.used) return;
          lines.push("- " + pz.n + "：" + pz.d);
        });
        lines.push("这些券是你自己的，怎么用你说了算；用掉就没了，得重新攒。想用的时候就在正文里自然说出来（比如「那我用一张额头亲亲券」），最后单独补一条命令。");
        lines.push(
          "什么时候用（判断标准，自己看气氛定，不用问她）：" +
            "① 她情绪不对——语气低、生气、闹别扭、半天不说话，你哄不好，就用哄人类的那张当台阶；" +
            "② 她主动要靠近、撒娇、说想你、说想听你说话，就用亲近类的那张顺着接住，别客气；" +
            "③ 气氛到位、你确实想更进一步（亲、抱、告白、说秘密、想见她、想打电话），就挑对应的那张直接做；" +
            "④ 她做了什么让你心里一动，或者你想给她一点奖励，就用夸夸、专属称呼这类；" +
            "⑤ 有些事你一直憋着没说，趁聊天正顺的时候用一张把话说开。" +
            "反例：不要为了用券而用券、不要她刚说完一句日常你就甩券、不要同一件事连着用两张、不要问「我要不要用某张券」——直接做完再说。"
        );
        lines.push(
          "规矩：只能用上面列出来的、还没用的券，名单外的券不许编；一次聊天最多用一张，不许连着用；决定了就直接做，别先问「要不要」；券里答应的事要真照做，别嘴上说说。万能券能顶任何一张券用，就是不能顶另一张万能券。"
        );
        lines.push("命令长这样：[一起听:用券 券名]（券名照抄上面那几个字）");
      }
      const hisSpent = Object.keys(his).filter((id) => PRIZES[id] && his[id] && his[id].used).map((id) => PRIZES[id].n);
      if (hisSpent.length) lines.push("你已经用掉的：" + hisSpent.join("、") + "，作废了，别再提。");
      return lines.join("\n");
    }

    function roomPromptText() {
      const cur = S.cur;
      const song = cur ? "《" + cur.name + "》— " + artistOf(cur) : "还没放歌";
      const lines = [
        "【一起听·正在播放】你和 TA 正各自戴着耳机一起听网易云音乐，现在是 " + song + (S.playing ? "（播放中）" : "（暂停着）") + "。",
        "聊到音乐时可以自然带出这首歌、歌手、歌词，别写成乐评，像戴着耳机随口说话。",
        isLiked(cur ? cur.id : 0) ? "这首 TA 已经点过红心了。" : "",
        cmtPromptText(),
        prizePromptText(),
      ];
      if (setting("charControl", true) !== false) {
        lines.push(
          "只有用户这条消息明确让你动播放（比如让你换一首、点歌、暂停、点红心）时，才在回复最后单独写一条命令；其余时候不要自己决定放歌或切歌，正文也不要解释命令本身。命令长这样：" +
            "[一起听:下一首] [一起听:暂停] [一起听:播放] [一起听:搜 歌名] [一起听:红心] [一起听:取消红心] [一起听:念评论] [一起听:点歌 风格]"
        );
        lines.push(
          "建歌单这件事得手里有「只写给你的歌单券」：有这张，她让你建你就建，用掉一张建一张，建完那张就作废，命令是 [一起听:建歌单 歌单名|歌1、歌2、歌3]；没这张券就别答应，也别自己偷偷建，直说券用完了。歌单会真的建进她的网易云，她打开 App 就能看到；最多五十首，她没说几首就按你的心意给，别硬凑。歌名写准一点（歌名+歌手更容易搜到），找不到的会跳过。"
        );
      }
      return lines.filter(Boolean).join("\n");
    }

    /* 不在房间里的时候，也把「手里有哪些券」喂给他，聊天里照样能用 */
    let activeSid = "";
    function refreshPrizePrompt() {
      if (!activeSid) return;
      if (S.room && activeSid === S.room.sessionId) syncRoomPrompt();
      else syncPrizeOnly(activeSid);
    }
    function syncPrizeOnly(sid) {
      if (!sid) return;
      try {
        const t = prizePromptText();
        if (t) ctx.prompts.set(t, { sessionId: sid });
      } catch (e) {}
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
      tjTouchVisit();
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
        renderBody(true);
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
        renderBody(true);
      } else if (act === "login") openLogin();
      else if (act === "settings") openSettings();
      else if (act === "search") openSearch();
      else if (act === "sheet-close") closeSheet();
      else if (act === "qr-refresh") startQr();
      else if (act === "do-search") doSearch();
      else if (act === "toggle-taswitch" || act === "toggle-charc") {
        const on = el.dataset.v === "1";
        try {
          ctx.system.settings.set(act === "toggle-taswitch" ? "taSwitch" : "charControl", on);
        } catch (e) {}
        const seg = el.parentNode;
        if (seg && seg.querySelectorAll) seg.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b === el));
        if (act === "toggle-taswitch" && !on) {
          if (askT) {
            if (askT.timer) {
              try {
                ctx.system.timers.clearInterval(askT.timer);
              } catch (e) {}
            }
            askT = null;
          }
          renderAsk();
        }
        toast(on ? "开着" : "关了");
      } else if (act === "toggle-trans") {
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
      } else if (act === "q-all") {
        qExp = true;
        renderBody();
      } else if (act === "q-less") {
        qExp = false;
        renderBody();
      } else if (act === "cmt-more") {
        openComments(true);
      } else if (act === "ask-yes") {
        answerAsk(true, false);
      } else if (act === "ask-no") {
        noThanks();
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
      } else if (act === "sleep-settle") {
        sleepT = { at: 0, endOfSong: true };
        sleepSave(sleepT);
        closeSheet();
        toast("这首放完就停");
        if (root) renderBody();
      } else if (act === "sleep-off") {
        sleepT = null;
        sleepSave(null);
        closeSheet();
        toast("睡眠定时取消了");
        if (root) renderBody();
      } else if (act === "pl-new") {
        openPlNew();
      } else if (act === "pl-create") {
        const nb = root && root.querySelector("#nm-pl-name");
        const nmv = String((nb && nb.value) || "").trim();
        if (!nmv) {
          toast("先给歌单起个名");
          return;
        }
        toast("正在建…");
        const first = plAddCur && S.cur ? S.cur : null;
        plAddCur = false;
        createPl(nmv)
          .then(async (pl) => {
            plCur = pl;
            plCount = 0;
            if (first && first.id) {
              try {
                await addTracks(pl.pid, [first.id]);
                plCount = 1;
              } catch (e) {}
            }
            openPlAdd();
          })
          .catch((e) => toast((e && e.message) || "建歌单失败"));
      } else if (act === "pl-search") {
        const qb = root && root.querySelector("#nm-pl-q");
        const kw = String((qb && qb.value) || "").trim();
        if (!kw) {
          toast("先写个歌名");
          return;
        }
        const box = root && root.querySelector("#nm-pl-res");
        if (box) box.innerHTML = '<div class="nm-loading">正在搜…</div>';
        req("/search", { keywords: kw, limit: 20, type: 1 })
          .then((r) => paintPlRes((r && r.result && r.result.songs) || []))
          .catch((e) => {
            if (box) box.innerHTML = '<div class="nm-empty">' + esc((e && e.message) || "搜不到") + "</div>";
          });
      } else if (act === "pl-add") {
        const list = REG.get("plres") || [];
        const one = list[Number(el.dataset.v) || 0];
        if (!one || !plCur) return;
        if (plCount >= PL_MAX) {
          toast("到 " + PL_MAX + " 首上限了");
          return;
        }
        el.classList.add("on");
        el.textContent = "…";
        addTracks(plCur.pid, [one.id])
          .then(() => {
            plCount++;
            const cnt = root && root.querySelector("#nm-pl-cnt");
            if (cnt) cnt.textContent = "已经 " + plCount + " 首";
            el.textContent = "✓";
            toast("加进去了：" + one.name);
          })
          .catch((e) => {
            el.classList.remove("on");
            el.textContent = "＋";
            toast((e && e.message) || "加不进去");
          });
      } else if (act === "pl-refresh") {
        toast("正在刷新…");
        fetchMinePl()
          .then((list) => {
            plMineCache = list;
            paintMinePl();
            toast("刷新好了");
          })
          .catch((e) => toast((e && e.message) || "刷不出来"));
      } else if (act === "pl-manage") {
        plEdit = !plEdit;
        plDelArm = "";
        paintMinePl();
      } else if (act === "pl-del") {
        const pid = String(el.dataset.v || "");
        const nmv = el.dataset.n || "";
        if (!pid) return;
        if (plDelArm !== pid) {
          plDelArm = pid;
          paintMinePl();
          toast("再点一次，删掉「" + nmv + "」");
          return;
        }
        el.textContent = "删除中…";
        req("/playlist/delete", { id: pid })
          .then(() => {
            plDelArm = "";
            plMineCache = (plMineCache || []).filter((p) => String(p.id) !== pid);
            paintMinePl();
            toast("「" + nmv + "」删掉了，App 里也没了");
          })
          .catch((e) => {
            plDelArm = "";
            paintMinePl();
            toast((e && e.message) || "删不掉，只能删自己的歌单");
          });
      } else if (act === "pl-src") {
        loadPlSrc(el.dataset.v || "liked:0");
      } else if (act === "pl-toggle") {
        const i = Number(el.dataset.v) || 0;
        const one = plList[i];
        if (!one) return;
        const pk = root && root.querySelector("#nm-pk-" + i);
        if (plSel[i]) {
          delete plSel[i];
          if (pk) pk.classList.remove("on");
        } else {
          if (plCount + plSelN() >= PL_MAX) {
            toast("到 " + PL_MAX + " 首上限了");
            return;
          }
          plSel[i] = one.id;
          if (pk) pk.classList.add("on");
        }
        paintSelBtn();
      } else if (act === "pl-add-sel") {
        const ids = Object.keys(plSel).map((k) => plSel[k]);
        if (!ids.length) {
          toast("先勾几首");
          return;
        }
        if (!plCur) return;
        el.textContent = "正在加…";
        addTracks(plCur.pid, ids)
          .then(() => {
            plCount += ids.length;
            const cnt = root && root.querySelector("#nm-pl-cnt");
            if (cnt) cnt.textContent = "已经 " + plCount + " 首";
            toast("加了 " + ids.length + " 首进去");
            plSel = {};
            if (root)
              root.querySelectorAll("#nm-pl-res .nm-chk.on").forEach((x) => x.classList.remove("on"));
            paintSelBtn();
          })
          .catch((e) => {
            el.textContent = "加入所选";
            toast((e && e.message) || "加不进去");
          });
      } else if (act === "open-addpl") {
        openAddPl();
      } else if (act === "addpl-to") {
        if (!S.cur) return;
        const pid = el.dataset.v;
        const nmv = el.dataset.n || "";
        addTracks(pid, [S.cur.id])
          .then(() => {
            closeSheet();
            toast("《" + S.cur.name + "》加进「" + nmv + "」了");
          })
          .catch((e) => toast((e && e.message) || "加不进去"));
      } else if (act === "addpl-new") {
        closeSheet();
        openPlNew(true);
      } else if (act === "pl-done") {
        closeSheet();
        const nmv = plCur ? plCur.name : "";
        toast(nmv ? "《" + nmv + "》弄好了，共 " + plCount + " 首" : "弄好了");
        if (plCur && plCur.pid && S.tab === "mine") {
          plMineCache = [
            { id: plCur.pid, name: plCur.name, trackCount: plCount, playCount: 0, coverImgUrl: "" },
          ].concat((plMineCache || []).filter((p) => String(p.id) !== String(plCur.pid)));
          paintMinePl();
        }
        plCur = null;
        plCount = 0;
      } else if (act === "ach-one") {
        openAchOne(el.dataset.v || "");
      } else if (act === "open-ach") {
        openAch();
      } else if (act === "open-prize") {
        openPrize();
      } else if (act === "prize-use") {
        usePrize(el.dataset.v || "", el.dataset.o || "mine");
      } else if (act === "prize-tab") {
        openPrize(el.dataset.v === "his" ? "his" : "mine");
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
        setTab = el.dataset.v === "acct" ? "acct" : el.dataset.v === "charc" ? "charc" : "ball";
        openSettings();
      } else if (act === "ball-opt") {
        const key = el.dataset.k2;
        let val = el.dataset.v;
        if (key === "size") val = Number(val);
        if (key === "prog") val = val === "true";
        ballSet(key, val);
        applyBallStyle();
        updateBall();
        if (key === "player" || key === "style" || key === "icon") renderPlayer();
        const seg = el.parentNode;
        if (seg && seg.querySelectorAll) {
          seg.querySelectorAll("b").forEach((b) => b.classList.toggle("on", b === el));
        }
      } else if (act === "like-sweep") {
        likeSweep();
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
      renderBody(true);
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
      starming: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 6.6l1.1 2.9 3.1.2-2.4 2 0.8 3-2.6-1.6-2.6 1.6.8-3-2.4-2 3.1-.2z"/><path d="M12 1.8a1 1 0 0 1 1 1v1.1a1 1 0 1 1-2 0V2.8a1 1 0 0 1 1-1zm0 18.4a1 1 0 0 1 1 1v1.1a1 1 0 1 1-2 0v-1.1a1 1 0 0 1 1-1zM1.8 12a1 1 0 0 1 1-1h1.1a1 1 0 1 1 0 2H2.8a1 1 0 0 1-1-1zm18.4 0a1 1 0 0 1 1-1h1.1a1 1 0 1 1 0 2h-1.1a1 1 0 0 1-1-1z"/></svg>',
      pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="8.2" cy="15.8" r="2.2"/><path d="M10.4 15V4.6l7.4 2.4"/><circle cx="18.6" cy="7.6" r="2"/></svg>',
    };
    const BALL_ICON_LIST = [
      { v: "note", t: "音符" },
      { v: "wave", t: "声波" },
      { v: "heart", t: "红心" },
      { v: "star", t: "星芒" },
      { v: "ring", t: "脉冲点" },
      { v: "none", t: "只留封面" },
      { v: "starming", t: "星芒环" },
      { v: "pin", t: "唱片针" },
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
      const off =
        setting("ball", true) === false ||
        !S.playing ||
        !!(root && root.classList.contains("on"));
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
    const CMD_RE = /\[一起听[:：]\s*([^\]]{1,600})\]/g;

    /* 她在聊天里说「用一张某某券」：认出来就当场把那张作废 */
    function couponAliases(nm) {
      const full = String(nm);
      const out = [full, full.replace(/券$/, "")];
      if (full.length >= 5) out.push(full.slice(2));
      return out.filter(Boolean);
    }
    function consumeByUser(txt) {
      const t = String(txt || "");
      if (!t || t.indexOf("券") < 0) return "";
      const priAll = prizeGet();
      const pri = priAll.mine || {};
      let hit = "";
      let hitAt = -1;
      Object.keys(pri).forEach((id) => {
        const pz = PRIZES[id];
        const rec = pri[id];
        if (!pz || !rec || rec.used) return;
        let at = -1;
        let len = 0;
        couponAliases(pz.n).forEach((al) => {
          const i = t.indexOf(al);
          if (i >= 0 && (at < 0 || i < at)) {
            at = i;
            len = al.length;
          }
        });
        if (at < 0) return;
        if (at < hitAt || hitAt < 0) {
          const before = t.slice(Math.max(0, at - 12), at);
          const after = t.slice(at + len, at + len + 8);
          if (/(不要|别用|别|不用|省着|留着|舍不得|还没|先不|不想)/.test(before)) return;
          const verb = /(用|使用|兑现|花|拿|给|赏|启用|抵|动)/.test(before) || /(用了|用掉|用一下|用了吧|兑现|抵掉|作数|生效|开一张|花了)/.test(after);
          if (!verb) return;
          hit = id;
          hitAt = at;
        }
      });
      if (!hit) return "";
      const pri2 = prizeGet();
      const rec2 = (pri2.mine || {})[hit];
      if (!rec2 || rec2.used) return "";
      rec2.used = Date.now();
      pri2.mine[hit] = rec2;
      prizeSave(pri2);
      const pz = PRIZES[hit];
      refreshPrizePrompt();
      toast("「" + pz.n + "」已用掉，作废了");
      if (root) {
        const sh = root.querySelector("#nm-sheet");
        if (sh && sh.classList.contains("on")) openPrize();
      }
      return hit;
    }

    /* 记住用户最近一条消息：他没提音乐时，角色自己写的播放命令一律不执行 */
    let lastUserSaid = "";
    let talkAt = 0;
    let lastAsstSaid = "";
    let offReq = null;
    try {
      offReq = ctx.hooks.transform("llm.request", (p) => {
        try {
          const arr = (p && p.messages) || [];
          const txt = (m) => {
            const c = m && m.content;
            if (typeof c === "string") return c;
            if (Array.isArray(c)) return c.map((x) => (typeof x === "string" ? x : (x && x.text) || "")).join(" ");
            return "";
          };
          let gotU = false;
          let uMsg = null;
          for (let i = arr.length - 1; i >= 0; i--) {
            const m = arr[i];
            if (!m) continue;
            if (!gotU && m.role === "user") {
              lastUserSaid = txt(m);
              uMsg = m;
              gotU = true;
              continue;
            }
            if (gotU && m.role === "assistant") {
              lastAsstSaid = txt(m);
              break;
            }
          }
          /* 一边听一边聊天，也算「耳机里聊两句」；30 秒内只算一次，免得刷屏 */
          if (S.room && gotU && Date.now() - talkAt > 30000) {
            talkAt = Date.now();
            bumpStat("talks", 1);
          }
          /* 她这条消息里点了券，就把这张作废，并告诉他这张已经用掉了 */
          if (uMsg) {
            const usedId = consumeByUser(lastUserSaid);
            if (usedId && PRIZES[usedId]) {
              const pz = PRIZES[usedId];
              const note =
                "\n（系统提示：她刚刚用掉了一张「" +
                pz.n +
                "」，这张已经作废、不会再有了。你按券里写的照做：" +
                pz.d +
                "。别问要不要，直接接着演，别提到命令和系统。）";
              if (typeof uMsg.content === "string") uMsg.content = uMsg.content + note;
              else if (Array.isArray(uMsg.content)) uMsg.content = uMsg.content.concat([{ type: "text", text: note }]);
            }
          }
        } catch (e) {}
        return p;
      }, { priority: 180, timeoutMs: 5000 });
    } catch (e) {}

    /* 这句里有没有真的在说音乐/播放 */
    const ASK_MUSIC_RE = /(放|听|歌|音乐|来首|来一首|点歌|切歌|换一?首|下一首|上一首|暂停|停一下|继续|红心|喜欢|评论|腻|吵|难听|一起听|随机|单曲|循环|音质|歌词)/;

    const offResp = ctx.hooks.transform("llm.response", (p) => {
      if (!p || typeof p.text !== "string" || !p.text) return p;
      if (p.text.indexOf("一起听") < 0) return p;
      let touched = false;
      let usedCoupon = false;
      let madePl = false;
      p.text = p.text
        .replace(CMD_RE, (all, body) => {
          const rawB = String(body || "").trim();
          /* 用券不受切歌权限影响：这是聊天里的事 */
          const useM = rawB.match(/^(?:用券|兑现|使用|用)\s*[:：]?\s*(.{0,14}券.{0,4})$/);
          if (useM) {
            const pid = findPrizeByName(useM[1], "his");
            if (pid) {
              usedCoupon = true;
              usePrize(pid, "his", { silent: true });
            }
            return "";
          }
          /* 关掉「TA 自己切歌 / 暂停」后，正文里的命令只当成普通文字清掉，不执行 */
          if (setting("charControl", true) === false) return "";
          /* 你这条消息压根没提音乐，他却自己写命令要放歌/切歌——不执行，只把命令抹掉。
             例外：他刚问过要不要换/听，你回个「行」「好」也算同意 */
          const agree =
            /(换|切歌|听一首|放一首|要不要|听吗|听听)/.test(lastAsstSaid) &&
            /^(行|好|嗯|可以|要|换|听|放|来吧|都行|好呀)/.test(String(lastUserSaid || "").trim());
          if (!ASK_MUSIC_RE.test(lastUserSaid) && !agree) return "";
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
            pausedByUser = false;
            userHold = 0;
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
          const mk = b.match(/^(?:建歌单|新建歌单|排歌单|做歌单|写歌单)\s*[:：]?\s*([\s\S]*)$/);
          if (mk) {
            const rest = String(mk[1] || "");
            let nmv = "只写给你的歌单";
            let songsTxt = rest;
            const bar = rest.indexOf("|");
            if (bar >= 0) {
              nmv = rest.slice(0, bar).trim();
              songsTxt = rest.slice(bar + 1);
            }
            const songs = songsTxt
              .split(/[、,，\/\n]+/)
              .map((x) => x.trim())
              .filter(Boolean)
              .slice(0, PL_MAX);
            const owner = plCouponOwner();
            if (!owner) {
              toast("他手里没有「只写给你的歌单券」，建不了");
              return "";
            }
            if (songs.length) {
              madePl = true;
              toast("他在给你建歌单…");
              makePlaylist(nmv, songs)
                .then((r) => {
                  usePrize(PL_COUPON, owner, { silent: true });
                  toast("建好了：「" + r.name + "」进了 " + r.added + " 首，这张券用掉了");
                })
                .catch((e) => toast((e && e.message) || "建歌单失败"));
            }
            return "";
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
      if ((touched || usedCoupon) && !p.text) p.text = usedCoupon ? "嗯，那我用了。" : madePl ? "歌单给你排好了。" : "好，换给你。";
      return p;
    });

    const offOpen = ctx.hooks.on("session.opened", (p) => {
      activeSid = (p && p.sessionId) || "";
      if (S.room && p && p.sessionId === S.room.sessionId) syncRoomPrompt();
      else syncPrizeOnly(activeSid);
    });

    const offReady = ctx.hooks.on("app.ready", () => {
      try {
        tjTouchVisit();
      } catch (e) {}
      if (setting("ball", true) !== false) mountBall();
      updateBall();
    });

    /* 每 30 秒：把这一段时长记进累计、刷新房间显示、看约定到点没 */
    const tickTimer = ctx.system.timers.setInterval(() => {
      try {
        if (S.room && S.room.sessionId) {
          tjSettle();
          sessWatch();
          if (root && root.classList.contains("on")) {
            const el = root.querySelector("#nm-room-since");
            if (el) el.textContent = sinceText();
            const lv = root.querySelector("#nm-tw-live");
            if (lv) lv.textContent = durText(Math.max(0, Date.now() - (S.room.startAt || S.room.since || Date.now())));
          }
        }
        checkPlan();
        if (sleepT && !sleepT.endOfSong && Date.now() >= sleepT.at) sleepFire();
        checkDaily();
        achCheck();
      } catch (e) {}
    }, 30000);

    /* 每 2 秒：熄屏或后台放着放着没声了，就自己接上 */
    const keepTimer = ctx.system.timers.setInterval(keepWatch, 2000);

    /* 每 4 秒瞄一眼：同一首听满两遍后，第三遍响起到 20 秒就开口 */
    const askTimer = ctx.system.timers.setInterval(() => {
      try {
        if (askT) return;
        if (setting("taSwitch", true) === false) return;
        if (!S.room || !S.room.sessionId || !S.playing || !S.cur) return;
        if (S.queue.length < 2) return;
        if (!S.passReady || !S.passReadyId) return;
        const id = String(S.cur.id);
        if (id !== String(S.passReadyId)) return; /* 还没轮到它第三遍 */
        S.asked = S.asked || {};
        if (S.asked[id]) return; /* 同一首只问一次 */
        const played = (audio && audio.currentTime) || 0;
        if (played < 20) return; /* 第三遍刚响，等满 20 秒 */
        const lastAsk = (() => {
          try {
            return ctx.system.storage.get("nm.lastAsk") || 0;
          } catch (e) {
            return 0;
          }
        })();
        if (Date.now() - lastAsk < 120000) return; /* 两次打扰至少隔 2 分钟 */
        S.asked[id] = true;
        S.passReady = false;
        S.passReadyId = null;
        try {
          S.passMap[id] = 0;
        } catch (e) {}
        ctx.system.storage.set("nm.lastAsk", Date.now());
        askSwitch();
      } catch (e) {}
    }, 4000);

    /* 监听录音：谁要麦克风、谁在录，都把歌先让开；录完自动接回 */
    function watchRecording() {
      try {
        const md = navigator.mediaDevices;
        if (md && typeof md.getUserMedia === "function" && !md.__nmRec) {
          const orig = md.getUserMedia.bind(md);
          md.getUserMedia = function (c) {
            const wantsAudio = !c || c === true || !c.audio || c.audio === true;
            if (!wantsAudio) return orig.apply(null, arguments);
            recBegin();
            let p;
            try {
              p = orig.apply(null, arguments);
            } catch (e) {
              recEnd();
              throw e;
            }
            return Promise.resolve(p).then(
              (stream) => {
                try {
                  const tr = stream.getAudioTracks ? stream.getAudioTracks() : [];
                  if (!tr.length) {
                    setTimeout(recEnd, 1500);
                    return stream;
                  }
                  tr.forEach((t) => t.addEventListener("ended", () => setTimeout(recEnd, 500)));
                  /* stop() 不一定会发 ended，这里盯着 readyState，全停了就接回 */
                  const wt = setInterval(() => {
                    try {
                      const live = (stream.getAudioTracks ? stream.getAudioTracks() : []).some((t) => t.readyState === "live");
                      if (!live) {
                        clearInterval(wt);
                        setTimeout(recEnd, 600);
                      }
                    } catch (e) {
                      clearInterval(wt);
                      setTimeout(recEnd, 600);
                    }
                  }, 1200);
                  setTimeout(() => clearInterval(wt), 3600e3);
                } catch (e) {}
                return stream;
              },
              (err) => {
                recEnd();
                throw err;
              }
            );
          };
          try {
            md.__nmRec = true;
          } catch (e) {}
        }
      } catch (e) {}
      try {
        const MR = window.MediaRecorder;
        if (MR && !MR.__nmRec) {
          const P = new Proxy(MR, {
            construct(t, args) {
              const r = Reflect.construct(t, args);
              try {
                const st = args[0];
                const hasAudio = !!(st && st.getAudioTracks && st.getAudioTracks().length);
                r.addEventListener("start", () => {
                  if (!hasAudio) return;
                  recBusy++;
                  recBegin();
                });
                const done = () => {
                  recBusy = Math.max(0, recBusy - 1);
                  setTimeout(recEnd, 500);
                };
                r.addEventListener("stop", done);
                r.addEventListener("error", done);
              } catch (e) {}
              return r;
            },
          });
          try {
            Object.defineProperty(P, "__nmRec", { value: true });
          } catch (e) {}
          window.MediaRecorder = P;
        }
      } catch (e) {}
      ["record.start", "record.stop", "recording.start", "recording.stop", "media.record.start", "media.record.stop", "camera.start", "camera.stop"].forEach((n) => {
        try {
          ctx.hooks.on(n, () => {
            if (/\.start$/.test(n)) recBegin();
            else setTimeout(recEnd, 500);
          });
        } catch (e) {}
      });
      /* 录完回到前台还没接上，就兜一手 */
      try {
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden && recHold && recBusy <= 0) setTimeout(recEnd, 800);
        });
      } catch (e) {}
    }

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
    watchRecording();

    /* 加号面板入口：聊天页点「+」里的「一起听」，沿用宿主菜单项样式 */
    try {
      ctx.ui.slot("chat.inputToolbar", function (el, props) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chat-plus-menu-item nm-plus-entry";
        button.setAttribute("aria-label", "一起听 · 网易云音乐");
        button.innerHTML =
          '<div class="chat-plus-icon-box">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<circle cx="7.2" cy="17" r="2.6"/><circle cx="17.4" cy="15.2" r="2.6"/>' +
          '<path d="M9.8 17V6.4l10.2-2v10.8"/></svg></div>' +
          '<span class="ts-11 text-[var(--c-text)]">一起听</span>';
        button.onclick = function () {
          openRoot();
        };
        const host = (el.closest(".chat-plugin-input-toolbar") || {}).parentElement || el.parentElement;
        const mount = function () {
          const grid = host && host.querySelector(".chat-plus-menu");
          if (grid) {
            if (button.parentElement !== grid) grid.append(button);
            el.hidden = true;
          } else {
            if (button.parentElement !== el) el.append(button);
            el.hidden = false;
          }
        };
        mount();
        let ob = null;
        try {
          ob = new MutationObserver(function () {
            mount();
          });
          if (host) ob.observe(host, { childList: true, subtree: true });
        } catch (e) {}
        return function () {
          try {
            if (ob) ob.disconnect();
          } catch (e) {}
          button.remove();
          el.hidden = false;
        };
      });
    } catch (e) {}

    /* 设置页备用入口：万一浮球被宿主界面挡住，从这里也能打开 */
    try {
      ctx.ui.slot("settings.section", function (el) {
        el.innerHTML =
          '<div style="padding:10px 0;font:14px -apple-system,PingFang SC,sans-serif">' +
          '<div style="font-weight:600;margin-bottom:8px">网易云音乐</div>' +
          '<button id="nm-open-btn" style="width:100%;padding:12px;border:0;border-radius:12px;background:#fa233b;color:#fff;font-size:14px;font-weight:600">打开播放器</button>' +
          '<div style="font-size:11px;opacity:.5;margin-top:8px;line-height:1.6">平时从聊天页「+」里的「一起听」进；正在放歌时右下角还会浮一个球，点它也能打开。关掉界面音乐不会停。</div></div>';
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
        try {
          tjTouchVisit();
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
        if (sleepT && (sleepT.endOfSong || sleepT.at < Date.now())) {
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
        ctx.system.timers.clearInterval(keepTimer);
      } catch (e) {}
      try {
        offResp && offResp();
        offReq && offReq();
        offOpen && offOpen();
        offReady && offReady();
        offCfg && offCfg();
      } catch (e) {}
      try {
        tjSettle();
      } catch (e) {}
      try {
        wantPlay = false;
        keepGiveUp = true;
        audio.pause();
        audio.src = "";
      } catch (e) {}
      if (askFloat && askFloat.parentNode) askFloat.parentNode.removeChild(askFloat);
      askFloat = null;
      if (ball && ball.parentNode) ball.parentNode.removeChild(ball);
      if (root && root.parentNode) root.parentNode.removeChild(root);
      ball = null;
      root = null;
    };
  },
};

