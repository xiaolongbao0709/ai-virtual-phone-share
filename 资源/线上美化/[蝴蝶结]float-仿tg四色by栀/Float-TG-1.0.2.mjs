export default {
  manifest: {
    id: "float-tg-message-meta",
    name: "TG 消息时间与双勾",
    apiVersion: 1,
    version: "1.0.2",
    description: "Telegram 风格消息时间戳与发送状态",
    permissions: ["chat.read"],
    settings: [
      {
        key: "doubleCheck",
        label: "已发送消息也显示装饰性双勾",
        type: "boolean",
        default: true
      }
    ]
  },

  setup(ctx) {
    ctx.ui.injectCSS(`
      .ft-tg-meta {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 3px;
        width: max-content;
        margin-left: auto;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 10px;
        font-weight: 400;
        line-height: 12px;
        white-space: nowrap;
        color: #99999f;
        pointer-events: none;
        user-select: none;
      }
      .chat-bubble-role-user .ft-tg-meta {
        color: #9877bd;
      }
      .ft-tg-meta svg {
        width: 15px;
        height: 13px;
        flex-shrink: 0;
      }
      [data-ft-tg-meta="inline"] {
        display: flex !important;
        flex-wrap: wrap !important;
        align-items: baseline !important;
        column-gap: 7px !important;
        row-gap: 0 !important;
      }
      [data-ft-tg-meta="inline"] > .ft-tg-meta {
        align-self: flex-end;
      }
      [data-ft-tg-meta="block"] > .ft-tg-meta {
        margin-top: 2px;
      }
      [data-ft-tg-meta="media"] > .ft-tg-meta {
        position: relative;
        margin-top: 3px;
        padding: 2px 6px;
        border-radius: 10px;
        background: rgba(105,100,125,.35);
        color: #ffffff;
      }
      /* Voice: metadata outside the audio bubble, like media cards. */
      .chat-msg-content-wrap > .ft-tg-meta[data-ft-voice] {
        position: relative !important;
        align-self: flex-end !important;
        margin: 3px 0 0 auto !important;
        padding: 2px 6px !important;
        border-radius: 10px !important;
        background: rgba(105,100,125,.35) !important;
        color: #fff !important;
      }
      /* The original avatar spacer is unnecessary in the avatar-free theme. */
      .chat-msg-wrapper:has(> .voice-msg-text-bubble) {
        gap: 0 !important;
      }
      .chat-msg-wrapper:has(> .voice-msg-text-bubble) > div:not(.voice-msg-text-bubble) {
        display: none !important;
      }
      .chat-msg-wrapper[data-role="assistant"]:has(> .voice-msg-text-bubble) {
        justify-content: flex-start !important;
      }
      .chat-msg-wrapper[data-role="user"]:has(> .voice-msg-text-bubble) {
        justify-content: flex-end !important;
      }
      .chat-msg-wrapper > .voice-msg-text-bubble {
        max-width: 85% !important;
        margin: 0 !important;
        padding: 6px 10px !important;
        border-radius: 12px !important;
      }
      .ft-tg-meta[data-status="failed"] {
        color: #d95c65 !important;
      }
    `);

    function formatTime(value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      return String(date.getHours()).padStart(2, "0") + ":" +
        String(date.getMinutes()).padStart(2, "0");
    }

    function checkIcon(double) {
      return `<svg viewBox="0 0 20 16"
        fill="none" stroke="currentColor" stroke-width="1.4"
        stroke-linecap="round" stroke-linejoin="round">
        ${double
          ? `<path d="M1 8l4 4L15 2"/><path d="M9 12L19 2"/>`
          : `<path d="M3 8l4 4L17 2"/>`}
      </svg>`;
    }

    function statusIcon(msg) {
      if (msg.role !== "user") return "";
      if (msg.status === "failed") return "!";
      if (msg.status === "sending") {
        return `<svg viewBox="0 0 20 20" fill="none"
          stroke="currentColor" stroke-width="1.4">
          <circle cx="10" cy="10" r="7"/><path d="M10 5v5l3 2"/>
        </svg>`;
      }
      if (msg.status === "read") return checkIcon(true);
      if (msg.status === "sent") {
        return checkIcon(ctx.system.settings.get("doubleCheck") === true);
      }
      return "";
    }

    ctx.ui.slot("chat.header", (el, props) => {
      if (!props.sessionId) return;
      const room = el.closest(".chat-room-wrapper");
      if (!room) return;
      const list = room.querySelector(".chat-scroll-anchored");
      if (!list) return;
      let frame = 0;
      let stopped = false;

      function render() {
        if (stopped) return;
        const messages = ctx.data.messages.list(props.sessionId);
        const messageMap = new Map(messages.map(msg => [msg.id, msg]));
        const bubbles = list.querySelectorAll("[data-msg-id]");
        for (const bubble of bubbles) {
          const msg = messageMap.get(bubble.getAttribute("data-msg-id"));
          if (!msg) continue;
          if (msg.role !== "user" && msg.role !== "assistant") continue;
          if (msg.isRetracted || msg.isTyping) continue;
          const time = formatTime(msg.createdAt);
          if (!time) continue;
          const isVoice = msg.mediaType === "audio";
          const wrap = bubble.closest(".chat-msg-content-wrap");
          const host = isVoice && wrap ? wrap : bubble;
          let meta = Array.from(host.children).find(child =>
            child.classList.contains("ft-tg-meta")
          );
          if (!meta) {
            meta = document.createElement("span");
            meta.className = "ft-tg-meta";
            host.appendChild(meta);
          }
          if (isVoice && wrap && !meta.hasAttribute("data-ft-voice")) {
            meta.setAttribute("data-ft-voice", "");
          }
          const html = `<span>${time}</span>` + statusIcon(msg);
          // Compare the source string, not browser-normalized SVG markup,
          // to avoid repeatedly triggering the MutationObserver.
          if (meta.dataset.ftRendered !== html) {
            meta.innerHTML = html;
            meta.dataset.ftRendered = html;
          }
          if (meta.dataset.status !== (msg.status || "")) {
            meta.dataset.status = msg.status || "";
          }
          const isMedia = bubble.classList.contains("chat-bubble-media");
          const isQuote = Boolean(bubble.querySelector(".chat-quote-message"));
          const isBilingual = Boolean(bubble.querySelector(".chat-bilingual-block"));
          const isShort = !msg.mediaType && !isQuote && !isBilingual &&
            !msg.content.includes("\n") && Array.from(msg.content).length <= 14;
          const layout = isVoice && wrap ? "voice" : isMedia ? "media" : isShort ? "inline" : "block";
          if (bubble.getAttribute("data-ft-tg-meta") !== layout) {
            bubble.setAttribute("data-ft-tg-meta", layout);
          }
        }
      }

      function schedule() {
        if (stopped || frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          render();
        });
      }

      const observer = new MutationObserver(schedule);
      observer.observe(list, { childList: true, subtree: true });
      const timer = setInterval(schedule, 1000);
      schedule();

      return () => {
        stopped = true;
        observer.disconnect();
        clearInterval(timer);
        if (frame) cancelAnimationFrame(frame);
        list.querySelectorAll(".ft-tg-meta").forEach(node => node.remove());
        list.querySelectorAll("[data-ft-tg-meta]").forEach(node =>
          node.removeAttribute("data-ft-tg-meta")
        );
      };
    });
  }
};
