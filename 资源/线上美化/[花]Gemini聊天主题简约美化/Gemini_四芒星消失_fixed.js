/*
 * ==================================================
 * 作者：momo酱
 * 作品：Gemini 聊天交互与快捷控制台
 *
 * 使用与转载说明：
 * 1. 允许非商业性质的二次转载与二次修改。
 * 2. 二次转载或修改时，必须保留本版权声明及原作者署名“momo酱”。
 * 3. 不得删除、篡改原作者署名或以任何方式冒充原作者。
 * 4. 未经作者事先书面许可，禁止将本作品用于任何商业用途，
 *    包括但不限于出售、付费分发、商业推广或作为商业产品/服务的一部分。
 *
 * Author: momo酱
 * License: Non-commercial redistribution and modification permitted
 *          with attribution; commercial use requires prior written permission.
 * ==================================================
 */

export default {
  manifest: {
    id: "gemini-chat-enhancer-lite",
    name: "Gemini 聊天交互与快捷控制台 (隔离版)",
    apiVersion: 1,
    version: "4.4.5",
    author: "momo酱",
    description: "安全隔离版：保持顶栏原有结构不被挤乱，稳定挂载四芒星外观控制台，支持晴空/夜空实时切换",
    permissions: ["chat.read"],
    settings: [
      {
        key: "themeMode",
        label: "配色主题",
        type: "select",
        default: "light",
        options: [
          { value: "light", label: "晴空浅色 (Gemini Light)" },
          { value: "dark", label: "深邃夜空 (Gemini Dark)" },
        ],
      },
      {
        key: "bubbleStyle",
        label: "双侧气泡质感",
        type: "select",
        default: "gemini-glow",
        options: [
          { value: "gemini-glow", label: "Google 蓝紫微光双气泡" },
          { value: "soft-pill", label: "柔和磨砂胶囊双气泡" },
        ],
      },
      {
        key: "avatarRing",
        label: "角色 (Char) 头像流光渐变环",
        type: "boolean",
        default: true,
      },
      {
        key: "glowIntensity",
        label: "输入框呼吸发光强度",
        type: "select",
        default: "normal",
        options: [
          { value: "subtle", label: "柔和微光" },
          { value: "normal", label: "标准呼吸流光" },
          { value: "always", label: "常驻流光动画" },
        ],
      },
      {
        key: "enableThinkCard",
        label: "美化思维链为可折叠思考卡片",
        type: "boolean",
        default: true,
      },
      {
        key: "defaultExpandThink",
        label: "默认展开思考过程",
        type: "boolean",
        default: false,
      },
      {
        key: "readReceiptMode",
        label: "User 消息状态显示方式",
        type: "select",
        default: "last",
        options: [
          { value: "last", label: "仅最后一条用户消息显示（iMessage 风格）" },
          { value: "all", label: "每条用户消息均显示" },
          { value: "off", label: "关闭状态显示" },
        ],
      },
    ],
  },

  async setup(ctx) {
    const STORAGE_KEY = "gemini_lite_enabled_sessions";
    const MANUAL_OFF_KEY = "gemini_lite_manual_disabled_sessions";
    const UI_PREF_KEY = "gemini_lite_ui_prefs";

    let currentSessionId = null;
    let isStreaming = false;
    let settingsRefreshFn = null;
    let activePopover = null;
    let activeTriggerBtn = null;
    let removeScopedCSS = null;
    let toolbarObserver = null;
    let toolbarSyncQueued = false;

    const enabledSessions = new Set();
    const manualDisabledSessions = new Set();
    const pendingThinkBySession = new Map();
    const awaitingReplySessions = new Set();

    const initSettings = ctx.system.settings.all() || {};
    const liveConfig = {
      themeMode: initSettings.themeMode || "light",
      bubbleStyle: initSettings.bubbleStyle || "gemini-glow",
      avatarRing: initSettings.avatarRing !== false,
      glowIntensity: initSettings.glowIntensity || "normal",
      enableThinkCard: initSettings.enableThinkCard !== false,
      defaultExpandThink: initSettings.defaultExpandThink === true,
      readReceiptMode: initSettings.readReceiptMode || "last",
    };

    try {
      const savedPrefs = await ctx.system.storage.get(UI_PREF_KEY);
      if (savedPrefs && typeof savedPrefs === "object") {
        Object.assign(liveConfig, savedPrefs);
      }
      const saved = await ctx.system.storage.get(STORAGE_KEY);
      if (Array.isArray(saved)) {
        saved.forEach((id) => {
          if (id) enabledSessions.add(String(id));
        });
      }
      const savedOff = await ctx.system.storage.get(MANUAL_OFF_KEY);
      if (Array.isArray(savedOff)) {
        savedOff.forEach((id) => {
          if (id) manualDisabledSessions.add(String(id));
        });
      }
    } catch (_) {}

    async function updateConfig(key, value) {
      liveConfig[key] = value;
      try {
        ctx.system.settings.set(key, value);
      } catch (_) {}
      try {
        await ctx.system.storage.set(UI_PREF_KEY, { ...liveConfig });
      } catch (_) {}
    }

    async function persistSessionLists() {
      try {
        await ctx.system.storage.set(STORAGE_KEY, Array.from(enabledSessions));
        await ctx.system.storage.set(MANUAL_OFF_KEY, Array.from(manualDisabledSessions));
      } catch (_) {}
    }

    const SPARKLE_SVG = '<svg class="gm-star-svg" viewBox="0 0 24 24" width="14" height="14" fill="none"><defs><linearGradient id="gm-lite-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4285F4"/><stop offset="50%" stop-color="#9B72CB"/><stop offset="100%" stop-color="#D96570"/></linearGradient></defs><path fill="url(#gm-lite-grad)" d="M12 2C12.3 7.4 16.6 11.7 22 12C16.6 12.3 12.3 16.6 12 22C11.7 16.6 7.4 12.3 2 12C7.4 11.7 11.7 7.4 12 2Z"/></svg>';

    function getChatRoomContainer() {
      return (
        document.querySelector(".chat-room-wrapper") ||
        document.querySelector('[class*="chat-room"]') ||
        (document.querySelector(".chat-scroll-anchored")
          ? document.querySelector(".chat-scroll-anchored").closest('[class*="page"]') ||
            document.querySelector(".chat-scroll-anchored").parentElement
          : null)
      );
    }

    function hasGeminiRoomCSS() {
      const room = getChatRoomContainer();
      if (!room) return false;
      try {
        const targets = [
          room,
          room.querySelector(".chat-scroll-anchored"),
          room.querySelector(".page-body"),
        ].filter(Boolean);

        for (let i = 0; i < targets.length; i++) {
          const cs = getComputedStyle(targets[i]);
          if (cs.getPropertyValue("--gm-css-mounted").trim() === "1") return true;
          if (cs.getPropertyValue("--gm-bg").trim()) return true;
        }
      } catch (_) {}
      return false;
    }

    function resolveSessionId(explicitId) {
      if (explicitId) return String(explicitId);
      if (currentSessionId) return String(currentSessionId);
      try {
        const list = ctx.data.sessions.list() || [];
        if (list.length === 1 && list[0] && list[0].id) return String(list[0].id);
      } catch (_) {}
      return "";
    }

    function sessionObjHasGeminiCSS(sess) {
      if (!sess || typeof sess !== "object") return false;
      const cssStr = String(
        sess.customCss || sess.customCSS || sess.roomCss || sess.roomCSS || sess.css || ""
      );
      return cssStr.includes("--gm-css-mounted") || cssStr.includes("--gm-user-bg");
    }

    async function autoDetectAndEnrollCSSRooms() {
      let changed = false;
      try {
        const list = ctx.data.sessions.list() || [];
        list.forEach((sess) => {
          if (!sess || !sess.id) return;
          const sid = String(sess.id);
          if (!manualDisabledSessions.has(sid) && !enabledSessions.has(sid) && sessionObjHasGeminiCSS(sess)) {
            enabledSessions.add(sid);
            changed = true;
          }
        });
      } catch (_) {}

      const activeSid = resolveSessionId();
      if (hasGeminiRoomCSS()) {
        if (activeSid && !manualDisabledSessions.has(activeSid) && !enabledSessions.has(activeSid)) {
          enabledSessions.add(activeSid);
          changed = true;
        }
      }

      if (changed) {
        await persistSessionLists();
        if (typeof settingsRefreshFn === "function") {
          settingsRefreshFn();
        }
      }
    }

    function isSessionEnabled(explicitId) {
      const sid = resolveSessionId(explicitId);
      if (sid && manualDisabledSessions.has(sid)) return false;
      if (hasGeminiRoomCSS()) return true;
      if (sid && enabledSessions.has(sid)) return true;
      return false;
    }

    function closeDropdownPopover() {
      if (activePopover) {
        activePopover.remove();
        activePopover = null;
      }
      if (activeTriggerBtn) {
        activeTriggerBtn.classList.remove("is-open");
        activeTriggerBtn = null;
      }
    }

    function applyScopedOverrideCSS() {
      if (removeScopedCSS) {
        removeScopedCSS();
        removeScopedCSS = null;
      }

      const mode = liveConfig.themeMode || "light";
      const bubbleStyle = liveConfig.bubbleStyle || "gemini-glow";
      const avatarRing = liveConfig.avatarRing !== false;
      const glowMode = liveConfig.glowIntensity || "normal";
      const isDark = mode === "dark";

      const bg = isDark ? "#131314" : "#f8fafd";
      const headerBg = isDark ? "rgba(19, 19, 20, 0.88)" : "rgba(255, 255, 255, 0.86)";
      const textMain = isDark ? "#e8eaed" : "#1f1f1f";
      const textSub = isDark ? "#9aa0a6" : "#5f6368";
      const surface = isDark ? "#1e1f22" : "#f0f4f9";
      const cardBg = isDark ? "#1e1f22" : "#ffffff";
      const thinkBg = isDark ? "#18191c" : "#f4f7fc";
      const borderCol = isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(66, 133, 244, 0.16)";

      const userBg = isDark
        ? (bubbleStyle === "gemini-glow"
            ? "linear-gradient(135deg, #253352 0%, #312647 100%)"
            : "#25272c")
        : (bubbleStyle === "gemini-glow"
            ? "linear-gradient(135deg, #e8f0fe 0%, #f3e8fd 100%)"
            : "#f0f4f9");
      const userText = isDark ? "#eef3fc" : "#1f1f1f";
      const userBorder = isDark ? "rgba(138, 180, 248, 0.24)" : "rgba(66, 133, 244, 0.18)";
      const assistantBg = isDark ? "#1e1f22" : "#ffffff";
      const glowAlpha = glowMode === "subtle" ? (isDark ? "0.24" : "0.18") : (isDark ? "0.48" : "0.34");

      const S = 'html body [data-gm-room-enabled="1"]';

      const avatarCSS = avatarRing
        ? S + ' .chat-msg-wrapper:has(.chat-bubble-role-assistant) .chat-msg-avatar { border-radius: 50% !important; padding: 2px !important; background-image: linear-gradient(' + bg + ', ' + bg + '), linear-gradient(135deg, #4285f4, #9b72cb, #d96570, #4285f4) !important; background-size: 100% 100%, 220% 220% !important; background-origin: border-box !important; background-clip: padding-box, border-box !important; border: 1.5px solid transparent !important; box-shadow: 0 2px 10px rgba(155, 114, 203, 0.3) !important; }'
        : S + ' .chat-msg-wrapper:has(.chat-bubble-role-assistant) .chat-msg-avatar { padding: 0 !important; background-image: none !important; border: 1px solid ' + borderCol + ' !important; box-shadow: none !important; }';

      const alwaysGlowCSS = glowMode === "always"
        ? S + ' .chat-input-bar .chat-input-textarea { animation: gm-grad-shift 4s ease infinite, gm-glow-pulse 3.2s ease-in-out infinite !important; }'
        : "";

      const popBg = isDark ? "rgba(30, 31, 34, 0.97)" : "rgba(255, 255, 255, 0.97)";
      const popSegBg = isDark ? "#131314" : "#f0f4f9";
      const popSegActive = isDark ? "#282a2e" : "#ffffff";
      const popLine = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

      const css = [
        S + ', ' + S + ' .chat-scroll-anchored, ' + S + ' .page-body, ' + S + ' .chat-body { background: ' + bg + ' !important; background-color: ' + bg + ' !important; color: ' + textMain + ' !important; }',
        S + ' .page-header { background: ' + headerBg + ' !important; backdrop-filter: blur(20px) saturate(160%) !important; -webkit-backdrop-filter: blur(20px) saturate(160%) !important; border-bottom: 1px solid ' + borderCol + ' !important; }',
        S + ' .page-title, ' + S + ' .page-back-btn { color: ' + textMain + ' !important; }',
        S + ' .chat-bubble-role-user { background: ' + userBg + ' !important; color: ' + userText + ' !important; border: 1px solid ' + userBorder + ' !important; }',
        S + ' .chat-bubble-role-user .chat-markdown { color: ' + userText + ' !important; }',
        S + ' .chat-bubble-role-assistant { background-color: ' + assistantBg + ' !important; color: ' + textMain + ' !important; background-image: linear-gradient(' + assistantBg + ', ' + assistantBg + '), linear-gradient(135deg, rgba(66, 133, 244, 0.36), rgba(155, 114, 203, 0.36), rgba(217, 101, 112, 0.36)) !important; }',
        S + ' .chat-markdown { color: ' + textMain + ' !important; }',
        S + ' .chat-sys-msg { color: ' + textSub + ' !important; font-size: 11.5px !important; line-height: 1.45 !important; }',
        S + ' .chat-system-instruction-card, ' + S + ' .chat-media-file-card, ' + S + ' .chat-red-packet-card, ' + S + ' .chat-transfer-card, ' + S + ' .chat-html-inline, ' + S + ' .chat-music-share-card, ' + S + ' .scan-pay-card, ' + S + ' .state-panel { background: ' + cardBg + ' !important; border-color: ' + borderCol + ' !important; color: ' + textMain + ' !important; }',
        S + ' .state-panel, ' + S + ' .state-panel * { font-size: 11.5px !important; line-height: 1.45 !important; }',
        S + ' .chat-thought-card, ' + S + ' .gm-think-details { background: ' + thinkBg + ' !important; border-color: rgba(155, 114, 203, 0.3) !important; }',
        S + ' .chat-thought-body, ' + S + ' .gm-think-body { color: ' + textSub + ' !important; border-top-color: ' + borderCol + ' !important; font-size: 11.5px !important; line-height: 1.45 !important; }',
        S + ' .chat-quote-bar, ' + S + ' .chat-inline-edit-textarea { background: ' + surface + ' !important; color: ' + textMain + ' !important; border-color: rgba(155, 114, 203, 0.3) !important; }',
        avatarCSS,
        S + ' .chat-input-bar { background: ' + headerBg + ' !important; backdrop-filter: blur(20px) saturate(180%) !important; -webkit-backdrop-filter: blur(20px) saturate(180%) !important; border-top: 1px solid ' + borderCol + ' !important; }',
        S + ' .chat-input-bar .chat-input-textarea { color: ' + textMain + ' !important; background-image: linear-gradient(' + surface + ', ' + surface + '), linear-gradient(120deg, #4285f4, #9b72cb, #d96570, #4285f4) !important; box-shadow: -4px 0 14px -2px rgba(66, 133, 244, ' + glowAlpha + '), 0 0 16px -2px rgba(155, 114, 203, ' + glowAlpha + '), 4px 0 14px -2px rgba(217, 101, 112, ' + glowAlpha + ') !important; }',
        alwaysGlowCSS,
        '@keyframes gm-grad-shift { 0% { background-position: 0 0, 0% 50%; } 50% { background-position: 0 0, 100% 50%; } 100% { background-position: 0 0, 0% 50%; } }',
        '@keyframes gm-glow-pulse { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.06); } }',

        S + ' .gm-title-star-btn { display: inline-flex !important; align-items: center !important; justify-content: center !important; width: 20px !important; height: 20px !important; min-width: 20px !important; padding: 0 !important; margin: 0 0 0 3px !important; border: none !important; border-radius: 50% !important; background: transparent !important; cursor: pointer !important; vertical-align: middle !important; flex: 0 0 auto !important; pointer-events: auto !important; transition: background 0.18s ease, transform 0.2s ease !important; }',
        S + ' .gm-title-star-btn:hover, ' + S + ' .gm-title-star-btn.is-open { background: rgba(155, 114, 203, 0.18) !important; }',
        S + ' .gm-title-star-btn.is-open .gm-star-svg { transform: rotate(45deg) scale(1.1); }',
        S + ' .gm-title-star-btn .gm-star-svg { transition: transform 0.2s ease; }',

        S + ' .gm-dropdown-popover { position: fixed !important; z-index: 9999 !important; border-radius: 18px !important; background: ' + popBg + ' !important; backdrop-filter: blur(22px) saturate(180%) !important; -webkit-backdrop-filter: blur(22px) saturate(180%) !important; border: 1px solid rgba(155, 114, 203, 0.36) !important; box-shadow: 0 12px 32px rgba(0, 0, 0, ' + (isDark ? "0.5" : "0.14") + ') !important; padding: 12px !important; color: ' + textMain + ' !important; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Google Sans", sans-serif !important; }',
        S + ' .gm-pop-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px solid ' + popLine + '; }',
        S + ' .gm-pop-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; background: linear-gradient(135deg, #4285f4, #9b72cb, #d96570); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
        S + ' .gm-pop-close { width: 20px; height: 20px; border-radius: 50%; border: none; background: ' + popSegBg + '; color: ' + textSub + '; font-size: 10.5px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }',
        S + ' .gm-pop-group { margin-bottom: 8px; }',
        S + ' .gm-pop-group:last-child { margin-bottom: 0; }',
        S + ' .gm-pop-label { display: block; font-size: 10.5px; font-weight: 600; color: ' + textSub + '; margin-bottom: 4px; }',
        S + ' .gm-seg-group { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; background: ' + popSegBg + '; padding: 3px; border-radius: 10px; }',
        S + ' .gm-seg-group.cols-3 { grid-template-columns: repeat(3, 1fr); }',
        S + ' .gm-seg-btn { padding: 4px 5px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: ' + textSub + '; font-size: 11px; cursor: pointer; text-align: center; }',
        S + ' .gm-seg-btn.active { background: ' + popSegActive + '; color: ' + textMain + '; font-weight: 600; border-color: rgba(155, 114, 203, 0.38); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1); }',
        S + ' .gm-pop-switches { background: ' + popSegBg + '; border-radius: 10px; padding: 3px 9px; }',
        S + ' .gm-toggle-row { display: flex; align-items: center; justify-content: space-between; padding: 5px 0; font-size: 11.5px; color: ' + textMain + '; border-bottom: 1px solid ' + popLine + '; cursor: pointer; }',
        S + ' .gm-toggle-row:last-child { border-bottom: none; }',
        S + ' .gm-switch { appearance: none; width: 32px; height: 18px; border-radius: 999px; background: rgba(128, 134, 139, 0.35); position: relative; cursor: pointer; transition: background 0.2s ease; flex-shrink: 0; }',
        S + ' .gm-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #ffffff; transition: transform 0.2s ease; }',
        S + ' .gm-switch:checked { background: linear-gradient(135deg, #4285f4, #9b72cb); }',
        S + ' .gm-switch:checked::after { transform: translateX(14px); }'
      ].join("\n");

      removeScopedCSS = ctx.ui.injectCSS(css);
    }

    function toggleDropdownPopover(triggerBtn) {
      const room = getChatRoomContainer();
      if (!room) return;

      const targetBtn = triggerBtn || room.querySelector(".gm-title-star-btn");
      if (activePopover && (!targetBtn || activeTriggerBtn === targetBtn)) {
        closeDropdownPopover();
        return;
      }
      closeDropdownPopover();

      const popover = document.createElement("div");
      popover.className = "gm-dropdown-popover";
      activePopover = popover;
      if (targetBtn) {
        activeTriggerBtn = targetBtn;
        targetBtn.classList.add("is-open");
      }

      const renderPopover = () => {
        const themeMode = liveConfig.themeMode || "light";
        const bubbleStyle = liveConfig.bubbleStyle || "gemini-glow";
        const glowIntensity = liveConfig.glowIntensity || "normal";
        const readMode = liveConfig.readReceiptMode || "last";

        popover.innerHTML = [
          '<div class="gm-pop-head">',
          '<span class="gm-pop-title">' + SPARKLE_SVG + '<span>Gemini 快捷外观</span></span>',
          '<button type="button" class="gm-pop-close" data-action="close" aria-label="关闭">✕</button>',
          '</div>',
          '<div class="gm-pop-group">',
          '<span class="gm-pop-label">深浅色模式</span>',
          '<div class="gm-seg-group">',
          '<button type="button" class="gm-seg-btn ' + (themeMode === "light" ? "active" : "") + '" data-key="themeMode" data-val="light">☀️ 晴空浅色</button>',
          '<button type="button" class="gm-seg-btn ' + (themeMode === "dark" ? "active" : "") + '" data-key="themeMode" data-val="dark">🌙 深邃夜空</button>',
          '</div></div>',
          '<div class="gm-pop-group">',
          '<span class="gm-pop-label">对话气泡质感</span>',
          '<div class="gm-seg-group">',
          '<button type="button" class="gm-seg-btn ' + (bubbleStyle === "gemini-glow" ? "active" : "") + '" data-key="bubbleStyle" data-val="gemini-glow">✦ 蓝紫微光</button>',
          '<button type="button" class="gm-seg-btn ' + (bubbleStyle === "soft-pill" ? "active" : "") + '" data-key="bubbleStyle" data-val="soft-pill">🫧 柔和磨砂</button>',
          '</div></div>',
          '<div class="gm-pop-group">',
          '<span class="gm-pop-label">输入框呼吸光晕</span>',
          '<div class="gm-seg-group cols-3">',
          '<button type="button" class="gm-seg-btn ' + (glowIntensity === "subtle" ? "active" : "") + '" data-key="glowIntensity" data-val="subtle">微光</button>',
          '<button type="button" class="gm-seg-btn ' + (glowIntensity === "normal" ? "active" : "") + '" data-key="glowIntensity" data-val="normal">呼吸</button>',
          '<button type="button" class="gm-seg-btn ' + (glowIntensity === "always" ? "active" : "") + '" data-key="glowIntensity" data-val="always">常驻</button>',
          '</div></div>',
          '<div class="gm-pop-group">',
          '<span class="gm-pop-label">已读状态显示</span>',
          '<div class="gm-seg-group cols-3">',
          '<button type="button" class="gm-seg-btn ' + (readMode === "last" ? "active" : "") + '" data-key="readReceiptMode" data-val="last">末条状态</button>',
          '<button type="button" class="gm-seg-btn ' + (readMode === "all" ? "active" : "") + '" data-key="readReceiptMode" data-val="all">全部显示</button>',
          '<button type="button" class="gm-seg-btn ' + (readMode === "off" ? "active" : "") + '" data-key="readReceiptMode" data-val="off">隐藏</button>',
          '</div></div>',
          '<div class="gm-pop-group gm-pop-switches">',
          '<label class="gm-toggle-row"><span>角色头像渐变光环</span><input type="checkbox" class="gm-switch" data-toggle="avatarRing" ' + (liveConfig.avatarRing !== false ? "checked" : "") + ' /></label>',
          '<label class="gm-toggle-row"><span>思维链折叠卡片</span><input type="checkbox" class="gm-switch" data-toggle="enableThinkCard" ' + (liveConfig.enableThinkCard !== false ? "checked" : "") + ' /></label>',
          '<label class="gm-toggle-row"><span>默认展开思考过程</span><input type="checkbox" class="gm-switch" data-toggle="defaultExpandThink" ' + (liveConfig.defaultExpandThink === true ? "checked" : "") + ' /></label>',
          '</div>'
        ].join("");

        const closeBtn = popover.querySelector('[data-action="close"]');
        if (closeBtn) {
          closeBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            closeDropdownPopover();
          });
        }

        popover.querySelectorAll("[data-key]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const k = btn.getAttribute("data-key");
            const v = btn.getAttribute("data-val");
            updateConfig(k, v);
            syncRoomToolbarAndFlag();
            applyScopedOverrideCSS();
            syncReadReceipts();
            renderPopover();
          });
        });

        popover.querySelectorAll("[data-toggle]").forEach((input) => {
          input.addEventListener("change", (e) => {
            e.stopPropagation();
            const k = input.getAttribute("data-toggle");
            updateConfig(k, input.checked);
            applyScopedOverrideCSS();
          });
        });
      };

      renderPopover();
      room.appendChild(popover);

      const popWidth = Math.min(window.innerWidth - 24, 276);
      popover.style.width = popWidth + "px";

      if (targetBtn && targetBtn.getBoundingClientRect().width > 0) {
        const rect = targetBtn.getBoundingClientRect();
        let left = rect.left + rect.width / 2 - popWidth / 2;
        left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, left));
        popover.style.top = Math.round(rect.bottom + 8) + "px";
        popover.style.left = Math.round(left) + "px";
      } else {
        popover.style.top = "54px";
        popover.style.left = Math.round((window.innerWidth - popWidth) / 2) + "px";
      }
    }

    function syncRoomToolbarAndFlag() {
      const room = getChatRoomContainer();
      if (!room) {
        closeDropdownPopover();
        return;
      }

      const sid = resolveSessionId();
      const active = isSessionEnabled(sid);

      if (active) {
        room.setAttribute("data-gm-room-enabled", "1");
        room.setAttribute("data-gm-theme", liveConfig.themeMode || "light");

        const headerEl = room.querySelector(".page-header") || room;
        const titleEl =
          headerEl.querySelector(".page-title") ||
          headerEl.querySelector('[class*="title"]') ||
          headerEl;

        if (titleEl) {
          let btn = titleEl.querySelector(".gm-title-star-btn");

          // 前端重绘标题区域后，旧按钮可能被移除或留在失效节点中。
          // 每次同步都以当前标题节点为准，缺失时重新挂载。
          if (!btn) {
            const staleBtn = room.querySelector(".gm-title-star-btn");
            if (staleBtn) staleBtn.remove();

            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "gm-title-star-btn";
            btn.title = "Gemini 外观快捷切换";
            btn.setAttribute("aria-label", "Gemini 外观快捷切换");
            btn.innerHTML = SPARKLE_SVG;
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleDropdownPopover(btn);
            });

            if (titleEl !== headerEl) {
              titleEl.style.display = "inline-flex";
              titleEl.style.alignItems = "center";
              titleEl.style.gap = "3px";
            }
            titleEl.appendChild(btn);
          }
        }
      } else {
        room.removeAttribute("data-gm-room-enabled");
        room.removeAttribute("data-gm-theme");
        const existingBtn = room.querySelector(".gm-title-star-btn");
        if (existingBtn) existingBtn.remove();
        closeDropdownPopover();
      }
    }

    function startToolbarObserver() {
      if (toolbarObserver || !document.body || typeof MutationObserver === "undefined") return;

      toolbarObserver = new MutationObserver((records) => {
        // 只响应顶栏相关 DOM 变化，避免聊天室消息流更新时反复执行同步。
        const headerChanged = records.some((record) => {
          const target = record.target;
          if (target && target.nodeType === 1 &&
              (target.matches?.(".page-header, .page-title") ||
               target.closest?.(".page-header"))) {
            return true;
          }

          const changedNodes = [...(record.addedNodes || []), ...(record.removedNodes || [])];
          return changedNodes.some((node) => {
            if (!node || node.nodeType !== 1) return false;
            return node.matches?.(".page-header, .page-title") ||
              Boolean(node.querySelector?.(".page-header, .page-title"));
          });
        });

        if (!headerChanged || toolbarSyncQueued) return;
        toolbarSyncQueued = true;

        requestAnimationFrame(() => {
          toolbarSyncQueued = false;
          syncRoomToolbarAndFlag();
        });
      });

      toolbarObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    function setAwaitingReply(sessionId, awaiting) {
      const sid = resolveSessionId(sessionId) || "__current_css_room__";
      if (awaiting) {
        awaitingReplySessions.add(sid);
      } else {
        awaitingReplySessions.delete(sid);
      }
      syncReadReceipts();
    }

    function syncReadReceipts() {
      syncRoomToolbarAndFlag();

      const room = getChatRoomContainer();
      if (!room) return;

      const sid = resolveSessionId();
      const active = isSessionEnabled(sid);
      const mode = liveConfig.readReceiptMode || "last";
      const receipts = Array.from(room.querySelectorAll(".gm-user-read-status"));
      if (receipts.length === 0) return;

      const wrappers = Array.from(room.querySelectorAll(".chat-msg-wrapper"));
      const lastWrapper = wrappers[wrappers.length - 1];
      const lastIsUser = lastWrapper && !!lastWrapper.querySelector(".chat-bubble-role-user");
      const awaitingKey = sid || "__current_css_room__";

      receipts.forEach((el, idx) => {
        const isLast = idx === receipts.length - 1;
        const wrapper = el.closest(".chat-msg-wrapper");
        const bubble = wrapper ? wrapper.querySelector(".chat-bubble-role-user") : null;

        if (!active || mode === "off") {
          el.style.display = "none";
          if (wrapper) wrapper.style.marginBottom = "";
          return;
        }

        if (bubble && bubble.contains(el) && bubble.parentElement) {
          bubble.parentElement.style.position = "relative";
          bubble.parentElement.style.overflow = "visible";
          bubble.insertAdjacentElement("afterend", el);
        }

        const showDelivered = isLast && lastIsUser && (isStreaming || awaitingReplySessions.has(awaitingKey));
        el.textContent = showDelivered ? "已送达" : "已读";

        if (mode === "all" || (mode === "last" && isLast)) {
          el.style.display = "block";
          el.style.cssText += "position:absolute;right:2px;bottom:-15px;font-size:10px;line-height:1;color:#8e8e93;pointer-events:none;white-space:nowrap;";
          if (wrapper) wrapper.style.marginBottom = "13px";
        } else {
          el.style.display = "none";
          if (wrapper) wrapper.style.marginBottom = "";
        }
      });
    }

    function extractThinkBlock(rawText) {
      if (!rawText) return { think: "", cleanText: "" };
      const thinkRegex = new RegExp("\\x3cthink(?:ing)?\\x3e([\\s\\S]*?)\\x3c\\/think(?:ing)?\\x3e", "gi");
      const thoughts = [];
      let match;
      while ((match = thinkRegex.exec(rawText)) !== null) {
        if (match[1] && match[1].trim()) thoughts.push(match[1].trim());
      }
      return {
        think: thoughts.join("\n\n---\n\n"),
        cleanText: rawText.replace(thinkRegex, "").trim(),
      };
    }

    function buildEntityNameMap() {
      const nameMap = new Map();
      const registerEntity = (item) => {
        if (!item || !item.id) return;
        const label = item.remark || item.nickname || item.name || item.title;
        if (label && String(label).trim()) {
          nameMap.set(String(item.id), String(label).trim());
        }
      };

      try {
        const chars = ctx.data.characters.list ? (ctx.data.characters.list() || []) : [];
        chars.forEach(registerEntity);
      } catch (_) {}

      try {
        const contacts = ctx.data.contacts.list ? (ctx.data.contacts.list() || []) : [];
        contacts.forEach(registerEntity);
      } catch (_) {}

      return nameMap;
    }

    function getSessionDisplayName(session, entityNameMap) {
      if (!session) return "未命名对话";

      const directName =
        session.remark ||
        session.title ||
        session.name ||
        session.peerName ||
        session.characterName ||
        session.contactName;
      if (directName && String(directName).trim()) {
        return String(directName).trim();
      }

      const candidateIds = [
        session.characterId,
        session.charId,
        session.contactId,
        session.peerId,
        session.targetId,
        session.id,
      ].filter(Boolean);

      for (let i = 0; i < candidateIds.length; i++) {
        const key = String(candidateIds[i]);
        if (entityNameMap.has(key)) {
          return entityNameMap.get(key);
        }
        try {
          if (ctx.data.characters.get) {
            const ch = ctx.data.characters.get(key);
            if (ch && (ch.remark || ch.name)) return String(ch.remark || ch.name).trim();
          }
        } catch (_) {}
      }

      const memberIds = session.memberIds || session.participants || session.members;
      if (Array.isArray(memberIds) && memberIds.length > 0) {
        const memberNames = memberIds
          .map((m) => {
            const mid = typeof m === "object" && m !== null ? m.id : m;
            return mid ? entityNameMap.get(String(mid)) : "";
          })
          .filter(Boolean);
        if (memberNames.length > 0) {
          return memberNames.slice(0, 3).join("、") + (memberNames.length > 3 ? " 等" : "");
        }
      }

      return "未命名对话 (" + String(session.id).slice(0, 4) + ")";
    }

    function handleOutsideClick(e) {
      if (!activePopover) return;
      if (activePopover.contains(e.target)) return;
      if (activeTriggerBtn && activeTriggerBtn.contains(e.target)) return;
      closeDropdownPopover();
    }

    applyScopedOverrideCSS();
    await autoDetectAndEnrollCSSRooms();
    syncReadReceipts();

    document.addEventListener("click", handleOutsideClick, true);
    window.addEventListener("resize", closeDropdownPopover);
    startToolbarObserver();

    ctx.system.timers.setInterval(async () => {
      const room = getChatRoomContainer();
      if (!room) {
        closeDropdownPopover();
        return;
      }
      await autoDetectAndEnrollCSSRooms();
      syncRoomToolbarAndFlag();
    }, 900);

    ctx.ui.slot("settings.section", (el) => {
      const box = document.createElement("div");
      box.style.cssText = "margin-top:8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(155,114,203,0.28);background:rgba(155,114,203,0.04);";

      const renderList = () => {
        box.innerHTML = "";

        const header = document.createElement("div");
        header.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;";

        const title = document.createElement("span");
        title.style.cssText = "font-size:12.5px;font-weight:600;";
        title.textContent = "已启用 Gemini 美化与控制台的对话";

        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.textContent = "刷新列表";
        refreshBtn.style.cssText = "padding:2px 8px;border-radius:6px;border:1px solid rgba(155,114,203,0.35);background:transparent;color:inherit;font-size:11px;cursor:pointer;";
        refreshBtn.addEventListener("click", async () => {
          await autoDetectAndEnrollCSSRooms();
          renderList();
        });

        header.appendChild(title);
        header.appendChild(refreshBtn);
        box.appendChild(header);

        const sub = document.createElement("div");
        sub.style.cssText = "font-size:11px;opacity:0.7;margin-bottom:8px;";
        sub.textContent = "装载了 Gemini 单独聊天室 CSS 的对话会自动默认勾选，勾选后顶栏角色名旁会出现 ✦ 快捷控制台：";
        box.appendChild(sub);

        let sessions = [];
        try {
          sessions = ctx.data.sessions.list() || [];
        } catch (_) {}

        if (sessions.length === 0) {
          const empty = document.createElement("div");
          empty.style.cssText = "font-size:11.5px;opacity:0.7;";
          empty.textContent = "当前对话列表为空，进入装载了 CSS 的聊天室后会自动加入。";
          box.appendChild(empty);
          return;
        }

        const entityNameMap = buildEntityNameMap();
        const listEl = document.createElement("div");
        listEl.style.cssText = "display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;";

        sessions.forEach((sess) => {
          const sid = String(sess.id);
          const displayName = getSessionDisplayName(sess, entityNameMap);
          const isGroup = Boolean(sess.isGroup || sess.type === "group");
          const hasCss = sessionObjHasGeminiCSS(sess);

          const row = document.createElement("label");
          row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(128,128,128,0.07);cursor:pointer;font-size:12.5px;";

          const leftWrap = document.createElement("span");
          leftWrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";

          if (isGroup) {
            const tag = document.createElement("span");
            tag.textContent = "群聊";
            tag.style.cssText = "font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(155,114,203,0.16);color:#7b5ea7;flex-shrink:0;";
            leftWrap.appendChild(tag);
          }

          const nameSpan = document.createElement("span");
          nameSpan.textContent = displayName;
          nameSpan.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
          leftWrap.appendChild(nameSpan);

          if (hasCss) {
            const cssTag = document.createElement("span");
            cssTag.textContent = "CSS";
            cssTag.style.cssText = "font-size:9.5px;padding:1px 4px;border-radius:4px;background:rgba(66,133,244,0.14);color:#4285f4;flex-shrink:0;";
            leftWrap.appendChild(cssTag);
          }

          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = enabledSessions.has(sid);
          cb.style.cssText = "flex-shrink:0;cursor:pointer;";
          cb.addEventListener("change", async () => {
            if (cb.checked) {
              enabledSessions.add(sid);
              manualDisabledSessions.delete(sid);
            } else {
              enabledSessions.delete(sid);
              manualDisabledSessions.add(sid);
            }
            await persistSessionLists();
            syncReadReceipts();
          });

          row.appendChild(leftWrap);
          row.appendChild(cb);
          listEl.appendChild(row);
        });

        box.appendChild(listEl);
      };

      settingsRefreshFn = renderList;
      renderList();
      el.appendChild(box);
    });

    ctx.system.settings.onChange((newSettings) => {
      if (newSettings && typeof newSettings === "object") {
        Object.assign(liveConfig, newSettings);
      }
      applyScopedOverrideCSS();
      syncReadReceipts();
    });

    ctx.hooks.on("session.opened", (payload) => {
      currentSessionId = payload && payload.sessionId ? String(payload.sessionId) : null;
      closeDropdownPopover();
      setTimeout(async () => {
        await autoDetectAndEnrollCSSRooms();
        syncRoomToolbarAndFlag();
        applyScopedOverrideCSS();
        syncReadReceipts();
      }, 60);
    });

    ctx.hooks.transform("user.beforeSend", (payload) => {
      if (payload && !payload.cancelled && isSessionEnabled(payload.sessionId)) {
        setAwaitingReply(payload.sessionId, true);
      }
      return payload;
    });

    ctx.hooks.transform("llm.response", (payload) => {
      if (!liveConfig.enableThinkCard) return payload;
      if (!isSessionEnabled(payload && payload.sessionId)) return payload;

      const res = extractThinkBlock(payload.text);
      if (res.think) {
        if (payload.sessionId) pendingThinkBySession.set(String(payload.sessionId), res.think);
        if (res.cleanText) payload.text = res.cleanText;
      }
      return payload;
    });

    ctx.hooks.transform("message.beforePersist", (payload) => {
      const msg = payload.message;
      if (!msg || msg.role !== "assistant") return payload;
      const sid = resolveSessionId(msg.sessionId);
      if (!isSessionEnabled(sid)) return payload;

      if (sid && pendingThinkBySession.has(sid)) {
        msg.geminiThink = pendingThinkBySession.get(sid);
        pendingThinkBySession.delete(sid);
        return payload;
      }

      if (liveConfig.enableThinkCard && typeof msg.content === "string") {
        const res = extractThinkBlock(msg.content);
        if (res.think && res.cleanText) {
          msg.geminiThink = res.think;
          msg.content = res.cleanText;
        }
      }
      return payload;
    });

    ctx.hooks.on("llm.streamChunk", (payload) => {
      if (payload && payload.sessionId) currentSessionId = String(payload.sessionId);
      if (!isStreaming) {
        isStreaming = true;
        if (isSessionEnabled(payload && payload.sessionId)) {
          setAwaitingReply(payload && payload.sessionId, true);
        }
      }
    });

    ctx.hooks.on("message.persisted", (payload) => {
      const msg = payload && payload.message;
      if (msg && msg.sessionId) currentSessionId = String(msg.sessionId);

      if (msg && msg.role === "user") {
        if (isSessionEnabled(msg.sessionId)) setAwaitingReply(msg.sessionId, true);
        return;
      }
      if (msg && msg.role === "assistant") {
        isStreaming = false;
        setAwaitingReply(msg.sessionId, false);
        return;
      }
      isStreaming = false;
      syncReadReceipts();
    });

    ctx.ui.slot("message.footer", (el, props) => {
      const msg = props.message;
      if (!msg) return;
      const sid = resolveSessionId(props.sessionId || msg.sessionId);

      if (msg.role === "user") {
        const readEl = document.createElement("div");
        readEl.className = "gm-user-read-status";
        readEl.textContent = "已读";
        readEl.style.display = "none";
        el.appendChild(readEl);
        requestAnimationFrame(async () => {
          await autoDetectAndEnrollCSSRooms();
          syncReadReceipts();
        });
        return;
      }

      if (msg.role === "assistant") {
        if (!isSessionEnabled(sid)) return;
        const enableThink = liveConfig.enableThinkCard !== false;
        const defaultOpen = liveConfig.defaultExpandThink === true;

        let thinkContent = msg.geminiThink || "";
        if (!thinkContent && enableThink && typeof msg.content === "string") {
          thinkContent = extractThinkBlock(msg.content).think;
        }
        if (!enableThink || !thinkContent) return;

        const details = document.createElement("details");
        details.className = "gm-think-details";
        details.style.cssText = "width:100%;margin-top:6px;border-radius:12px;border:1px solid rgba(66,133,244,0.16);overflow:hidden;";
        if (defaultOpen) details.open = true;

        details.innerHTML =
          '<summary style="list-style:none;display:flex;align-items:center;justify-content:space-between;padding:6px 10px;cursor:pointer;font-size:11.5px;color:#8e8e93;">' +
          '<span style="display:inline-flex;align-items:center;gap:5px;">' + SPARKLE_SVG + '<span>显示思考过程</span></span>' +
          '<span>' + thinkContent.length + ' 字 ▾</span>' +
          '</summary>' +
          '<div class="gm-think-body" style="padding:8px 10px 10px;border-top:1px solid rgba(66,133,244,0.14);font-size:11.5px;line-height:1.55;white-space:pre-wrap;max-height:240px;overflow-y:auto;"></div>';

        const bodyEl = details.querySelector(".gm-think-body");
        if (bodyEl) bodyEl.textContent = thinkContent;
        el.appendChild(details);
      }
    });

    return () => {
      closeDropdownPopover();
      document.removeEventListener("click", handleOutsideClick, true);
      window.removeEventListener("resize", closeDropdownPopover);
      if (toolbarObserver) {
        toolbarObserver.disconnect();
        toolbarObserver = null;
      }
      toolbarSyncQueued = false;
      if (removeScopedCSS) removeScopedCSS();
      pendingThinkBySession.clear();
      awaitingReplySessions.clear();
      settingsRefreshFn = null;
      const room = getChatRoomContainer();
      if (room) {
        room.removeAttribute("data-gm-room-enabled");
        room.removeAttribute("data-gm-theme");
        const btn = room.querySelector(".gm-title-star-btn");
        if (btn) btn.remove();
      }
    };
  },
};
// === GEMINI_LITE_END ===