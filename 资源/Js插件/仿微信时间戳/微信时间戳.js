export default {
  manifest: {
    id: "wechat-time-fixer",
    name: "仿微信时间戳",
    apiVersion: 1,
    version: "1.0.0",
    author: "竹叶草",
    description: "自动修复聊天中间的时间提示框，变成微信风格（仅限聊天室）",
    settings: [
      { key: "enabled", label: "启用时间戳美化", type: "boolean", default: true },
    ]
  },
  setup(ctx) {
    // 1. 精调后的高仿微信时间戳样式
    ctx.ui.injectCSS(`
      .wx-time-tip-fixed {
        /* 底色：柔和的白色半透明 */
        background-color: rgba(255, 255, 255, 0.75) !important; 
        
        /* 文字颜色：柔和的浅中灰 */
        color: #7A7A7A !important; 
        
        /* 极细的浅灰色阴影来模拟轮廓 */
        border: none !important;
        box-shadow: 0 0 1px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.02) !important;
        
        /* 保留一点毛玻璃透底感 */
        backdrop-filter: blur(3px) !important;
        -webkit-backdrop-filter: blur(3px) !important;
        
        /* 尺寸控制：内边距收紧 */
        border-radius: 3px !important; 
        padding: 1px 4px !important; 
        
        /* 字体：字重 500，字号 10px */
        font-size: 10px !important;
        font-weight: 500 !important; 
        letter-spacing: 0.2px !important;
        
        /* 布局控制 */
        display: inline-block !important; 
        width: max-content !important;
        margin: 10px auto !important; 
        line-height: 1.3 !important;
      }
      
      /* 父容器居中 */
      .wx-time-container-fixed {
        display: flex !important;
        justify-content: center !important;
        width: 100% !important;
        background: transparent !important;
        padding: 0 !important;
      }
    `);

    // 2. 时间匹配正则
    const TIME_PATTERNS = [
      /^\d{1,2}:\d{2}(:\d{2})?$/,
      /^(昨天|今天|前天|刚刚)\s*\d{1,2}:\d{2}(:\d{2})?$/,
      /^星期[一二三四五六日天]\s*\d{1,2}:\d{2}(:\d{2})?$/,
      /^(\d{4}年)?\d{1,2}月\d{1,2}日\s*\d{1,2}:\d{2}(:\d{2})?$/
    ];

    const isTimeTip = (rawText) => {
      if (!rawText) return false;
      const text = rawText.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, " ").replace(/\s+/g, " ").trim();
      if (text.length === 0 || text.length > 25) return false;
      return TIME_PATTERNS.some(pattern => pattern.test(text));
    };

    // 3. 核心逻辑：全局扫描，防误伤主页
    const fixTimeTips = () => {
      if (!ctx.system.settings.get("enabled")) return;

      const hasChatBubbles = document.querySelector('.chat-bubble-role-user, .chat-bubble-role-assistant, [class*="chat-bubble-role"]');
      if (!hasChatBubbles) {
        removeAll();
        return;
      }

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          const text = node.nodeValue.trim();
          if (isTimeTip(text)) {
             if (node.parentElement && node.parentElement.closest("input, textarea, [contenteditable='true']")) {
                 return NodeFilter.FILTER_REJECT;
             }
             return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_REJECT;
        }
      });

      let textNode;
      while (textNode = walker.nextNode()) {
        let el = textNode.parentElement;
        if (!el) continue;
        
        if (el.classList.contains('wx-time-tip-fixed')) continue;

        const isNearBubble = el.closest('.chat-room-wrapper') || 
                             el.closest('.chat-msg-wrapper') || 
                             hasChatBubbles.parentElement?.contains(el) ||
                             document.querySelector('.chat-input-bar')?.parentElement?.contains(el);
                             
        if (!isNearBubble) continue;

        const parent = el.parentElement;
        if (!parent) continue;
        
        el.classList.add("wx-time-tip-fixed");
        
        if (parent.textContent.trim() === el.textContent.trim()) {
             parent.classList.add("wx-time-container-fixed");
        }
      }
    };

    // 彻底清理旧样式
    const removeAll = () => {
      document.querySelectorAll(".wx-time-tip-fixed").forEach(el => el.classList.remove("wx-time-tip-fixed"));
      document.querySelectorAll(".wx-time-container-fixed").forEach(el => el.classList.remove("wx-time-container-fixed"));
    };

    // 防抖调度：每次先清理，再重绘
    let debounceTimer = null;
    const scheduleFix = (delay = 100) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        removeAll();     
        fixTimeTips();   
      }, delay);
    };

    let observerTimer = null;
    const observer = new MutationObserver(() => {
      if (!observerTimer) {
        observerTimer = setTimeout(() => {
          fixTimeTips(); 
          observerTimer = null;
        }, 300);
      }
    });

    ctx.system.timers.setTimeout(() => {
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
        scheduleFix(100); 
      }
    }, 800);

    ctx.hooks.on("session.opened", () => scheduleFix(150));
    ctx.hooks.on("message.persisted", () => scheduleFix(150));
    ctx.hooks.on("message.updated", () => scheduleFix(150));

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (observerTimer) clearTimeout(observerTimer);
      observer.disconnect();
      removeAll();
    };
  }
};