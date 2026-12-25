export default {
  manifest: {
    id: "netease-listen-together",
    name: "仿网易云一起听 · 暗听/白噪",
    apiVersion: 1,
    version: "5.9.0",
    author: "散遍温柔和Gemini",
    description: "网易云一起听全套聊天室美化，仅对勾选聊天室生效，支持暗听/白噪一键切换、头像尺寸与仅首条显示、点击语音秒数转文字、累计时长持久化与全部弹窗适配",
    permissions: ["chat.read"],
    settings: [
      { key: "enabled", label: "启用一起听美化", type: "boolean", default: true },
      {
        key: "theme",
        label: "配色模式（整页同步切换）",
        type: "select",
        default: "night",
        options: [
          { value: "night", label: "暗听（夜间）" },
          { value: "day", label: "白噪（日间）" },
        ],
      },
      { key: "songTitle", label: "歌名", type: "text", default: "我们俩" },
      { key: "songSub", label: "副标题 / 歌词", type: "text", default: "你在左边，我紧靠右" },
      { key: "statusPrefix", label: "陪伴文案", type: "text", default: "就在你身边，一起听了" },
      { key: "baseMinutes", label: "起始时长（分钟）", type: "number", default: 23 },
      { key: "liveTimer", label: "实时累计分钟", type: "boolean", default: true },
      { key: "chatAvatarSize", label: "聊天内头像尺寸（px，默认 32）", type: "number", default: 32 },
      {
        key: "chatAvatarMode",
        label: "聊天内头像显示位置",
        type: "select",
        default: "every",
        options: [
          { value: "every", label: "每一条（默认）" },
          { value: "first", label: "仅首条（连续发言仅首条带头像）" },
        ],
      },
      {
        key: "charAvatar",
        label: "全局左侧角色头像链接（控制所有聊天室，留空自动读取）",
        type: "text",
        default: "",
      },
      {
        key: "userAvatar",
        label: "全局右侧我的头像链接（控制所有聊天室，留空自动读取）",
        type: "text",
        default: "",
      },
    ],
  },

  setup(ctx) {
    const HEART_IMG_URL = "https://imgbed.heliar.top/i/hQt-3ZSFdx3vq8s1.png";
    const DEFAULT_CHAT_AVATAR_SIZE = 32;
    const STORAGE_SELECTED = "selectedSessions";
    const STORAGE_NAMES = "sessionNameCache";
    const STORAGE_AVATARS = "sessionAvatarCache";
    const STORAGE_CUSTOM_AVATARS = "sessionCustomAvatars";
    const STORAGE_TIMER = "listenTimerState";

    const TR_BTN_RE = /^(中文|译文|翻译|收起中文|查看中文|显示中文|展开中文|隐藏中文|收起译文|查看译文|显示译文|隐藏译文|收起翻译|查看翻译|显示翻译|隐藏翻译|翻译中[….]*)$/;
    const TR_OPEN_RE = /^(收起|隐藏)/;
    const CLAIMED_RE = /(已收款|已领取|已被领完|已过期|已退还|已退回|已拒收)/;
    const IGNORED_TITLES = new Set(["扩展插件", "设置", "消息", "聊天", "联系人", "通讯录", "发现", "我"]);

    const MEDIA_SELECTOR =
      ".voice-msg-bubble, .chat-sticker, .chat-sticker-image, .chat-red-packet-card, .chat-transfer-card, .chat-photo-card, .chat-gift-card, .chat-location-card, .chat-music-share-card, .chat-media-file-card, .chat-xhs-share-card, .scan-pay-card, .chat-app-card, .chat-html-inline";

    const voiceTargetMap = new WeakMap();
    const voiceBubbleMap = new WeakMap();

    let lastStreamChunkAt = 0;
    let streamEndFlagAt = 0;
    const offStreamHook =
      ctx.hooks && typeof ctx.hooks.on === "function"
        ? ctx.hooks.on("llm.streamChunk", () => {
            lastStreamChunkAt = Date.now();
          })
        : null;
    const offPersistedHook =
      ctx.hooks && typeof ctx.hooks.on === "function"
        ? ctx.hooks.on("message.persisted", (payload) => {
            if (payload && payload.message && payload.message.role === "assistant") {
              streamEndFlagAt = Date.now();
            }
          })
        : null;

    function clampAvatarSize(val) {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) return DEFAULT_CHAT_AVATAR_SIZE;
      return Math.max(18, Math.min(56, Math.round(n)));
    }

    async function readStore(key, fallback) {
      try {
        const raw = await Promise.resolve(ctx.system.storage.get(key));
        if (raw === undefined || raw === null || raw === "") return fallback;
        if (typeof raw === "string") {
          try {
            return JSON.parse(raw);
          } catch {
            return raw;
          }
        }
        return raw;
      } catch {
        return fallback;
      }
    }

    async function writeStore(key, val) {
      try {
        const payload = typeof val === "object" && val !== null ? JSON.stringify(val) : val;
        await Promise.resolve(ctx.system.storage.set(key, payload));
      } catch {}
    }

    async function readSelectedSet() {
      const val = await readStore(STORAGE_SELECTED, []);
      if (Array.isArray(val)) return new Set(val.map(String).filter(Boolean));
      return new Set();
    }

    async function computePersistentMinutes(s, forceReset = false) {
      const baseMin = Math.max(0, Number(s.baseMinutes) || 0);
      const liveOn = s.liveTimer !== false;
      const now = Date.now();
      let state = await readStore(STORAGE_TIMER, null);

      const invalid =
        forceReset ||
        !state ||
        typeof state !== "object" ||
        Number(state.baseMinutes) !== baseMin;

      if (invalid) {
        state = {
          baseMinutes: baseMin,
          accumMs: 0,
          runningSince: liveOn ? now : 0,
        };
        await writeStore(STORAGE_TIMER, state);
        return { totalMin: baseMin, elapsedMin: 0 };
      }

      let accumMs = Math.max(0, Number(state.accumMs) || 0);
      let runningSince = Number(state.runningSince) || 0;
      let dirty = false;

      if (liveOn) {
        if (!runningSince) {
          runningSince = now;
          dirty = true;
        }
      } else {
        if (runningSince) {
          accumMs += Math.max(0, now - runningSince);
          runningSince = 0;
          dirty = true;
        }
      }

      if (dirty) {
        await writeStore(STORAGE_TIMER, { baseMinutes: baseMin, accumMs, runningSince });
      }

      const elapsedMs = accumMs + (runningSince ? Math.max(0, now - runningSince) : 0);
      const elapsedMin = Math.floor(elapsedMs / 60000);
      return { totalMin: Math.max(0, baseMin + elapsedMin), elapsedMin };
    }

    function setAttr(el, k, v) {
      if (el && el.getAttribute(k) !== v) el.setAttribute(k, v);
    }

        function removeAttr(el, k) {
      if (el && el.hasAttribute(k)) el.removeAttribute(k);
    }

    function stripOfflinePrefix(name) {
      if (typeof name !== "string") return "";
      return name
        .trim()
        .replace(/^(?:[\[【(（]\s*线下\s*[\]】)）]|线下)[\s·•\-—:|：]*/, "")
        .replace(
          /(?:[\s·•\-—:|：]*[\[【(（]?\s*(?:对方正在输入中?|正在输入中?|输入中|对方正在打字|正在打字|对方正在讲话|正在讲话|对方正在说话|正在说话|对方正在回复|正在回复|对方正在思考|正在思考)[.。…·\s]*[\]】)）]?\s*)+$/,
          ""
        )
        .replace(/^(?:[\[【(（]\s*线下\s*[\]】)）]|线下)[\s·•\-—:|：]*/, "")
        .trim();
    }

    function isElementVisible(node) {
      if (!node || !node.isConnected) return false;
      const st = window.getComputedStyle(node);
      if (st.display === "none" || st.visibility === "hidden") return false;
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function detectOfflineMode(roomEl) {
      if (!roomEl) return false;
      const offlineBody = roomEl.querySelector(".chat-offline-body");
      const onlineList = roomEl.querySelector(".chat-scroll-anchored");
      const offlineBodyVisible = isElementVisible(offlineBody);
      const onlineListVisible = isElementVisible(onlineList);
      if (offlineBodyVisible && !onlineListVisible) return true;
      if (onlineListVisible && !offlineBodyVisible) return false;
      const toggle = roomEl.querySelector(".chat-offline-toggle");
      if (toggle) return toggle.classList.contains("chat-offline-active");
      if (roomEl.querySelector(".chat-input-bar .chat-offline-active")) return true;
      return offlineBodyVisible;
    }


    async function safeList(getter) {
      try {
        if (typeof getter !== "function") return [];
        const res = await Promise.resolve(getter());
        if (!res) return [];
        if (Array.isArray(res)) return res;
        if (res instanceof Map) return Array.from(res.values());
        if (typeof res === "object") {
          if (Array.isArray(res.items)) return res.items;
          if (Array.isArray(res.list)) return res.list;
          if (Array.isArray(res.data)) return res.data;
          return Object.values(res);
        }
        return [];
      } catch (e) {
        ctx.system.log("safeList error:", e);
        return [];
      }
    }

    function extractNameDeep(obj, depth = 0) {
      if (!obj || typeof obj !== "object" || depth > 2) return "";
      const keys = [
        "remark",
        "remarkName",
        "noteName",
        "alias",
        "nickname",
        "nick",
        "displayName",
        "charName",
        "characterName",
        "contactName",
        "peerName",
        "groupName",
        "roomName",
        "chatName",
        "name",
        "title",
        "label",
        "realName",
        "fullName",
      ];
      for (const k of keys) {
        const v = obj[k];
        if (typeof v === "string" && v.trim() && !IGNORED_TITLES.has(v.trim())) {
          return v.trim();
        }
      }
      const nestedKeys = ["data", "card", "profile", "info", "meta", "character", "contact", "peer", "target"];
      for (const nk of nestedKeys) {
        if (obj[nk] && typeof obj[nk] === "object") {
          const found = extractNameDeep(obj[nk], depth + 1);
          if (found) return found;
        }
      }
      return "";
    }

    function pickAvatarUrl(obj, depth = 0) {
      if (!obj || typeof obj !== "object" || depth > 2) return "";
      const keys = ["avatar", "avatarUrl", "avatarURL", "image", "photo", "icon", "cover"];
      for (const k of keys) {
        const v = obj[k];
        if (typeof v === "string" && /^(https?:|data:|blob:|\/)/.test(v.trim())) {
          return v.trim();
        }
      }
      const nestedKeys = ["data", "card", "profile", "info", "character", "contact"];
      for (const nk of nestedKeys) {
        if (obj[nk] && typeof obj[nk] === "object") {
          const found = pickAvatarUrl(obj[nk], depth + 1);
          if (found) return found;
        }
      }
      return "";
    }

    function getEntityIds(obj) {
      if (!obj || typeof obj !== "object") return [];
      const keys = ["id", "contactId", "characterId", "charId", "cardId", "peerId", "targetId", "uid", "botId", "personaId"];
      const out = [];
      for (const k of keys) {
        const v = obj[k];
        if (v !== undefined && v !== null && String(v).trim()) out.push(String(v).trim());
      }
      return out;
    }

    async function loadDirectory() {
      const [sessions, contacts, characters] = await Promise.all([
        safeList(() => ctx.data.sessions && ctx.data.sessions.list && ctx.data.sessions.list()),
        safeList(() => ctx.data.contacts && ctx.data.contacts.list && ctx.data.contacts.list()),
        safeList(() => ctx.data.characters && ctx.data.characters.list && ctx.data.characters.list()),
      ]);

      const contactById = new Map();
      const charById = new Map();

      for (const ch of characters) {
        if (!ch || typeof ch !== "object") continue;
        for (const id of getEntityIds(ch)) {
          if (!charById.has(id)) charById.set(id, ch);
        }
      }
      for (const ct of contacts) {
        if (!ct || typeof ct !== "object") continue;
        for (const id of getEntityIds(ct)) {
          if (!contactById.has(id)) contactById.set(id, ct);
        }
      }

      function resolveMember(ref) {
        if (!ref) return { name: "", avatar: "" };
        if (typeof ref === "object") {
          const directName = extractNameDeep(ref);
          const directAv = pickAvatarUrl(ref);
          if (directName) return { name: directName, avatar: directAv };
          for (const id of getEntityIds(ref)) {
            const r = resolveMember(id);
            if (r.name || r.avatar) return { name: r.name || directName, avatar: r.avatar || directAv };
          }
          return { name: "", avatar: directAv };
        }
        const key = String(ref).trim();
        const ct = contactById.get(key);
        let name = ct ? extractNameDeep(ct) : "";
        let avatar = ct ? pickAvatarUrl(ct) : "";

        const chCandidates = [key];
        if (ct) {
          for (const fk of ["characterId", "charId", "cardId", "botId", "personaId", "targetId", "refId", "character_id", "char_id"]) {
            if (ct[fk]) chCandidates.push(String(ct[fk]).trim());
          }
        }
        for (const cid of chCandidates) {
          const ch = charById.get(cid);
          if (ch) {
            if (!name) name = extractNameDeep(ch);
            if (!avatar) avatar = pickAvatarUrl(ch);
            if (name && avatar) break;
          }
        }
        return { name, avatar };
      }

      function resolveSession(session, nameCache = {}) {
        if (!session || typeof session !== "object") return { name: "", avatar: "", isGroup: false };
        const id = String(session.id || "");
        const isGroup = Boolean(
          session.isGroup ||
            session.type === "group" ||
            (Array.isArray(session.memberIds) && session.memberIds.length > 1) ||
            (Array.isArray(session.contactIds) && session.contactIds.length > 1) ||
            (Array.isArray(session.members) && session.members.length > 1)
        );

        let name = extractNameDeep(session);
        let avatar = pickAvatarUrl(session);

        if (isGroup && !name) {
          const arrKeys = ["memberIds", "contactIds", "members", "participants", "characterIds", "groupMembers", "peers", "users"];
          for (const ak of arrKeys) {
            const arr = session[ak];
            if (Array.isArray(arr) && arr.length) {
              const names = arr.map((m) => resolveMember(m).name).filter(Boolean);
              if (names.length) {
                name = Array.from(new Set(names)).join("、");
                break;
              }
            }
          }
        }

        if (!name || !avatar) {
          const fkList = [
            session.contactId,
            session.characterId,
            session.charId,
            session.peerId,
            session.targetId,
            session.cardId,
            session.contact_id,
            session.character_id,
          ].filter(Boolean);

          for (const fk of fkList) {
            const r = resolveMember(fk);
            if (!name && r.name) name = r.name;
            if (!avatar && r.avatar) avatar = r.avatar;
          }

          if (!name || !avatar) {
            for (const ct of contacts) {
              if (ct && String(ct.sessionId || "") === id) {
                const r = resolveMember(ct);
                if (!name && r.name) name = r.name;
                if (!avatar && r.avatar) avatar = r.avatar;
                break;
              }
            }
          }
        }

        if (!name && id && nameCache[id]) {
          name = stripOfflinePrefix(nameCache[id]);
        }

        if (!name) {
          const fallbackId = String(session.contactId || session.characterId || id);
          name = isGroup
            ? `群聊 ${fallbackId.slice(-4)}`
            : session.contactId
              ? `联系人 ${String(session.contactId).slice(-4)}`
              : `聊天室 ${fallbackId.slice(-4)}`;
        }

        return { name, avatar, isGroup };
      }

      return { sessions, contacts, characters, contactById, charById, resolveSession };
    }

    ctx.ui.injectCSS(`
      /* ====== 1. 日夜双版核心变量 ====== */
      .chat-room-wrapper.ne-lt-room-active {
        --ne-chat-avatar-size: 32px;
      }

      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] {
        --c-header-bg: #181a20;
        --c-page-body-bg: #181a20;
        --c-bubble-self: rgba(255, 255, 255, 0.18);
        --c-bubble-other: rgba(255, 255, 255, 0.13);
        --c-text-title: rgba(255, 255, 255, 0.94);
        --c-text: rgba(255, 255, 255, 0.62);
        --c-icon: rgba(255, 255, 255, 0.68);
        --c-icon-active: #3a3f4d;
        --c-input: #272b36;
        --c-input-border: rgba(255, 255, 255, 0.12);
        --c-card: #1f222b;
        --c-card-border: rgba(255, 255, 255, 0.12);

        --ne-panel-bg: rgba(22, 24, 31, 0.97);
        --ne-glass-strong: rgba(24, 26, 33, 0.94);
        --ne-ctx-arrow: #1b1e26;
        --ne-card-bg: rgba(26, 28, 36, 0.48);
        --ne-card-border: rgba(255, 255, 255, 0.14);
        --ne-top-light: rgba(255, 255, 255, 0.22);
        --ne-shadow: rgba(0, 0, 0, 0.2);
        --ne-ink-main: rgba(255, 255, 255, 0.94);
        --ne-ink-sub: rgba(255, 255, 255, 0.6);
        --ne-ink-dim: rgba(255, 255, 255, 0.42);
        --ne-line: rgba(255, 255, 255, 0.11);
        --ne-line-strong: rgba(255, 255, 255, 0.28);
        --ne-strip-bg: rgba(255, 255, 255, 0.07);
        --ne-icon-bg: rgba(255, 255, 255, 0.11);
        --ne-accent: #ff4d57;
        --ne-accent-soft: rgba(255, 77, 87, 0.16);
        --ne-accent-border: rgba(255, 96, 106, 0.38);
        --ne-glow-cool: rgba(198, 218, 244, 0.12);
        --ne-text-shadow: 0 1px 6px rgba(0, 0, 0, 0.32);
        --ne-tr-shadow: 0 1px 8px rgba(0, 0, 0, 0.55);
        --ne-avatar-shadow: 0 3px 12px rgba(0, 0, 0, 0.26);
        --ne-header-fade-mid: rgba(24, 26, 32, 0.56);
        --ne-arc-shadow: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.42));
        --ne-nav-back-ink: rgba(255, 255, 255, 0.88);
        --ne-nav-more-bg: rgba(255, 255, 255, 0.14);
        --ne-nav-more-ink: rgba(255, 255, 255, 0.92);
        --ne-composer-mid: rgba(20, 22, 28, 0.28);
        --ne-composer-bot: rgba(20, 22, 28, 0.48);
        --ne-input-pill-bg: rgba(255, 255, 255, 0.12);
        --ne-input-pill-bd: rgba(255, 255, 255, 0.09);
        --ne-switch-track: rgba(255, 255, 255, 0.06);
        --ne-switch-bd: rgba(255, 255, 255, 0.15);
        --ne-switch-thumb: rgba(255, 255, 255, 0.17);
        --ne-btn-round-bg: rgba(255, 255, 255, 0.14);
        --ne-surface-solid: #1f222b;
        --ne-surface-sub: #2a2e39;
        --ne-voice-tr-bg: rgba(255, 255, 255, 0.085);
        --ne-check-bg: #ff4d57;
      }

      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] {
        --c-header-bg: #f6f7fa;
        --c-page-body-bg: #f4f5f8;
        --c-bubble-self: rgba(28, 32, 40, 0.105);
        --c-bubble-other: rgba(28, 32, 40, 0.065);
        --c-text-title: rgba(24, 26, 32, 0.92);
        --c-text: rgba(24, 26, 32, 0.56);
        --c-icon: rgba(24, 26, 32, 0.58);
        --c-icon-active: #2c303a;
        --c-input: #eef0f4;
        --c-input-border: rgba(24, 26, 32, 0.1);
        --c-card: #ffffff;
        --c-card-border: rgba(24, 26, 32, 0.1);

        --ne-panel-bg: rgba(248, 249, 252, 0.97);
        --ne-glass-strong: rgba(255, 255, 255, 0.98);
        --ne-ctx-arrow: #ffffff;
        --ne-card-bg: rgba(240, 242, 246, 0.78);
        --ne-card-border: rgba(24, 26, 32, 0.1);
        --ne-top-light: rgba(255, 255, 255, 0.88);
        --ne-shadow: rgba(20, 24, 34, 0.07);
        --ne-ink-main: rgba(24, 26, 32, 0.92);
        --ne-ink-sub: rgba(24, 26, 32, 0.56);
        --ne-ink-dim: rgba(24, 26, 32, 0.38);
        --ne-line: rgba(24, 26, 32, 0.1);
        --ne-line-strong: rgba(24, 26, 32, 0.3);
        --ne-strip-bg: rgba(24, 26, 32, 0.05);
        --ne-icon-bg: rgba(24, 26, 32, 0.065);
        --ne-accent: #eb4650;
        --ne-accent-soft: rgba(235, 70, 80, 0.12);
        --ne-accent-border: rgba(235, 70, 80, 0.34);
        --ne-glow-cool: rgba(136, 168, 214, 0.14);
        --ne-text-shadow: 0 1px 2px rgba(255, 255, 255, 0.55);
        --ne-tr-shadow: 0 1px 4px rgba(255, 255, 255, 0.85);
        --ne-avatar-shadow: 0 3px 12px rgba(0, 0, 0, 0.08);
        --ne-header-fade-mid: rgba(244, 245, 248, 0.58);
        --ne-arc-shadow: drop-shadow(0 1px 2px rgba(255, 255, 255, 0.45));
        --ne-nav-back-ink: rgba(30, 32, 38, 0.78);
        --ne-nav-more-bg: rgba(24, 26, 32, 0.065);
        --ne-nav-more-ink: rgba(30, 32, 38, 0.82);
        --ne-composer-mid: rgba(248, 249, 251, 0.48);
        --ne-composer-bot: rgba(248, 249, 251, 0.82);
        --ne-input-pill-bg: rgba(28, 32, 40, 0.075);
        --ne-input-pill-bd: rgba(24, 26, 32, 0.07);
        --ne-switch-track: rgba(28, 32, 40, 0.035);
        --ne-switch-bd: rgba(28, 32, 40, 0.14);
        --ne-switch-thumb: rgba(28, 32, 40, 0.11);
        --ne-btn-round-bg: rgba(28, 32, 40, 0.08);
        --ne-surface-solid: #ffffff;
        --ne-surface-sub: #eff1f5;
        --ne-voice-tr-bg: rgba(28, 32, 40, 0.055);
        --ne-check-bg: #2c303a;
      }

      .chat-room-wrapper.ne-lt-room-active {
        background-color: var(--c-page-body-bg) !important;
      }

      .chat-room-wrapper.ne-lt-room-active[data-ne-silent-menu="1"] .ctx-menu {
        opacity: 0 !important;
        pointer-events: none !important;
      }

      /* ====== 2. 单顶栏融合（第1行-1px / 第2行-1px / 头像50px贴耳机边 / 第3行+1px） ====== */
      .chat-room-wrapper.ne-lt-room-active .page-header {
        background: transparent !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        border-bottom: none !important;
        box-shadow: none !important;
        padding-bottom: 0 !important;
        margin-bottom: -2px !important;
        z-index: 30 !important;
      }
      /* 顶栏第一行（返回键和功能键）再往上移动 1px：-9px -> -10px */
      .chat-room-wrapper.ne-lt-room-active .page-header-content {
        position: relative !important;
        z-index: 32 !important;
        transform: translateY(-10px) !important;
        padding-bottom: 0 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .page-title {
        opacity: 0 !important;
        pointer-events: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .page-back-btn,
      .chat-room-wrapper.ne-lt-room-active .page-header button {
        color: var(--ne-ink-main) !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="back"] {
        position: relative !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 32px !important;
        height: 32px !important;
        min-width: 32px !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        color: transparent !important;
        font-size: 0 !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="back"] > * {
        display: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="back"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-nav-back-ink) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>") center / 21px 21px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>") center / 21px 21px no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="more"] {
        position: relative !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 30px !important;
        height: 30px !important;
        min-width: 30px !important;
        padding: 0 !important;
        border-radius: 50% !important;
        background: var(--ne-nav-more-bg) !important;
        background-color: var(--ne-nav-more-bg) !important;
        border: none !important;
        box-shadow: none !important;
        color: transparent !important;
        font-size: 0 !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="more"] > * {
        display: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-nav="more"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-nav-more-ink) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black'><circle cx='12' cy='9' r='1.55'/><circle cx='12' cy='15' r='1.55'/></svg>") center / 20px 20px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black'><circle cx='12' cy='9' r='1.55'/><circle cx='12' cy='15' r='1.55'/></svg>") center / 20px 20px no-repeat !important;
      }

      .ne-lt-header {
        position: relative;
        width: 100%;
        margin-top: -17px;
        padding: 0 18px 0;
        box-sizing: border-box;
        user-select: none;
        -webkit-user-select: none;
        pointer-events: none;
        z-index: 22;
      }
                        .ne-lt-header::before {
        content: "";
        position: absolute;
        inset: -160px 0 -14px 0;
        z-index: -1;
        pointer-events: none;
        background: transparent;
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        -webkit-mask-image: linear-gradient(
          to bottom,
          #000 0%,
          #000 calc(100% - 14px),
          transparent 100%
        );
        mask-image: linear-gradient(
          to bottom,
          #000 0%,
          #000 calc(100% - 14px),
          transparent 100%
        );
      }



      .ne-lt-top {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding-top: 0;
        pointer-events: none;
      }
      /* 顶栏第二行（头像和耳机线）再往上移动 1px：-2px -> -3px */
      .ne-lt-avatars {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        height: 52px;
        transform: translateY(-3px);
      }
      /* 顶栏头像由 54px 微缩至 50px，耳机圆点同步收至 x=24 / x=136 */
      .ne-lt-avatar {
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: var(--ne-icon-bg);
        background-size: cover;
        background-position: center;
        box-shadow: var(--ne-avatar-shadow);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        font-weight: 500;
        color: var(--ne-ink-sub);
        overflow: hidden;
        flex-shrink: 0;
      }
      .ne-lt-arcs {
        position: absolute;
        top: 19px;
        left: 50%;
        transform: translateX(-50%);
        width: 160px;
        height: 56px;
        background-position: center;
        background-size: 160px 56px;
        background-repeat: no-repeat;
        filter: var(--ne-arc-shadow);
        pointer-events: none;
        z-index: 6;
      }
      /* 顶栏第三行（陪伴文案）往下移动 1px：13.2px -> 14.2px */
      .ne-lt-status {
        margin-top: 14.2px;
        font-size: 11px;
        line-height: 1.28;
        color: var(--ne-ink-sub);
        letter-spacing: 0.25px;
        white-space: nowrap;
        max-width: 92%;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      /* 补偿陪伴文案下移 1px（12px -> 11px），保持歌名行与灰线位置不变 */
      .ne-lt-song-row {
        position: relative;
        z-index: 1;
        margin-top: 11px;
        padding-bottom: 5px;
        border-bottom: 1px solid var(--ne-line);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        cursor: pointer;
        pointer-events: auto;
      }
      .ne-lt-song-meta {
        min-width: 0;
        flex: 1 1 auto;
        text-align: left !important;
      }
      .ne-lt-song-title {
        font-size: 16px;
        font-weight: 600;
        line-height: 1.25;
        letter-spacing: 0.3px;
        color: var(--ne-ink-main);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ne-lt-song-sub {
        margin-top: 2px;
        font-size: 12px;
        line-height: 1.25;
        color: var(--ne-ink-sub);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ne-lt-song-actions {
        display: flex;
        align-items: center;
        gap: 13px;
        flex-shrink: 0;
      }
      .ne-lt-heart {
        height: 42px;
        width: auto;
        object-fit: contain;
        display: block;
      }
      .ne-lt-playlist {
        width: 22px;
        height: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      /* ====== 3. 消息滚动区 ====== */
      .chat-room-wrapper.ne-lt-room-active .chat-scroll-anchored {
        padding-top: 9px !important;
        padding-left: 14px !important;
        padding-right: 14px !important;
        background: transparent !important;
        -webkit-mask-image: none !important;
        mask-image: none !important;
        isolation: isolate !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-scroll-anchored.ne-lt-has-overlap {
        padding-top: calc(var(--ne-top-overlap, 151px) + 9px) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-scroll-anchored.ne-lt-has-mask,
      .chat-room-wrapper.ne-lt-room-active .chat-offline-body.ne-lt-has-mask {
        -webkit-mask-image: linear-gradient(
          to bottom,
          var(--ne-mask-top-edge, #000) 0px,
          var(--ne-mask-top-edge, #000) var(--ne-mask-top, 0px),
          #000 calc(var(--ne-mask-top, 0px) + var(--ne-mask-top-fade, 0px)),
          #000 calc(100% - var(--ne-mask-bottom, 0px) - var(--ne-mask-bottom-fade, 0px)),
          var(--ne-mask-bottom-edge, #000) calc(100% - var(--ne-mask-bottom, 0px)),
          var(--ne-mask-bottom-edge, #000) 100%
        ) !important;
        mask-image: linear-gradient(
          to bottom,
          var(--ne-mask-top-edge, #000) 0px,
          var(--ne-mask-top-edge, #000) var(--ne-mask-top, 0px),
          #000 calc(var(--ne-mask-top, 0px) + var(--ne-mask-top-fade, 0px)),
          #000 calc(100% - var(--ne-mask-bottom, 0px) - var(--ne-mask-bottom-fade, 0px)),
          var(--ne-mask-bottom-edge, #000) calc(100% - var(--ne-mask-bottom, 0px)),
          var(--ne-mask-bottom-edge, #000) 100%
        ) !important;
        -webkit-mask-repeat: no-repeat !important;
        mask-repeat: no-repeat !important;
        -webkit-mask-size: 100% 100% !important;
        mask-size: 100% 100% !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-sys-msg {
        color: var(--ne-ink-dim) !important;
        font-size: 11px !important;
        background: transparent !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-system-instruction-card {
        background: var(--ne-card-bg) !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
        border: 1px dashed var(--ne-line) !important;
        border-radius: 14px !important;
        box-shadow: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-system-instruction-title {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-system-instruction-body {
        color: var(--ne-ink-sub) !important;
      }

      /* ====== 4. 聊天内头像尺寸/仅首条显示 + 文字气泡 + 剥离媒体外层套娃气泡 ====== */
      .chat-room-wrapper.ne-lt-room-active .chat-msg-avatar {
        width: var(--ne-chat-avatar-size, 32px) !important;
        height: var(--ne-chat-avatar-size, 32px) !important;
        min-width: var(--ne-chat-avatar-size, 32px) !important;
        min-height: var(--ne-chat-avatar-size, 32px) !important;
        flex: 0 0 var(--ne-chat-avatar-size, 32px) !important;
        border-radius: 50% !important;
        object-fit: cover !important;
        overflow: hidden !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-msg-avatar img {
        width: 100% !important;
        height: 100% !important;
        object-fit: cover !important;
        border-radius: 50% !important;
        display: block !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-avatar-mode="first"] .chat-msg-wrapper[data-consecutive] .chat-msg-avatar,
      .chat-room-wrapper.ne-lt-room-active[data-ne-avatar-mode="first"] .chat-msg-wrapper[data-ne-hide-avatar="1"] .chat-msg-avatar {
        opacity: 0 !important;
        pointer-events: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant {
        background: var(--c-bubble-other) !important;
        background-color: var(--c-bubble-other) !important;
        background-clip: padding-box !important;
        color: var(--ne-ink-main) !important;
        border: none !important;
        border-radius: 4px 16px 16px 16px !important;
        padding: 9px 14px !important;
        box-shadow: none !important;
        backdrop-filter: blur(8px) saturate(108%) !important;
        -webkit-backdrop-filter: blur(8px) saturate(108%) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user {
        background: var(--c-bubble-self) !important;
        background-color: var(--c-bubble-self) !important;
        background-clip: padding-box !important;
        color: var(--ne-ink-main) !important;
        border: none !important;
        border-radius: 16px 4px 16px 16px !important;
        padding: 9px 14px !important;
        box-shadow: none !important;
        backdrop-filter: blur(8px) saturate(108%) !important;
        -webkit-backdrop-filter: blur(8px) saturate(108%) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-markdown,
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user .chat-markdown,
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant .chat-markdown {
        color: var(--ne-ink-main) !important;
        font-size: calc(13.8px * var(--app-text-scale, 1)) !important;
        line-height: 1.52 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-markdown p + p,
      .chat-room-wrapper.ne-lt-room-active .chat-markdown-paragraph + .chat-markdown-paragraph {
        margin-top: 6px;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-bare="1"],
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-media {
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        padding: 0 !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-sticker,
      .chat-room-wrapper.ne-lt-room-active .chat-sticker-image {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
      }

      /* ====== 5. 引用拆离 + 翻译 ====== */
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant[data-ne-split="1"],
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user[data-ne-split="1"] {
        display: flex !important;
        flex-direction: column !important;
        gap: 0 !important;
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        padding: 0 !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        overflow: visible !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant[data-ne-split="1"] {
        align-items: flex-start !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user[data-ne-split="1"] {
        align-items: flex-end !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-unwrap="1"] {
        display: contents !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="quote"] {
        order: 0 !important;
        position: relative !important;
        display: inline-flex !important;
        align-items: flex-start !important;
        max-width: 100% !important;
        margin: 0 0 5px 0 !important;
        padding: 1px 2px 1px 8px !important;
        box-sizing: border-box !important;
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        font-size: 11px !important;
        line-height: 1.38 !important;
        text-align: left !important;
        color: var(--ne-ink-sub) !important;
        opacity: 0.78 !important;
        text-shadow: var(--ne-text-shadow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="quote"]::before {
        content: "" !important;
        position: absolute !important;
        left: 1px !important;
        top: 3.5px !important;
        width: 1.5px !important;
        height: 10px !important;
        border-radius: 99px !important;
        background: var(--ne-accent-border) !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant[data-ne-split="1"] [data-ne-part="reply"] {
        order: 1 !important;
        position: relative !important;
        z-index: 1 !important;
        background: var(--c-bubble-other) !important;
        background-color: var(--c-bubble-other) !important;
        background-clip: padding-box !important;
        color: var(--ne-ink-main) !important;
        border: none !important;
        border-radius: 4px 16px 16px 16px !important;
        padding: 9px 14px !important;
        box-shadow: none !important;
        backdrop-filter: blur(8px) saturate(108%) !important;
        -webkit-backdrop-filter: blur(8px) saturate(108%) !important;
        transition: opacity 0.2s ease, color 0.2s ease !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user[data-ne-split="1"] [data-ne-part="reply"] {
        order: 1 !important;
        position: relative !important;
        z-index: 1 !important;
        background: var(--c-bubble-self) !important;
        background-color: var(--c-bubble-self) !important;
        background-clip: padding-box !important;
        color: var(--ne-ink-main) !important;
        border: none !important;
        border-radius: 16px 4px 16px 16px !important;
        padding: 9px 14px !important;
        box-shadow: none !important;
        backdrop-filter: blur(8px) saturate(108%) !important;
        -webkit-backdrop-filter: blur(8px) saturate(108%) !important;
        transition: opacity 0.2s ease, color 0.2s ease !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-has-tr="1"] [data-ne-part="reply"],
      .chat-room-wrapper.ne-lt-room-active [data-ne-has-tr="1"] [data-ne-part="tr-text"] {
        cursor: pointer !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"][data-ne-tr="expanded"] [data-ne-part="reply"] {
        opacity: 0.52 !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"][data-ne-tr="expanded"] [data-ne-part="reply"],
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"][data-ne-tr="expanded"] [data-ne-part="reply"] * {
        color: var(--ne-ink-sub) !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="tr-sep"] {
        display: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="tr-btn"] {
        position: absolute !important;
        width: 0 !important;
        height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        overflow: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
        font-size: 0 !important;
        line-height: 0 !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="tr-text"] {
        order: 2 !important;
        position: relative !important;
        z-index: 3 !important;
        margin: -10px 0 2px 0 !important;
        padding: 0 6px 2px 6px !important;
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        border-top: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        animation: ne-lt-lyric-in 0.22s ease both !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-assistant[data-ne-split="1"] [data-ne-part="tr-text"] {
        text-align: left !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user[data-ne-split="1"] [data-ne-part="tr-text"] {
        text-align: right !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="tr-text"],
      .chat-room-wrapper.ne-lt-room-active [data-ne-split="1"] [data-ne-part="tr-text"] * {
        background: transparent !important;
        border: none !important;
        font-size: 13.8px !important;
        font-weight: 500 !important;
        line-height: 1.45 !important;
        letter-spacing: 0.25px !important;
        color: var(--ne-ink-main) !important;
        -webkit-text-stroke: 0.24px currentColor !important;
        text-shadow: var(--ne-tr-shadow) !important;
      }

      @keyframes ne-lt-lyric-in {
        from { opacity: 0; transform: translateY(-3px); }
        to { opacity: 1; transform: translateY(0); }
      }

      /* ====== 6. 语音条 ====== */
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bubble {
        position: relative !important;
        z-index: 1 !important;
        border-radius: 4px 16px 16px 16px !important;
        padding: 8px 13px !important;
        background: var(--c-bubble-other) !important;
        background-color: var(--c-bubble-other) !important;
        background-clip: padding-box !important;
        border: 1px solid var(--ne-line) !important;
        box-shadow: inset 0 1px 0 var(--ne-top-light) !important;
        backdrop-filter: blur(10px) saturate(110%) !important;
        -webkit-backdrop-filter: blur(10px) saturate(110%) !important;
        transition: border-color 0.22s ease, box-shadow 0.22s ease !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-bubble-role-user .voice-msg-bubble,
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bubble.chat-bubble-role-user {
        border-radius: 16px 4px 16px 16px !important;
        background: var(--c-bubble-self) !important;
        background-color: var(--c-bubble-self) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-icon {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bar {
        background: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-dur {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important;
        font-variant-numeric: tabular-nums !important;
        font-size: 11.5px !important;
        color: var(--ne-ink-sub) !important;
        cursor: pointer !important;
        padding: 2px 4px !important;
        position: relative !important;
        z-index: 2 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bubble:has(.voice-msg-bars[data-playing]) {
        border-color: var(--ne-accent-border) !important;
        box-shadow: inset 0 1px 0 var(--ne-top-light), 0 0 14px var(--ne-accent-soft) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bubble:has(.voice-msg-bars[data-playing]) .voice-msg-icon,
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bubble:has(.voice-msg-bars[data-playing]) .voice-msg-dur {
        color: var(--ne-accent) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .voice-msg-bars[data-playing] .voice-msg-bar {
        background: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ne-voice-tr {
        margin-top: 5px;
        padding: 7px 11px;
        max-width: 100%;
        box-sizing: border-box;
        border-radius: 10px;
        background: var(--ne-voice-tr-bg);
        color: var(--ne-ink-main);
        font-size: calc(13px * var(--app-text-scale, 1));
        line-height: 1.48;
        word-break: break-word;
        cursor: pointer;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-voice-hidden="1"] {
        display: none !important;
      }

      /* ====== 7. 卡片消息 ====== */
      .chat-room-wrapper.ne-lt-room-active .chat-red-packet-card,
      .chat-room-wrapper.ne-lt-room-active .chat-transfer-card,
      .chat-room-wrapper.ne-lt-room-active .chat-html-inline,
      .chat-room-wrapper.ne-lt-room-active .chat-music-share-card,
      .chat-room-wrapper.ne-lt-room-active .chat-location-card,
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-card,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-card,
      .chat-room-wrapper.ne-lt-room-active .scan-pay-card,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card {
        position: relative !important;
        isolation: isolate !important;
        overflow: hidden !important;
        border-radius: 15px !important;
        background: var(--ne-card-bg) !important;
        background-color: var(--ne-card-bg) !important;
        background-clip: padding-box !important;
        backdrop-filter: blur(12px) saturate(112%) !important;
        -webkit-backdrop-filter: blur(12px) saturate(112%) !important;
        border: 1px solid var(--ne-card-border) !important;
        box-shadow: inset 0 1px 0 var(--ne-top-light), 0 8px 22px var(--ne-shadow) !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ui-media-footer {
        background: transparent !important;
        background-color: transparent !important;
        border-top: 1px solid var(--ne-line) !important;
        color: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ui-media-footer * {
        color: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ui-media-footer[data-status="declined"] {
        color: var(--ne-ink-dim) !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-card-icon] {
        position: relative !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: 40px !important;
        height: 40px !important;
        min-width: 40px !important;
        flex-shrink: 0 !important;
        border-radius: 50% !important;
        background: var(--ne-icon-bg) !important;
        background-color: var(--ne-icon-bg) !important;
        border: 1px solid var(--ne-line) !important;
        font-size: 0 !important;
        line-height: 0 !important;
        color: transparent !important;
        overflow: hidden !important;
        box-shadow: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-card-icon] > * {
        display: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-card-icon="redpacket"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-main) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.65' stroke-linecap='round' stroke-linejoin='round'><rect x='5' y='3.5' width='14' height='17' rx='2.5'/><path d='M5 8.5c3.5 2.6 10.5 2.6 14 0'/><circle cx='12' cy='11.2' r='1.7' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.65' stroke-linecap='round' stroke-linejoin='round'><rect x='5' y='3.5' width='14' height='17' rx='2.5'/><path d='M5 8.5c3.5 2.6 10.5 2.6 14 0'/><circle cx='12' cy='11.2' r='1.7' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-card-icon="transfer"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-main) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='M16.5 6.5L19.5 9.5L16.5 12.5'/><path d='M4.5 9.5H19.5'/><path d='M7.5 17.5L4.5 14.5L7.5 11.5'/><path d='M19.5 14.5H4.5'/></svg>") center / 20px 20px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='M16.5 6.5L19.5 9.5L16.5 12.5'/><path d='M4.5 9.5H19.5'/><path d='M7.5 17.5L4.5 14.5L7.5 11.5'/><path d='M19.5 14.5H4.5'/></svg>") center / 20px 20px no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-red-packet-card {
        min-width: 224px !important;
        background:
          radial-gradient(circle at 62% 96%, var(--ne-accent-soft) 0%, transparent 42%),
          radial-gradient(circle at 92% 12%, var(--ne-glow-cool) 0%, transparent 56%),
          var(--ne-card-bg) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-red-packet-body {
        background: transparent !important;
        background-color: transparent !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-red-packet-body *:not([data-ne-card-icon]) {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-red-packet-card::before {
        content: "" !important;
        position: absolute !important;
        right: 14px !important;
        bottom: 9px !important;
        width: 108px !important;
        height: 20px !important;
        z-index: -1 !important;
        pointer-events: none !important;
        background: linear-gradient(
          90deg,
          var(--ne-line-strong) 0 28%,
          var(--ne-accent) 28% 33%,
          var(--ne-line-strong) 33% 100%
        ) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 108 20'><g fill='black'><rect x='2' y='11' width='1.6' height='7' rx='0.8'/><rect x='8' y='7' width='1.6' height='11' rx='0.8'/><rect x='14' y='9' width='1.6' height='9' rx='0.8'/><rect x='20' y='3' width='1.6' height='15' rx='0.8'/><rect x='26' y='8' width='1.6' height='10' rx='0.8'/><rect x='32' y='1' width='1.6' height='17' rx='0.8'/><rect x='38' y='6' width='1.6' height='12' rx='0.8'/><rect x='44' y='10' width='1.6' height='8' rx='0.8'/><rect x='50' y='4' width='1.6' height='14' rx='0.8'/><rect x='56' y='9' width='1.6' height='9' rx='0.8'/><rect x='62' y='12' width='1.6' height='6' rx='0.8'/><rect x='68' y='7' width='1.6' height='11' rx='0.8'/><rect x='74' y='10' width='1.6' height='8' rx='0.8'/><rect x='80' y='13' width='1.6' height='5' rx='0.8'/><rect x='86' y='9' width='1.6' height='9' rx='0.8'/><rect x='92' y='14' width='1.6' height='4' rx='0.8'/><rect x='98' y='12' width='1.6' height='6' rx='0.8'/><rect x='104' y='15' width='1.6' height='3' rx='0.8'/></g></svg>") right bottom / contain no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 108 20'><g fill='black'><rect x='2' y='11' width='1.6' height='7' rx='0.8'/><rect x='8' y='7' width='1.6' height='11' rx='0.8'/><rect x='14' y='9' width='1.6' height='9' rx='0.8'/><rect x='20' y='3' width='1.6' height='15' rx='0.8'/><rect x='26' y='8' width='1.6' height='10' rx='0.8'/><rect x='32' y='1' width='1.6' height='17' rx='0.8'/><rect x='38' y='6' width='1.6' height='12' rx='0.8'/><rect x='44' y='10' width='1.6' height='8' rx='0.8'/><rect x='50' y='4' width='1.6' height='14' rx='0.8'/><rect x='56' y='9' width='1.6' height='9' rx='0.8'/><rect x='62' y='12' width='1.6' height='6' rx='0.8'/><rect x='68' y='7' width='1.6' height='11' rx='0.8'/><rect x='74' y='10' width='1.6' height='8' rx='0.8'/><rect x='80' y='13' width='1.6' height='5' rx='0.8'/><rect x='86' y='9' width='1.6' height='9' rx='0.8'/><rect x='92' y='14' width='1.6' height='4' rx='0.8'/><rect x='98' y='12' width='1.6' height='6' rx='0.8'/><rect x='104' y='15' width='1.6' height='3' rx='0.8'/></g></svg>") right bottom / contain no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-transfer-card {
        min-width: 224px !important;
        background:
          radial-gradient(circle at 92% 14%, var(--ne-accent-soft) 0%, transparent 48%),
          var(--ne-card-bg) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-transfer-body {
        background: transparent !important;
        background-color: transparent !important;
        color: var(--ne-ink-main) !important;
        font-variant-numeric: tabular-nums !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-transfer-body *:not([data-ne-card-icon]) {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-transfer-card::before {
        content: "" !important;
        position: absolute !important;
        right: 14px !important;
        bottom: 36px !important;
        width: 86px !important;
        height: 22px !important;
        z-index: -1 !important;
        pointer-events: none !important;
        background: var(--ne-line-strong) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 86 22' fill='none' stroke='black' stroke-width='1.15'><rect x='1.5' y='1.5' width='83' height='19' rx='9.5' stroke-opacity='0.55'/><circle cx='20' cy='11' r='6'/><circle cx='20' cy='11' r='2.2'/><line x1='20' y1='5' x2='20' y2='7.5'/><line x1='20' y1='14.5' x2='20' y2='17'/><line x1='14' y1='11' x2='16.5' y2='11'/><line x1='23.5' y1='11' x2='26' y2='11'/><circle cx='66' cy='11' r='6'/><circle cx='66' cy='11' r='2.2'/><line x1='66' y1='5' x2='66' y2='7.5'/><line x1='66' y1='14.5' x2='66' y2='17'/><line x1='60' y1='11' x2='62.5' y2='11'/><line x1='69.5' y1='11' x2='72' y2='11'/><line x1='29' y1='8.5' x2='57' y2='8.5' stroke-opacity='0.65'/><line x1='29' y1='13.5' x2='57' y2='13.5' stroke-opacity='0.65'/></svg>") right bottom / contain no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 86 22' fill='none' stroke='black' stroke-width='1.15'><rect x='1.5' y='1.5' width='83' height='19' rx='9.5' stroke-opacity='0.55'/><circle cx='20' cy='11' r='6'/><circle cx='20' cy='11' r='2.2'/><line x1='20' y1='5' x2='20' y2='7.5'/><line x1='20' y1='14.5' x2='20' y2='17'/><line x1='14' y1='11' x2='16.5' y2='11'/><line x1='23.5' y1='11' x2='26' y2='11'/><circle cx='66' cy='11' r='6'/><circle cx='66' cy='11' r='2.2'/><line x1='66' y1='5' x2='66' y2='7.5'/><line x1='66' y1='14.5' x2='66' y2='17'/><line x1='60' y1='11' x2='62.5' y2='11'/><line x1='69.5' y1='11' x2='72' y2='11'/><line x1='29' y1='8.5' x2='57' y2='8.5' stroke-opacity='0.65'/><line x1='29' y1='13.5' x2='57' y2='13.5' stroke-opacity='0.65'/></svg>") right bottom / contain no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-transfer-card::after {
        content: "● REC" !important;
        position: absolute !important;
        top: 9px !important;
        right: 12px !important;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important;
        font-size: 8.5px !important;
        font-weight: 600 !important;
        letter-spacing: 1px !important;
        color: var(--ne-accent) !important;
        text-shadow: 0 0 8px var(--ne-accent-soft) !important;
        z-index: -1 !important;
        pointer-events: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-card-dim="1"] {
        opacity: 0.72 !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:not(.chat-photo-card--image):not(:has(img)) {
        position: relative !important;
        isolation: isolate !important;
        overflow: hidden !important;
        border-radius: 15px !important;
        padding: 28px 18px 28px 18px !important;
        box-sizing: border-box !important;
        background:
          linear-gradient(180deg, var(--ne-strip-bg) 0 22px, transparent 22px),
          var(--ne-card-bg) !important;
        backdrop-filter: blur(12px) saturate(112%) !important;
        -webkit-backdrop-filter: blur(12px) saturate(112%) !important;
        border: 1px solid var(--ne-card-border) !important;
        box-shadow: inset 0 1px 0 var(--ne-top-light), 0 8px 22px var(--ne-shadow) !important;
        margin: 2px 0 4px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:not(.chat-photo-card--image):not(:has(img))::before {
        content: "SIDE A  ·  FOR YOU" !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        height: 22px !important;
        line-height: 22px !important;
        padding: 0 12px 0 22px !important;
        border-bottom: 1px solid var(--ne-line) !important;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important;
        font-size: 8.5px !important;
        letter-spacing: 1.3px !important;
        text-align: left !important;
        color: var(--ne-ink-dim) !important;
        background: radial-gradient(circle at 13px 50%, var(--ne-accent) 0 2.2px, transparent 2.6px) no-repeat !important;
        z-index: -1 !important;
        pointer-events: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:not(.chat-photo-card--image):not(:has(img))::after {
        content: "C-60  ·  STEREO" !important;
        position: absolute !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        height: 21px !important;
        line-height: 21px !important;
        padding: 0 12px !important;
        border-top: 1px dashed var(--ne-line) !important;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace !important;
        font-size: 8px !important;
        letter-spacing: 1.1px !important;
        text-align: left !important;
        color: var(--ne-ink-dim) !important;
        z-index: -1 !important;
        pointer-events: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:not(.chat-photo-card--image) .chat-photo-card-placeholder {
        background: transparent !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card-text {
        color: var(--ne-ink-main) !important;
        font-style: normal !important;
        font-size: calc(13px * var(--app-text-scale, 1)) !important;
        line-height: 1.5 !important;
        text-shadow: var(--ne-text-shadow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card--image,
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:has(img) {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        padding: 0 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card--image::before,
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card--image::after,
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:has(img)::before,
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card:has(img)::after {
        display: none !important;
        content: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-photo-card-image {
        background: transparent !important;
        border-radius: 14px !important;
      }

      /* 其他卡片、内心独白、线下模式、状态面板、长按菜单与箭头 */
      .chat-room-wrapper.ne-lt-room-active .chat-music-share-title,
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-title,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-title,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-title,
      .chat-room-wrapper.ne-lt-room-active .scan-pay-title {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-music-share-artist,
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-time,
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-save,
      .chat-room-wrapper.ne-lt-room-active .chat-location-label,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-cell-value,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-source,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-head,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-author,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-desc,
      .chat-room-wrapper.ne-lt-room-active .scan-pay-hint {
        color: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-body,
      .chat-room-wrapper.ne-lt-room-active .chat-location-label {
        background: transparent !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-status {
        background: var(--ne-icon-bg) !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-divider,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-footer,
      .chat-room-wrapper.ne-lt-room-active .chat-location-label {
        border-color: var(--ne-line) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-cell-label,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-kicker,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-label,
      .chat-room-wrapper.ne-lt-room-active .chat-gift-card-brand {
        color: var(--ne-ink-dim) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-play,
      .chat-room-wrapper.ne-lt-room-active .chat-media-file-progress-fill,
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-mark {
        background: var(--ne-accent) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-xhs-share-tags span,
      .chat-room-wrapper.ne-lt-room-active .scan-pay-btn-primary {
        background: var(--ne-accent-soft) !important;
        border: 1px solid var(--ne-accent-border) !important;
        color: var(--ne-accent) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-app-card {
        --cac-ink: var(--ne-ink-main);
        --cac-ink-soft: var(--ne-ink-sub);
        --cac-ink-mute: var(--ne-ink-dim);
        --cac-line: var(--ne-line);
        --cac-dash: var(--ne-line-strong);
        background: var(--ne-card-bg) !important;
        backdrop-filter: blur(12px) !important;
        -webkit-backdrop-filter: blur(12px) !important;
        border: 1px solid var(--ne-card-border) !important;
        border-radius: 15px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-thought-card {
        background: var(--ne-card-bg) !important;
        backdrop-filter: blur(10px) saturate(108%) !important;
        -webkit-backdrop-filter: blur(10px) saturate(108%) !important;
        border: 1px dashed var(--ne-line-strong) !important;
        border-radius: 4px 14px 14px 14px !important;
        box-shadow: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-thought-title,
      .chat-room-wrapper.ne-lt-room-active .chat-thought-sig {
        color: var(--ne-ink-dim) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-thought-body {
        color: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-monologue-heart {
        position: relative !important;
        z-index: 4 !important;
        margin-left: -2px !important;
        transform: translate(var(--ne-heart-x, 0px), var(--ne-heart-y, 0px)) !important;
        transition: transform 0.16s ease, color 0.18s ease !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-monologue-heart[data-active] {
        color: var(--ne-accent) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-quote-bar,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu {
        background: var(--ne-glass-strong) !important;
        backdrop-filter: blur(14px) !important;
        -webkit-backdrop-filter: blur(14px) !important;
        border: 1px solid var(--ne-line) !important;
        border-radius: 14px !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-quote-bar {
        margin-bottom: 8px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu-btn {
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu-btn-danger {
        color: var(--ne-accent) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-after="top"]::after,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="top"] {
        border-top-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-after="bottom"]::after,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="bottom"] {
        border-bottom-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-after="left"]::after,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="left"] {
        border-left-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-after="right"]::after,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="right"] {
        border-right-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-after="bg"]::after,
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="bg"] {
        background: var(--ne-ctx-arrow) !important;
        background-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-before="top"]::before {
        border-top-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-before="bottom"]::before {
        border-bottom-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-before="left"]::before {
        border-left-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-before="right"]::before {
        border-right-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu[data-ne-arrow-before="bg"]::before {
        background: var(--ne-ctx-arrow) !important;
        background-color: var(--ne-ctx-arrow) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="svg"],
      .chat-room-wrapper.ne-lt-room-active .ctx-menu [data-ne-ctx-arrow="svg"] * {
        fill: var(--ne-ctx-arrow) !important;
        color: var(--ne-ctx-arrow) !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-offline-turn,
      .chat-room-wrapper.ne-lt-room-active .state-panel {
        background: var(--ne-card-bg) !important;
        border: 1px solid var(--ne-card-border) !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
        border-radius: 14px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-offline-entry + .chat-offline-entry {
        border-top: 1px solid var(--ne-line) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-offline-text {
        color: var(--ne-ink-sub) !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-offline-entry[data-role="assistant"] .chat-offline-text {
        color: var(--ne-ink-main) !important;
      }

      /* ====== 8. 编辑弹窗 + 多选底栏 + 0ms 纯 CSS + 号功能面板 ====== */
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-inline-edit-textarea,
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="night"] .chat-inline-edit-textarea,
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="night"] textarea {
        background: #2a2e3a !important;
        background-color: #2a2e3a !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
        color: rgba(255, 255, 255, 0.94) !important;
        -webkit-text-fill-color: rgba(255, 255, 255, 0.94) !important;
        caret-color: #ffffff !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="night"] {
        background: #1f222b !important;
        background-color: #1f222b !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
        color: rgba(255, 255, 255, 0.92) !important;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="night"] button:not(.chat-inline-edit-btn-save) {
        color: rgba(255, 255, 255, 0.84) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="night"] .chat-inline-edit-btn-save {
        background: #ff4d57 !important;
        color: #ffffff !important;
      }

      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-inline-edit-textarea,
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="day"] .chat-inline-edit-textarea,
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="day"] textarea {
        background: #f1f3f6 !important;
        background-color: #f1f3f6 !important;
        border: 1px solid rgba(24, 26, 32, 0.1) !important;
        color: rgba(24, 26, 32, 0.92) !important;
        -webkit-text-fill-color: rgba(24, 26, 32, 0.92) !important;
        caret-color: #181a20 !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="day"] {
        background: #ffffff !important;
        background-color: #ffffff !important;
        border: 1px solid rgba(24, 26, 32, 0.08) !important;
        color: rgba(24, 26, 32, 0.92) !important;
        box-shadow: 0 14px 36px rgba(20, 24, 34, 0.14) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="day"] button:not(.chat-inline-edit-btn-save) {
        color: rgba(24, 26, 32, 0.78) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-edit-card="day"] .chat-inline-edit-btn-save {
        background: #eb4650 !important;
        color: #ffffff !important;
      }

      .chat-room-wrapper.ne-lt-room-active [data-ne-select-bar="1"] {
        background: var(--ne-surface-solid) !important;
        background-color: var(--ne-surface-solid) !important;
        border-top: 1px solid var(--ne-line) !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-select-cancel="1"] {
        background: var(--ne-surface-sub) !important;
        background-color: var(--ne-surface-sub) !important;
        border: 1px solid var(--ne-line) !important;
        color: var(--ne-ink-main) !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-select-cancel="1"] svg {
        color: var(--ne-ink-main) !important;
        stroke: currentColor !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-select-check="checked"] {
        background: var(--ne-check-bg) !important;
        background-color: var(--ne-check-bg) !important;
        border-color: var(--ne-check-bg) !important;
        color: #ffffff !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-select-check="checked"] svg {
        color: #ffffff !important;
        stroke: #ffffff !important;
      }
      .chat-room-wrapper.ne-lt-room-active [data-ne-select-check="unchecked"] {
        background: transparent !important;
        border-color: var(--ne-line-strong) !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu,
      .chat-room-wrapper.ne-lt-room-active .chat-emoji-panel-wrap {
        background: var(--ne-panel-bg) !important;
        background-color: var(--ne-panel-bg) !important;
        backdrop-filter: blur(14px) saturate(110%) !important;
        -webkit-backdrop-filter: blur(14px) saturate(110%) !important;
        border-top: 1px solid var(--ne-line) !important;
        color: var(--ne-ink-main) !important;
        transition: none !important;
        animation: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu *,
      .chat-room-wrapper.ne-lt-room-active .chat-emoji-panel-wrap * {
        transition: none !important;
        animation: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button,
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu [role="button"] {
        color: var(--ne-ink-main) !important;
        opacity: 1 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button > div:has(svg),
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button > span:has(svg),
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button > div:first-child:not(:has(div)),
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu [data-ne-plus-icon="1"] {
        background: var(--ne-surface-sub) !important;
        background-color: var(--ne-surface-sub) !important;
        background-image: none !important;
        border: 1px solid var(--ne-line) !important;
        box-shadow: none !important;
        color: var(--ne-ink-main) !important;
        opacity: 1 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button > div:has(svg) > div,
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button > div:has(svg) > span,
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu [data-ne-plus-icon="1"] > div,
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu [data-ne-plus-icon="1"] > span {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
        border: none !important;
        box-shadow: none !important;
        color: var(--ne-ink-main) !important;
        opacity: 1 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu svg {
        color: var(--ne-ink-main) !important;
        stroke: currentColor !important;
        opacity: 1 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu svg text {
        fill: var(--ne-ink-main) !important;
        stroke: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu span,
      .chat-room-wrapper.ne-lt-room-active .chat-plus-menu button {
        color: var(--ne-ink-main) !important;
      }

      /* ====== 8.5 全部原生功能弹窗统一美化 ====== */
      [data-ne-native-modal][data-ne-modal-theme="night"] {
        background: rgba(24, 27, 35, 0.98) !important;
        background-color: rgba(24, 27, 35, 0.98) !important;
        border: 1px solid rgba(255, 255, 255, 0.12) !important;
        border-radius: 20px !important;
        box-shadow: 0 18px 44px rgba(0, 0, 0, 0.54) !important;
        color: rgba(255, 255, 255, 0.92) !important;
        overflow: hidden !important;
        --nm-head-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.01));
        --nm-ink: rgba(255, 255, 255, 0.92);
        --nm-sub: rgba(255, 255, 255, 0.56);
        --nm-field: rgba(255, 255, 255, 0.075);
        --nm-line: rgba(255, 255, 255, 0.13);
        --nm-cancel-bg: rgba(255, 255, 255, 0.09);
        --nm-cancel-ink: rgba(255, 255, 255, 0.8);
        --nm-accent: #ff4d57;
      }
      [data-ne-native-modal][data-ne-modal-theme="day"] {
        background: rgba(252, 252, 254, 0.98) !important;
        background-color: rgba(252, 252, 254, 0.98) !important;
        border: 1px solid rgba(24, 26, 32, 0.08) !important;
        border-radius: 20px !important;
        box-shadow: 0 18px 44px rgba(20, 24, 34, 0.14) !important;
        color: rgba(24, 26, 32, 0.92) !important;
        overflow: hidden !important;
        --nm-head-bg: linear-gradient(180deg, rgba(24, 26, 32, 0.045), rgba(24, 26, 32, 0.01));
        --nm-ink: rgba(24, 26, 32, 0.92);
        --nm-sub: rgba(24, 26, 32, 0.52);
        --nm-field: rgba(24, 26, 32, 0.045);
        --nm-line: rgba(24, 26, 32, 0.1);
        --nm-cancel-bg: rgba(24, 26, 32, 0.065);
        --nm-cancel-ink: rgba(24, 26, 32, 0.76);
        --nm-accent: #eb4650;
      }

      [data-ne-native-modal] h1,
      [data-ne-native-modal] h2,
      [data-ne-native-modal] h3,
      [data-ne-native-modal] h4,
      [data-ne-native-modal] [data-ne-modal-title="1"] {
        color: var(--nm-ink) !important;
        background: transparent !important;
        background-color: transparent !important;
      }
      [data-ne-native-modal] [data-ne-modal-head="1"] {
        background: var(--nm-head-bg) !important;
        background-color: transparent !important;
        border-bottom: 1px solid var(--nm-line) !important;
        color: var(--nm-ink) !important;
        padding-top: 18px !important;
        padding-bottom: 14px !important;
      }
      [data-ne-native-modal] [data-ne-modal-head="1"] * {
        color: var(--nm-ink) !important;
      }
      [data-ne-native-modal] [data-ne-modal-body="1"] {
        background: transparent !important;
        background-color: transparent !important;
      }
      [data-ne-native-modal] [data-ne-modal-preview="1"] {
        background: var(--nm-field) !important;
        background-color: var(--nm-field) !important;
        background-image: none !important;
        border: 1px dashed var(--nm-line) !important;
        border-radius: 14px !important;
        box-shadow: none !important;
        color: var(--nm-sub) !important;
      }
      [data-ne-native-modal] [data-ne-modal-preview="1"] * {
        color: var(--nm-sub) !important;
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
        border-color: var(--nm-line) !important;
      }
      [data-ne-native-modal] [data-ne-modal-preview="1"] svg {
        color: var(--nm-sub) !important;
        stroke: currentColor !important;
      }
      [data-ne-native-modal] label,
      [data-ne-native-modal] [data-ne-modal-label="1"] {
        color: var(--nm-sub) !important;
        text-align: left !important;
        margin-top: 0 !important;
      }
      [data-ne-native-modal] [data-ne-modal-yen="1"] {
        color: var(--nm-accent) !important;
      }
      [data-ne-native-modal] [data-ne-modal-amount-row="1"] {
        border-bottom-color: var(--nm-line) !important;
      }
      [data-ne-native-modal] input:not([type="file"]),
      [data-ne-native-modal] textarea,
      [data-ne-native-modal] select {
        background: var(--nm-field) !important;
        background-color: var(--nm-field) !important;
        border: 1px solid var(--nm-line) !important;
        border-radius: 12px !important;
        color: var(--nm-ink) !important;
        -webkit-text-fill-color: var(--nm-ink) !important;
        caret-color: var(--nm-ink) !important;
        outline: none !important;
      }
      [data-ne-native-modal] textarea {
        resize: none !important;
      }
      [data-ne-native-modal] [data-ne-modal-amount-row="1"] input {
        background: transparent !important;
        background-color: transparent !important;
        border: none !important;
        border-radius: 0 !important;
      }
      [data-ne-native-modal] input::placeholder,
      [data-ne-native-modal] textarea::placeholder {
        color: var(--nm-sub) !important;
        -webkit-text-fill-color: var(--nm-sub) !important;
        opacity: 1 !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn-row="1"] {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        gap: 10px !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn] {
        flex: 1 1 0% !important;
        height: 40px !important;
        min-height: 40px !important;
        margin: 0 !important;
        padding: 0 12px !important;
        box-sizing: border-box !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        border-radius: 12px !important;
        font-size: 13.5px !important;
        font-weight: 500 !important;
        line-height: 1 !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn="cancel"] {
        background: var(--nm-cancel-bg) !important;
        background-color: var(--nm-cancel-bg) !important;
        border: 1px solid var(--nm-line) !important;
        color: var(--nm-cancel-ink) !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn="primary"],
      [data-ne-native-modal] [data-ne-modal-btn="primary"]:disabled {
        background: var(--nm-accent) !important;
        background-color: var(--nm-accent) !important;
        background-image: none !important;
        border: none !important;
        color: #ffffff !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn="primary"]:not(:disabled) {
        opacity: 1 !important;
        box-shadow: 0 4px 14px rgba(235, 70, 80, 0.24) !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn="primary"]:disabled {
        opacity: 0.44 !important;
        box-shadow: none !important;
      }
      [data-ne-native-modal] [data-ne-modal-btn="close"] {
        background: transparent !important;
        color: var(--nm-sub) !important;
        border: none !important;
      }

      /* ====== 9. 底栏 1:1 复刻（音乐/消息符号微放大至 19px 居中 + 线下暂停键） ====== */
       .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] {
        display: flex !important;
        flex-direction: column !important;
        gap: 0 !important;
        padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px)) 14px !important;
        box-sizing: border-box !important;
        background: transparent !important;
        background-color: transparent !important;
        backdrop-filter: blur(8px) !important;
        -webkit-backdrop-filter: blur(8px) !important;
        border-top: none !important;
        box-shadow: none !important;
        overflow: visible !important;
      }


      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-ta-wrap="1"] {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] .chat-input-textarea {
        display: block !important;
        width: calc(100% - 48px) !important;
        margin: 0 48px 0 0 !important;
        min-height: 38px !important;
        max-height: 112px !important;
        padding: 9px 40px 9px 15px !important;
        box-sizing: border-box !important;
        border-radius: 999px !important;
        background: var(--ne-input-pill-bg) !important;
        background-color: var(--ne-input-pill-bg) !important;
        border: 1px solid var(--ne-input-pill-bd) !important;
        box-shadow: none !important;
        color: var(--ne-ink-main) !important;
        caret-color: var(--ne-ink-main) !important;
        font-size: 13.5px !important;
        line-height: 1.4 !important;
        outline: none !important;
        transition: border-radius 0.16s ease, padding-right 0.16s ease, width 0.16s ease !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"]:not([data-ne-typing="1"]):not([data-ne-offline-stop="1"]) .chat-input-textarea {
        width: 100% !important;
        margin: 0 !important;
        padding-right: 40px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) .chat-input-textarea {
        width: calc(100% - 48px) !important;
        margin: 0 48px 0 0 !important;
        padding-right: 40px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] .chat-input-textarea::placeholder {
        color: var(--ne-ink-dim) !important;
        opacity: 1 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] .chat-input-textarea {
        width: calc(100% - 48px) !important;
        margin: 0 48px 0 0 !important;
        border-radius: 18px !important;
        padding-right: 15px !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] .chat-input-actions {
        position: relative !important;
        display: block !important;
        width: 100% !important;
        height: 40px !important;
        min-height: 40px !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: visible !important;
        background: transparent !important;
        border: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] .chat-input-actions::before {
        content: "" !important;
        position: absolute !important;
        left: 50% !important;
        top: 11px !important;
        transform: translateX(-50%) !important;
        width: 86px !important;
        height: 26px !important;
        border-radius: 999px !important;
        background: var(--ne-switch-track) !important;
        border: 1px solid var(--ne-switch-bd) !important;
        box-sizing: border-box !important;
        pointer-events: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act] {
        position: absolute !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        box-shadow: none !important;
        background: transparent !important;
        color: transparent !important;
        font-size: 0 !important;
        cursor: pointer !important;
        box-sizing: border-box !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act] > *:not(input) {
        display: none !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] .chat-input-actions > :not([data-ne-act]) {
        display: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="image"] {
        right: 52px !important;
        top: -35px !important;
        width: 32px !important;
        height: 32px !important;
        border-radius: 50% !important;
        z-index: 6 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="image"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-sub) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2'/><circle cx='9' cy='10' r='0.95' fill='black' stroke='none'/><circle cx='15' cy='10' r='0.95' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2'/><circle cx='9' cy='10' r='0.95' fill='black' stroke='none'/><circle cx='15' cy='10' r='0.95' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
      }

      /* 线上模式 · 胶囊右侧消息符号：17px -> 19px，保持居中 */
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="emoji"] {
        left: calc(50% + 1px) !important;
        top: 13px !important;
        width: 40px !important;
        height: 22px !important;
        border-radius: 999px !important;
        background: var(--ne-switch-thumb) !important;
        z-index: 5 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="emoji"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-main) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 7.5H15.5A3.2 3.2 0 0 1 18.7 10.7V13.3A3.2 3.2 0 0 1 15.5 16.5H11L7.8 19V16.5A3.2 3.2 0 0 1 5.3 13.3V10.7A3.2 3.2 0 0 1 8.5 7.5Z'/></svg>") center / 19px 19px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 7.5H15.5A3.2 3.2 0 0 1 18.7 10.7V13.3A3.2 3.2 0 0 1 15.5 16.5H11L7.8 19V16.5A3.2 3.2 0 0 1 5.3 13.3V10.7A3.2 3.2 0 0 1 8.5 7.5Z'/></svg>") center / 19px 19px no-repeat !important;
      }

      /* 线上模式 · 胶囊左侧音乐符号：17px -> 19px，保持居中 */
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="offline"] {
        left: calc(50% - 41px) !important;
        top: 13px !important;
        width: 40px !important;
        height: 22px !important;
        border-radius: 999px !important;
        z-index: 5 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"]:not([data-ne-offline="1"]) [data-ne-act="offline"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-sub) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M10.2 16.4V8.5L17.2 7.2V15.1'/><circle cx='8.4' cy='16.8' r='2'/><circle cx='15.4' cy='15.5' r='2'/></svg>") center / 19px 19px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M10.2 16.4V8.5L17.2 7.2V15.1'/><circle cx='8.4' cy='16.8' r='2'/><circle cx='15.4' cy='15.5' r='2'/></svg>") center / 19px 19px no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="emoji"] {
        right: 6px !important;
        top: -35px !important;
        left: auto !important;
        width: 32px !important;
        height: 32px !important;
        border-radius: 50% !important;
        background: transparent !important;
        z-index: 6 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-act="emoji"] {
        right: 52px !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="emoji"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-sub) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2'/><circle cx='9' cy='10' r='0.95' fill='black' stroke='none'/><circle cx='15' cy='10' r='0.95' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2'/><circle cx='9' cy='10' r='0.95' fill='black' stroke='none'/><circle cx='15' cy='10' r='0.95' fill='black' stroke='none'/></svg>") center / 21px 21px no-repeat !important;
      }
      /* 线下模式 · 胶囊左侧高亮音乐符号：17px -> 19px，保持居中 */
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] .chat-input-actions::after {
        content: "" !important;
        position: absolute !important;
        left: calc(50% - 41px) !important;
        top: 13px !important;
        width: 40px !important;
        height: 22px !important;
        border-radius: 999px !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.92)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M10.2 16.4V8.5L17.2 7.2V15.1'/><circle cx='8.4' cy='16.8' r='2'/><circle cx='15.4' cy='15.5' r='2'/></svg>") center / 19px 19px no-repeat, var(--ne-switch-thumb) !important;
        pointer-events: none !important;
        z-index: 4 !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] .chat-input-actions::after {
        content: "" !important;
        position: absolute !important;
        left: calc(50% - 41px) !important;
        top: 13px !important;
        width: 40px !important;
        height: 22px !important;
        border-radius: 999px !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='rgba(24,26,32,0.88)' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M10.2 16.4V8.5L17.2 7.2V15.1'/><circle cx='8.4' cy='16.8' r='2'/><circle cx='15.4' cy='15.5' r='2'/></svg>") center / 19px 19px no-repeat, var(--ne-switch-thumb) !important;
        pointer-events: none !important;
        z-index: 4 !important;
      }
      /* 线下模式 · 胶囊右侧消息符号：17px -> 19px，保持居中 */
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="offline"] {
        left: calc(50% + 1px) !important;
        top: 13px !important;
        width: 40px !important;
        height: 22px !important;
        border-radius: 999px !important;
        background: transparent !important;
        z-index: 6 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="offline"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-sub) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 7.5H15.5A3.2 3.2 0 0 1 18.7 10.7V13.3A3.2 3.2 0 0 1 15.5 16.5H11L7.8 19V16.5A3.2 3.2 0 0 1 5.3 13.3V10.7A3.2 3.2 0 0 1 8.5 7.5Z'/></svg>") center / 19px 19px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.55' stroke-linecap='round' stroke-linejoin='round'><path d='M8.5 7.5H15.5A3.2 3.2 0 0 1 18.7 10.7V13.3A3.2 3.2 0 0 1 15.5 16.5H11L7.8 19V16.5A3.2 3.2 0 0 1 5.3 13.3V10.7A3.2 3.2 0 0 1 8.5 7.5Z'/></svg>") center / 19px 19px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="reply"]:not([data-ne-stop-btn="1"]),
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"] [data-ne-act="image"] {
        display: none !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"] {
        right: 0 !important;
        top: -38px !important;
        width: 38px !important;
        height: 38px !important;
        border-radius: 50% !important;
        background: var(--ne-btn-round-bg) !important;
        z-index: 6 !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.2' fill='rgba(255,255,255,0.88)'/><g stroke='%232c2f36' stroke-width='1.55' stroke-linecap='round'><line x1='8.2' y1='10.5' x2='8.2' y2='13.5'/><line x1='10.7' y1='8.6' x2='10.7' y2='15.4'/><line x1='13.3' y1='9.6' x2='13.3' y2='14.4'/><line x1='15.8' y1='11' x2='15.8' y2='13'/></g></svg>") center / 23px 23px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.2' fill='rgba(42,44,50,0.88)'/><g stroke='%23f6f7f9' stroke-width='1.55' stroke-linecap='round'><line x1='8.2' y1='10.5' x2='8.2' y2='13.5'/><line x1='10.7' y1='8.6' x2='10.7' y2='15.4'/><line x1='13.3' y1='9.6' x2='13.3' y2='14.4'/><line x1='15.8' y1='11' x2='15.8' y2='13'/></g></svg>") center / 23px 23px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"][data-ne-stop="1"]::before {
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.5' stroke='rgba(255,255,255,0.88)' stroke-width='1.5'/><rect x='8.8' y='8.8' width='6.4' height='6.4' rx='1.4' fill='rgba(255,255,255,0.92)'/></svg>") center / 23px 23px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"][data-ne-stop="1"]::before {
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.5' stroke='rgba(36,38,44,0.84)' stroke-width='1.5'/><rect x='8.8' y='8.8' width='6.4' height='6.4' rx='1.4' fill='rgba(36,38,44,0.88)'/></svg>") center / 23px 23px no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="send"] {
        display: none !important;
        right: -2px !important;
        top: -38px !important;
        width: 44px !important;
        height: 38px !important;
        border-radius: 999px !important;
        z-index: 8 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="send"]::before {
        content: "发送" !important;
        font-size: 14px !important;
        font-weight: 500 !important;
        line-height: 38px !important;
        color: var(--ne-accent) !important;
        white-space: nowrap !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="send"] {
        display: inline-flex !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"]:not([data-ne-has-text="1"]) [data-ne-act="send"] {
        opacity: 0.52 !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"] {
        display: inline-flex !important;
        right: 0 !important;
        top: -38px !important;
        left: auto !important;
        width: 38px !important;
        height: 38px !important;
        border-radius: 50% !important;
        background: var(--ne-btn-round-bg) !important;
        color: transparent !important;
        font-size: 0 !important;
        line-height: 0 !important;
        opacity: 1 !important;
        z-index: 9 !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.5' stroke='rgba(255,255,255,0.88)' stroke-width='1.5'/><rect x='8.7' y='8.2' width='2.2' height='7.6' rx='1' fill='rgba(255,255,255,0.92)'/><rect x='13.1' y='8.2' width='2.2' height='7.6' rx='1' fill='rgba(255,255,255,0.92)'/></svg>") center / 23px 23px no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><circle cx='12' cy='12' r='8.5' stroke='rgba(36,38,44,0.84)' stroke-width='1.5'/><rect x='8.7' y='8.2' width='2.2' height='7.6' rx='1' fill='rgba(36,38,44,0.88)'/><rect x='13.1' y='8.2' width='2.2' height='7.6' rx='1' fill='rgba(36,38,44,0.88)'/></svg>") center / 23px 23px no-repeat !important;
      }
     @keyframes ne-lt-stop-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"][data-ne-stop="1"]::after,
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"]::after {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        border-radius: 50% !important;
        pointer-events: none !important;
        will-change: transform !important;
        animation: ne-lt-stop-spin 2.6s linear infinite !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"][data-ne-stop="1"]::after,
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="night"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"]::after {
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 38 38' fill='none'><defs><linearGradient id='g' x1='19' y1='1.5' x2='30.25' y2='32.41' gradientUnits='userSpaceOnUse'><stop offset='0' stop-color='rgb(255,104,114)' stop-opacity='0'/><stop offset='0.52' stop-color='rgb(255,104,114)' stop-opacity='0.24'/><stop offset='1' stop-color='rgb(255,104,114)' stop-opacity='0.66'/></linearGradient></defs><circle cx='19' cy='19' r='17.5' stroke='rgb(255,104,114)' stroke-opacity='0.14' stroke-width='1.2'/><path d='M 19 1.5 A 17.5 17.5 0 0 1 30.25 32.41' stroke='url(%23g)' stroke-width='1.55' stroke-linecap='round'/></svg>") center / 100% 100% no-repeat !important;
      }
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"] [data-ne-act="reply"][data-ne-stop="1"]::after,
      .chat-room-wrapper.ne-lt-room-active[data-ne-theme="day"] .chat-input-bar[data-ne-composer="1"][data-ne-offline="1"][data-ne-offline-stop="1"]:not([data-ne-typing="1"]) [data-ne-stop-btn="1"]::after {
        background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 38 38' fill='none'><defs><linearGradient id='g' x1='19' y1='1.5' x2='30.25' y2='32.41' gradientUnits='userSpaceOnUse'><stop offset='0' stop-color='rgb(228,84,96)' stop-opacity='0'/><stop offset='0.52' stop-color='rgb(228,84,96)' stop-opacity='0.2'/><stop offset='1' stop-color='rgb(228,84,96)' stop-opacity='0.56'/></linearGradient></defs><circle cx='19' cy='19' r='17.5' stroke='rgb(228,84,96)' stroke-opacity='0.13' stroke-width='1.2'/><path d='M 19 1.5 A 17.5 17.5 0 0 1 30.25 32.41' stroke='url(%23g)' stroke-width='1.55' stroke-linecap='round'/></svg>") center / 100% 100% no-repeat !important;
      }


      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="plus"] {
        right: 2px !important;
        top: 10px !important;
        width: 32px !important;
        height: 28px !important;
        z-index: 6 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"] [data-ne-act="plus"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: var(--ne-ink-sub) !important;
        -webkit-mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black'><circle cx='6' cy='12' r='1.5'/><circle cx='12' cy='12' r='1.5'/><circle cx='18' cy='12' r='1.5'/></svg>") center / 20px 20px no-repeat !important;
        mask: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='black'><circle cx='6' cy='12' r='1.5'/><circle cx='12' cy='12' r='1.5'/><circle cx='18' cy='12' r='1.5'/></svg>") center / 20px 20px no-repeat !important;
      }

      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] .chat-input-actions {
        height: 0 !important;
        min-height: 0 !important;
      }
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] .chat-input-actions::before,
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] .chat-input-actions::after,
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="emoji"],
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="reply"],
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="offline"],
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="image"],
      .chat-room-wrapper.ne-lt-room-active .chat-input-bar[data-ne-composer="1"][data-ne-typing="1"] [data-ne-act="plus"] {
        display: none !important;
      }

      /* ====== 10. 快捷编辑弹窗（新增聊天内头像尺寸滑块 + 显示位置选项） ====== */
      .ne-lt-modal-host:has(.ne-lt-modal) {
        width: min(86vw, 320px) !important;
        max-width: min(86vw, 320px) !important;
        padding: 0 !important;
        margin: 0 auto !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        overflow: visible !important;
      }
      .ne-lt-modal {
        width: 100%;
        max-height: 82vh;
        overflow-y: auto;
        padding: 18px 18px 16px;
        box-sizing: border-box;
        border-radius: 18px;
        font-size: 13px;
        transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
      }
      .ne-lt-modal[data-theme="night"] {
        background: rgba(26, 29, 37, 0.97);
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
        color: rgba(255, 255, 255, 0.92);
        --m-label: rgba(255, 255, 255, 0.58);
        --m-hint: rgba(255, 255, 255, 0.38);
        --m-field-bg: rgba(255, 255, 255, 0.075);
        --m-field-bd: rgba(255, 255, 255, 0.12);
        --m-field-ink: rgba(255, 255, 255, 0.92);
        --m-cancel-bg: rgba(255, 255, 255, 0.1);
        --m-cancel-ink: rgba(255, 255, 255, 0.78);
        --m-save-bg: #ff4d57;
        --m-toggle-off: rgba(255, 255, 255, 0.18);
        --m-divider: rgba(255, 255, 255, 0.09);
      }
      .ne-lt-modal[data-theme="day"] {
        background: rgba(252, 252, 254, 0.98);
        border: 1px solid rgba(24, 26, 32, 0.08);
        box-shadow: 0 14px 36px rgba(20, 24, 34, 0.14);
        color: rgba(24, 26, 32, 0.92);
        --m-label: rgba(24, 26, 32, 0.56);
        --m-hint: rgba(24, 26, 32, 0.4);
        --m-field-bg: rgba(24, 26, 32, 0.045);
        --m-field-bd: rgba(24, 26, 32, 0.1);
        --m-field-ink: rgba(24, 26, 32, 0.92);
        --m-cancel-bg: rgba(24, 26, 32, 0.07);
        --m-cancel-ink: rgba(24, 26, 32, 0.74);
        --m-save-bg: #eb4650;
        --m-toggle-off: rgba(24, 26, 32, 0.18);
        --m-divider: rgba(24, 26, 32, 0.08);
      }
      .ne-lt-modal h4 {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        text-align: center;
        letter-spacing: 0.3px;
      }
      .ne-lt-field {
        margin-bottom: 11px;
      }
      .ne-lt-field label {
        display: block;
        font-size: 11.5px;
        color: var(--m-label);
        margin-bottom: 5px;
      }
      .ne-lt-field input,
      .ne-lt-field select {
        width: 100%;
        height: 36px;
        box-sizing: border-box;
        padding: 0 11px;
        border: 1px solid var(--m-field-bd);
        border-radius: 10px;
        font-size: 13px;
        background: var(--m-field-bg);
        color: var(--m-field-ink);
        outline: none;
      }
      .ne-lt-modal[data-theme="night"] select option {
        background: #232630;
        color: #ffffff;
      }
      .ne-lt-range-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .ne-lt-field input[type="range"].ne-lt-range {
        flex: 1 1 auto;
        width: auto;
        height: 24px;
        padding: 0;
        border: none;
        background: transparent;
        accent-color: var(--m-save-bg);
        cursor: pointer;
        -webkit-appearance: none;
        appearance: none;
      }
      .ne-lt-field input[type="range"].ne-lt-range::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 999px;
        background: var(--m-toggle-off);
      }
      .ne-lt-field input[type="range"].ne-lt-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 16px;
        height: 16px;
        margin-top: -6px;
        border-radius: 50%;
        background: var(--m-save-bg);
        border: 2px solid #ffffff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.24);
      }
      .ne-lt-field input[type="number"].ne-lt-range-num {
        width: 64px;
        flex: 0 0 64px;
        padding: 0 6px;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      .ne-lt-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 4px 0 10px;
        margin-bottom: 10px;
        border-bottom: 1px solid var(--m-divider);
      }
      .ne-lt-switch-label {
        font-size: 12.5px;
        color: var(--m-field-ink);
      }
      .ne-lt-switch {
        position: relative;
        width: 40px;
        height: 22px;
        border-radius: 999px;
        background: var(--m-toggle-off);
        border: none;
        padding: 0;
        cursor: pointer;
        transition: background-color 0.2s ease;
        flex-shrink: 0;
      }
      .ne-lt-switch::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
        transition: transform 0.2s ease;
      }
      .ne-lt-switch[data-on="1"] {
        background: var(--m-save-bg);
      }
      .ne-lt-switch[data-on="1"]::after {
        transform: translateX(18px);
      }
      .ne-lt-section-note {
        font-size: 11px;
        color: var(--m-hint);
        margin: 2px 0 8px;
        line-height: 1.4;
      }
      .ne-lt-modal-btns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 14px;
      }
      .ne-lt-modal-btns button {
        height: 36px;
        border-radius: 10px;
        border: none;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }
      .ne-lt-btn-cancel {
        background: var(--m-cancel-bg);
        color: var(--m-cancel-ink);
      }
      .ne-lt-btn-save {
        background: var(--m-save-bg);
        color: #ffffff;
      }

      /* ====== 11. 插件管理页：网易云极简风生效范围选择器 ====== */
      .ne-lt-picker-box {
        margin-top: 10px;
        padding: 14px 12px 12px;
        border-radius: 14px;
        background: #f7f8fa;
        border: 1px solid rgba(24, 26, 32, 0.06);
        box-sizing: border-box;
      }
      .ne-lt-picker-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
      }
      .ne-lt-picker-title-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .ne-lt-picker-title {
        font-size: 13px;
        font-weight: 600;
        color: #1f2329;
        letter-spacing: 0.2px;
      }
      .ne-lt-picker-count {
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        color: #eb4650;
        background: rgba(235, 70, 80, 0.1);
        padding: 1px 7px;
        border-radius: 999px;
      }
      .ne-lt-picker-ops {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .ne-lt-picker-op {
        background: none;
        border: none;
        padding: 2px 0;
        font-size: 12px;
        color: #6b7280;
        cursor: pointer;
      }
      .ne-lt-picker-search {
        position: relative;
        display: flex;
        align-items: center;
        margin-bottom: 10px;
      }
      .ne-lt-picker-search-icon {
        position: absolute;
        left: 11px;
        width: 14px;
        height: 14px;
        color: #9aa0a8;
        pointer-events: none;
      }
      .ne-lt-picker-search input {
        width: 100%;
        height: 34px;
        padding: 0 30px 0 32px;
        box-sizing: border-box;
        border-radius: 999px;
        border: 1px solid rgba(24, 26, 32, 0.08);
        background: #ffffff;
        font-size: 12.5px;
        color: #1f2329;
        outline: none;
      }
      .ne-lt-picker-search input::placeholder {
        color: #a0a6b0;
      }
      .ne-lt-picker-search-clear {
        position: absolute;
        right: 8px;
        width: 20px;
        height: 20px;
        border: none;
        background: transparent;
        color: #9aa0a8;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        display: none;
        align-items: center;
        justify-content: center;
      }
      .ne-lt-picker-list {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
        max-height: 230px;
        overflow-y: auto;
      }
      .ne-lt-picker-item {
        position: relative;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 10px;
        background: #ffffff;
        border: 1px solid rgba(24, 26, 32, 0.06);
        font-size: 12.5px;
        color: #374151;
        cursor: pointer;
        box-sizing: border-box;
        transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
      }
      .ne-lt-picker-item[data-checked="1"] {
        background: rgba(235, 70, 80, 0.07);
        border-color: rgba(235, 70, 80, 0.32);
        color: #1f2329;
        font-weight: 500;
      }
      .ne-lt-picker-bar {
        width: 2.5px;
        height: 12px;
        border-radius: 99px;
        background: rgba(24, 26, 32, 0.14);
        flex-shrink: 0;
        transition: background-color 0.16s ease;
      }
      .ne-lt-picker-item[data-checked="1"] .ne-lt-picker-bar {
        background: #eb4650;
      }
      .ne-lt-picker-name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ne-lt-picker-tag {
        flex-shrink: 0;
        font-size: 10px;
        color: #9aa0a8;
      }
      .ne-lt-picker-item[data-checked="1"] .ne-lt-picker-tag {
        color: #eb4650;
      }
      .ne-lt-picker-empty {
        grid-column: 1 / -1;
        text-align: center;
        padding: 16px 8px;
        font-size: 12px;
        color: #9aa0a8;
      }
      .ne-lt-picker-tip {
        font-size: 11px;
        color: #8c9199;
        margin-top: 9px;
        line-height: 1.45;
      }
    `);

    function extractBgOrImg(container) {
      if (!container) return "";
      const img = container.tagName === "IMG" ? container : container.querySelector("img");
      if (img && (img.currentSrc || img.src)) {
        const src = img.currentSrc || img.src;
        if (src && !src.startsWith("about:")) return src;
      }
      const nodes = [container, ...container.querySelectorAll("div, span")];
      for (const node of nodes) {
        const bg = window.getComputedStyle(node).backgroundImage;
        if (bg && bg !== "none") {
          const m = bg.match(/url\(["']?(.*?)["']?\)/);
          if (m && m[1]) return m[1];
        }
      }
      return "";
    }

    function readDomRoomInfo(slotEl) {
      const roomEl = (slotEl && slotEl.closest(".chat-room-wrapper")) || document;
      let domTitle = "";

      const candidates = [];
      const localTitle = roomEl !== document ? roomEl.querySelector(".page-title") : null;
      if (localTitle) candidates.push(localTitle);
      document.querySelectorAll(".page-title").forEach((n) => candidates.push(n));

      for (let i = candidates.length - 1; i >= 0; i--) {
        const node = candidates[i];
        const t = stripOfflinePrefix(node.textContent || "");
        if (!t || IGNORED_TITLES.has(t)) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          domTitle = t;
          break;
        }
      }

      let charAvatar = "";
      let userAvatar = "";
      const midX = window.innerWidth / 2;
      const wrappers = roomEl.querySelectorAll(".chat-msg-wrapper");

      for (const w of wrappers) {
        if (charAvatar && userAvatar) break;
        const av = w.querySelector(".chat-msg-avatar") || w.querySelector('[class*="avatar"]');
        if (!av) continue;
        const url = extractBgOrImg(av);
        if (!url) continue;

        const isUser =
          !!w.querySelector(".chat-bubble-role-user") ||
          w.getAttribute("data-role") === "user" ||
          /user|self|right/.test(w.className || "");
        const isAssistant =
          !!w.querySelector(".chat-bubble-role-assistant") ||
          w.getAttribute("data-role") === "assistant" ||
          /assistant|other|left/.test(w.className || "");

        if (isUser && !userAvatar) {
          userAvatar = url;
        } else if (isAssistant && !charAvatar) {
          charAvatar = url;
        } else {
          const rect = av.getBoundingClientRect();
          if (rect.width > 0) {
            if (rect.left + rect.width / 2 > midX) {
              if (!userAvatar) userAvatar = url;
            } else {
              if (!charAvatar) charAvatar = url;
            }
          }
        }
      }

      return { roomEl, domTitle, charAvatar, userAvatar };
    }

    function isEntityDeletedOrHidden(obj) {
      if (!obj || typeof obj !== "object") return false;
      return Boolean(
        obj.deleted === true ||
          obj.isDeleted === true ||
          obj.hidden === true ||
          obj.isHidden === true ||
          obj.hiddenInList === true ||
          obj.archived === true ||
          obj.isArchived === true ||
          obj.removed === true ||
          obj.isRemoved === true ||
          obj.dissolved === true ||
          obj.isDissolved === true ||
          obj.visible === false ||
          obj.showInList === false ||
          obj.inMessageList === false ||
          obj.deletedAt
      );
    }

    function isOrphanedSession(session, isGroup, dir) {
      if (!session || typeof session !== "object") return true;
      if (isEntityDeletedOrHidden(session)) return true;
      if (isGroup) return false;

      const hasContacts = dir.contacts.length > 0;
      const hasChars = dir.characters.length > 0;
      if (!hasContacts && !hasChars) return false;

      for (const k of ["contactId", "contact_id"]) {
        const raw = session[k];
        if (raw !== undefined && raw !== null && String(raw).trim()) {
          const ref = String(raw).trim();
          const ct = dir.contactById.get(ref);
          if (ct) {
            if (isEntityDeletedOrHidden(ct)) return true;
            if (hasChars) {
              const chFk =
                ct.characterId || ct.charId || ct.cardId || ct.character_id || ct.char_id;
              if (chFk !== undefined && chFk !== null && String(chFk).trim()) {
                const ch = dir.charById.get(String(chFk).trim());
                if (!ch || isEntityDeletedOrHidden(ch)) return true;
              }
            }
          } else {
            const chDirect = dir.charById.get(ref);
            if (!chDirect || isEntityDeletedOrHidden(chDirect)) return true;
          }
        }
      }

      if (hasChars) {
        for (const k of ["characterId", "charId", "cardId", "character_id", "char_id"]) {
          const raw = session[k];
          if (raw !== undefined && raw !== null && String(raw).trim()) {
            const ch = dir.charById.get(String(raw).trim());
            if (!ch || isEntityDeletedOrHidden(ch)) return true;
          }
        }
      }

      return false;
    }

    function hasSessionMessageActivity(session, msgCount) {
      if (msgCount > 0) return true;
      if (!session || typeof session !== "object") return false;
      if (
        session.pinned === true ||
        session.isPinned === true ||
        session.isTop === true ||
        session.top === true ||
        session.sticky === true
      ) {
        return true;
      }
      for (const k of ["messageCount", "msgCount", "unreadCount", "unread"]) {
        if (Number(session[k]) > 0) return true;
      }
      for (const k of [
        "lastMessage",
        "lastMsg",
        "lastMessageText",
        "lastMessageContent",
        "lastContent",
        "lastText",
        "preview",
        "snippet",
        "lastMessageId",
      ]) {
        const v = session[k];
        if (typeof v === "string" && v.trim()) return true;
        if (v && typeof v === "object" && (v.content || v.text || v.id || v.mediaType)) {
          return true;
        }
      }
      return msgCount < 0;
    }

    async function getAllChatrooms() {
      const nameCache = await readStore(STORAGE_NAMES, {});
      const dir = await loadDirectory();
      const { sessions, resolveSession } = dir;
      const list = [];
      const seen = new Set();
      const liveIds = new Set();
      const canReadMsgs = Boolean(ctx.data.messages && typeof ctx.data.messages.list === "function");

      for (const s of sessions) {
        if (!s || !s.id) continue;
        const id = String(s.id);
        liveIds.add(id);
        if (seen.has(id)) continue;

        const info = resolveSession(s, nameCache);
        if (isOrphanedSession(s, info.isGroup, dir)) continue;

        let msgCount = -1;
        if (canReadMsgs) {
          try {
            const res = await Promise.resolve(ctx.data.messages.list(id));
            if (Array.isArray(res)) msgCount = res.length;
            else if (res && Array.isArray(res.items)) msgCount = res.items.length;
            else if (res && Array.isArray(res.list)) msgCount = res.list.length;
            else if (res && Array.isArray(res.data)) msgCount = res.data.length;
          } catch {}
        }
        if (!hasSessionMessageActivity(s, msgCount)) continue;

        seen.add(id);
        list.push({ id, name: info.name, isGroup: info.isGroup });
      }

      if (liveIds.size > 0 && nameCache && typeof nameCache === "object") {
        let dirty = false;
        const cleaned = { ...nameCache };
        for (const id of Object.keys(cleaned)) {
          if (!liveIds.has(id)) {
            delete cleaned[id];
            dirty = true;
          }
        }
        if (dirty) writeStore(STORAGE_NAMES, cleaned);
      }

      return list;
    }

    async function buildRoomPickerUI(container) {
      const rooms = await getAllChatrooms();
      const selectedSet = await readSelectedSet();
      let keyword = "";

      container.innerHTML = "";
      const box = document.createElement("div");
      box.className = "ne-lt-picker-box";

      const head = document.createElement("div");
      head.className = "ne-lt-picker-head";

      const titleWrap = document.createElement("div");
      titleWrap.className = "ne-lt-picker-title-wrap";
      const title = document.createElement("div");
      title.className = "ne-lt-picker-title";
      title.textContent = "生效聊天室";
      const countEl = document.createElement("span");
      countEl.className = "ne-lt-picker-count";
      titleWrap.appendChild(title);
      titleWrap.appendChild(countEl);

      const ops = document.createElement("div");
      ops.className = "ne-lt-picker-ops";

      const btnAll = document.createElement("button");
      btnAll.type = "button";
      btnAll.className = "ne-lt-picker-op";
      btnAll.textContent = "全选";

      const btnClear = document.createElement("button");
      btnClear.type = "button";
      btnClear.className = "ne-lt-picker-op";
      btnClear.textContent = "清空";

      ops.appendChild(btnAll);
      ops.appendChild(btnClear);
      head.appendChild(titleWrap);
      head.appendChild(ops);
      box.appendChild(head);

      const searchWrap = document.createElement("div");
      searchWrap.className = "ne-lt-picker-search";
      searchWrap.innerHTML = `<svg class="ne-lt-picker-search-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`;
      const searchInput = document.createElement("input");
      searchInput.type = "text";
      searchInput.placeholder = "搜索角色名或群聊...";
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "ne-lt-picker-search-clear";
      clearBtn.textContent = "×";
      searchWrap.appendChild(searchInput);
      searchWrap.appendChild(clearBtn);
      box.appendChild(searchWrap);

      const listEl = document.createElement("div");
      listEl.className = "ne-lt-picker-list";
      box.appendChild(listEl);

      const tip = document.createElement("div");
      tip.className = "ne-lt-picker-tip";
      tip.textContent =
        "仅对点亮的聊天室生效；本页头像链接为全局默认，聊天室内点击歌名或红心可单独修改当前聊天室头像、头像尺寸与显示位置。";
      box.appendChild(tip);
      container.appendChild(box);

      const getFiltered = () => {
        const kw = keyword.trim().toLowerCase();
        if (!kw) return rooms;
        return rooms.filter((r) => (r.name || "").toLowerCase().includes(kw));
      };

      const renderList = () => {
        const activeSelectedCount = rooms.filter((r) => selectedSet.has(r.id)).length;
        countEl.textContent = `${activeSelectedCount}/${rooms.length}`;
        clearBtn.style.display = keyword ? "inline-flex" : "none";
        listEl.innerHTML = "";

        const visible = getFiltered();
        if (!rooms.length) {
          const empty = document.createElement("div");
          empty.className = "ne-lt-picker-empty";
          empty.textContent = "暂未读取到聊天室，点进目标聊天室一次后将自动列出";
          listEl.appendChild(empty);
          return;
        }
        if (!visible.length) {
          const empty = document.createElement("div");
          empty.className = "ne-lt-picker-empty";
          empty.textContent = "没有匹配的聊天室";
          listEl.appendChild(empty);
          return;
        }

        for (const room of visible) {
          const checked = selectedSet.has(room.id);
          const item = document.createElement("div");
          item.className = "ne-lt-picker-item";
          item.setAttribute("data-checked", checked ? "1" : "0");

          const bar = document.createElement("span");
          bar.className = "ne-lt-picker-bar";

          const nameEl = document.createElement("span");
          nameEl.className = "ne-lt-picker-name";
          nameEl.textContent = room.name;

          const tag = document.createElement("span");
          tag.className = "ne-lt-picker-tag";
          tag.textContent = room.isGroup ? "群" : "单";

          item.appendChild(bar);
          item.appendChild(nameEl);
          item.appendChild(tag);

          item.addEventListener("click", async () => {
            if (selectedSet.has(room.id)) selectedSet.delete(room.id);
            else selectedSet.add(room.id);
            await writeStore(STORAGE_SELECTED, Array.from(selectedSet));
            renderList();
            ctx.system.bus.emit("ne-lt:refresh", {});
          });

          listEl.appendChild(item);
        }
      };

      searchInput.addEventListener("input", () => {
        keyword = searchInput.value;
        renderList();
      });

      clearBtn.addEventListener("click", () => {
        keyword = "";
        searchInput.value = "";
        renderList();
        searchInput.focus();
      });

      btnAll.addEventListener("click", async () => {
        getFiltered().forEach((r) => selectedSet.add(r.id));
        await writeStore(STORAGE_SELECTED, Array.from(selectedSet));
        renderList();
        ctx.system.bus.emit("ne-lt:refresh", {});
      });

      btnClear.addEventListener("click", async () => {
        if (keyword.trim()) {
          getFiltered().forEach((r) => selectedSet.delete(r.id));
        } else {
          selectedSet.clear();
        }
        await writeStore(STORAGE_SELECTED, Array.from(selectedSet));
        renderList();
        ctx.system.bus.emit("ne-lt:refresh", {});
      });

      renderList();
    }

    ctx.ui.slot("settings.section", (el) => {
      const refresh = () => {
        buildRoomPickerUI(el);
      };
      refresh();
      const offBus = ctx.system.bus.on("ne-lt:refresh", refresh);
      return () => {
        if (typeof offBus === "function") offBus();
      };
    });

    async function openQuickEditor(sessionId, roomName) {
      const customMap = await readStore(STORAGE_CUSTOM_AVATARS, {});
      const curCustom = (sessionId && customMap[sessionId]) || {};

      ctx.ui.openModal((modalEl, { close }) => {
        const s = ctx.system.settings.all();
        const curTheme = s.theme === "day" ? "day" : "night";
        const curAvSize = clampAvatarSize(s.chatAvatarSize);
        const curAvMode = s.chatAvatarMode === "first" ? "first" : "every";
        let liveOn = s.liveTimer !== false;

        modalEl.classList.add("ne-lt-modal-host");
        modalEl.innerHTML = "";

        const safeClose = () => {
          modalEl.classList.remove("ne-lt-modal-host");
          close();
        };

        const box = document.createElement("div");
        box.className = "ne-lt-modal";
        box.setAttribute("data-theme", curTheme);
        box.innerHTML = `
          <h4>一起听 · 快捷编辑</h4>
          <div class="ne-lt-field">
            <label>配色模式（整页同步切换）</label>
            <select data-k="theme">
              <option value="night" ${curTheme === "night" ? "selected" : ""}>暗听（夜间）</option>
              <option value="day" ${curTheme === "day" ? "selected" : ""}>白噪（日间）</option>
            </select>
          </div>
          <div class="ne-lt-field">
            <label>聊天内头像尺寸（px，默认 ${DEFAULT_CHAT_AVATAR_SIZE}）</label>
            <div class="ne-lt-range-row">
              <input type="range" class="ne-lt-range" data-k="chatAvatarSizeRange" min="18" max="56" step="1" />
              <input type="number" class="ne-lt-range-num" data-k="chatAvatarSize" min="18" max="56" />
            </div>
          </div>
          <div class="ne-lt-field">
            <label>聊天内头像显示位置</label>
            <select data-k="chatAvatarMode">
              <option value="every" ${curAvMode === "every" ? "selected" : ""}>每一条（默认）</option>
              <option value="first" ${curAvMode === "first" ? "selected" : ""}>仅首条（连续发言仅首条带头像）</option>
            </select>
          </div>
          <div class="ne-lt-field">
            <label>歌名</label>
            <input type="text" data-k="songTitle" />
          </div>
          <div class="ne-lt-field">
            <label>副标题 / 歌词</label>
            <input type="text" data-k="songSub" />
          </div>
          <div class="ne-lt-field">
            <label>起始已听分钟（仅修改此项时重置累计）</label>
            <input type="number" data-k="baseMinutes" />
          </div>
          <div class="ne-lt-switch-row">
            <span class="ne-lt-switch-label">实时累计分钟</span>
            <button type="button" class="ne-lt-switch" data-k="liveTimer" data-on="${liveOn ? "1" : "0"}"></button>
          </div>
          <div class="ne-lt-section-note">以下两项仅单独修改「${(roomName || "当前聊天室").replace(/</g, "&lt;")}」顶栏头像（留空则沿用全局或自动读取）</div>
          <div class="ne-lt-field">
            <label>本聊天室左侧角色头像链接</label>
            <input type="text" data-k="roomCharAvatar" placeholder="留空使用全局 / 自动读取" />
          </div>
          <div class="ne-lt-field">
            <label>本聊天室右侧我的头像链接</label>
            <input type="text" data-k="roomUserAvatar" placeholder="留空使用全局 / 自动读取" />
          </div>
          <div class="ne-lt-modal-btns">
            <button type="button" class="ne-lt-btn-cancel">取消</button>
            <button type="button" class="ne-lt-btn-save">保存</button>
          </div>
        `;

        const selTheme = box.querySelector('[data-k="theme"]');
        const avRange = box.querySelector('[data-k="chatAvatarSizeRange"]');
        const avInput = box.querySelector('[data-k="chatAvatarSize"]');
        const selAvMode = box.querySelector('[data-k="chatAvatarMode"]');
        const liveBtn = box.querySelector('[data-k="liveTimer"]');

        avRange.value = String(curAvSize);
        avInput.value = String(curAvSize);
        box.querySelector('[data-k="songTitle"]').value = s.songTitle || "";
        box.querySelector('[data-k="songSub"]').value = s.songSub || "";
        box.querySelector('[data-k="baseMinutes"]').value = Number(s.baseMinutes) || 0;
        box.querySelector('[data-k="roomCharAvatar"]').value = curCustom.char || "";
        box.querySelector('[data-k="roomUserAvatar"]').value = curCustom.user || "";

        selTheme.addEventListener("change", () => {
          box.setAttribute("data-theme", selTheme.value === "day" ? "day" : "night");
        });

        avRange.addEventListener("input", () => {
          avInput.value = avRange.value;
        });

        avInput.addEventListener("input", () => {
          const n = Number(avInput.value);
          if (Number.isFinite(n) && n >= 18 && n <= 56) {
            avRange.value = String(Math.round(n));
          }
        });

        liveBtn.addEventListener("click", () => {
          liveOn = !liveOn;
          liveBtn.setAttribute("data-on", liveOn ? "1" : "0");
        });

        box.querySelector(".ne-lt-btn-cancel").addEventListener("click", safeClose);
        box.querySelector(".ne-lt-btn-save").addEventListener("click", async () => {
          const nextTheme = selTheme.value === "day" ? "day" : "night";
          const nextAvSize = clampAvatarSize(avInput.value);
          const nextAvMode = selAvMode.value === "first" ? "first" : "every";
          const nextBase = Math.max(0, Number(box.querySelector('[data-k="baseMinutes"]').value) || 0);
          const prevBase = Math.max(0, Number(s.baseMinutes) || 0);

          ctx.system.settings.set("theme", nextTheme);
          ctx.system.settings.set("chatAvatarSize", nextAvSize);
          ctx.system.settings.set("chatAvatarMode", nextAvMode);
          ctx.system.settings.set("songTitle", box.querySelector('[data-k="songTitle"]').value.trim() || "我们俩");
          ctx.system.settings.set("songSub", box.querySelector('[data-k="songSub"]').value.trim());
          ctx.system.settings.set("baseMinutes", nextBase);
          ctx.system.settings.set("liveTimer", liveOn);

          if (nextBase !== prevBase) {
            await computePersistentMinutes({ baseMinutes: nextBase, liveTimer: liveOn }, true);
          }

          if (sessionId) {
            const latestCustom = await readStore(STORAGE_CUSTOM_AVATARS, {});
            const rChar = box.querySelector('[data-k="roomCharAvatar"]').value.trim();
            const rUser = box.querySelector('[data-k="roomUserAvatar"]').value.trim();
            if (rChar || rUser) {
              latestCustom[sessionId] = { char: rChar, user: rUser };
            } else {
              delete latestCustom[sessionId];
            }
            await writeStore(STORAGE_CUSTOM_AVATARS, latestCustom);
          }

          ctx.system.bus.emit("ne-lt:refresh", {});
          safeClose();
          ctx.ui.toast(nextTheme === "day" ? "已保存 · 白噪（日间）" : "已保存 · 暗听（夜间）");
        });

        modalEl.appendChild(box);
      });
    }

    const TIME_DIVIDER_RE = /^(今天|昨天|前天|星期[一二三四五六日天]|周[一二三四五六日天]|\d{1,4}[年/-]\d{1,2}|\d{1,2}月\d{1,2}日|\d{1,2}:\d{2})/;

    function clearNativeModalAnnotations() {
      const mAttrs = [
        "data-ne-native-modal",
        "data-ne-modal-theme",
        "data-ne-modal-title",
        "data-ne-modal-head",
        "data-ne-modal-body",
        "data-ne-modal-preview",
        "data-ne-modal-label",
        "data-ne-modal-yen",
        "data-ne-modal-amount-row",
        "data-ne-modal-btn-row",
        "data-ne-modal-btn",
      ];
      document.querySelectorAll(mAttrs.map((a) => `[${a}]`).join(",")).forEach((node) => {
        mAttrs.forEach((k) => removeAttr(node, k));
      });
    }

    function clearRoomAnnotations(scope) {
      clearNativeModalAnnotations();
      if (!scope) return;
      removeAttr(scope, "data-ne-silent-menu");
      scope.querySelectorAll(".ne-voice-tr").forEach((n) => n.remove());
      scope.querySelectorAll(".chat-monologue-heart").forEach((h) => {
        h.style.removeProperty("--ne-heart-x");
        h.style.removeProperty("--ne-heart-y");
      });
      const attrs = [
        "data-ne-nav",
        "data-ne-hide-avatar",
        "data-ne-split",
        "data-ne-tr",
        "data-ne-has-tr",
        "data-ne-tr-trigger",
        "data-ne-unwrap",
        "data-ne-part",
        "data-ne-bare",
        "data-ne-card-icon",
        "data-ne-card-dim",
        "data-ne-edit-card",
        "data-ne-select-bar",
        "data-ne-select-cancel",
        "data-ne-select-check",
        "data-ne-plus-icon",
        "data-ne-composer",
        "data-ne-offline",
        "data-ne-offline-stop",
        "data-ne-typing",
        "data-ne-has-text",
        "data-ne-send-keep",
        "data-ne-ta-wrap",
        "data-ne-act",
        "data-ne-stop",
        "data-ne-stop-btn",
        "data-ne-voice-hidden",
        "data-ne-arrow-before",
        "data-ne-arrow-after",
        "data-ne-ctx-arrow",
      ];
      scope.querySelectorAll(attrs.map((a) => `[${a}]`).join(",")).forEach((node) => {
        attrs.forEach((k) => removeAttr(node, k));
      });
    }

    /* 聊天内头像显示模式：仅首条（连续发言占位隐藏，跨时间分割线与切换发言人时恢复） */
    function annotateChatAvatars(roomEl, avMode) {
      if (!roomEl) return;
      const scrollRoot = roomEl.querySelector(".chat-scroll-anchored") || roomEl;

      if (avMode !== "first") {
        scrollRoot.querySelectorAll(".chat-msg-wrapper[data-ne-hide-avatar]").forEach((w) => {
          removeAttr(w, "data-ne-hide-avatar");
        });
        return;
      }

      const nodes = scrollRoot.querySelectorAll(
        ".chat-msg-wrapper, .chat-sys-msg, .chat-system-instruction-card"
      );
      const roomRect = scrollRoot.getBoundingClientRect();
      const midX = roomRect.width > 0 ? roomRect.left + roomRect.width / 2 : window.innerWidth / 2;

      let prevSenderKey = "";

      for (const node of nodes) {
        if (node.matches(".chat-sys-msg, .chat-system-instruction-card")) {
          if ((node.textContent || "").trim()) {
            prevSenderKey = "";
          }
          continue;
        }

        // 若该消息上方紧邻一个未带 .chat-sys-msg 类名的时间分割行，则重置连续计数
        const rowAnchor =
          node.parentElement &&
          node.parentElement !== scrollRoot &&
          node.parentElement.querySelectorAll(".chat-msg-wrapper").length === 1
            ? node.parentElement
            : node;
        const prevSib = rowAnchor.previousElementSibling;
        if (
          prevSib &&
          !prevSib.matches(".chat-msg-wrapper") &&
          !prevSib.querySelector(".chat-msg-wrapper")
        ) {
          const prevTxt = (prevSib.textContent || "").trim();
          if (prevTxt && prevTxt.length <= 24 && TIME_DIVIDER_RE.test(prevTxt)) {
            prevSenderKey = "";
          }
        }

        let role = "";
        if (
          node.querySelector(".chat-bubble-role-user") ||
          node.getAttribute("data-role") === "user" ||
          /user|self|right/.test(node.className || "")
        ) {
          role = "user";
        } else if (
          node.querySelector(".chat-bubble-role-assistant") ||
          node.getAttribute("data-role") === "assistant" ||
          /assistant|other|left/.test(node.className || "")
        ) {
          role = "assistant";
        } else {
          const avEl = node.querySelector(".chat-msg-avatar");
          if (avEl) {
            const r = avEl.getBoundingClientRect();
            if (r.width > 0) {
              role = r.left + r.width / 2 > midX ? "user" : "assistant";
            }
          }
        }

        if (!role) {
          removeAttr(node, "data-ne-hide-avatar");
          prevSenderKey = "";
          continue;
        }

        // 群聊场景下附加头像 URL 作为区分键，避免不同角色连发时误隐藏第二个角色的头像
        const avEl = node.querySelector(".chat-msg-avatar");
        const avUrl = role === "assistant" && avEl ? extractBgOrImg(avEl) : "";
        const senderKey = `${role}|${avUrl}`;

        if (prevSenderKey && senderKey === prevSenderKey) {
          setAttr(node, "data-ne-hide-avatar", "1");
        } else {
          removeAttr(node, "data-ne-hide-avatar");
        }
        prevSenderKey = senderKey;
      }
    }

    function annotateNavButtons(roomEl) {
      if (!roomEl) return;
      const headerContent = roomEl.querySelector(".page-header-content");
      if (!headerContent) return;

      const btns = Array.from(headerContent.querySelectorAll("button")).filter((b) => {
        if (b.closest(".ne-lt-header")) return false;
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (!btns.length) return;

      let backBtn = headerContent.querySelector(".page-back-btn");
      if (!backBtn || !btns.includes(backBtn)) {
        backBtn = btns.reduce((best, cur) =>
          cur.getBoundingClientRect().left < best.getBoundingClientRect().left ? cur : best
        );
      }
      if (backBtn) setAttr(backBtn, "data-ne-nav", "back");

      const rightBtns = btns.filter((b) => b !== backBtn);
      if (rightBtns.length) {
        const moreBtn = rightBtns.reduce((best, cur) =>
          cur.getBoundingClientRect().right > best.getBoundingClientRect().right ? cur : best
        );
        if (moreBtn && moreBtn.getBoundingClientRect().left > window.innerWidth * 0.45) {
          setAttr(moreBtn, "data-ne-nav", "more");
        }
      }
    }

    function annotateCardIcons(roomEl) {
      const markCard = (cardSelector, bodySelector, iconType) => {
        roomEl.querySelectorAll(cardSelector).forEach((card) => {
          const fullText = (card.textContent || "").trim();
          if (CLAIMED_RE.test(fullText)) setAttr(card, "data-ne-card-dim", "1");
          else removeAttr(card, "data-ne-card-dim");

          const body = card.querySelector(bodySelector);
          if (!body) return;

          let iconEl = null;
          const allNodes = body.querySelectorAll("div, span, svg, img");
          for (const n of allNodes) {
            const t = (n.textContent || "").trim();
            if (t === "🧧" || t === "💰" || t === "💸" || t === "💴") {
              if (n.children.length === 0) {
                iconEl = n;
                break;
              }
            }
          }
          if (!iconEl) {
            let row = body;
            while (row.children.length === 1 && row.firstElementChild) {
              row = row.firstElementChild;
            }
            if (row.children.length >= 2) {
              const first = row.firstElementChild;
              const ft = (first.textContent || "").trim();
              if (!/\d/.test(ft) && ft.length <= 3) {
                iconEl = first;
              }
            }
          }
          if (iconEl) setAttr(iconEl, "data-ne-card-icon", iconType);
        });
      };

      markCard(".chat-red-packet-card", ".chat-red-packet-body", "redpacket");
      markCard(".chat-transfer-card", ".chat-transfer-body", "transfer");
    }

    function isColorVisible(c) {
      if (!c || c === "transparent" || c === "none") return false;
      const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
      if (!m) return true;
      return m[4] === undefined ? true : parseFloat(m[4]) > 0.05;
    }

    function isLightColor(c) {
      const m = (c || "").match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
      if (!m) return false;
      const a = m[4] === undefined ? 1 : parseFloat(m[4]);
      return a > 0.45 && Number(m[1]) > 205 && Number(m[2]) > 205 && Number(m[3]) > 205;
    }

    function detectArrowSide(st) {
      if (!st) return "";
      const bt = parseFloat(st.borderTopWidth) || 0;
      const bb = parseFloat(st.borderBottomWidth) || 0;
      const bl = parseFloat(st.borderLeftWidth) || 0;
      const br = parseFloat(st.borderRightWidth) || 0;
      const ct = bt > 0 && isColorVisible(st.borderTopColor);
      const cb = bb > 0 && isColorVisible(st.borderBottomColor);
      const cl = bl > 0 && isColorVisible(st.borderLeftColor);
      const cr = br > 0 && isColorVisible(st.borderRightColor);
      const count = (ct ? 1 : 0) + (cb ? 1 : 0) + (cl ? 1 : 0) + (cr ? 1 : 0);
      if (count === 1) {
        if (ct) return "top";
        if (cb) return "bottom";
        if (cl) return "left";
        if (cr) return "right";
      }
      if (isColorVisible(st.backgroundColor)) {
        const w = parseFloat(st.width) || 0;
        const h = parseFloat(st.height) || 0;
        if ((w > 0 && w <= 24 && h > 0 && h <= 24) || (st.transform && st.transform !== "none")) {
          return "bg";
        }
      }
      return "";
    }

    function annotateContextMenus(roomEl) {
      if (!roomEl) return;
      roomEl.querySelectorAll(".ctx-menu").forEach((menu) => {
        const beforeSt = window.getComputedStyle(menu, "::before");
        if (beforeSt && beforeSt.content && beforeSt.content !== "none") {
          const side = detectArrowSide(beforeSt);
          if (side) setAttr(menu, "data-ne-arrow-before", side);
        }
        const afterSt = window.getComputedStyle(menu, "::after");
        if (afterSt && afterSt.content && afterSt.content !== "none") {
          const side = detectArrowSide(afterSt);
          if (side) setAttr(menu, "data-ne-arrow-after", side);
        }

        menu.querySelectorAll("div, span, i, svg").forEach((ch) => {
          if (ch.closest(".ctx-menu-btn") || ch.classList.contains("ctx-menu-btn")) return;
          if ((ch.textContent || "").trim()) return;
          if (ch.tagName.toLowerCase() === "svg") {
            setAttr(ch, "data-ne-ctx-arrow", "svg");
            return;
          }
          const rect = ch.getBoundingClientRect();
          const cls = String(ch.className || "");
          if ((rect.width <= 28 && rect.height <= 28) || /arrow|caret|tip|tail|tri/i.test(cls)) {
            const st = window.getComputedStyle(ch);
            const side = detectArrowSide(st);
            if (side) setAttr(ch, "data-ne-ctx-arrow", side);
          }
        });
      });
    }

    function annotatePlusMenu(roomEl) {
      if (!roomEl) return;
      const menu = roomEl.querySelector(".chat-plus-menu");
      if (!menu) return;

      menu.querySelectorAll("div, span").forEach((el) => {
        if (el === menu) return;
        const r = el.getBoundingClientRect();
        if (r.width < 28 || r.width > 74 || Math.abs(r.width - r.height) > 12) return;

        const txt = (el.textContent || "").trim();
        if (txt.length > 2 || /[\u4e00-\u9fa5]/.test(txt)) return;

        const st = window.getComputedStyle(el);
        const hasIconOrBg = Boolean(el.querySelector("svg")) || isLightColor(st.backgroundColor);
        if (!hasIconOrBg) return;

        if (el.parentElement && el.parentElement !== menu && el.parentElement.hasAttribute("data-ne-plus-icon")) {
          return;
        }
        setAttr(el, "data-ne-plus-icon", "1");
      });
    }

    function annotateNativeModals(theme) {
      const PRIMARY_RE = /^(发送|注入|确认转账|塞入红包|确认|确定|保存|生成|提交|创建|添加|开始|发起通话|发送位置|送出|赠送|发出|立即发送|发送礼物)$/;
      const activeCards = new Set();

      const hasOverlayAncestor = (card) => {
        let p = card ? card.parentElement : null;
        while (p && p !== document.body && p !== document.documentElement) {
          const st = window.getComputedStyle(p);
          if (st.position === "fixed" || st.position === "absolute") {
            const r = p.getBoundingClientRect();
            if (r.width >= window.innerWidth * 0.8 && r.height >= window.innerHeight * 0.75) {
              return true;
            }
          }
          p = p.parentElement;
        }
        return false;
      };

      const isExcludedInner = (el) =>
        Boolean(
          !el ||
            el.classList.contains("chat-inline-edit-textarea") ||
            el.classList.contains("chat-input-textarea") ||
            el.closest(".ne-lt-modal, .ne-lt-picker-box, .chat-scroll-anchored, .chat-input-bar, .chat-plus-menu, .chat-emoji-panel-wrap, .ctx-menu, .page-header")
        );

      const findModalCard = (innerEl, requireOverlay) => {
        if (isExcludedInner(innerEl)) return null;
        let cur = innerEl.parentElement;
        while (cur && cur !== document.body) {
          if (cur.classList.contains("chat-room-wrapper")) return null;
          const r = cur.getBoundingClientRect();
          const st = window.getComputedStyle(cur);
          const hasBg = isColorVisible(st.backgroundColor) || cur.hasAttribute("data-ne-native-modal");
          const isCardSize =
            r.width >= 220 &&
            r.width <= window.innerWidth * 0.94 &&
            r.height >= 110 &&
            r.height <= window.innerHeight * 0.9;
          if (hasBg && isCardSize) {
            if (!requireOverlay || hasOverlayAncestor(cur)) {
              return cur;
            }
            return null;
          }
          cur = cur.parentElement;
        }
        return null;
      };

      const applyModalStyle = (card, kind, primaryRe) => {
        if (!card || activeCards.has(card)) return;
        activeCards.add(card);
        setAttr(card, "data-ne-native-modal", kind);
        setAttr(card, "data-ne-modal-theme", theme);

        let cancelBtn = null;
        let primaryBtn = null;
        card.querySelectorAll("button").forEach((btn) => {
          const t = (btn.textContent || "").trim();
          if (t === "取消") {
            cancelBtn = btn;
            setAttr(btn, "data-ne-modal-btn", "cancel");
          } else if (t === "×" || t === "✕") {
            setAttr(btn, "data-ne-modal-btn", "close");
          } else if (primaryRe.test(t)) {
            primaryBtn = btn;
            setAttr(btn, "data-ne-modal-btn", "primary");
          }
        });

        if (cancelBtn && primaryBtn) {
          let row = cancelBtn.parentElement;
          while (row && row !== card && !row.contains(primaryBtn)) {
            row = row.parentElement;
          }
          if (
            row &&
            row !== card &&
            !row.querySelector("textarea, input:not([type='file'])") &&
            !row.hasAttribute("data-ne-modal-preview")
          ) {
            setAttr(row, "data-ne-modal-btn-row", "1");
          }
        }

        if (kind === "transfer" || kind === "redpacket") {
          let children = Array.from(card.children);
          if (children.length === 1 && children[0].children.length >= 2) {
            children = Array.from(children[0].children);
          }
          if (children.length >= 2) {
            setAttr(children[0], "data-ne-modal-head", "1");
            setAttr(children[1], "data-ne-modal-body", "1");
          }
          card.querySelectorAll("div, span, label").forEach((el) => {
            if (el.children.length > 0) return;
            const t = (el.textContent || "").trim();
            if (t === "¥" || t === "￥") {
              setAttr(el, "data-ne-modal-yen", "1");
              const p = el.parentElement;
              if (p && p !== card && p.querySelector("input")) {
                setAttr(p, "data-ne-modal-amount-row", "1");
              }
            } else if (t === "金额" || t === "备注" || t === "留言") {
              setAttr(el, "data-ne-modal-label", "1");
            }
          });
          return;
        }

        const previewCandidates = [];
        card.querySelectorAll("div, label").forEach((el) => {
          if (el === card || el.hasAttribute("data-ne-modal-btn-row")) return;
          if (el.querySelector("textarea, input:not([type='file']), button")) return;
          const r = el.getBoundingClientRect();
          if (r.width < 120 || r.height < 52) return;
          const st = window.getComputedStyle(el);
          const hasGradient = /gradient\(/i.test(st.backgroundImage || "");
          const txt = (el.textContent || "").trim();
          const isUploadOrPreview =
            hasGradient ||
            /输入文字.{0,2}生成图片|点击上传图片|选择图片|上传图片/.test(txt) ||
            (Boolean(el.querySelector("input[type='file']")) && r.height >= 64);
          if (isUploadOrPreview) previewCandidates.push(el);
        });
        const outermostPreviews = previewCandidates.filter(
          (el) => !previewCandidates.some((other) => other !== el && other.contains(el))
        );
        outermostPreviews.forEach((el) => setAttr(el, "data-ne-modal-preview", "1"));

        let titleMarked = false;
        card.querySelectorAll("h1, h2, h3, h4").forEach((h) => {
          if (!h.closest("[data-ne-modal-preview]")) {
            setAttr(h, "data-ne-modal-title", "1");
            titleMarked = true;
          }
        });
        if (!titleMarked) {
          const nodes = card.querySelectorAll("div, span, p");
          for (const el of nodes) {
            if (el.children.length > 0) continue;
            if (el.closest("button, textarea, input, select, [data-ne-modal-preview], [data-ne-modal-btn-row]")) continue;
            const t = (el.textContent || "").trim();
            if (t && t.length <= 20) {
              setAttr(el, "data-ne-modal-title", "1");
              break;
            }
          }
        }
      };

      document.querySelectorAll("button").forEach((btn) => {
        if (isExcludedInner(btn)) return;
        const bt = (btn.textContent || "").trim();
        if (bt === "确认转账" || bt === "塞入红包") {
          const card = findModalCard(btn, false);
          applyModalStyle(card, bt === "确认转账" ? "transfer" : "redpacket", /^(确认转账|塞入红包)$/);
        } else if (bt === "注入") {
          const card = findModalCard(btn, false);
          applyModalStyle(card, "instruction", /^注入$/);
        }
      });

      document.querySelectorAll("textarea").forEach((ta) => {
        if (isExcludedInner(ta)) return;
        const ph = ta.getAttribute("placeholder") || "";
        if (/语音/.test(ph)) {
          applyModalStyle(findModalCard(ta, false), "voice", /^发送$/);
        } else if (/描述图片|图片内容/.test(ph)) {
          applyModalStyle(findModalCard(ta, false), "textimg", /^发送$/);
        }
      });

      document.querySelectorAll("div, span, label").forEach((el) => {
        if (el.children.length > 0 || isExcludedInner(el)) return;
        const t = (el.textContent || "").trim();
        if (t === "点击上传图片" || t === "输入文字，生成图片") {
          applyModalStyle(findModalCard(el, false), t === "点击上传图片" ? "photo" : "textimg", /^发送$/);
        }
      });

      document.querySelectorAll("button").forEach((btn) => {
        if (isExcludedInner(btn)) return;
        if ((btn.textContent || "").trim() !== "取消") return;
        const card = findModalCard(btn, true);
        if (!card || activeCards.has(card)) return;
        const hasPrimary = Array.from(card.querySelectorAll("button")).some((b) =>
          PRIMARY_RE.test((b.textContent || "").trim())
        );
        if (hasPrimary) {
          applyModalStyle(card, "generic", PRIMARY_RE);
        }
      });

      document.querySelectorAll("[data-ne-native-modal]").forEach((card) => {
        if (!activeCards.has(card)) {
          [
            "data-ne-native-modal",
            "data-ne-modal-theme",
            "data-ne-modal-title",
            "data-ne-modal-head",
            "data-ne-modal-body",
            "data-ne-modal-preview",
            "data-ne-modal-label",
            "data-ne-modal-yen",
            "data-ne-modal-amount-row",
            "data-ne-modal-btn-row",
            "data-ne-modal-btn",
          ].forEach((k) => removeAttr(card, k));
        }
      });
    }

    function isValidVoiceTranscriptNode(node, vb, wrapper, scrollRoot, vbRect) {
      if (!node || node.nodeType !== 1) return false;
      if (!scrollRoot.contains(node)) return false;
      if (node === vb || node.contains(vb) || vb.contains(node)) return false;
      if (
        node.closest(
          "[data-ne-native-modal], .ne-lt-modal, .chat-plus-menu, .chat-emoji-panel-wrap, .chat-input-bar, .page-header, .ne-lt-header, .ctx-menu"
        )
      ) {
        return false;
      }
      const hitWrapper = node.closest(".chat-msg-wrapper");
      if (hitWrapper && wrapper && hitWrapper !== wrapper) return false;
      if (
        node.matches(
          ".chat-msg-wrapper, .chat-quote-preview, .ctx-menu, .chat-monologue-heart, .chat-msg-avatar, .chat-sys-msg, .chat-thought-card, .chat-bubble-media"
        )
      ) {
        return false;
      }
      if (
        node.closest(
          ".voice-msg-bubble, .chat-msg-avatar, .chat-quote-preview, .chat-monologue-heart, .chat-thought-card, .chat-sys-msg"
        )
      ) {
        return false;
      }
      if (
        node.querySelector(
          ".chat-msg-wrapper, .chat-msg-avatar, .voice-msg-bubble, .chat-thought-card, .chat-sys-msg, .chat-red-packet-card, .chat-transfer-card, .chat-photo-card, .chat-sticker, .chat-gift-card, .chat-location-card, .chat-music-share-card, .chat-media-file-card, .chat-xhs-share-card, .scan-pay-card, .chat-app-card, .chat-html-inline"
        )
      ) {
        return false;
      }
      if (node.matches(".chat-bubble-role-assistant, .chat-bubble-role-user") && !node.contains(vb)) {
        return false;
      }
      const roleAncestor = node.closest(".chat-bubble-role-assistant, .chat-bubble-role-user");
      if (roleAncestor && !roleAncestor.contains(vb)) return false;

      const txt = (node.textContent || "").trim();
      if (!txt) return false;
      if (
        /^\d{1,2}:\d{2}$/.test(txt) ||
        /^(今天|昨天|前天|星期[一二三四五六日天]|\d+月\d+日)/.test(txt) ||
        /^(已读|未读|发送中|发送失败|撤回|重试)$/.test(txt) ||
        TR_BTN_RE.test(txt)
      ) {
        return false;
      }
      if (node.tagName === "BUTTON" && /(thinking|analyzing|considering|思考)/i.test(txt)) {
        return false;
      }
      if (node.getAttribute("data-ne-voice-hidden") === "1") return true;

      const r = node.getBoundingClientRect();
      if (vbRect.height > 0 && r.height > 0) {
        const isBelow = r.top >= vbRect.bottom - 14 && r.top <= vbRect.bottom + 56;
        const isHorizNear = r.left <= vbRect.right + 56 && r.right >= vbRect.left - 56;
        return isBelow && isHorizNear;
      }
      return /voice|transcript|stt|asr/i.test(String(node.className || ""));
    }

    function findNativeVoiceTranscript(roomEl, vb) {
      if (!roomEl || !vb) return null;
      const scrollRoot = roomEl.querySelector(".chat-scroll-anchored");
      if (!scrollRoot) return null;

      const cached = voiceTargetMap.get(vb);
      if (cached && cached.isConnected && !cached.classList.contains("ne-voice-tr")) {
        return cached;
      }

      const wrapper = vb.closest(".chat-msg-wrapper");
      const vbRect = vb.getBoundingClientRect();
      let found = null;

      let cur = vb;
      const stopAt = wrapper ? wrapper.parentElement || scrollRoot : scrollRoot;
      while (cur && cur.parentElement && cur.parentElement !== stopAt && cur.parentElement !== scrollRoot) {
        let sib = cur.nextElementSibling;
        while (sib) {
          if (sib.classList.contains("ne-voice-tr")) {
            sib = sib.nextElementSibling;
            continue;
          }
          if (isValidVoiceTranscriptNode(sib, vb, wrapper, scrollRoot, vbRect)) {
            found = sib;
            break;
          }
          sib = sib.nextElementSibling;
        }
        if (found) break;
        cur = cur.parentElement;
      }

      if (!found && wrapper) {
        const matched = [];
        wrapper.querySelectorAll("div, p, span, button").forEach((el) => {
          if (el.classList.contains("ne-voice-tr")) return;
          if (!(vb.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
          if (isValidVoiceTranscriptNode(el, vb, wrapper, scrollRoot, vbRect)) {
            matched.push(el);
          }
        });
        const outermost = matched.filter((el) => !matched.some((other) => other !== el && other.contains(el)));
        if (outermost.length > 0) found = outermost[0];
      }

      if (!found && wrapper && wrapper.parentElement === scrollRoot) {
        const nextSib = wrapper.nextElementSibling;
        if (
          nextSib &&
          !nextSib.classList.contains("ne-voice-tr") &&
          !nextSib.matches(".chat-msg-wrapper") &&
          isValidVoiceTranscriptNode(nextSib, vb, wrapper, scrollRoot, vbRect)
        ) {
          found = nextSib;
        }
      }

      if (found) {
        voiceTargetMap.set(vb, found);
        voiceBubbleMap.set(found, vb);
      }
      return found;
    }

    function extractVoiceTextFromMessage(m) {
      if (!m || typeof m !== "object") return "";
      const md = m.mediaData && typeof m.mediaData === "object" ? m.mediaData : {};
      const candidates = [
        md.text,
        md.transcript,
        md.voiceText,
        md.caption,
        md.content,
        m.transcript,
        m.voiceText,
        m.text,
        m.content,
      ];
      for (const c of candidates) {
        if (typeof c !== "string") continue;
        let t = c.trim();
        if (!t) continue;
        const wrapped = t.match(/^\[语音[:：]([\s\S]+?)\]$/);
        if (wrapped) t = wrapped[1].trim();
        if (t && t !== "[语音]" && !/^(mediastore|https?):\/\//i.test(t)) {
          return t;
        }
      }
      return "";
    }

    function tryTriggerNativeVoiceToText(roomEl, vb) {
      return new Promise((resolve) => {
        if (!roomEl || !vb) return resolve(false);
        const rect = vb.getBoundingClientRect();
        setAttr(roomEl, "data-ne-silent-menu", "1");

        try {
          vb.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: rect.left + rect.width / 2,
              clientY: rect.top + rect.height / 2,
              button: 2,
            })
          );
        } catch {}

        ctx.system.timers.setTimeout(() => {
          const menu = roomEl.querySelector(".ctx-menu") || document.querySelector(".ctx-menu");
          let matchedBtn = null;
          if (menu) {
            const btns = Array.from(menu.querySelectorAll("button, .ctx-menu-btn"));
            for (const b of btns) {
              const bt = (b.textContent || "").trim();
              if (/转文字|语音转文字|显示文字|查看文字/.test(bt)) {
                matchedBtn = b;
                break;
              }
            }
          }

          if (matchedBtn) {
            matchedBtn.click();
            ctx.system.timers.setTimeout(() => {
              removeAttr(roomEl, "data-ne-silent-menu");
              findNativeVoiceTranscript(roomEl, vb);
              resolve(true);
            }, 80);
            ctx.system.timers.setTimeout(() => {
              findNativeVoiceTranscript(roomEl, vb);
            }, 280);
            return;
          }

          if (menu) {
            try {
              document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
              const backdrop = menu.parentElement;
              if (backdrop && backdrop !== roomEl && backdrop !== document.body) {
                backdrop.click();
              }
            } catch {}
          }
          removeAttr(roomEl, "data-ne-silent-menu");
          resolve(false);
        }, 70);
      });
    }

    function syncMonologueHearts(roomEl) {
      if (!roomEl) return;
      roomEl.querySelectorAll(".chat-monologue-heart").forEach((heart) => {
        const wrapper = heart.closest(".chat-msg-wrapper");
        if (!wrapper) return;

        const vb = wrapper.querySelector(".voice-msg-bubble");
        const target =
          wrapper.querySelector('[data-ne-part="reply"]') ||
          vb ||
          wrapper.querySelector(".chat-bubble-role-assistant, .chat-bubble-role-user");
        if (!target) return;

        const tRect = target.getBoundingClientRect();
        const hRect = heart.getBoundingClientRect();
        if (tRect.width === 0 || hRect.width === 0) return;

        const curX = parseFloat(heart.style.getPropertyValue("--ne-heart-x")) || 0;
        const curY = parseFloat(heart.style.getPropertyValue("--ne-heart-y")) || 0;
        const natLeft = hRect.left - curX;
        const natRight = hRect.right - curX;
        const natBottom = hRect.bottom - curY;

        let nextX = 0;
        let nextY = 0;

        if (natLeft >= tRect.left + tRect.width * 0.5) {
          const desiredLeft = tRect.right + 6;
          const diff = Math.round(desiredLeft - natLeft);
          if (diff < -1 || diff > 2) {
            nextX = Math.max(-240, Math.min(24, diff));
          }
        } else if (natRight <= tRect.left + tRect.width * 0.5) {
          const desiredRight = tRect.left - 6;
          const diff = Math.round(desiredRight - natRight);
          if (diff > 1 || diff < -2) {
            nextX = Math.max(-24, Math.min(240, diff));
          }
        }

        const voiceTarget = vb ? voiceTargetMap.get(vb) : null;
        const hasExpandedVoice = Boolean(
          voiceTarget && voiceTarget.isConnected && voiceTarget.getAttribute("data-ne-voice-hidden") !== "1"
        );
        const hasExpandedBelow = Boolean(wrapper.querySelector('[data-ne-tr="expanded"]')) || hasExpandedVoice;
        if (hasExpandedBelow) {
          const desiredBottom = tRect.bottom - 2;
          const diffY = Math.round(desiredBottom - natBottom);
          if (Math.abs(diffY) > 2) {
            nextY = Math.max(-140, Math.min(40, diffY));
          }
        }

        const valX = `${nextX}px`;
        const valY = `${nextY}px`;
        if (heart.style.getPropertyValue("--ne-heart-x") !== valX) {
          heart.style.setProperty("--ne-heart-x", valX);
        }
        if (heart.style.getPropertyValue("--ne-heart-y") !== valY) {
          heart.style.setProperty("--ne-heart-y", valY);
        }
      });
    }

    function annotateOverlaysAndSelection(roomEl, theme) {
      if (!roomEl) return;

      const activeEditCards = new Set();
      roomEl.querySelectorAll(".chat-inline-edit-textarea").forEach((ta) => {
        if (ta.closest("[data-ne-native-modal]")) return;
        let card = ta.parentElement;
        while (card && card !== roomEl) {
          const rect = card.getBoundingClientRect();
          const st = window.getComputedStyle(card);
          const hasBg =
            st.backgroundColor &&
            st.backgroundColor !== "rgba(0, 0, 0, 0)" &&
            st.backgroundColor !== "transparent";
          if (hasBg && rect.width > 200 && rect.height > 100) {
            setAttr(card, "data-ne-edit-card", theme);
            activeEditCards.add(card);
            break;
          }
          card = card.parentElement;
        }
      });
      roomEl.querySelectorAll("[data-ne-edit-card]").forEach((n) => {
        if (!activeEditCards.has(n)) removeAttr(n, "data-ne-edit-card");
      });

      let hasMultiSelect = false;
      roomEl.querySelectorAll("div, span").forEach((node) => {
        if (node.children.length > 0) return;
        const t = (node.textContent || "").trim();
        if (/^已选\s*\d+\s*条$/.test(t)) {
          hasMultiSelect = true;
          let bar = node.parentElement;
          while (bar && bar !== roomEl) {
            const rect = bar.getBoundingClientRect();
            if (rect.width >= window.innerWidth * 0.85 && rect.height >= 44 && rect.height <= 120) {
              setAttr(bar, "data-ne-select-bar", "1");
              const btns = Array.from(bar.querySelectorAll("button"));
              for (const b of btns) {
                const bt = (b.textContent || "").trim();
                if (!bt || bt === "×" || bt === "✕" || bt === "取消") {
                  setAttr(b, "data-ne-select-cancel", "1");
                  break;
                }
              }
              break;
            }
            bar = bar.parentElement;
          }
        }
      });

      if (hasMultiSelect) {
        roomEl.querySelectorAll(".chat-msg-wrapper").forEach((w) => {
          const row = w.parentElement || w;
          const candidates = row.querySelectorAll("button, div, span");
          for (const el of candidates) {
            if (el.closest(".chat-bubble-role-assistant, .chat-bubble-role-user, .chat-msg-avatar")) continue;
            const rect = el.getBoundingClientRect();
            if (rect.width >= 16 && rect.width <= 30 && Math.abs(rect.width - rect.height) <= 3 && rect.left < 60) {
              const st = window.getComputedStyle(el);
              if (parseFloat(st.borderRadius) >= 8 || st.borderRadius.includes("%")) {
                const isChecked = !!el.querySelector("svg") || (el.textContent || "").trim() === "✓";
                setAttr(el, "data-ne-select-check", isChecked ? "checked" : "unchecked");
                break;
              }
            }
          }
        });
      }
    }

    function annotateInputBar(roomEl, runtimeState) {
      if (!roomEl) return;
      const bar = roomEl.querySelector(".chat-input-bar");
      if (!bar) return;

      const ta = bar.querySelector(".chat-input-textarea");
      const actions = bar.querySelector(".chat-input-actions");
      if (!ta || !actions) return;

      setAttr(bar, "data-ne-composer", "1");
      if (!ta.getAttribute("placeholder") || ta.getAttribute("placeholder").trim() === "") {
        ta.setAttribute("placeholder", "说点什么...");
      }
      if (ta.parentElement && ta.parentElement !== bar) {
        setAttr(ta.parentElement, "data-ne-ta-wrap", "1");
      }

      const isOffline = detectOfflineMode(roomEl);
      if (isOffline) setAttr(bar, "data-ne-offline", "1");
      else removeAttr(bar, "data-ne-offline");

      const items = Array.from(actions.children).filter(
        (ch) => ch.tagName !== "INPUT" && ch.tagName !== "STYLE" && ch.tagName !== "SCRIPT"
      );

      const assigned = new Map();
      const usedRoles = new Set();
      let explicitStopBtn = null;

      const tryAssign = (el, role) => {
        if (!el || usedRoles.has(role) || assigned.has(el)) return false;
        assigned.set(el, role);
        usedRoles.add(role);
        return true;
      };

      for (const el of items) {
        const meta = `${el.className || ""} ${el.getAttribute("title") || ""} ${el.getAttribute("aria-label") || ""} ${el.textContent || ""}`;
        const isExplicitStop =
          /stop|abort|pause|cancel|generating|停止|暂停|中止/i.test(meta) ||
          el.getAttribute("data-stop") === "true" ||
          el.getAttribute("data-generating") === "true";

        if (isExplicitStop && !explicitStopBtn) {
          explicitStopBtn = el;
        }

        if (el.classList.contains("chat-offline-toggle") || /offline|online|线下|线上|剧场/i.test(meta)) {
          tryAssign(el, "offline");
        } else if (el.querySelector('input[type="file"]') || /image|photo|album|图片|相册/i.test(meta)) {
          tryAssign(el, "image");
        } else if (/emoji|sticker|表情/i.test(meta)) {
          tryAssign(el, "emoji");
        } else if (/plus|more|加号|更多|功能/i.test(meta)) {
          tryAssign(el, "plus");
        } else if (/send|发送/i.test(meta) && !isExplicitStop) {
          tryAssign(el, "send");
        } else if (/reply|ai|generate|sparkle|stop|abort|pause|回复|生成|停止|暂停|中止/i.test(meta)) {
          tryAssign(el, "reply");
        }
      }

      let defaultOrder;
      if (isOffline) {
        if (items.length <= 2) defaultOrder = ["offline", "send"];
        else if (items.length === 3) defaultOrder = ["offline", "emoji", "send"];
        else if (items.length === 4) defaultOrder = ["offline", "emoji", "plus", "send"];
        else defaultOrder = ["offline", "emoji", "image", "plus", "send", "reply"];
      } else {
        if (items.length >= 6) defaultOrder = ["offline", "emoji", "image", "plus", "send", "reply"];
        else if (items.length === 5) {
          defaultOrder = usedRoles.has("offline")
            ? ["offline", "emoji", "image", "plus", "send"]
            : ["emoji", "image", "plus", "send", "reply"];
        } else {
          defaultOrder = ["emoji", "image", "plus", "send"];
        }
      }

      items.forEach((el, idx) => {
        if (assigned.has(el)) return;
        const role = defaultOrder[idx];
        if (role) tryAssign(el, role);
      });

      const now = Date.now();
      const hasDomGenerating = Boolean(roomEl.querySelector(".chat-offline-generating"));
      const streamActive =
        lastStreamChunkAt > 0 && lastStreamChunkAt > streamEndFlagAt && now - lastStreamChunkAt < 8000;
      const sendBufferActive =
        runtimeState &&
        runtimeState.offlineSendAt > 0 &&
        runtimeState.offlineSendAt > streamEndFlagAt &&
        now - runtimeState.offlineSendAt < 4500;
      const isOfflineGenerating =
        isOffline && Boolean(hasDomGenerating || explicitStopBtn || streamActive || sendBufferActive);

      const hasText = (ta.value || "").trim().length > 0;
      if (hasText) setAttr(bar, "data-ne-has-text", "1");
      else removeAttr(bar, "data-ne-has-text");

      const suppressTyping =
        isOfflineGenerating && !hasText && runtimeState && runtimeState.offlineSuppressTyping;
      const isFocused = document.activeElement === ta;
      const keepSend = !isOffline && bar.getAttribute("data-ne-send-keep") === "1";

      if (hasText || keepSend || (isFocused && !suppressTyping)) {
        setAttr(bar, "data-ne-typing", "1");
      } else {
        removeAttr(bar, "data-ne-typing");
      }

      let offlineStopEl = null;
      if (isOfflineGenerating) {
        if (explicitStopBtn) {
          offlineStopEl = explicitStopBtn;
        } else {
          for (const [el, role] of assigned.entries()) {
            if (role === "reply") {
              offlineStopEl = el;
              break;
            }
          }
          if (!offlineStopEl) {
            for (const [el, role] of assigned.entries()) {
              if (role === "send") {
                offlineStopEl = el;
                break;
              }
            }
          }
        }
      }

      if (isOfflineGenerating && offlineStopEl) {
        setAttr(bar, "data-ne-offline-stop", "1");
      } else {
        removeAttr(bar, "data-ne-offline-stop");
      }

      for (const el of items) {
        const role = assigned.get(el);
        if (role) {
          setAttr(el, "data-ne-act", role);
          if (role === "reply") {
            const meta = `${el.className || ""} ${el.getAttribute("title") || ""} ${el.getAttribute("aria-label") || ""}`;
            const isStop = /stop|abort|pause|cancel|loading|generating|停止|暂停|中止/i.test(meta);
            if (isStop) setAttr(el, "data-ne-stop", "1");
            else removeAttr(el, "data-ne-stop");
          } else {
            removeAttr(el, "data-ne-stop");
          }
        } else {
          removeAttr(el, "data-ne-act");
          removeAttr(el, "data-ne-stop");
        }

        if (isOfflineGenerating && el === offlineStopEl) {
          setAttr(el, "data-ne-stop-btn", "1");
        } else {
          removeAttr(el, "data-ne-stop-btn");
        }
      }
    }

    function annotateMessageBubbles(roomEl, theme, runtimeState, avMode) {
      if (!roomEl) return;
      annotateNavButtons(roomEl);
      annotateChatAvatars(roomEl, avMode);
      annotateCardIcons(roomEl);
      annotateContextMenus(roomEl);
      annotatePlusMenu(roomEl);
      annotateNativeModals(theme);
      annotateOverlaysAndSelection(roomEl, theme);
      annotateInputBar(roomEl, runtimeState);

      const bubbles = roomEl.querySelectorAll(".chat-bubble-role-assistant, .chat-bubble-role-user");

      for (const bubble of bubbles) {
        const hasMedia = !!bubble.querySelector(MEDIA_SELECTOR);
        const quoteEl = bubble.querySelector(".chat-quote-preview");

        let trBtn = null;
        const bubbleFullText = (bubble.textContent || "").trim();
        const allEls = bubble.querySelectorAll("button, span, a, div");
        for (const node of allEls) {
          if (quoteEl && quoteEl.contains(node)) continue;
          if (node.closest(".chat-markdown") && node.tagName !== "BUTTON") continue;
          const t = (node.textContent || "").trim();
          if (!t || !TR_BTN_RE.test(t) || bubbleFullText.length <= t.length) continue;
          const hasMatchingChild = Array.from(node.children).some((ch) =>
            TR_BTN_RE.test((ch.textContent || "").trim())
          );
          if (!hasMatchingChild) {
            trBtn = node;
            break;
          }
        }

        if (hasMedia && !quoteEl && !trBtn) {
          setAttr(bubble, "data-ne-bare", "1");
          removeAttr(bubble, "data-ne-split");
          removeAttr(bubble, "data-ne-has-tr");
          removeAttr(bubble, "data-ne-tr");
          continue;
        } else {
          removeAttr(bubble, "data-ne-bare");
        }

        if (!quoteEl && !trBtn) {
          if (bubble.hasAttribute("data-ne-split") || bubble.hasAttribute("data-ne-has-tr")) {
            removeAttr(bubble, "data-ne-split");
            removeAttr(bubble, "data-ne-has-tr");
            removeAttr(bubble, "data-ne-tr");
            bubble.querySelectorAll("[data-ne-unwrap], [data-ne-part], [data-ne-tr-trigger]").forEach((n) => {
              removeAttr(n, "data-ne-unwrap");
              removeAttr(n, "data-ne-part");
              removeAttr(n, "data-ne-tr-trigger");
            });
          }
          continue;
        }

        bubble.querySelectorAll("[data-ne-unwrap], [data-ne-part], [data-ne-tr-trigger]").forEach((n) => {
          removeAttr(n, "data-ne-unwrap");
          removeAttr(n, "data-ne-part");
          removeAttr(n, "data-ne-tr-trigger");
        });
        setAttr(bubble, "data-ne-split", "1");

        const unwrapUpToBubble = (node) => {
          let cur = node ? node.parentElement : null;
          while (cur && cur !== bubble) {
            setAttr(cur, "data-ne-unwrap", "1");
            cur = cur.parentElement;
          }
        };

        if (quoteEl) {
          setAttr(quoteEl, "data-ne-part", "quote");
          unwrapUpToBubble(quoteEl);
        }

        if (trBtn) {
          setAttr(bubble, "data-ne-has-tr", "1");
          const btnText = (trBtn.textContent || "").trim();
          const clickable = trBtn.closest("button") || trBtn;
          setAttr(clickable, "data-ne-tr-trigger", "1");

          let btnHost = clickable;
          while (
            btnHost.parentElement &&
            btnHost.parentElement !== bubble &&
            (btnHost.parentElement.textContent || "").trim() === btnText
          ) {
            btnHost = btnHost.parentElement;
          }
          setAttr(btnHost, "data-ne-part", "tr-btn");
          unwrapUpToBubble(btnHost);

          let foundTrText = false;
          const scanAfter = (anchor) => {
            let sib = anchor ? anchor.nextElementSibling : null;
            while (sib) {
              if (!sib.hasAttribute("data-ne-part")) {
                const st = (sib.textContent || "").trim();
                if (sib.tagName === "HR" || !st) {
                  setAttr(sib, "data-ne-part", "tr-sep");
                } else {
                  setAttr(sib, "data-ne-part", "tr-text");
                  foundTrText = true;
                }
              }
              sib = sib.nextElementSibling;
            }
          };

          scanAfter(btnHost);
          if (!foundTrText && btnHost.parentElement && btnHost.parentElement !== bubble) {
            scanAfter(btnHost.parentElement);
          }

          setAttr(bubble, "data-ne-tr", foundTrText || TR_OPEN_RE.test(btnText) ? "expanded" : "collapsed");
        } else {
          removeAttr(bubble, "data-ne-has-tr");
          removeAttr(bubble, "data-ne-tr");
        }

        const markReplies = (parent) => {
          for (const child of Array.from(parent.children)) {
            if (child.hasAttribute("data-ne-part")) continue;
            if (child.getAttribute("data-ne-unwrap") === "1") {
              markReplies(child);
              continue;
            }
            if (child.matches(MEDIA_SELECTOR) || child.matches(".chat-bubble-media")) {
              continue;
            }
            if ((child.textContent || "").trim() || child.querySelector("img")) {
              setAttr(child, "data-ne-part", "reply");
            }
          }
        };
        markReplies(bubble);
      }

      requestAnimationFrame(() => {
        if (roomEl.classList.contains("ne-lt-room-active")) {
          syncMonologueHearts(roomEl);
        }
      });
    }

    ctx.ui.slot("chat.header", (el, props) => {
      const sessionId = props && props.sessionId ? String(props.sessionId) : "";
      let destroyed = false;
      let isActiveNow = false;
      let memCharAv = "";
      let memUserAv = "";
      let memName = "";
      let curTheme = "night";
      let curAvSize = DEFAULT_CHAT_AVATAR_SIZE;
      let curAvMode = "every";
      let activeRoomEl = null;
      let activeStatusEl = null;
      let lastResolvedName = "TA";
      let lastTotalMin = -1;
      let lastIsOffline = false;

      function formatStatusText(name, prefix, totalMin, isOffline) {
        const cleanName = stripOfflinePrefix(name) || "TA";
        return `${isOffline ? "线下 · " : ""}${cleanName}${prefix}${totalMin}分钟`;
      }

      function syncStatusText(force = false) {
        if (destroyed || !isActiveNow || !activeRoomEl || !activeStatusEl) return;
        const nextOffline = detectOfflineMode(activeRoomEl);
        const latestSettings = ctx.system.settings.all();
        const prefix = latestSettings.statusPrefix ?? "就在你身边，一起听了";
        const domTitle = readDomRoomInfo(el).domTitle;
        if (domTitle && domTitle !== "TA" && domTitle !== lastResolvedName) {
          lastResolvedName = domTitle;
          memName = domTitle;
        }
        const totalMin =
          lastTotalMin >= 0 ? lastTotalMin : Math.max(0, Number(latestSettings.baseMinutes) || 0);
        const nextText = formatStatusText(lastResolvedName, prefix, totalMin, nextOffline);
        if (force || nextOffline !== lastIsOffline || activeStatusEl.textContent !== nextText) {
          lastIsOffline = nextOffline;
          activeStatusEl.textContent = nextText;
        }
      }
      let headerResizeObserver = null;
      let observedResizeNodes = new WeakSet();
      let domObserver = null;
      let modalObserver = null;
      let rafId = 0;
      let lastOverlap = -1;
      let lastMaskList = null;
      let lastMaskTop = -1;
      let lastMaskBottom = -1;

      const runtimeState = {
        offlineSendAt: 0,
        offlineSuppressTyping: false,
      };

      let renderSeq = 0;
      let renderDebounce = null;
      const scheduleRender = () => {
        if (destroyed) return;
        if (typeof renderDebounce === "function") renderDebounce();
        renderDebounce = ctx.system.timers.setTimeout(() => {
          renderDebounce = null;
          render();
        }, 30);
      };

      let downInfo = null;
      let isTriggeringTr = false;
      let isHandlingVoice = false;
      let boundRoomEl = null;
      let sendKeepTimer = null;
      let offlineStopExpireTimer = null;

      function armOfflineStopAfterSend() {
        runtimeState.offlineSendAt = Date.now();
        runtimeState.offlineSuppressTyping = true;
        if (typeof offlineStopExpireTimer === "function") offlineStopExpireTimer();
        offlineStopExpireTimer = ctx.system.timers.setTimeout(() => {
          offlineStopExpireTimer = null;
          if (!destroyed && isActiveNow && activeRoomEl) {
            annotateInputBar(activeRoomEl, runtimeState);
          }
        }, 4600);
        if (activeRoomEl) {
          annotateInputBar(activeRoomEl, runtimeState);
        }
      }

      async function handleVoiceDurTap(durEl) {
        if (isHandlingVoice || destroyed || !activeRoomEl) return;
        const vb = durEl.closest(".voice-msg-bubble");
        if (!vb) return;

        isHandlingVoice = true;
        try {
          const existing = voiceTargetMap.get(vb);
          if (existing && existing.isConnected) {
            if (existing.getAttribute("data-ne-voice-hidden") === "1") {
              removeAttr(existing, "data-ne-voice-hidden");
            } else {
              setAttr(existing, "data-ne-voice-hidden", "1");
            }
            requestAnimationFrame(() => syncMonologueHearts(activeRoomEl));
            return;
          }

          const nativeFound = findNativeVoiceTranscript(activeRoomEl, vb);
          if (nativeFound) {
            if (nativeFound.getAttribute("data-ne-voice-hidden") === "1") {
              removeAttr(nativeFound, "data-ne-voice-hidden");
            } else {
              setAttr(nativeFound, "data-ne-voice-hidden", "1");
            }
            requestAnimationFrame(() => syncMonologueHearts(activeRoomEl));
            return;
          }

          const nativeOk = await tryTriggerNativeVoiceToText(activeRoomEl, vb);
          if (nativeOk) {
            const targetAfter = voiceTargetMap.get(vb);
            if (targetAfter) removeAttr(targetAfter, "data-ne-voice-hidden");
            requestAnimationFrame(() => syncMonologueHearts(activeRoomEl));
            return;
          }

          const msgs = await safeList(
            () => ctx.data.messages && ctx.data.messages.list && ctx.data.messages.list(sessionId)
          );
          let matchedMsg = null;

          const wrapper = vb.closest(".chat-msg-wrapper");
          const domId =
            (wrapper && (wrapper.getAttribute("data-msg-id") || wrapper.getAttribute("data-id"))) ||
            vb.getAttribute("data-msg-id");
          if (domId) {
            matchedMsg = msgs.find((m) => m && String(m.id) === String(domId)) || null;
          }

          if (!matchedMsg) {
            const voiceMsgs = msgs.filter((m) => {
              if (!m || typeof m !== "object") return false;
              const mt = String(m.mediaType || m.type || m.kind || "").toLowerCase();
              if (mt.includes("voice") || mt.includes("audio")) return true;
              if (
                m.mediaData &&
                (m.mediaData.audioUrl || m.mediaData.duration || m.mediaData.voiceText || m.mediaData.transcript)
              ) {
                return true;
              }
              return typeof m.content === "string" && /^\[语音[:：]/.test(m.content.trim());
            });
            const allVbs = Array.from(activeRoomEl.querySelectorAll(".voice-msg-bubble"));
            const domIdx = allVbs.indexOf(vb);
            if (domIdx >= 0 && voiceMsgs.length > 0) {
              const fromEnd = allVbs.length - 1 - domIdx;
              const targetIdx = voiceMsgs.length - 1 - fromEnd;
              if (targetIdx >= 0 && targetIdx < voiceMsgs.length) {
                matchedMsg = voiceMsgs[targetIdx];
              }
            }
          }

          const text = extractVoiceTextFromMessage(matchedMsg);
          if (!text) {
            ctx.ui.toast("暂无可显示的语音文字");
            return;
          }

          const isUser = Boolean(
            vb.classList.contains("chat-bubble-role-user") ||
              vb.closest(".chat-bubble-role-user") ||
              (wrapper && wrapper.getAttribute("data-role") === "user")
          );

          let mountAnchor = vb;
          while (
            mountAnchor.parentElement &&
            mountAnchor.parentElement !== wrapper &&
            mountAnchor.parentElement !== activeRoomEl &&
            mountAnchor.parentElement.matches(".chat-bubble-role-assistant, .chat-bubble-role-user, .chat-bubble-media") &&
            mountAnchor.parentElement.children.length === 1
          ) {
            mountAnchor = mountAnchor.parentElement;
          }

          const trDiv = document.createElement("div");
          trDiv.className = "ne-voice-tr";
          trDiv.textContent = text;
          trDiv.style.textAlign = isUser ? "right" : "left";
          trDiv.style.alignSelf = isUser ? "flex-end" : "flex-start";

          const targetParent = mountAnchor.parentElement;
          if (targetParent && targetParent !== wrapper) {
            targetParent.insertBefore(trDiv, mountAnchor.nextSibling);
          } else if (vb.parentElement) {
            vb.parentElement.insertBefore(trDiv, vb.nextSibling);
          }

          voiceTargetMap.set(vb, trDiv);
          voiceBubbleMap.set(trDiv, vb);
          requestAnimationFrame(() => syncMonologueHearts(activeRoomEl));
        } finally {
          isHandlingVoice = false;
        }
      }

      const onPointerDown = (e) => {
        downInfo = { x: e.clientX, y: e.clientY, t: Date.now() };
        const target = e.target;
        if (!target || typeof target.closest !== "function" || !activeRoomEl) return;

        if (target.closest(".chat-input-textarea")) {
          runtimeState.offlineSuppressTyping = false;
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow && activeRoomEl) annotateInputBar(activeRoomEl, runtimeState);
          }, 20);
          return;
        }

        const sendBtn = target.closest('[data-ne-act="send"]');
        if (sendBtn) {
          const bar = activeRoomEl.querySelector(".chat-input-bar");
          const isOfflineBar = bar && bar.getAttribute("data-ne-offline") === "1";
          if (isOfflineBar && !sendBtn.hasAttribute("data-ne-stop-btn")) {
            armOfflineStopAfterSend();
          } else if (bar && !isOfflineBar) {
            setAttr(bar, "data-ne-send-keep", "1");
            setAttr(bar, "data-ne-typing", "1");
            if (typeof sendKeepTimer === "function") sendKeepTimer();
            sendKeepTimer = ctx.system.timers.setTimeout(() => {
              removeAttr(bar, "data-ne-send-keep");
              if (isActiveNow && activeRoomEl) annotateInputBar(activeRoomEl, runtimeState);
            }, 260);
          }
        }
      };

      const onRoomKeyDown = (e) => {
        if (destroyed || !isActiveNow || !activeRoomEl) return;
        if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
        const t = e.target;
        if (!t || !t.classList || !t.classList.contains("chat-input-textarea")) return;
        const bar = activeRoomEl.querySelector(".chat-input-bar");
        if (bar && bar.getAttribute("data-ne-offline") === "1" && (t.value || "").trim()) {
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow && activeRoomEl) armOfflineStopAfterSend();
          }, 30);
        }
      };

      const onRoomClickCapture = (e) => {
        if (destroyed || !isActiveNow) return;
        const target = e.target;
        if (!target || typeof target.closest !== "function") return;
        const durEl = target.closest(".voice-msg-dur");
        if (!durEl) return;

        const durTxt = (durEl.textContent || "").trim();
        if (/失败|重试|合成中|加载中/.test(durTxt)) return;

        if (downInfo) {
          const dt = Date.now() - downInfo.t;
          const dist = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
          if (dt > 380 || dist > 12) return;
        }

        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
        handleVoiceDurTap(durEl);
      };

      const onInputOrFocus = (e) => {
        if (destroyed || !isActiveNow || !activeRoomEl) return;
        const t = e.target;
        if (t && t.classList && t.classList.contains("chat-input-textarea")) {
          if (e.type === "input" && (t.value || "").length > 0) {
            runtimeState.offlineSuppressTyping = false;
          }
          annotateInputBar(activeRoomEl, runtimeState);
        }
      };

      const onRoomClick = (e) => {
        if (isTriggeringTr || destroyed || !isActiveNow) return;
        const target = e.target;
        if (!target || typeof target.closest !== "function") return;

        if (target.closest('[data-ne-stop-btn="1"]')) {
          runtimeState.offlineSendAt = 0;
          runtimeState.offlineSuppressTyping = false;
          lastStreamChunkAt = 0;
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow && activeRoomEl) annotateInputBar(activeRoomEl, runtimeState);
          }, 140);
          return;
        }

        if (target.closest('[data-ne-act="send"]') || target.closest('[data-ne-act="offline"]')) {
          const isOfflineToggle = Boolean(target.closest('[data-ne-act="offline"]'));
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow && activeRoomEl) {
              annotateInputBar(activeRoomEl, runtimeState);
              if (isOfflineToggle) {
                syncStatusText();
                syncHeaderOverlap();
              }
            }
          }, 80);
          if (isOfflineToggle) {
            ctx.system.timers.setTimeout(() => {
              if (!destroyed && isActiveNow && activeRoomEl) {
                annotateInputBar(activeRoomEl, runtimeState);
                syncStatusText();
                syncHeaderOverlap();
              }
            }, 260);
          }
          return;
        }

        if (target.closest('[data-ne-act="plus"]')) {
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow && activeRoomEl) annotatePlusMenu(activeRoomEl);
          }, 16);
          return;
        }

        if (target.closest(".chat-plus-menu")) {
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow) annotateNativeModals(curTheme);
          }, 60);
          ctx.system.timers.setTimeout(() => {
            if (!destroyed && isActiveNow) annotateNativeModals(curTheme);
          }, 220);
          return;
        }

        if (
          target.closest(
            "a, input, textarea, audio, video, .ctx-menu, .ne-lt-header, .chat-input-bar, [data-ne-native-modal], [data-ne-part='quote']"
          )
        ) {
          return;
        }
        if (document.querySelector(".ctx-menu")) return;

        const sel = window.getSelection && window.getSelection();
        if (sel && sel.toString && sel.toString().trim().length > 0) return;

        if (downInfo) {
          const dt = Date.now() - downInfo.t;
          const dist = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
          if (dt > 360 || dist > 10) return;
        }

        const fallbackVoiceText = target.closest(".ne-voice-tr");
        if (fallbackVoiceText) {
          setAttr(fallbackVoiceText, "data-ne-voice-hidden", "1");
          requestAnimationFrame(() => syncMonologueHearts(activeRoomEl));
          return;
        }

        const bubble = target.closest('[data-ne-has-tr="1"]');
        if (!bubble) return;

        const trigger =
          bubble.querySelector('[data-ne-tr-trigger="1"]') ||
          bubble.querySelector('[data-ne-part="tr-btn"] button') ||
          bubble.querySelector('[data-ne-part="tr-btn"]');
        if (!trigger) return;

        const txt = (trigger.textContent || "").trim();
        if (txt.startsWith("翻译中")) return;

        isTriggeringTr = true;
        try {
          trigger.click();
        } finally {
          isTriggeringTr = false;
        }
      };

      const onRoomTransitionEnd = () => {
        if (!destroyed && isActiveNow) syncHeaderOverlap();
      };

      function bindRoomEvents(roomEl) {
        if (boundRoomEl === roomEl) return;
        if (boundRoomEl) {
          boundRoomEl.removeEventListener("pointerdown", onPointerDown, true);
          boundRoomEl.removeEventListener("click", onRoomClickCapture, true);
          boundRoomEl.removeEventListener("click", onRoomClick, false);
          boundRoomEl.removeEventListener("keydown", onRoomKeyDown, true);
          boundRoomEl.removeEventListener("input", onInputOrFocus, true);
          boundRoomEl.removeEventListener("focusin", onInputOrFocus, true);
          boundRoomEl.removeEventListener("focusout", onInputOrFocus, true);
          boundRoomEl.removeEventListener("transitionend", onRoomTransitionEnd, false);
          boundRoomEl.removeEventListener("animationend", onRoomTransitionEnd, false);
        }
        boundRoomEl = roomEl || null;
        if (boundRoomEl) {
          boundRoomEl.addEventListener("pointerdown", onPointerDown, true);
          boundRoomEl.addEventListener("click", onRoomClickCapture, true);
          boundRoomEl.addEventListener("click", onRoomClick, false);
          boundRoomEl.addEventListener("keydown", onRoomKeyDown, true);
          boundRoomEl.addEventListener("input", onInputOrFocus, true);
          boundRoomEl.addEventListener("focusin", onInputOrFocus, true);
          boundRoomEl.addEventListener("focusout", onInputOrFocus, true);
          boundRoomEl.addEventListener("transitionend", onRoomTransitionEnd, false);
          boundRoomEl.addEventListener("animationend", onRoomTransitionEnd, false);
        }
      }

      function stopObservers() {
        if (headerResizeObserver) {
          headerResizeObserver.disconnect();
          headerResizeObserver = null;
        }
        if (domObserver) {
          domObserver.disconnect();
          domObserver = null;
        }
        if (modalObserver) {
          modalObserver.disconnect();
          modalObserver = null;
        }
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }

      function clearRoomLayout() {
        isActiveNow = false;
        activeStatusEl = null;
        lastOverlap = -1;
        lastMaskList = null;
        lastMaskTop = -1;
        lastMaskBottom = -1;
        lastTotalMin = -1;
        observedResizeNodes = new WeakSet();
        stopObservers();
        bindRoomEvents(null);
        if (activeRoomEl) {
          activeRoomEl.classList.remove("ne-lt-room-active");
          removeAttr(activeRoomEl, "data-ne-theme");
          removeAttr(activeRoomEl, "data-ne-avatar-mode");
          activeRoomEl.style.removeProperty("--ne-chat-avatar-size");
          clearRoomAnnotations(activeRoomEl);
          activeRoomEl
            .querySelectorAll(".chat-scroll-anchored, .chat-offline-body")
            .forEach((listEl) => {
              listEl.classList.remove("ne-lt-has-overlap", "ne-lt-has-mask");
              listEl.style.removeProperty("--ne-top-overlap");
              listEl.style.removeProperty("--ne-mask-top-edge");
              listEl.style.removeProperty("--ne-mask-top");
              listEl.style.removeProperty("--ne-mask-top-fade");
              listEl.style.removeProperty("--ne-mask-bottom-edge");
              listEl.style.removeProperty("--ne-mask-bottom");
              listEl.style.removeProperty("--ne-mask-bottom-fade");
            });
        } else {
          clearNativeModalAnnotations();
        }
      }

      function ensureRoomObserver(roomEl) {
        if (!roomEl || typeof MutationObserver === "undefined") return;
        if (!domObserver) {
          domObserver = new MutationObserver(() => {
            if (destroyed || !isActiveNow || rafId) return;
            rafId = requestAnimationFrame(() => {
              rafId = 0;
              if (destroyed || !isActiveNow) return;
              if (roomEl.classList.contains("ne-lt-room-active")) {
                annotateMessageBubbles(roomEl, curTheme, runtimeState, curAvMode);
                syncHeaderOverlap();
                syncStatusText();
              }
              if (!memCharAv || !memUserAv || !memName) {
                const d = readDomRoomInfo(el);
                if (
                  (d.domTitle && d.domTitle !== memName) ||
                  (d.charAvatar && !memCharAv) ||
                  (d.userAvatar && !memUserAv)
                ) {
                  scheduleRender();
                }
              }
            });
          });
          domObserver.observe(roomEl, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ["class"],
          });
        }
        if (!modalObserver && document.body) {
          modalObserver = new MutationObserver(() => {
            if (!destroyed && isActiveNow) annotateNativeModals(curTheme);
          });
          modalObserver.observe(document.body, { childList: true });
        }
      }

      function syncHeaderOverlap() {
        if (destroyed || !isActiveNow || !activeRoomEl) return;
        const anchor = el.querySelector(".ne-lt-song-row") || el.querySelector(".ne-lt-header");
        const listEl =
          activeRoomEl.querySelector(".chat-scroll-anchored") ||
          activeRoomEl.querySelector(".chat-offline-body");
        if (!anchor || !listEl) return;
        const hRect = anchor.getBoundingClientRect();
        const lRect = listEl.getBoundingClientRect();
        if (hRect.height === 0 || lRect.height === 0) return;

        if (listEl !== lastMaskList) {
          lastMaskList = listEl;
          lastOverlap = -1;
          lastMaskTop = -1;
          lastMaskBottom = -1;
        }

        const isScrollList = listEl.classList.contains("chat-scroll-anchored");
        const overlap = Math.max(0, Math.round(hRect.bottom + 1 - lRect.top));
        if (isScrollList && Math.abs(overlap - lastOverlap) > 1) {
          lastOverlap = overlap;
          if (overlap > 2) {
            listEl.style.setProperty("--ne-top-overlap", `${overlap}px`);
            listEl.classList.add("ne-lt-has-overlap");
          } else {
            listEl.classList.remove("ne-lt-has-overlap");
            listEl.style.removeProperty("--ne-top-overlap");
          }
        }

        const headerBottom = Math.ceil(hRect.bottom);
        let footerTop = null;
        const bottomEls = [
          activeRoomEl.querySelector(".chat-input-bar"),
          activeRoomEl.querySelector(".chat-quote-bar"),
          activeRoomEl.querySelector('[data-ne-select-bar="1"]'),
        ];
        for (const bEl of bottomEls) {
          if (!bEl || listEl.contains(bEl)) continue;
          if (headerResizeObserver && !observedResizeNodes.has(bEl)) {
            observedResizeNodes.add(bEl);
            headerResizeObserver.observe(bEl);
          }
          const br = bEl.getBoundingClientRect();
          if (br.height > 0 && br.width > 0 && br.top > headerBottom) {
            const topY = Math.floor(br.top);
            if (footerTop === null || topY < footerTop) {
              footerTop = topY;
            }
          }
        }

        let maskTop = Math.max(0, Math.round(headerBottom - lRect.top));
        let maskBottom =
          footerTop !== null ? Math.max(0, Math.round(lRect.bottom - footerTop)) : 0;
        maskTop = maskTop > 2 ? maskTop : 0;
        maskBottom = maskBottom > 2 ? maskBottom : 0;

        if (
          Math.abs(maskTop - lastMaskTop) <= 1 &&
          Math.abs(maskBottom - lastMaskBottom) <= 1
        ) {
          return;
        }

        lastMaskTop = maskTop;
        lastMaskBottom = maskBottom;

        if (maskTop > 0 || maskBottom > 0) {
          listEl.style.setProperty("--ne-mask-top-edge", maskTop > 0 ? "transparent" : "#000");
          listEl.style.setProperty("--ne-mask-top", `${maskTop}px`);
          listEl.style.setProperty("--ne-mask-top-fade", maskTop > 0 ? "8px" : "0px");
          listEl.style.setProperty("--ne-mask-bottom-edge", maskBottom > 0 ? "transparent" : "#000");
          listEl.style.setProperty("--ne-mask-bottom", `${maskBottom}px`);
          listEl.style.setProperty("--ne-mask-bottom-fade", maskBottom > 0 ? "6px" : "0px");
          listEl.classList.add("ne-lt-has-mask");
        } else {
          listEl.classList.remove("ne-lt-has-mask");
          listEl.style.removeProperty("--ne-mask-top-edge");
          listEl.style.removeProperty("--ne-mask-top");
          listEl.style.removeProperty("--ne-mask-top-fade");
          listEl.style.removeProperty("--ne-mask-bottom-edge");
          listEl.style.removeProperty("--ne-mask-bottom");
          listEl.style.removeProperty("--ne-mask-bottom-fade");
        }
      }

      async function render() {
        if (destroyed) return;
        const seq = ++renderSeq;

        const s = ctx.system.settings.all();
        const selectedSet = await readSelectedSet();
        if (destroyed || seq !== renderSeq) return;

        const isAllowed = s.enabled !== false && Boolean(sessionId && selectedSet.has(sessionId));

        const domInfo = readDomRoomInfo(el);
        activeRoomEl =
          domInfo.roomEl && domInfo.roomEl !== document ? domInfo.roomEl : el.closest(".chat-room-wrapper");

        if (sessionId && domInfo.domTitle) {
          const nc = await readStore(STORAGE_NAMES, {});
          if (nc[sessionId] !== domInfo.domTitle) {
            nc[sessionId] = domInfo.domTitle;
            writeStore(STORAGE_NAMES, nc);
          }
        }

        if (!isAllowed || !activeRoomEl) {
          el.innerHTML = "";
          el.style.display = "none";
          clearRoomLayout();
          return;
        }

        isActiveNow = true;
        lastOverlap = -1;
        lastMaskList = null;
        lastMaskTop = -1;
        lastMaskBottom = -1;
        curTheme = s.theme === "day" ? "day" : "night";
        curAvSize = clampAvatarSize(s.chatAvatarSize);
        curAvMode = s.chatAvatarMode === "first" ? "first" : "every";

        el.style.display = "block";
        activeRoomEl.classList.add("ne-lt-room-active");
        setAttr(activeRoomEl, "data-ne-theme", curTheme);
        setAttr(activeRoomEl, "data-ne-avatar-mode", curAvMode);
        activeRoomEl.style.setProperty("--ne-chat-avatar-size", `${curAvSize}px`);
        bindRoomEvents(activeRoomEl);
        ensureRoomObserver(activeRoomEl);

        const [nameCache, avatarCache, customAvatars, dir, timerInfo] = await Promise.all([
          readStore(STORAGE_NAMES, {}),
          readStore(STORAGE_AVATARS, {}),
          readStore(STORAGE_CUSTOM_AVATARS, {}),
          loadDirectory(),
          computePersistentMinutes(s, false),
        ]);
        if (destroyed || seq !== renderSeq) return;

        const matchedSession = dir.sessions.find((item) => item && String(item.id) === sessionId);
        const dataInfo = matchedSession ? dir.resolveSession(matchedSession, nameCache) : { name: "", avatar: "" };

        const dataCleanName =
          dataInfo.name && !/^(联系人|聊天室|群聊)\s/.test(dataInfo.name)
            ? stripOfflinePrefix(dataInfo.name)
            : "";
        const cachedCleanName = stripOfflinePrefix(nameCache[sessionId] || "");
        const resolvedName =
          stripOfflinePrefix(domInfo.domTitle) ||
          dataCleanName ||
          stripOfflinePrefix(memName) ||
          cachedCleanName ||
          "TA";

        if (resolvedName && resolvedName !== "TA") {
          memName = resolvedName;
          if (sessionId && nameCache[sessionId] !== resolvedName) {
            nameCache[sessionId] = resolvedName;
            writeStore(STORAGE_NAMES, nameCache);
          }
        }

        const cachedAv = (sessionId && avatarCache[sessionId]) || {};
        const autoCharAv = domInfo.charAvatar || dataInfo.avatar || memCharAv || cachedAv.char || "";
        const autoUserAv = domInfo.userAvatar || memUserAv || cachedAv.user || "";
        if (autoCharAv) memCharAv = autoCharAv;
        if (autoUserAv) memUserAv = autoUserAv;

        if (sessionId && (autoCharAv || autoUserAv)) {
          const nextAv = {
            char: autoCharAv.startsWith("blob:") ? cachedAv.char || "" : autoCharAv,
            user: autoUserAv.startsWith("blob:") ? cachedAv.user || "" : autoUserAv,
          };
          if (nextAv.char !== cachedAv.char || nextAv.user !== cachedAv.user) {
            avatarCache[sessionId] = nextAv;
            writeStore(STORAGE_AVATARS, avatarCache);
          }
        }

        const roomCustom = (sessionId && customAvatars[sessionId]) || {};
        const charImg = (roomCustom.char || "").trim() || (s.charAvatar || "").trim() || autoCharAv;
        const userImg = (roomCustom.user || "").trim() || (s.userAvatar || "").trim() || autoUserAv;

        const totalMin = timerInfo.totalMin;
        lastResolvedName = resolvedName;
        lastTotalMin = totalMin;

        const arcColor = curTheme === "day" ? "#22242a" : "#ffffff";
        const arcOp1 = curTheme === "day" ? "0.66" : "0.76";
        const arcOp2 = curTheme === "day" ? "0.24" : "0.3";
        const iconStroke = curTheme === "day" ? "rgba(30,32,38,0.78)" : "rgba(255,255,255,0.84)";

        el.innerHTML = "";
        const root = document.createElement("div");
        root.className = "ne-lt-header";

        const top = document.createElement("div");
        top.className = "ne-lt-top";

        const avatars = document.createElement("div");
        avatars.className = "ne-lt-avatars";

        const avChar = document.createElement("div");
        avChar.className = "ne-lt-avatar";
        if (charImg) {
          avChar.style.backgroundImage = `url("${charImg.replace(/"/g, '\\"')}")`;
        } else {
          avChar.textContent = resolvedName.slice(0, 1);
        }

        const avUser = document.createElement("div");
        avUser.className = "ne-lt-avatar";
        if (userImg) {
          avUser.style.backgroundImage = `url("${userImg.replace(/"/g, '\\"')}")`;
        } else {
          avUser.textContent = "我";
        }

        /* 50px 双头像 + 12px 间距在 160px SVG 内外缘位于 x=24 / x=136，竖点精确贴合头像边缘 */
        const arcs = document.createElement("div");
        arcs.className = "ne-lt-arcs";
        const arcSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 56" width="160" height="56" fill="none"><defs><linearGradient id="neArcL" x1="24" y1="9" x2="30.5" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${arcColor}" stop-opacity="${arcOp1}"/><stop offset="65%" stop-color="${arcColor}" stop-opacity="${arcOp2}"/><stop offset="100%" stop-color="${arcColor}" stop-opacity="0"/></linearGradient><linearGradient id="neArcR" x1="136" y1="9" x2="129.5" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${arcColor}" stop-opacity="${arcOp1}"/><stop offset="65%" stop-color="${arcColor}" stop-opacity="${arcOp2}"/><stop offset="100%" stop-color="${arcColor}" stop-opacity="0"/></linearGradient></defs><rect x="22.5" y="1.5" width="3" height="7.5" rx="1.5" fill="${arcColor}" fill-opacity="0.96"/><rect x="134.5" y="1.5" width="3" height="7.5" rx="1.5" fill="${arcColor}" fill-opacity="0.96"/><path d="M 24 9 C 18 17.5, 19.2 33.5, 30.5 53.5" stroke="url(#neArcL)" stroke-width="1.15" stroke-linecap="round"/><path d="M 136 9 C 142 17.5, 140.8 33.5, 129.5 53.5" stroke="url(#neArcR)" stroke-width="1.15" stroke-linecap="round"/></svg>`;
        arcs.style.backgroundImage = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(arcSvg)}")`;

        avatars.appendChild(avChar);
        avatars.appendChild(avUser);
        avatars.appendChild(arcs);

        const isOfflineNow = detectOfflineMode(activeRoomEl);
        lastIsOffline = isOfflineNow;

        const status = document.createElement("div");
        status.className = "ne-lt-status";
        status.textContent = formatStatusText(
          resolvedName,
          s.statusPrefix ?? "就在你身边，一起听了",
          totalMin,
          isOfflineNow
        );
        activeStatusEl = status;

        top.appendChild(avatars);
        top.appendChild(status);

        const songRow = document.createElement("div");
        songRow.className = "ne-lt-song-row";
        songRow.addEventListener("click", () => openQuickEditor(sessionId, resolvedName));

        const meta = document.createElement("div");
        meta.className = "ne-lt-song-meta";
        const titleEl = document.createElement("div");
        titleEl.className = "ne-lt-song-title";
        titleEl.textContent = s.songTitle || "我们俩";
        const subEl = document.createElement("div");
        subEl.className = "ne-lt-song-sub";
        subEl.textContent = s.songSub || "你在左边，我紧靠右";
        meta.appendChild(titleEl);
        meta.appendChild(subEl);

        const actions = document.createElement("div");
        actions.className = "ne-lt-song-actions";

        const heart = document.createElement("img");
        heart.className = "ne-lt-heart";
        heart.src = HEART_IMG_URL;
        heart.alt = "";
        heart.onload = () => requestAnimationFrame(syncHeaderOverlap);
        actions.appendChild(heart);

        const listIcon = document.createElement("div");
        listIcon.className = "ne-lt-playlist";
        listIcon.innerHTML = `
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" fill="none">
            <g stroke="${iconStroke}" stroke-width="1.55" stroke-linecap="round">
              <polygon points="2,5 7,8 2,11" fill="${iconStroke}" stroke="none"/>
              <line x1="10" y1="8" x2="22" y2="8"/>
              <line x1="2" y1="15" x2="22" y2="15"/>
              <line x1="2" y1="22" x2="22" y2="22"/>
            </g>
          </svg>
        `;
        actions.appendChild(listIcon);

        songRow.appendChild(meta);
        songRow.appendChild(actions);

        root.appendChild(top);
        root.appendChild(songRow);
        el.appendChild(root);

        annotateMessageBubbles(activeRoomEl, curTheme, runtimeState, curAvMode);
        requestAnimationFrame(syncHeaderOverlap);

        if (typeof ResizeObserver !== "undefined") {
          if (headerResizeObserver) headerResizeObserver.disconnect();
          observedResizeNodes = new WeakSet();
          headerResizeObserver = new ResizeObserver(() => {
            requestAnimationFrame(syncHeaderOverlap);
          });
          [
            root,
            activeRoomEl,
            activeRoomEl.querySelector(".page-header"),
            activeRoomEl.querySelector(".chat-input-bar"),
          ].forEach((node) => {
            if (node && !observedResizeNodes.has(node)) {
              observedResizeNodes.add(node);
              headerResizeObserver.observe(node);
            }
          });
        }
      }

      render();

      const t0 = ctx.system.timers.setTimeout(() => {
        if (isActiveNow) syncHeaderOverlap();
      }, 120);

      const t1 = ctx.system.timers.setTimeout(() => {
        if (!isActiveNow) return;
        if (!memCharAv || !memUserAv || !memName) scheduleRender();
        else {
          if (activeRoomEl) annotateMessageBubbles(activeRoomEl, curTheme, runtimeState, curAvMode);
          syncHeaderOverlap();
        }
      }, 350);

      const t2 = ctx.system.timers.setTimeout(() => {
        if (!isActiveNow) return;
        if (!memCharAv || !memUserAv || !memName) scheduleRender();
        else {
          if (activeRoomEl) annotateMessageBubbles(activeRoomEl, curTheme, runtimeState, curAvMode);
          syncHeaderOverlap();
        }
      }, 850);

      const stopTimer = ctx.system.timers.setInterval(async () => {
        if (destroyed || !isActiveNow) return;
        const latestSettings = ctx.system.settings.all();
        const { totalMin } = await computePersistentMinutes(latestSettings, false);
        if (destroyed || !isActiveNow) return;
        if (totalMin !== lastTotalMin) {
          lastTotalMin = totalMin;
          syncStatusText(true);
        } else {
          syncStatusText(false);
        }
      }, 10000);

      const offChange = ctx.system.settings.onChange(scheduleRender);
      const offBus = ctx.system.bus.on("ne-lt:refresh", scheduleRender);

      return () => {
        destroyed = true;
        if (typeof renderDebounce === "function") renderDebounce();
        if (typeof sendKeepTimer === "function") sendKeepTimer();
        if (typeof offlineStopExpireTimer === "function") offlineStopExpireTimer();
        clearRoomLayout();
        if (typeof t0 === "function") t0();
        if (typeof t1 === "function") t1();
        if (typeof t2 === "function") t2();
        if (typeof stopTimer === "function") stopTimer();
        if (typeof offChange === "function") offChange();
        if (typeof offBus === "function") offBus();
      };
    });

    return () => {
      if (typeof offStreamHook === "function") offStreamHook();
      if (typeof offPersistedHook === "function") offPersistedHook();
    };
  },
};
