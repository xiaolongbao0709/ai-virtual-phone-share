// realtime-phone-check.js
// 实时查手机 KakaoTalk 真实手机版 · 地区/角色/世界书/记忆适配 (apiVersion 1)

export default {
  manifest: {
    id: "realtime-phone-check",
    name: "实时查手机 (真实地区适配版)",
    apiVersion: 1,
    version: "2.1.0",
    author: "猪肘子",
    description: "申请查看TA的真实手机：按角色所在地生成iOS桌面、KakaoTalk/本地App、相册/备忘录/短信按需生成、边看边问、状态持久化与记忆写入。",
    permissions: ["chat.read", "chat.write", "ai"],
    settings: [
      { key: "btnLabel", label: "按钮显示文字", type: "text", default: "📱 查TA手机" },
      { key: "recentMsgCount", label: "参考近期聊天条数", type: "number", default: 20 },
      { key: "allowShake", label: "允许角色紧张时晃动手机", type: "boolean", default: true },
      { key: "writeMemory", label: "每次查完写入记忆", type: "boolean", default: true }
    ],
  },

  setup(ctx) {
    const STORAGE_PREFIX = "avp_phone_state_v21_";

    let phoneState = {
      isOpen: false,
      charId: "default",
      charName: "TA",
      region: "neutral",
      app: "home",          // home | kkt | photos | notes | sms | contacts | settings | other | locked
      kktTab: "chats",      // chats | friends
      activeChat: null,
      activeNote: null,
      activeOtherApp: null,
      snapshot: null,
      container: null,
      closeFn: null,
      loadingKey: null,
      lastMemorySummary: ""
    };

    // ==================== 样式 ====================
    ctx.ui.injectCSS(`
      .rp-wrap {
        font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "PingFang SC", "Noto Sans KR", sans-serif;
        width: min(352px, 94vw);
        height: min(640px, 80dvh);
        max-height: 80vh;
        margin: 0 auto;
        position: relative;
        user-select: none;
      }
      .rp-close-fab {
        position: absolute; top: -14px; right: 6px; z-index: 40;
        border: 0; border-radius: 14px; padding: 4px 10px;
        background: rgba(28,28,30,0.85); color: #fff;
        font-size: 11px; cursor: pointer;
      }
      .rp-phone {
        width: 100%; height: 100%;
        background: #000;
        border-radius: 40px;
        padding: 8px;
        box-sizing: border-box;
        box-shadow: 0 18px 50px rgba(0,0,0,0.45), inset 0 0 0 2px #2c2c2e;
        display: flex;
      }
      .rp-screen {
        flex: 1; min-height: 0; width: 100%;
        background: #fff;
        border-radius: 32px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        position: relative;
      }
      .rp-island {
        position: absolute; top: 7px; left: 50%; transform: translateX(-50%);
        width: 88px; height: 23px; background: #000; border-radius: 15px; z-index: 30;
      }
      .rp-status {
        flex-shrink: 0; height: 34px; padding: 8px 18px 0;
        display: flex; justify-content: space-between; align-items: center;
        font-size: 12px; font-weight: 700; color: #111; background: #fff; z-index: 20;
      }
      .rp-status.dark { color: #fff; background: transparent; }
      .rp-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; position: relative; }
      .rp-scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
      .rp-home-indicator { flex-shrink: 0; height: 16px; display: flex; align-items: center; justify-content: center; background: #fff; z-index: 20; cursor: pointer; }
      .rp-home-indicator::after { content: ""; width: 112px; height: 4px; border-radius: 2px; background: #111; opacity: .8; }
      .rp-home-indicator.dark { background: transparent; }
      .rp-home-indicator.dark::after { background: #fff; }

      .rp-home {
        flex: 1; min-height: 0; padding: 14px 16px 8px;
        display: flex; flex-direction: column;
        background-size: cover; background-position: center;
      }
      .rp-home-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px 12px; }
      .rp-app {
        display: flex; flex-direction: column; align-items: center; gap: 5px;
        font-size: 10px; color: #fff; cursor: pointer;
        text-shadow: 0 1px 3px rgba(0,0,0,.55);
      }
      .rp-app-icon {
        width: 52px; height: 52px; border-radius: 14px;
        display: flex; align-items: center; justify-content: center;
        font-size: 23px; box-shadow: 0 4px 12px rgba(0,0,0,.22);
        position: relative;
      }
      .rp-badge {
        position: absolute; top: -4px; right: -4px;
        min-width: 18px; height: 18px; padding: 0 4px;
        border-radius: 9px; background: #ff3b30; color: #fff;
        font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center;
      }
      .rp-dock {
        margin-top: auto;
        background: rgba(255,255,255,0.22);
        backdrop-filter: blur(14px);
        border-radius: 24px;
        padding: 8px 10px;
        display: flex; justify-content: space-around;
      }
      .rp-dock .rp-app-icon { width: 48px; height: 48px; border-radius: 13px; }

      .rp-app-header {
        flex-shrink: 0; height: 42px; padding: 0 12px;
        display: flex; align-items: center; gap: 8px;
        font-size: 15px; font-weight: 700; background: #fff;
        border-bottom: 1px solid #f0f0f2; color: #111;
      }
      .rp-back { border: 0; background: none; font-size: 20px; line-height: 1; cursor: pointer; color: #111; padding: 4px 6px 4px 0; }
      .rp-back.blue { color: #007aff; font-size: 14px; font-weight: 600; }

      .kkt-header { display: flex; justify-content: space-between; align-items: center; padding: 6px 14px 4px; }
      .kkt-header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
      .kkt-filter { display: flex; gap: 6px; padding: 2px 14px 8px; }
      .kkt-pill { height: 28px; border-radius: 14px; border: 1px solid #e5e5ea; background: #fff; display: inline-flex; align-items: center; justify-content: center; padding: 0 12px; font-size: 12px; font-weight: 700; color: #111; }
      .kkt-pill.active { background: #111; color: #fff; border-color: #111; }
      .kkt-row { display: flex; align-items: center; gap: 10px; padding: 9px 14px; cursor: pointer; background: #fff; }
      .kkt-row:active { background: #f7f7f8; }
      .kkt-icon { width: 42px; height: 42px; border-radius: 13px; background: #FAE100; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 11px; color: #3c1e1e; flex-shrink: 0; overflow: hidden; }
      .kkt-avatar { width: 42px; height: 42px; border-radius: 50%; background: #d8d8dc; display: flex; align-items: center; justify-content: center; font-size: 17px; color: #555; flex-shrink: 0; overflow: hidden; }
      .kkt-title { font-size: 14px; font-weight: 700; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .kkt-sub { font-size: 11px; color: #8e8e93; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 170px; }
      .kkt-date { font-size: 10px; color: #8e8e93; margin-left: auto; align-self: flex-start; }
      .kkt-section { display: flex; justify-content: space-between; padding: 8px 14px 5px; font-size: 11px; color: #8e8e93; border-top: 1px solid #f4f4f5; }
      .kkt-profile { display: flex; align-items: center; gap: 10px; padding: 8px 14px 12px; }
      .kkt-profile-btn { margin-left: auto; border: 1px solid #d1d1d6; border-radius: 15px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: #3a3a3c; background: #fff; }
      .kkt-bottom-nav { flex-shrink: 0; height: 48px; padding-bottom: env(safe-area-inset-bottom); border-top: 1px solid #eee; display: flex; align-items: center; justify-content: space-around; background: #fff; }
      .kkt-bottom-nav button { background: none; border: 0; cursor: pointer; opacity: 0.35; font-size: 19px; padding: 8px 16px; }
      .kkt-bottom-nav button.active { opacity: 1; }
      .kkt-detail { flex: 1; min-height: 0; display: flex; flex-direction: column; background: #b2c7d9; }
      .kkt-detail-header { height: 42px; padding: 0 10px; display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; background: #b2c7d9; }
      .kkt-detail-body { flex: 1; min-height: 0; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .kkt-msg { max-width: 78%; padding: 7px 10px; border-radius: 12px; font-size: 12px; line-height: 1.45; word-break: break-word; }
      .kkt-msg.me { align-self: flex-end; background: #FAE100; color: #111; }
      .kkt-msg.other { align-self: flex-start; background: #fff; color: #111; }
      .kkt-msg-time { font-size: 9px; color: #555; margin-top: 2px; }

      .rp-loading { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: #fff; color: #666; font-size: 13px; }
      .rp-spinner { width: 34px; height: 34px; border-radius: 50%; border: 3px solid #e5e5ea; border-top-color: #111; animation: rpSpin 0.8s linear infinite; }
      @keyframes rpSpin { to { transform: rotate(360deg); } }

      .rp-photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 2px; }
      .rp-photo-cell { aspect-ratio: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 24px; position: relative; cursor: pointer; overflow: hidden; }
      .rp-photo-caption { position: absolute; bottom: 0; left: 0; right: 0; background: linear-gradient(transparent, rgba(0,0,0,.65)); color: #fff; font-size: 8px; padding: 10px 4px 3px; text-align: center; }

      .rp-note-item { padding: 11px 14px; border-bottom: 1px solid #f0f0f2; cursor: pointer; }
      .rp-note-title { font-size: 14px; font-weight: 700; color: #111; }
      .rp-note-sub { font-size: 11px; color: #8e8e93; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .rp-note-detail { padding: 14px; font-size: 13px; line-height: 1.6; color: #222; white-space: pre-wrap; }

      .rp-sms-item { padding: 10px 14px; border-bottom: 1px solid #f0f0f2; }
      .rp-sms-head { display: flex; justify-content: space-between; font-size: 13px; font-weight: 700; }
      .rp-sms-time { font-size: 10px; color: #8e8e93; font-weight: 400; }
      .rp-sms-text { font-size: 12px; color: #555; margin-top: 3px; line-height: 1.4; }

      .rp-other-card { margin: 10px 12px; padding: 12px; border-radius: 14px; background: #f7f7f9; border: 1px solid #ececf0; }
      .rp-other-heading { font-size: 12px; font-weight: 700; color: #6b6b70; margin-bottom: 8px; }
      .rp-other-item { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; border-bottom: 1px solid #ececf0; }
      .rp-other-item:last-child { border-bottom: 0; }
      .rp-other-emoji { width: 34px; height: 34px; border-radius: 10px; background: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 18px; }
      .rp-other-title { font-size: 13px; font-weight: 700; color: #111; }
      .rp-other-sub { font-size: 11px; color: #777; margin-top: 2px; line-height: 1.4; }
      .rp-other-meta { margin-left: auto; font-size: 10px; color: #999; flex-shrink: 0; }

      .rp-ask-bar { flex-shrink: 0; padding: 7px 10px; background: #f8f8f9; border-top: 1px solid #e5e5ea; display: flex; gap: 6px; align-items: center; }
      .rp-ask-bar input { flex: 1; border: 1px solid #d1d1d6; border-radius: 8px; padding: 6px 8px; font-size: 12px; background: #fff; min-width: 0; }
      .rp-ask-bar button { background: #111; color: #fff; border: 0; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; flex-shrink: 0; }

      .rp-shake { animation: rpShakeAnim 0.36s ease-in-out; }
      @keyframes rpShakeAnim { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-6px)} 75%{transform:translateX(6px)} }

      .rp-lock { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; background: linear-gradient(160deg,#1c1c1e,#3a3a3c); color: #fff; gap: 8px; }
      .rp-lock-time { font-size: 42px; font-weight: 700; }
      .rp-lock-tip { font-size: 12px; color: #ccc; }
    `);

    // ==================== 角色/世界书/记忆上下文 ====================
    function getActiveCharacter() {
      try {
        const d = ctx.data?.characters;
        if (d?.getActive) return d.getActive() || {};
        if (d?.current) return d.current() || {};
        const list = d?.list?.() || [];
        return list[0] || {};
      } catch (_) {
        return {};
      }
    }

    function getWorldbookText(char) {
      try {
        const wb = ctx.data?.worldbook || ctx.data?.lorebook || ctx.worldbook;
        let entries = [];
        if (wb?.getActiveEntries) entries = wb.getActiveEntries({ characterId: char.id, text: "" }) || [];
        else if (wb?.list) entries = wb.list() || [];
        else if (Array.isArray(wb)) entries = wb;
        return entries.slice(0, 16).map(e => {
          const title = e.title || e.name || e.key || "";
          const content = e.content || e.text || e.description || "";
          return title ? `${title}: ${content}` : content;
        }).filter(Boolean).join("\n");
      } catch (_) {
        return "";
      }
    }

    async function getMemoryText(char) {
      try {
        if (typeof ctx.memory?.getSummary === "function") return await ctx.memory.getSummary(char.id) || "";
        if (typeof ctx.memory?.get === "function") return await ctx.memory.get(char.id) || "";
        if (typeof ctx.data?.memory?.get === "function") return await ctx.data.memory.get(char.id) || "";
        if (typeof ctx.chat?.getMemory === "function") return await ctx.chat.getMemory() || "";
      } catch (_) {}
      return "";
    }

    function getRecentChatText(count) {
      try {
        const msgs = ctx.chat?.getRecentMessages?.(count) || ctx.chat?.messages || [];
        return msgs.slice(-count).map(m => {
          const role = m.role === "user" ? "用户" : phoneState.charName;
          return `${role}：${m.content || m.text || ""}`;
        }).join("\n");
      } catch (_) {
        return "";
      }
    }

    function clip(s, max = 3000) {
      s = String(s || "");
      return s.length > max ? s.slice(0, max) + "…" : s;
    }

    async function collectRichContext() {
      const char = getActiveCharacter();
      phoneState.charId = char.id || char.name || "default";
      phoneState.charName = char.name || "TA";

      const wbText = getWorldbookText(char);
      const memText = await getMemoryText(char);
      const recentText = getRecentChatText(Number(ctx.system.settings.get("recentMsgCount") || 20));

      const cardText = [
        `姓名：${phoneState.charName}`,
        char.description ? `描述：${char.description}` : "",
        char.persona ? `人设：${char.persona}` : "",
        char.personality ? `性格：${typeof char.personality === "string" ? char.personality : JSON.stringify(char.personality)}` : "",
        char.scenario ? `场景：${char.scenario}` : "",
        char.firstMessage ? `开场：${char.firstMessage}` : "",
        char.systemPrompt ? `角色系统提示：${char.systemPrompt}` : "",
        char.tags ? `标签：${Array.isArray(char.tags) ? char.tags.join("、") : char.tags}` : "",
      ].filter(Boolean).join("\n");

      const richText = clip([
        `【角色卡】\n${cardText}`,
        wbText ? `【世界书/设定】\n${wbText}` : "",
        memText ? `【长期记忆/记忆库】\n${memText}` : "",
        recentText ? `【近期聊天记录】\n${recentText}` : ""
      ].filter(Boolean).join("\n\n"), 4500);

      phoneState.region = detectRegionFallback(cardText + "\n" + wbText + "\n" + recentText, char);
      return { char, richText, recentText, cardText, wbText, memText };
    }

    function detectRegionFallback(text, char) {
      const s = `${text || ""} ${JSON.stringify(char || {})}`.toLowerCase();
      if (/韩国|首尔|釜山|济州|seoul|korea|korean|한국|서울|부산|kst/.test(s)) return "kr";
      if (/日本|东京|大阪|京都|japan|tokyo|osaka|kyoto|日本|にほん|jst/.test(s)) return "jp";
      if (/美国|纽约|洛杉矶|旧金山|西雅图|英国|伦敦|澳洲|悉尼|加拿大|多伦多|usa|united states|new york|london|uk|sydney|toronto|verizon|t-mobile|vodafone/.test(s)) return "west";
      if (/中国|北京|上海|广州|深圳|成都|杭州|china|beijing|shanghai/.test(s)) return "cn";
      return "neutral";
    }

    function regionRules(region) {
      switch (region) {
        case "kr":
          return "角色在韩国（或韩国生活圈）：运营商用 SKT/KT/LGU+，时区 KST，语言以韩语为主并自然夹杂中文/英文；KakaoTalk 是主聊天软件，桌面常见 Naver、Coupang、T-money、Instagram、YouTube、Melon 等；短信常见韩国银行/配送/运营商/认证，号码与格式符合韩国；照片/备忘录体现首尔街景、便利店、地铁、咖啡、韩元消费等。";
        case "jp":
          return "角色在日本：运营商用 docomo/SoftBank/au，时区 JST，语言以日语为主并可夹杂中文/英文；聊天可能用 LINE/KakaoTalk/iMessage，桌面常见 LINE、PayPay、Suica、Instagram、Amazon 等；短信/备忘录/照片符合日本生活、电车、便利店、日元消费。";
        case "west":
          return "角色在欧美/英语国家：运营商用 T-Mobile/Verizon/AT&T/Vodafone/O2 等当地真实运营商，时区按当地，语言以英语为主并夹杂中文；聊天用 WhatsApp/iMessage/KakaoTalk/Instagram，桌面常见 Uber、Amazon、Instagram、Venmo、YouTube 等；短信/照片/备忘录符合当地货币、地址、超市、天气与生活。";
        case "cn":
          return "角色在中国：运营商为中国移动/联通/电信，语言中文；聊天可用 KakaoTalk 但桌面也可有微信/支付宝/小红书/高德等；短信/照片/备忘录符合国内生活。";
        default:
          return "根据角色卡、世界书与聊天推断其所在地、语言、时区与运营商；手机内容必须符合该地区真实生活，不能乱用不属于当地的运营商/银行/快递/App。";
      }
    }

    function getStorageKey(charId) {
      return STORAGE_PREFIX + (charId || "default");
    }

    function loadSavedState(charId) {
      try {
        const raw = localStorage.getItem(getStorageKey(charId));
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    function savePhoneState() {
      if (!phoneState.snapshot) return;
      try {
        localStorage.setItem(getStorageKey(phoneState.charId), JSON.stringify({
          snapshot: phoneState.snapshot,
          region: phoneState.region,
          updatedAt: Date.now(),
          lastMemorySummary: phoneState.lastMemorySummary
        }));
      } catch (_) {}
    }

    async function writeCheckMemory(summaryText) {
      if (ctx.system.settings.get("writeMemory") === false) return;
      phoneState.lastMemorySummary = summaryText;
      try {
        if (typeof ctx.chat?.sendMessage === "function") {
          await ctx.chat.sendMessage({
            content: `[系统记忆] 用户查看了 ${phoneState.charName} 的手机。${summaryText}`,
            role: "system",
            type: "system"
          });
        } else if (typeof ctx.memory?.add === "function") {
          await ctx.memory.add({ characterId: phoneState.charId, content: summaryText });
        } else if (typeof ctx.chat?.addMemory === "function") {
          await ctx.chat.addMemory(summaryText);
        }
      } catch (_) {}
    }

    // ==================== 入口按钮 ====================
    ctx.ui.slot("chat.inputToolbar", (el) => {
      const btn = document.createElement("button");
      btn.className = "ui-btn ui-btn-outline";
      btn.style.cssText = "font-size: 12px; padding: 4px 10px; border-radius: 12px; margin: 4px 0;";
      btn.textContent = String(ctx.system.settings.get("btnLabel") || "📱 查TA手机");
      btn.onclick = () => openRequestModal();
      el.appendChild(btn);
      return () => btn.remove();
    });

    function openRequestModal() {
      ctx.ui.openModal((modalEl, { close }) => {
        modalEl.style.cssText = "padding: 16px; width: 300px; max-width: 88vw; background: var(--c-bg, #fff); border-radius: 16px; display: flex; flex-direction: column; gap: 10px;";
        modalEl.innerHTML = `
          <div style="font-weight: 700; font-size: 14px;">向 TA 申请查看手机</div>
          <div style="font-size: 12px; opacity: 0.7; line-height: 1.5;">TA 会根据所在地、人设、记忆和当前气氛决定；手机内容会符合 TA 真实生活地区。</div>
          <input id="req-reason" placeholder="申请理由（选填，如：手机借我看下）" style="border: 1px solid #ddd; border-radius: 8px; padding: 8px; font-size: 12px; width: 100%; box-sizing: border-box;" />
          <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 4px;">
            <button id="req-cancel" class="ui-btn ui-btn-ghost" style="padding: 6px 12px; font-size: 12px;">取消</button>
            <button id="req-confirm" class="ui-btn ui-btn-primary" style="padding: 6px 12px; font-size: 12px;">发送申请</button>
          </div>
        `;
        modalEl.querySelector("#req-cancel").onclick = close;
        modalEl.querySelector("#req-confirm").onclick = async () => {
          const reason = modalEl.querySelector("#req-reason").value.trim();
          close();
          await executeCheck(reason);
        };
      });
    }

    // ==================== 申请查看 ====================
    async function executeCheck(reason) {
      const { richText } = await collectRichContext();
      const toast = ctx.ui.toast("正在请求 TA 的手机…", { durationMs: 0 });
      const saved = loadSavedState(phoneState.charId);
      const rules = regionRules(phoneState.region);
      const presetMemory = saved?.lastMemorySummary || "无历史查看记录";

      try {
        let prompt;
        if (!saved || !saved.snapshot) {
          prompt = `你是 ${phoneState.charName}。用户申请查看你的手机，理由：“${reason || "没有说明"}”。
${richText}

${rules}

请判断是否同意：若最近在激烈争吵、被怀疑质问、气氛紧张，可能拒绝；否则可同意或嘴上嫌弃但同意。
如果同意，生成你手机的真实基础数据：
1. 桌面 App 必须符合你的所在地与生活：包含 KakaoTalk、相册、备忘录、信息、通讯录、设置，并加入 4~8 个当地真实常用 App（如 Naver/Coupang/T-money、LINE/PayPay/Suica、WhatsApp/Uber/Amazon 等）。
2. KakaoTalk 聊天列表不要只有两三个：包含亲友、普通朋友、同事/同学、不熟的人、群聊、官方账号，语言/名字/时间符合所在地。
3. 好友列表 8~14 人，关系层次真实。
4. 相册、备忘录、短信先设为 null，等用户点进去再生成。
只返回合法 JSON：
{
  "decision": "accept" 或 "reject",
  "dialogue": "对用户说的一句话（符合人设与情绪）",
  "rejectReason": "拒绝时的内心真实原因",
  "snapshot": {
    "statusBar": { "time": "19:20", "battery": 82, "carrier": "当地运营商", "network": "5G" },
    "device": {
      "model": "iPhone 15",
      "wallpaper": "linear-gradient(160deg,#1c2a3a,#3d4f63)",
      "region": "城市/国家",
      "timezone": "时区",
      "locale": "语言代码",
      "language": "主要语言",
      "currency": "当地货币"
    },
    "desktopApps": [
      { "id": "kkt", "name": "KakaoTalk", "emoji": "💬", "bg": "#FAE100", "color": "#3c1e1e", "type": "kkt", "badge": 0 },
      { "id": "photos", "name": "相册", "emoji": "🌸", "bg": "linear-gradient(135deg,#ffcc00,#ff9500,#ff2d55)", "type": "photos" },
      { "id": "notes", "name": "备忘录", "emoji": "📝", "bg": "#ffffff", "color": "#ffcc00", "type": "notes" },
      { "id": "sms", "name": "信息", "emoji": "💬", "bg": "#34c759", "type": "sms" },
      { "id": "contacts", "name": "通讯录", "emoji": "👥", "bg": "#f2f2f7", "color": "#555", "type": "contacts" },
      { "id": "settings", "name": "设置", "emoji": "⚙️", "bg": "#8e8e93", "type": "settings" },
      { "id": "local_app", "name": "当地真实App", "emoji": "🟢", "bg": "#03C75A", "type": "other", "appPrompt": "描述这个App里角色会看到什么内容" }
    ],
    "kakaoTalk": {
      "myName": "${phoneState.charName}",
      "chats": [
        { "title": "聊天对象/群名", "preview": "最新消息摘要", "date": "今天", "type": "user|system|account", "unread": 0, "messages": [ { "sender": "me|other", "text": "内容", "time": "10:00" } ] }
      ],
      "friends": [
        { "name": "好友名", "status": "状态签名", "relation": "密友|普通朋友|同事|同学|家人|不熟的人" }
      ]
    },
    "photos": null,
    "notes": null,
    "sms": null,
    "otherApps": {}
  }
}`;
        } else {
          prompt = `你是 ${phoneState.charName}。用户再次申请查看你的手机，理由：“${reason || "没有说明"}”。
${richText}

上次手机状态：
${clip(JSON.stringify(saved.snapshot), 3200)}
上次查看记忆：${presetMemory}

${rules}

请判断这次是否同意。如果同意，必须保留上次的所在地、运营商、语言、桌面 App、联系人和已生成内容，只做真实自然的微小变化：
- 时间、电量合理推进；
- 最多新增/修改 1~2 条 KakaoTalk 消息或未读状态；
- 不要整机大变样，不要换国家/语言/运营商；
- 如果上次查完后发生争吵或秘密被发现，角色可能心虚修改摘要、锁屏或拒绝。
只返回合法 JSON：
{
  "decision": "accept" 或 "reject",
  "dialogue": "对用户说的一句话",
  "rejectReason": "拒绝内心原因",
  "snapshot": { 完整更新后的手机状态，结构与首次相同 }
}`;
        }

        const resp = await ctx.ai.chat({
          prompt,
          system: `你是高度写实的手机环境与角色生活模拟引擎。必须严格遵守角色卡、世界书、记忆、近期聊天与现实地理/时区/语言/运营商/App生态。${rules} 只输出合法 JSON。`
        });
        toast.close();

        const parsed = safeParseJson(resp);
        if (!parsed) {
          if (saved?.snapshot) {
            openPhoneModal(normalizeSnapshot(saved.snapshot, phoneState.charName), "……行吧，还是之前那样。");
          } else {
            ctx.ui.toast("生成失败，请重试", { durationMs: 2500 });
          }
          return;
        }

        if (parsed.decision === "reject") {
          await writeCheckMemory(`申请查看手机被拒绝，原因：${parsed.rejectReason || parsed.dialogue || "心情不好"}`);
          ctx.ui.toast(`${phoneState.charName} 拒绝了：“${parsed.dialogue || "不想给你看。"}”`, { durationMs: 4000 });
          return;
        }

        const snap = normalizeSnapshot(parsed.snapshot || saved?.snapshot || fallbackSnapshot(phoneState.charName, phoneState.region), phoneState.charName);
        openPhoneModal(snap, parsed.dialogue);
      } catch (err) {
        toast.close();
        ctx.ui.toast("申请生成超时或失败，请检查 API 配置", { durationMs: 3000 });
      }
    }

    // ==================== 规范化快照 ====================
    function normalizeSnapshot(snap, charName) {
      const base = fallbackSnapshot(charName, phoneState.region);
      snap = snap || {};

      snap.statusBar = Object.assign({}, base.statusBar, snap.statusBar || {});
      if (!snap.statusBar.carrier) snap.statusBar.carrier = base.statusBar.carrier;
      if (!snap.statusBar.network) snap.statusBar.network = "5G";

      snap.device = Object.assign({}, base.device, snap.device || {});
      snap.kakaoTalk = Object.assign({}, base.kakaoTalk, snap.kakaoTalk || {});
      if (!Array.isArray(snap.kakaoTalk.chats) || !snap.kakaoTalk.chats.length) snap.kakaoTalk.chats = base.kakaoTalk.chats;
      if (!Array.isArray(snap.kakaoTalk.friends) || !snap.kakaoTalk.friends.length) snap.kakaoTalk.friends = base.kakaoTalk.friends;

      if (snap.photos === undefined) snap.photos = null;
      if (snap.notes === undefined) snap.notes = null;
      if (snap.sms === undefined) snap.sms = null;
      if (!snap.otherApps || typeof snap.otherApps !== "object") snap.otherApps = {};

      if (!Array.isArray(snap.desktopApps) || !snap.desktopApps.length) {
        snap.desktopApps = base.desktopApps;
      } else {
        snap.desktopApps = snap.desktopApps.map((app, idx) => ({
          id: app.id || `app_${idx}`,
          name: app.name || "App",
          emoji: app.emoji || "📱",
          bg: safeBg(app.bg, "#007aff"),
          color: app.color || "#fff",
          type: app.type || "other",
          badge: Number(app.badge || 0),
          appPrompt: app.appPrompt || ""
        }));
        ensureCoreApps(snap.desktopApps, base.desktopApps);
      }

      return snap;
    }

    function ensureCoreApps(apps, baseApps) {
      const needTypes = ["kkt", "photos", "notes", "sms", "contacts", "settings"];
      for (const t of needTypes) {
        if (!apps.some(a => a.type === t)) {
          const b = baseApps.find(x => x.type === t);
          if (b) apps.push(b);
        }
      }
    }

    // ==================== 打开手机 ====================
    function openPhoneModal(snapshot, introDialogue) {
      phoneState.snapshot = snapshot;
      phoneState.app = "home";
      phoneState.kktTab = "chats";
      phoneState.activeChat = null;
      phoneState.activeNote = null;
      phoneState.activeOtherApp = null;
      phoneState.loadingKey = null;
      phoneState.isOpen = true;

      ctx.ui.openModal((modalEl, { close }) => {
        const wrappedClose = () => {
          if (phoneState.isOpen && phoneState.snapshot) {
            phoneState.isOpen = false;
            savePhoneState();
            const snap = phoneState.snapshot;
            const kkt = snap.kakaoTalk || {};
            const summary = `地区：${snap.device?.region || "未知"}，运营商：${snap.statusBar?.carrier || "未知"}；查看了 KakaoTalk（${(kkt.chats || []).length} 个对话、${(kkt.friends || []).length} 位好友）；相册${snap.photos ? snap.photos.length + "张" : "未点开"}，备忘录${snap.notes ? snap.notes.length + "条" : "未点开"}，短信${snap.sms ? snap.sms.length + "条" : "未点开"}。`;
            writeCheckMemory(summary);
          }
          close();
        };

        phoneState.closeFn = wrappedClose;
        phoneState.container = modalEl;
        modalEl.style.cssText = "padding: 8px 0 0; width: auto; max-width: 96vw; background: transparent; border: none; box-shadow: none; overflow: visible;";
        if (introDialogue) ctx.ui.toast(`${phoneState.charName}：“${introDialogue}”`, { durationMs: 3200 });
        renderPhone();
      });
    }

    // ==================== 主渲染 ====================
    function renderPhone() {
      const el = phoneState.container;
      if (!el || !phoneState.snapshot) return;

      const snap = phoneState.snapshot;
      const sb = snap.statusBar || { time: "19:20", battery: 82, carrier: "", network: "5G" };
      const isDarkTop = phoneState.app === "home" || phoneState.app === "locked";

      let bodyHtml = "";
      let showAskBar = false;

      if (phoneState.app === "locked") {
        bodyHtml = `
          <div class="rp-lock">
            <div class="rp-lock-time">${esc(sb.time)}</div>
            <div class="rp-lock-tip">${esc(phoneState.charName)} 锁屏了</div>
            <button id="rp-unlock" style="margin-top:8px;padding:7px 14px;border-radius:9px;border:0;background:#333;color:#fff;font-size:12px;">试探解锁</button>
          </div>`;
      } else if (phoneState.app === "home") {
        bodyHtml = renderHome(snap);
      } else if (phoneState.app === "kkt") {
        bodyHtml = renderKKT(snap);
        showAskBar = true;
      } else if (phoneState.app === "photos") {
        bodyHtml = renderPhotosApp(snap);
        showAskBar = true;
      } else if (phoneState.app === "notes") {
        bodyHtml = renderNotesApp(snap);
        showAskBar = true;
      } else if (phoneState.app === "sms") {
        bodyHtml = renderSmsApp(snap);
        showAskBar = true;
      } else if (phoneState.app === "contacts") {
        bodyHtml = renderContactsApp(snap);
      } else if (phoneState.app === "settings") {
        bodyHtml = renderSettingsApp(snap);
      } else if (phoneState.app === "other" && phoneState.activeOtherApp) {
        bodyHtml = renderOtherApp(snap, phoneState.activeOtherApp);
        showAskBar = true;
      }

      const carrierText = [sb.carrier, sb.network].filter(Boolean).join(" ") || "5G";

      el.innerHTML = `
        <div class="rp-wrap">
          <button id="rp-close-phone" class="rp-close-fab">收起手机 ✕</button>
          <div class="rp-phone" id="rp-phone-shell">
            <div class="rp-screen">
              <div class="rp-island"></div>
              <div class="rp-status ${isDarkTop ? "dark" : ""}">
                <span>${esc(sb.time)}</span>
                <span>▂▄▆ ${esc(carrierText)} ▰ ${esc(sb.battery)}%</span>
              </div>
              <div class="rp-body">${bodyHtml}</div>
              ${showAskBar ? `
                <div class="rp-ask-bar">
                  <input id="rp-ask-input" placeholder="边看边问 / 质疑（如：这人是谁？）" />
                  <button id="rp-ask-btn">发送</button>
                </div>` : ""}
              <div class="rp-home-indicator ${isDarkTop ? "dark" : ""}" id="rp-home-bar"></div>
            </div>
          </div>
        </div>
      `;

      bindPhoneEvents();
    }

    // ==================== 桌面 ====================
    function renderHome(snap) {
      const apps = snap.desktopApps || [];
      const kktUnread = (snap.kakaoTalk?.chats || []).filter(c => c.unread).length;
      const gridApps = apps.slice(0, Math.max(8, apps.length - 4));
      const dockApps = apps.slice(-4);

      const renderApp = (app) => {
        let badge = Number(app.badge || 0);
        if (app.type === "kkt" && kktUnread) badge = Math.max(badge, kktUnread);
        return `
          <div class="rp-app" data-open-app-id="${esc(app.id)}">
            <div class="rp-app-icon" style="background:${safeBg(app.bg, "#007aff")};color:${esc(app.color || "#fff")};${app.type === 'kkt' ? 'font-weight:800;font-size:13px;' : ''}">
              ${app.type === "kkt" ? "TALK" : esc(app.emoji || "📱")}
              ${badge ? `<span class="rp-badge">${badge}</span>` : ""}
            </div>
            <span>${esc(app.name)}</span>
          </div>`;
      };

      return `
        <div class="rp-home" style="background:${safeWallpaper(snap.device?.wallpaper)};">
          <div class="rp-home-grid">${gridApps.map(renderApp).join("")}</div>
          <div class="rp-dock">${dockApps.map(renderApp).join("")}</div>
        </div>`;
    }

    // ==================== KakaoTalk ====================
    function renderKKT(snap) {
      const kkt = snap.kakaoTalk || {};
      if (phoneState.activeChat) {
        const c = phoneState.activeChat;
        const msgs = Array.isArray(c.messages) ? c.messages : [];
        return `
          <div class="kkt-detail">
            <div class="kkt-detail-header">
              <button class="rp-back" id="kkt-back-chat">‹</button>
              <span>${esc(c.title)}</span>
            </div>
            <div class="kkt-detail-body">
              ${msgs.map(m => `
                <div>
                  <div class="kkt-msg ${m.sender === "me" ? "me" : "other"}">${esc(m.text)}</div>
                  ${m.time ? `<div class="kkt-msg-time" style="text-align:${m.sender === "me" ? "right" : "left"};">${esc(m.time)}</div>` : ""}
                </div>`).join("") || `<div style="text-align:center;color:#6b7c8c;font-size:12px;margin-top:20px;">暂无消息</div>`}
            </div>
          </div>`;
      }

      if (phoneState.kktTab === "chats") {
        const chats = kkt.chats || [];
        return `
          <div class="rp-app-header">
            <button class="rp-back blue" id="rp-go-home">桌面</button>
            <span style="margin-left:auto;font-size:16px;">🔍 &nbsp;➕ &nbsp;⚙️</span>
          </div>
          <div class="rp-scroll">
            <div class="kkt-header"><h1>聊天</h1></div>
            <div class="kkt-filter"><span class="kkt-pill active">全部</span><span class="kkt-pill">💬</span><span class="kkt-pill">☰</span></div>
            ${chats.map((c, i) => `
              <div class="kkt-row" data-kkt-chat="${i}">
                <div class="kkt-icon">
                  ${c.type === "account" ? "👤" : `<span style="background:#3c1e1e;color:#FAE100;padding:2px 4px;border-radius:4px;font-size:9px;">TALK</span>`}
                </div>
                <div style="min-width:0;flex:1;">
                  <div class="kkt-title">${esc(c.title)}</div>
                  <div class="kkt-sub">${esc(c.preview)}</div>
                </div>
                <div class="kkt-date">${esc(c.date || "")}</div>
              </div>`).join("")}
          </div>
          ${renderKKTBottomNav()}`;
      }

      const friends = kkt.friends || [];
      return `
        <div class="rp-app-header">
          <button class="rp-back blue" id="rp-go-home">桌面</button>
          <span style="margin-left:auto;font-size:16px;">🔍 &nbsp;👤+ &nbsp;⚙️</span>
        </div>
        <div class="rp-scroll">
          <div class="kkt-header"><h1>好友</h1></div>
          <div class="kkt-profile">
            <div class="kkt-avatar" style="border-radius:13px;">🧍</div>
            <div class="kkt-title" style="font-size:16px;">${esc(kkt.myName || phoneState.charName)}</div>
            <span class="kkt-profile-btn">Profile +</span>
          </div>
          <div class="kkt-section"><span>更新的个人资料</span><span>⌃</span></div>
          <div class="kkt-row"><div class="kkt-avatar" style="border-radius:13px;">🧍</div><div class="kkt-title">更新我的个人资料</div><span style="margin-left:auto;color:#c7c7cc;">›</span></div>
          <div class="kkt-section"><span>Channel</span><span>⌃</span></div>
          <div class="kkt-row"><div class="kkt-icon"><span style="background:#111;color:#FAE100;padding:2px 4px;border-radius:5px;font-size:9px;">Ch</span></div><div class="kkt-title">Channel</div><span style="margin-left:auto;color:#c7c7cc;">›</span></div>
          <div class="kkt-section"><span>好友 ${friends.length}</span><span>⌃</span></div>
          ${friends.map(f => `
            <div class="kkt-row">
              <div class="kkt-avatar">🙂</div>
              <div style="min-width:0;">
                <div class="kkt-title">${esc(f.name)}${f.relation ? `<span style="font-size:10px;color:#8e8e93;font-weight:400;"> · ${esc(f.relation)}</span>` : ""}</div>
                <div class="kkt-sub">${esc(f.status || "")}</div>
              </div>
            </div>`).join("")}
          <div class="kkt-section"><span>通讯录好友</span><span>⌃</span></div>
          <div class="kkt-row"><div class="kkt-avatar" style="border-radius:12px;background:#4a4a4f;color:#fff;">✉️</div><div class="kkt-title">邀请好友加入 KakaoTalk</div><span style="margin-left:auto;color:#c7c7cc;">›</span></div>
        </div>
        ${renderKKTBottomNav()}`;
    }

    function renderKKTBottomNav() {
      return `
        <div class="kkt-bottom-nav">
          <button class="${phoneState.kktTab === "friends" ? "active" : ""}" data-kkt-tab="friends">👤</button>
          <button class="${phoneState.kktTab === "chats" ? "active" : ""}" data-kkt-tab="chats">💬</button>
          <button>📞</button>
          <button>•••</button>
        </div>`;
    }

    // ==================== 相册 ====================
    function renderPhotosApp(snap) {
      if (snap.photos === null) {
        if (phoneState.loadingKey !== "photos") triggerAppGeneration("photos");
        return `
          <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>相册</span></div>
          <div class="rp-loading"><div class="rp-spinner"></div><div>正在读取相册内容…</div></div>`;
      }
      const photos = snap.photos || [];
      return `
        <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>相册 (${photos.length})</span></div>
        <div class="rp-scroll">
          <div class="rp-photo-grid">
            ${photos.map(p => `
              <div class="rp-photo-cell" style="background:${safeBg(p.color, "#d8d8dc")};">
                <span>${esc(p.emoji || "🖼️")}</span>
                <div class="rp-photo-caption">${esc(p.caption || p.title || "")}</div>
              </div>`).join("")}
          </div>
        </div>`;
    }

    // ==================== 备忘录 ====================
    function renderNotesApp(snap) {
      if (snap.notes === null) {
        if (phoneState.loadingKey !== "notes") triggerAppGeneration("notes");
        return `
          <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>备忘录</span></div>
          <div class="rp-loading"><div class="rp-spinner"></div><div>正在加载备忘录…</div></div>`;
      }
      const notes = snap.notes || [];
      if (phoneState.activeNote) {
        const n = phoneState.activeNote;
        return `
          <div class="rp-app-header"><button class="rp-back" id="rp-back-notes">‹</button><span>${esc(n.title)}</span></div>
          <div class="rp-scroll"><div class="rp-note-detail">${esc(n.content)}</div></div>`;
      }
      return `
        <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>备忘录</span></div>
        <div class="rp-scroll">
          ${notes.map((n, i) => `
            <div class="rp-note-item" data-note-idx="${i}">
              <div class="rp-note-title">${esc(n.title)}</div>
              <div class="rp-note-sub">${esc((n.content || "").replace(/\n/g, " ").slice(0, 42))}</div>
            </div>`).join("")}
        </div>`;
    }

    // ==================== 短信 ====================
    function renderSmsApp(snap) {
      if (snap.sms === null) {
        if (phoneState.loadingKey !== "sms") triggerAppGeneration("sms");
        return `
          <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>信息</span></div>
          <div class="rp-loading"><div class="rp-spinner"></div><div>正在同步短信…</div></div>`;
      }
      const sms = snap.sms || [];
      return `
        <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>信息</span></div>
        <div class="rp-scroll">
          ${sms.map(s => `
            <div class="rp-sms-item">
              <div class="rp-sms-head"><span>${esc(s.from)}</span><span class="rp-sms-time">${esc(s.time || "")}</span></div>
              <div class="rp-sms-text">${esc(s.text)}</div>
            </div>`).join("")}
        </div>`;
    }

    // ==================== 通讯录 / 设置 ====================
    function renderContactsApp(snap) {
      const friends = snap.kakaoTalk?.friends || [];
      return `
        <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>通讯录</span></div>
        <div class="rp-scroll">
          ${friends.map(f => `
            <div class="kkt-row">
              <div class="kkt-avatar">🙂</div>
              <div>
                <div class="kkt-title">${esc(f.name)}</div>
                <div class="kkt-sub">${esc(f.relation || "联系人")} · ${esc(f.status || "")}</div>
              </div>
            </div>`).join("")}
        </div>`;
    }

    function renderSettingsApp(snap) {
      const sb = snap.statusBar || {};
      const dev = snap.device || {};
      return `
        <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>设置</span></div>
        <div class="rp-scroll">
          <div class="rp-note-item"><div class="rp-note-title">机主</div><div class="rp-note-sub">${esc(phoneState.charName)}</div></div>
          <div class="rp-note-item"><div class="rp-note-title">机型</div><div class="rp-note-sub">${esc(dev.model || "iPhone")}</div></div>
          <div class="rp-note-item"><div class="rp-note-title">地区 / 时区</div><div class="rp-note-sub">${esc(dev.region || "未知")} · ${esc(dev.timezone || "")}</div></div>
          <div class="rp-note-item"><div class="rp-note-title">语言</div><div class="rp-note-sub">${esc(dev.language || "未知")} (${esc(dev.locale || "")})</div></div>
          <div class="rp-note-item"><div class="rp-note-title">运营商</div><div class="rp-note-sub">${esc(sb.carrier || "未知")} · ${esc(sb.network || "5G")}</div></div>
          <div class="rp-note-item"><div class="rp-note-title">电量</div><div class="rp-note-sub">${esc(sb.battery)}%</div></div>
          <div class="rp-note-item"><div class="rp-note-title">KakaoTalk 账号</div><div class="rp-note-sub">${esc(snap.kakaoTalk?.myName || phoneState.charName)}</div></div>
        </div>`;
    }

    // ==================== 其他本地 App（按需生成） ====================
    function renderOtherApp(snap, app) {
      const key = "other:" + app.id;
      const data = snap.otherApps?.[app.id];
      if (!data) {
        if (phoneState.loadingKey !== key) triggerOtherAppGeneration(app);
        return `
          <div class="rp-app-header"><button class="rp-back" id="rp-go-home">‹</button><span>${esc(app.name)}</span></div>
          <div class="rp-loading"><div class="rp-spinner"></div><div>正在打开 ${esc(app.name)}…</div></div>`;
      }

      const sections = Array.isArray(data.sections) ? data.sections : [];
      return `
        <div class="rp-app-header">
          <button class="rp-back" id="rp-go-home">‹</button>
          <span>${esc(data.appTitle || app.name)}</span>
        </div>
        <div class="rp-scroll">
          ${sections.map(sec => `
            <div class="rp-other-card">
              ${sec.heading ? `<div class="rp-other-heading">${esc(sec.heading)}</div>` : ""}
              ${(sec.items || []).map(it => `
                <div class="rp-other-item">
                  <div class="rp-other-emoji" style="background:${safeBg(it.color, "#f2f2f7")};">${esc(it.emoji || "📌")}</div>
                  <div style="min-width:0;flex:1;">
                    <div class="rp-other-title">${esc(it.title || "")}</div>
                    <div class="rp-other-sub">${esc(it.subtitle || "")}</div>
                  </div>
                  ${it.meta ? `<div class="rp-other-meta">${esc(it.meta)}</div>` : ""}
                </div>`).join("")}
            </div>`).join("")}
        </div>`;
    }

    // ==================== 按需生成相册/备忘录/短信 ====================
    async function triggerAppGeneration(appName) {
      if (phoneState.loadingKey) return;
      phoneState.loadingKey = appName;

      const snap = phoneState.snapshot;
      const { richText } = await collectRichContext();
      const rules = regionRules(phoneState.region);
      const labels = { photos: "相册", notes: "备忘录", sms: "信息/短信" };

      try {
        const prompt = `你是 ${phoneState.charName} 的手机数据生成器。用户正在翻看你的手机，刚点开了「${labels[appName]}」。
${richText}

手机当前状态：
- 地区：${snap.device?.region || ""}，时区：${snap.device?.timezone || ""}，语言：${snap.device?.language || ""}，货币：${snap.device?.currency || ""}
- 运营商：${snap.statusBar?.carrier || ""}
- 已有 KakaoTalk 好友：${JSON.stringify((snap.kakaoTalk?.friends || []).slice(0, 12).map(f => `${f.name}(${f.relation || ""})`))}
- 已有聊天：${JSON.stringify((snap.kakaoTalk?.chats || []).slice(0, 8).map(c => c.title))}

${rules}

请生成符合该角色所在地真实生活的「${labels[appName]}」内容，只返回合法 JSON：
${appName === "photos"
  ? `{"photos":[{"title":"照片标题","caption":"简短描述","emoji":"🌸","color":"#d8cfc4","date":"3天前"}]}（6~9 张；要符合当地街景、食物、自拍、便利店、车票、聊天截图等；文字可当地语言/中文）`
  : appName === "notes"
  ? `{"notes":[{"title":"标题","content":"正文内容"}]}（4~6 条；符合角色生活、语言、当地地址/货币/待办/心事/密码提示等）`
  : `{"sms":[{"from":"发件人","text":"短信内容","time":"今天 10:20"}]}（5~8 条；必须使用当地运营商/银行/快递/外卖/朋友/验证码等真实格式和语言，不要乱用其他国家）`}`;

        const resp = await ctx.ai.chat({
          prompt,
          system: `只输出合法 JSON。必须符合角色所在地与语言。${rules}`
        });
        const parsed = safeParseJson(resp) || {};

        if (appName === "photos") snap.photos = Array.isArray(parsed.photos) ? parsed.photos : fallbackPhotos(phoneState.region);
        if (appName === "notes") snap.notes = Array.isArray(parsed.notes) ? parsed.notes : fallbackNotes(phoneState.region);
        if (appName === "sms") snap.sms = Array.isArray(parsed.sms) ? parsed.sms : fallbackSms(phoneState.region);

        savePhoneState();
      } catch (_) {
        if (appName === "photos") snap.photos = fallbackPhotos(phoneState.region);
        if (appName === "notes") snap.notes = fallbackNotes(phoneState.region);
        if (appName === "sms") snap.sms = fallbackSms(phoneState.region);
      } finally {
        phoneState.loadingKey = null;
        if (phoneState.isOpen) renderPhone();
      }
    }

    // ==================== 其他 App 按需生成 ====================
    async function triggerOtherAppGeneration(app) {
      const key = "other:" + app.id;
      if (phoneState.loadingKey) return;
      phoneState.loadingKey = key;

      const snap = phoneState.snapshot;
      const { richText } = await collectRichContext();
      const rules = regionRules(phoneState.region);

      try {
        const prompt = `你是 ${phoneState.charName} 的手机数据生成器。用户点开了你手机里的「${app.name}」。
App 描述/类型：${app.appPrompt || app.name}
${richText}

当前手机信息：地区 ${snap.device?.region || ""}，语言 ${snap.device?.language || ""}，运营商 ${snap.statusBar?.carrier || ""}。
${rules}

请生成这个 App 里角色真实会看到的内容（符合所在地、人设、近期剧情），只返回合法 JSON：
{
  "appTitle": "${app.name}",
  "sections": [
    {
      "heading": "分组/栏目名",
      "items": [
        { "title": "条目标题", "subtitle": "摘要/内容", "meta": "时间/金额/角标", "emoji": "📌", "color": "#eef2f7" }
      ]
    }
  ]
}`;

        const resp = await ctx.ai.chat({
          prompt,
          system: `只输出合法 JSON。内容必须符合角色所在地的真实 App 生态与语言。${rules}`
        });
        const parsed = safeParseJson(resp);
        if (parsed) snap.otherApps[app.id] = parsed;
        else snap.otherApps[app.id] = fallbackOtherApp(app, phoneState.region);

        savePhoneState();
      } catch (_) {
        snap.otherApps[app.id] = fallbackOtherApp(app, phoneState.region);
      } finally {
        phoneState.loadingKey = null;
        if (phoneState.isOpen) renderPhone();
      }
    }

    // ==================== 边看边问 / 质疑 ====================
    async function triggerAsk(text) {
      if (!text || !phoneState.snapshot) return;

      if (ctx.system.settings.get("allowShake") !== false) {
        const shell = phoneState.container?.querySelector("#rp-phone-shell");
        if (shell) {
          shell.classList.add("rp-shake");
          setTimeout(() => shell.classList.remove("rp-shake"), 380);
        }
      }

      const snap = phoneState.snapshot;
      const { richText } = await collectRichContext();
      const rules = regionRules(phoneState.region);
      const currentContext = phoneState.activeChat
        ? `正在看与「${phoneState.activeChat.title}」的 KakaoTalk 聊天记录`
        : phoneState.app === "other" && phoneState.activeOtherApp
        ? `正在看 ${phoneState.activeOtherApp.name}`
        : `正在看手机 ${phoneState.app} 界面`;

      ctx.ui.toast(`${phoneState.charName} 正在回应…`, { durationMs: 1200 });

      try {
        const prompt = `你是 ${phoneState.charName}。用户正在查看你的手机（${currentContext}），并问你/对你说：“${text}”。
${richText}

手机当前信息：
- 地区：${snap.device?.region || ""}，时区：${snap.device?.timezone || ""}，语言：${snap.device?.language || ""}
- 当前屏幕数据：${clip(JSON.stringify({
          app: phoneState.app,
          kktTab: phoneState.kktTab,
          activeChat: phoneState.activeChat,
          chats: (snap.kakaoTalk?.chats || []).slice(0, 5),
          friends: (snap.kakaoTalk?.friends || []).slice(0, 8)
        }), 2200)}
${rules}

请根据人设、记忆和所在地语言习惯判断用户是随口问还是质疑，自然回复一句话（可解释、敷衍、心虚、反问、生气、用当地语言口癖）。
若非常心虚/被戳穿，可把 phoneAction 设为 "lock"（锁屏）或 "none"。
只返回合法 JSON：
{"reply":"对用户说的话","phoneAction":"none|lock"}`;

        const resp = await ctx.ai.chat({ prompt, system: `只返回合法 JSON。${rules}` });
        const parsed = safeParseJson(resp) || { reply: String(resp || "").trim(), phoneAction: "none" };

        if (parsed.reply) {
          ctx.ui.toast(`${phoneState.charName}：“${parsed.reply}”`, { durationMs: 3800 });
          try {
            if (typeof ctx.chat?.sendMessage === "function") {
              await ctx.chat.sendMessage({ content: parsed.reply, role: "assistant" });
            }
          } catch (_) {}
        }

        if (parsed.phoneAction === "lock") {
          phoneState.app = "locked";
          renderPhone();
        }
      } catch (_) {
        ctx.ui.toast(`${phoneState.charName}：“……你问这个干嘛？”`, { durationMs: 3000 });
      }
    }

    // ==================== 事件绑定 ====================
    function bindPhoneEvents() {
      const el = phoneState.container;
      if (!el) return;
      const q = (s) => el.querySelector(s);

      if (q("#rp-close-phone")) {
        q("#rp-close-phone").onclick = () => phoneState.closeFn?.();
      }
      if (q("#rp-go-home")) {
        q("#rp-go-home").onclick = goHome;
      }
      if (q("#rp-home-bar")) {
        q("#rp-home-bar").onclick = goHome;
      }
      if (q("#rp-unlock")) {
        q("#rp-unlock").onclick = () => { phoneState.app = "kkt"; renderPhone(); };
      }

      el.querySelectorAll("[data-open-app-id]").forEach(node => {
        node.onclick = () => {
          const appId = node.dataset.openAppId;
          const app = (phoneState.snapshot.desktopApps || []).find(a => a.id === appId);
          if (!app) return;

          if (app.type === "kkt" || app.type === "photos" || app.type === "notes" ||
              app.type === "sms" || app.type === "contacts" || app.type === "settings") {
            phoneState.app = app.type;
            phoneState.activeChat = null;
            phoneState.activeNote = null;
            phoneState.activeOtherApp = null;
            renderPhone();
          } else {
            phoneState.app = "other";
            phoneState.activeOtherApp = app;
            phoneState.activeChat = null;
            phoneState.activeNote = null;
            renderPhone();
          }
        };
      });

      el.querySelectorAll("[data-kkt-tab]").forEach(btn => {
        btn.onclick = () => {
          phoneState.kktTab = btn.dataset.kktTab;
          phoneState.activeChat = null;
          phoneState.app = "kkt";
          renderPhone();
        };
      });

      el.querySelectorAll("[data-kkt-chat]").forEach(row => {
        row.onclick = () => {
          const idx = Number(row.dataset.kktChat);
          phoneState.activeChat = phoneState.snapshot.kakaoTalk.chats[idx];
          renderPhone();
        };
      });

      if (q("#kkt-back-chat")) {
        q("#kkt-back-chat").onclick = () => {
          phoneState.activeChat = null;
          renderPhone();
        };
      }

      el.querySelectorAll("[data-note-idx]").forEach(row => {
        row.onclick = () => {
          const idx = Number(row.dataset.noteIdx);
          phoneState.activeNote = phoneState.snapshot.notes[idx];
          renderPhone();
        };
      });

      if (q("#rp-back-notes")) {
        q("#rp-back-notes").onclick = () => {
          phoneState.activeNote = null;
          renderPhone();
        };
      }

      if (q("#rp-ask-btn")) {
        q("#rp-ask-btn").onclick = () => {
          const input = q("#rp-ask-input");
          const val = input.value.trim();
          if (val) {
            input.value = "";
            triggerAsk(val);
          }
        };
      }
      if (q("#rp-ask-input")) {
        q("#rp-ask-input").onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            q("#rp-ask-btn")?.click();
          }
        };
      }

      function goHome() {
        phoneState.app = "home";
        phoneState.activeChat = null;
        phoneState.activeNote = null;
        phoneState.activeOtherApp = null;
        renderPhone();
      }
    }

    // ==================== 工具与地区兜底 ====================
    function safeParseJson(raw) {
      if (typeof raw !== "string") return raw;
      let s = raw.trim().replace(/^```json/i, "").replace(/^```/i, "").replace(/```$/i, "").trim();
      const a = s.indexOf("{"), b = s.lastIndexOf("}");
      if (a >= 0 && b > a) s = s.slice(a, b + 1);
      try { return JSON.parse(s); } catch (_) { return null; }
    }

    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[c]));
    }

    function safeBg(v, fallback) {
      const s = String(v || "").trim();
      if (!s) return fallback;
      if (/^(#|rgb|rgba|hsl|hsla|linear-gradient|radial-gradient)/i.test(s)) return s;
      if (/^[a-z]+$/i.test(s)) return s;
      return fallback;
    }

    function safeWallpaper(v) {
      const s = String(v || "").trim();
      if (!s) return "linear-gradient(160deg,#1c2a3a,#3d4f63)";
      if (/^(#|rgb|rgba|hsl|hsla|linear-gradient|radial-gradient)/i.test(s)) return s;
      return "linear-gradient(160deg,#1c2a3a,#3d4f63)";
    }

    function defaultDesktopApps(region) {
      const core = [
        { id: "kkt", name: "KakaoTalk", emoji: "💬", bg: "#FAE100", color: "#3c1e1e", type: "kkt", badge: 0 },
        { id: "photos", name: "相册", emoji: "🌸", bg: "linear-gradient(135deg,#ffcc00,#ff9500,#ff2d55)", type: "photos" },
        { id: "notes", name: "备忘录", emoji: "📝", bg: "#ffffff", color: "#ffcc00", type: "notes" },
        { id: "sms", name: "信息", emoji: "💬", bg: "#34c759", type: "sms" },
        { id: "contacts", name: "通讯录", emoji: "👥", bg: "#f2f2f7", color: "#555", type: "contacts" },
        { id: "settings", name: "设置", emoji: "⚙️", bg: "#8e8e93", type: "settings" }
      ];

      const extras = {
        kr: [
          { id: "naver", name: "Naver", emoji: "🟢", bg: "#03C75A", type: "other", appPrompt: "韩国门户/新闻/搜索，内容符合角色近期生活" },
          { id: "coupang", name: "Coupang", emoji: "🛒", bg: "#E52528", type: "other", appPrompt: "韩国购物/配送订单与商品推荐" },
          { id: "tmoney", name: "T-money", emoji: "🚇", bg: "#1E88E5", type: "other", appPrompt: "韩国交通卡余额、地铁公交记录与充值记录" },
          { id: "insta", name: "Instagram", emoji: "📸", bg: "linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)", type: "other", appPrompt: "角色日常照片、私信/限时动态摘要" }
        ],
        jp: [
          { id: "line", name: "LINE", emoji: "💬", bg: "#06C755", type: "other", appPrompt: "日本常用聊天/动态/通知内容" },
          { id: "paypay", name: "PayPay", emoji: "💴", bg: "#FF0033", type: "other", appPrompt: "日本移动支付账单/优惠/余额" },
          { id: "suica", name: "Suica", emoji: "🚃", bg: "#2E7D32", type: "other", appPrompt: "日本交通卡余额、乘车记录" },
          { id: "insta", name: "Instagram", emoji: "📸", bg: "linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)", type: "other", appPrompt: "日本生活照片与动态摘要" }
        ],
        west: [
          { id: "whatsapp", name: "WhatsApp", emoji: "💬", bg: "#25D366", type: "other", appPrompt: "当地朋友/工作聊天摘要" },
          { id: "uber", name: "Uber", emoji: "🚗", bg: "#000000", type: "other", appPrompt: "当地行程/打车记录/外卖订单" },
          { id: "insta", name: "Instagram", emoji: "📸", bg: "linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)", type: "other", appPrompt: "当地生活动态与私信摘要" },
          { id: "amazon", name: "Amazon", emoji: "📦", bg: "#FF9900", color: "#111", type: "other", appPrompt: "当地购物订单、配送进度、推荐" }
        ],
        cn: [
          { id: "wechat", name: "微信", emoji: "💬", bg: "#07C160", type: "other", appPrompt: "微信聊天/朋友圈/支付摘要" },
          { id: "alipay", name: "支付宝", emoji: "💰", bg: "#1677FF", type: "other", appPrompt: "账单、出行、生活缴费摘要" },
          { id: "xhs", name: "小红书", emoji: "📕", bg: "#FF2442", type: "other", appPrompt: "浏览收藏/笔记摘要" },
          { id: "amap", name: "高德地图", emoji: "🗺️", bg: "#0091FF", type: "other", appPrompt: "常去地点/路线/打车记录" }
        ],
        neutral: [
          { id: "browser", name: "浏览器", emoji: "🧭", bg: "#007aff", type: "other", appPrompt: "最近浏览记录与收藏" },
          { id: "music", name: "音乐", emoji: "🎵", bg: "#5e5ce6", type: "other", appPrompt: "最近播放与歌单" },
          { id: "insta", name: "Instagram", emoji: "📸", bg: "linear-gradient(135deg,#833ab4,#fd1d1d,#fcb045)", type: "other", appPrompt: "社交动态摘要" }
        ]
      };

      return core.concat(extras[region] || extras.neutral);
    }

    function fallbackSnapshot(name, region) {
      const apps = defaultDesktopApps(region);
      if (region === "kr") {
        return {
          statusBar: { time: "22:15", battery: 82, carrier: "SKT", network: "5G" },
          device: { model: "iPhone 15 Pro", wallpaper: "linear-gradient(160deg,#1d2b3a,#44566c)", region: "韩国 · 首尔", timezone: "KST (UTC+9)", locale: "ko-KR", language: "韩语 / 中文", currency: "KRW" },
          desktopApps: apps,
          kakaoTalk: {
            myName: name,
            chats: [
              { title: "KakaoTalk", preview: "채팅 기록 백업 안내", date: "8月23日", type: "system", messages: [{ sender: "other", text: "채팅 기록 백업 안내", time: "09:12" }] },
              { title: "Kakao Account", preview: "Check login attempts made from a non-permitted country", date: "8月23日", type: "account", messages: [{ sender: "other", text: "Check login attempts made from a non-permitted country", time: "09:15" }] },
              { title: "지수 (Jisoo)", preview: "오늘 저녁에 시간 돼?", date: "今天", type: "user", unread: 1, messages: [{ sender: "other", text: "오늘 저녁에 시간 돼?", time: "19:20" }] },
              { title: "민호 (Minho)", preview: "내일 3시에 역 앞에서 보자", date: "昨天", type: "user", messages: [{ sender: "other", text: "내일 3시에 역 앞에서 보자", time: "21:05" }] },
              { title: "首尔咖啡搭子群", preview: "새로 생긴 카페 가볼래?", date: "昨天", type: "user", messages: [{ sender: "other", text: "새로 생긴 카페 가볼래?", time: "15:30" }] },
              { title: "엄마", preview: "밥은 먹었어?", date: "昨天", type: "user", messages: [{ sender: "other", text: "밥은 먹었어?", time: "18:40" }] },
              { title: "配送通知", preview: "您的 Coupang 订单将于明天送达", date: "周一", type: "system", messages: [{ sender: "other", text: "您的 Coupang 订单将于明天送达", time: "10:05" }] }
            ],
            friends: [
              { name: "지수 (Jisoo)", status: "오늘도 바쁨", relation: "同事" },
              { name: "민호 (Minho)", status: "연락은 천천히", relation: "朋友" },
              { name: "서연", status: "咖啡续命 ☕", relation: "密友" },
              { name: "도윤", status: "시험 기간", relation: "同学" },
              { name: "엄마", status: "밥 잘 먹어", relation: "家人" },
              { name: "현우", status: "헬스장", relation: "普通朋友" },
              { name: "房东大叔", status: "", relation: "不熟的人" },
              { name: "Coupang", status: "官方", relation: "服务号" }
            ]
          },
          photos: null, notes: null, sms: null, otherApps: {}
        };
      }

      if (region === "jp") {
        return {
          statusBar: { time: "21:40", battery: 79, carrier: "docomo", network: "5G" },
          device: { model: "iPhone 15", wallpaper: "linear-gradient(160deg,#1f2937,#4b5563)", region: "日本 · 东京", timezone: "JST (UTC+9)", locale: "ja-JP", language: "日语 / 中文", currency: "JPY" },
          desktopApps: apps,
          kakaoTalk: {
            myName: name,
            chats: [
              { title: "KakaoTalk", preview: "聊天记录备份说明", date: "8月23日", type: "system", messages: [{ sender: "other", text: "聊天记录备份说明", time: "09:12" }] },
              { title: "Kakao Account", preview: "Check login attempts made from a non-permitted country", date: "8月23日", type: "account", messages: [{ sender: "other", text: "Check login attempts made from a non-permitted country", time: "09:15" }] },
              { title: "Yui", preview: "明日のランチどうする？", date: "今天", type: "user", unread: 1, messages: [{ sender: "other", text: "明日のランチどうする？", time: "19:10" }] },
              { title: "Ken", preview: "渋谷で待ち合わせね", date: "昨天", type: "user", messages: [{ sender: "other", text: "渋谷で待ち合わせね", time: "20:30" }] },
              { title: "語学学校のグループ", preview: "週末のイベント参加者募集", date: "昨天", type: "user", messages: [{ sender: "other", text: "週末のイベント参加者募集", time: "14:20" }] },
              { title: "妈妈", preview: "在东京还习惯吗", date: "昨天", type: "user", messages: [{ sender: "other", text: "在东京还习惯吗", time: "18:00" }] }
            ],
            friends: [
              { name: "Yui", status: "今日もお疲れ様", relation: "密友" },
              { name: "Ken", status: "勉強中", relation: "朋友" },
              { name: "Sora", status: "カフェ巡り", relation: "同学" },
              { name: "田中さん", status: "仕事中", relation: "同事" },
              { name: "妈妈", status: "注意身体", relation: "家人" },
              { name: "アパート管理", status: "", relation: "不熟的人" },
              { name: "PayPay", status: "公式", relation: "服务号" }
            ]
          },
          photos: null, notes: null, sms: null, otherApps: {}
        };
      }

      if (region === "west") {
        return {
          statusBar: { time: "08:45", battery: 76, carrier: "T-Mobile", network: "5G" },
          device: { model: "iPhone 15 Pro", wallpaper: "linear-gradient(160deg,#111827,#334155)", region: "美国 · 纽约", timezone: "EST (UTC-5)", locale: "en-US", language: "英语 / 中文", currency: "USD" },
          desktopApps: apps,
          kakaoTalk: {
            myName: name,
            chats: [
              { title: "KakaoTalk", preview: "Chat backup notice", date: "Aug 23", type: "system", messages: [{ sender: "other", text: "Chat backup notice", time: "09:12" }] },
              { title: "Kakao Account", preview: "Check login attempts made from a non-permitted country", date: "Aug 23", type: "account", messages: [{ sender: "other", text: "Check login attempts made from a non-permitted country", time: "09:15" }] },
              { title: "Emma", preview: "Are we still meeting at 6?", date: "Today", type: "user", unread: 1, messages: [{ sender: "other", text: "Are we still meeting at 6?", time: "08:10" }] },
              { title: "Daniel", preview: "I sent you the address on WhatsApp", date: "Yesterday", type: "user", messages: [{ sender: "other", text: "I sent you the address on WhatsApp", time: "21:40" }] },
              { title: "Roommates 🏠", preview: "Trash day is tomorrow", date: "Yesterday", type: "user", messages: [{ sender: "other", text: "Trash day is tomorrow", time: "18:25" }] },
              { title: "妈妈", preview: "那边冷不冷？记得加衣服", date: "昨天", type: "user", messages: [{ sender: "other", text: "那边冷不冷？记得加衣服", time: "09:00" }] }
            ],
            friends: [
              { name: "Emma", status: "Coffee first", relation: "密友" },
              { name: "Daniel", status: "Busy at work", relation: "朋友" },
              { name: "Sophia", status: "Gym 💪", relation: "同学" },
              { name: "Liam", status: "", relation: "不熟的人" },
              { name: "妈妈", status: "Take care", relation: "家人" },
              { name: "Uber", status: "Official", relation: "服务号" }
            ]
          },
          photos: null, notes: null, sms: null, otherApps: {}
        };
      }

      return {
        statusBar: { time: "19:20", battery: 82, carrier: "5G", network: "5G" },
        device: { model: "iPhone 15", wallpaper: "linear-gradient(160deg,#1c2a3a,#3d4f63)", region: "未知", timezone: "", locale: "zh-CN", language: "中文", currency: "" },
        desktopApps: apps,
        kakaoTalk: {
          myName: name,
          chats: [
            { title: "KakaoTalk", preview: "聊天记录备份说明", date: "8月23日", type: "system", messages: [{ sender: "other", text: "聊天记录备份说明", time: "09:12" }] },
            { title: "Kakao Account", preview: "Check login attempts made from a non-permitted country", date: "8月23日", type: "account", messages: [{ sender: "other", text: "Check login attempts made from a non-permitted country", time: "09:15" }] },
            { title: "miriam비밀", preview: "🧡💙", date: "今天", type: "user", unread: 1, messages: [{ sender: "other", text: "🧡💙", time: "18:20" }] },
            { title: "Zoyn", preview: "함", date: "昨天", type: "user", messages: [{ sender: "other", text: "함", time: "21:05" }] },
            { title: "普通朋友", preview: "周末出来吗？", date: "昨天", type: "user", messages: [{ sender: "other", text: "周末出来吗？", time: "15:20" }] }
          ],
          friends: [
            { name: "miriam비밀", status: "🧡💙", relation: "密友" },
            { name: "Zoyn", status: "함", relation: "朋友" },
            { name: "Jisoo", status: "今天也在加班", relation: "同事" },
            { name: "Minho", status: "别找我", relation: "普通朋友" },
            { name: "엄마", status: "记得吃饭", relation: "家人" },
            { name: "快递小哥", status: "", relation: "不熟的人" }
          ]
        },
        photos: null, notes: null, sms: null, otherApps: {}
      };
    }

    function fallbackPhotos(region) {
      if (region === "kr") {
        return [
          { title: "汉江", caption: "晚上散步", emoji: "🌃", color: "#40526b", date: "今天" },
          { title: "咖啡", caption: "首尔小巷咖啡店", emoji: "☕", color: "#d9cbb8", date: "昨天" },
          { title: "便利店", caption: "CU 夜宵", emoji: "🍙", color: "#c8d6c0", date: "昨天" },
          { title: "地铁", caption: "2号线人好多", emoji: "🚇", color: "#7d8fa3", date: "3天前" },
          { title: "自拍", caption: "出门前", emoji: "🤳", color: "#c9b7ad", date: "上周" },
          { title: "聊天截图", caption: "保存的对话", emoji: "📱", color: "#9aa4b2", date: "上周" }
        ];
      }
      if (region === "jp") {
        return [
          { title: "渋谷", caption: "夜の街", emoji: "🌃", color: "#4b5563", date: "今天" },
          { title: "カフェ", caption: "抹茶ラテ", emoji: "🍵", color: "#b9c6a3", date: "昨天" },
          { title: "駅", caption: "通勤", emoji: "🚃", color: "#8ea1b5", date: "昨天" },
          { title: "コンビニ", caption: "おにぎり", emoji: "🍙", color: "#d6cfc2", date: "3天前" },
          { title: "自拍", caption: "今日の服", emoji: "🤳", color: "#c9b7ad", date: "上周" }
        ];
      }
      if (region === "west") {
        return [
          { title: "Street", caption: "Evening walk", emoji: "🌆", color: "#56637a", date: "Today" },
          { title: "Coffee", caption: "Local café", emoji: "☕", color: "#d9cbb8", date: "Yesterday" },
          { title: "Subway", caption: "Commute", emoji: "🚇", color: "#7d8fa3", date: "Yesterday" },
          { title: "Selfie", caption: "Before going out", emoji: "🤳", color: "#c9b7ad", date: "3 days ago" },
          { title: "Receipt", caption: "Grocery run", emoji: "🧾", color: "#c2c7cf", date: "Last week" }
        ];
      }
      return [
        { title: "咖啡", caption: "下午的冰美式", emoji: "☕", color: "#d9cbb8", date: "今天" },
        { title: "街景", caption: "下班路上", emoji: "🌆", color: "#56637a", date: "昨天" },
        { title: "自拍", caption: "出门前", emoji: "🤳", color: "#c9b7ad", date: "3天前" },
        { title: "猫", caption: "路边遇到的猫", emoji: "🐱", color: "#a89b8c", date: "上周" }
      ];
    }

    function fallbackNotes(region) {
      if (region === "kr") {
        return [
          { title: "할 일", content: "1. 回消息\n2. 买咖啡\n3. 充值 T-money" },
          { title: "장보기", content: "우유, 빵, 김, 생수" },
          { title: "心事", content: "最近有点累，先把周末空出来。" }
        ];
      }
      if (region === "jp") {
        return [
          { title: "やること", content: "1. 返信\n2. コンビニ\n3. Suica チャージ" },
          { title: "買い物", content: "牛乳、パン、お茶" }
        ];
      }
      if (region === "west") {
        return [
          { title: "To-do", content: "1. Reply messages\n2. Buy coffee\n3. Top up transit card" },
          { title: "Groceries", content: "Milk, bread, eggs, coffee" }
        ];
      }
      return [
        { title: "待办", content: "1. 回消息\n2. 买咖啡\n3. 别忘了充电" },
        { title: "购物清单", content: "牛奶、面包、电池、纸巾" }
      ];
    }

    function fallbackSms(region) {
      if (region === "kr") {
        return [
          { from: "SKT", text: "[SKT] 요금제 이용 안내 및 데이터 사용량 알림", time: "今天 09:10" },
          { from: "Coupang", text: "[Coupang] 주문하신 상품이 오늘 도착 예정입니다.", time: "昨天 16:40" },
          { from: "KB국민은행", text: "[KB] 입금 50,000원 / 잔액 확인", time: "昨天 12:15" },
          { from: "Minho", text: "내일 3시에 역 앞에서 보자", time: "昨天 20:15" }
        ];
      }
      if (region === "jp") {
        return [
          { from: "docomo", text: "【docomo】ご利用料金のご案内", time: "今天 09:05" },
          { from: "Amazon", text: "お荷物の配達予定のお知らせ", time: "昨天 16:40" },
          { from: "Ken", text: "明日の待ち合わせ、渋谷でいい？", time: "昨天 20:15" }
        ];
      }
      if (region === "west") {
        return [
          { from: "T-Mobile", text: "Your monthly plan summary is ready.", time: "Today 09:05" },
          { from: "Amazon", text: "Your package will arrive tomorrow.", time: "Yesterday 16:40" },
          { from: "Daniel", text: "Still on for tomorrow?", time: "Yesterday 20:15" }
        ];
      }
      return [
        { from: "1069xxxx", text: "【银行】您的验证码是 482913，5分钟内有效。", time: "今天 10:02" },
        { from: "快递", text: "您的包裹已到驿站，请及时取件。", time: "昨天 16:40" }
      ];
    }

    function fallbackOtherApp(app, region) {
      const name = app.name || "App";
      return {
        appTitle: name,
        sections: [
          {
            heading: "最近",
            items: [
              { title: name, subtitle: "暂无更多内容，稍后可再次打开刷新", meta: "刚刚", emoji: app.emoji || "📌", color: "#eef2f7" }
            ]
          }
        ]
      };
    }
  }
};