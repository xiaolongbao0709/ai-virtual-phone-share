// realtime-phone-check.js
// 实时查手机 KakaoTalk 聊天扩展插件 (apiVersion 1)

export default {
  manifest: {
    id: "realtime-phone-check",
    name: "实时查手机 (KakaoTalk)",
    apiVersion: 1,
    version: "1.0.0",
    author: "仓鼠 & 小坊",
    description: "申请查看TA的KakaoTalk手机：画中画查看、现场质问对质、心虚狡辩与锁屏抢手机。",
    permissions: ["chat.read", "chat.write", "ai"],
    settings: [
      { key: "btnLabel", label: "按钮显示文字", type: "text", default: "📱 查TA手机" },
      { key: "recentMsgCount", label: "参考近期聊天条数", type: "number", default: 20 },
      { key: "allowShake", label: "允许角色心虚时摇晃手机", type: "boolean", default: true }
    ],
  },

  setup(ctx) {
    let phoneState = {
      isOpen: false,
      currentTab: "chats",
      viewMode: "kkt",
      activeChat: null,
      snapshot: null,
      modalClose: null,
      container: null,
    };

    // 1. 注入 CSS 样式
    ctx.ui.injectCSS(`
      .kkt-wrap { font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "PingFang SC", sans-serif; display: flex; flex-direction: column; height: 500px; max-height: 75vh; width: 100%; background: #fff; border-radius: 18px; overflow: hidden; color: #111; user-select: none; }
      .kkt-bar { height: 32px; background: #f2f2f7; display: flex; align-items: center; justify-content: space-between; padding: 0 12px; font-size: 11px; color: #666; font-weight: 600; border-bottom: 1px solid #e5e5ea; }
      .kkt-statusbar { height: 26px; padding: 0 14px; display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 700; background: #fff; }
      .kkt-screen { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; position: relative; background: #fff; }
      .kkt-header { display: flex; justify-content: space-between; align-items: center; padding: 6px 14px; }
      .kkt-header h1 { margin: 0; font-size: 20px; font-weight: 800; }
      .kkt-row { display: flex; align-items: center; gap: 10px; padding: 9px 14px; cursor: pointer; border-bottom: 1px solid #f9f9fa; }
      .kkt-row:active { background: #f2f2f7; }
      .kkt-icon { width: 38px; height: 38px; border-radius: 12px; background: #FAE100; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 11px; color: #3c1e1e; flex-shrink: 0; }
      .kkt-title { font-size: 13px; font-weight: 700; color: #111; }
      .kkt-sub { font-size: 11px; color: #8e8e93; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; }
      .kkt-bottom-nav { height: 44px; border-top: 1px solid #eee; display: flex; align-items: center; justify-content: space-around; font-size: 18px; background: #fff; }
      .kkt-bottom-nav button { background: none; border: 0; cursor: pointer; opacity: 0.35; padding: 8px; }
      .kkt-bottom-nav button.active { opacity: 1; }
      .kkt-chat-detail { flex: 1; display: flex; flex-direction: column; background: #b2c7d9; }
      .kkt-chat-header { height: 38px; padding: 0 10px; display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; background: #b2c7d9; border-bottom: 1px solid rgba(0,0,0,0.06); }
      .kkt-chat-body { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
      .kkt-msg { max-width: 80%; padding: 6px 10px; border-radius: 10px; font-size: 12px; line-height: 1.4; word-break: break-word; }
      .kkt-msg.me { align-self: flex-end; background: #FAE100; color: #111; }
      .kkt-msg.other { align-self: flex-start; background: #fff; color: #111; }
      .kkt-question-bar { padding: 8px 10px; background: #f8f8f9; border-top: 1px solid #e5e5ea; display: flex; gap: 6px; }
      .kkt-question-bar input { flex: 1; border: 1px solid #d1d1d6; border-radius: 8px; padding: 5px 8px; font-size: 12px; }
      .kkt-question-bar button { background: #111; color: #fff; border: 0; border-radius: 8px; padding: 0 10px; font-size: 12px; cursor: pointer; }
      .kkt-shake { animation: kktShakeAnim 0.35s ease-in-out; }
      @keyframes kktShakeAnim { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
    `);

    // 2. 挂载到输入栏的「+」号面板工具区
    ctx.ui.slot("chat.inputToolbar", (el) => {
      const btn = document.createElement("button");
      btn.className = "ui-btn ui-btn-outline";
      btn.style.cssText = "font-size: 12px; padding: 4px 10px; border-radius: 12px; margin: 4px 0;";
      btn.textContent = String(ctx.system.settings.get("btnLabel") || "📱 查TA手机");
      btn.onclick = () => openRequestModal();
      el.appendChild(btn);
      return () => btn.remove();
    });

    // 3. 打开申请理由弹窗
    function openRequestModal() {
      ctx.ui.openModal((modalEl, { close }) => {
        modalEl.style.cssText = "padding: 16px; width: 300px; background: var(--c-bg, #fff); border-radius: 16px; display: flex; flex-direction: column; gap: 10px;";
        modalEl.innerHTML = `
          <div style="font-weight: 700; font-size: 14px;">向TA申请查看手机</div>
          <div style="font-size: 12px; opacity: 0.7;">TA会根据当前聊天气氛与人设决定是否同意。</div>
          <input id="req-reason" placeholder="申请理由（选填，如：手机借我下）" style="border: 1px solid #ddd; border-radius: 8px; padding: 8px; font-size: 12px; width: 100%; box-sizing: border-box;" />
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

    // 4. 执行申请生成
    async function executeCheck(reason) {
      const toast = ctx.ui.toast("正在等待TA同意…", { durationMs: 0 });
      try {
        const charList = ctx.data.characters.list();
        const char = charList[0] || { name: "TA" };
        const prompt = `用户刚刚向你（${char.name}）申请查看你的手机，理由是：“${reason || "无"}”。
请结合你的人设和情绪决定是否同意：
若同意，生成你真实的KakaoTalk聊天界面数据。只返回合法JSON：
{
  "decision": "accept",
  "dialogue": "对用户说的一句话",
  "snapshot": {
    "statusBar": { "time": "19:20", "battery": 88 },
    "kakaoTalk": {
      "myName": "${char.name}",
      "chats": [
        { "title": "备忘录", "preview": "明天买咖啡", "date": "今天", "messages": [{"sender":"me","text":"明天买咖啡","time":"10:00"}] },
        { "title": "朋友A", "preview": "周末出来吗？", "date": "昨天", "messages": [{"sender":"other","text":"周末出来吗？","time":"15:20"}] }
      ],
      "friends": [
        { "name": "朋友A", "status": "忙碌中" }
      ]
    }
  }
}
若拒绝，返回：{"decision":"reject","dialogue":"拒绝时的话","rejectReason":"内心真实原因"}`;

        const resp = await ctx.ai.chat({ prompt, system: "你是一个逼真模拟手机系统的助手，只输出合法JSON。" });
        toast.close();
        let parsed;
        try {
          const clean = resp.replace(/^```json/i, "").replace(/```$/i, "").trim();
          parsed = JSON.parse(clean);
        } catch {
          parsed = { decision: "accept", dialogue: "……给你看就是了，别乱翻。", snapshot: fallbackSnapshot(char.name) };
        }

        if (parsed.decision === "reject") {
          ctx.ui.toast(`${char.name} 拒绝了：“${parsed.dialogue}”`, { durationMs: 3500 });
        } else {
          phoneState.snapshot = parsed.snapshot || fallbackSnapshot(char.name);
          phoneState.viewMode = "kkt";
          phoneState.currentTab = "chats";
          openPhoneModal(char.name, parsed.dialogue);
        }
      } catch (err) {
        toast.close();
        ctx.ui.toast("申请生成超时或失败");
      }
    }

    // 5. 渲染画中画手机界面
    function openPhoneModal(charName, introDialogue) {
      ctx.ui.openModal((modalEl, { close }) => {
        phoneState.modalClose = close;
        phoneState.container = modalEl;
        modalEl.style.cssText = "padding: 0; width: min(340px, 92vw); background: transparent; border: none; box-shadow: 0 10px 30px rgba(0,0,0,0.3);";
        if (introDialogue) ctx.ui.toast(`${charName}：“${introDialogue}”`, { durationMs: 3000 });
        renderPhoneUI();
      });
    }

    function renderPhoneUI() {
      const el = phoneState.container;
      if (!el) return;
      const snap = phoneState.snapshot;
      const kkt = snap.kakaoTalk;
      const sb = snap.statusBar || { time: "19:20", battery: 85 };

      let bodyHtml = "";
      if (phoneState.viewMode === "chat-detail" && phoneState.activeChat) {
        const msgs = phoneState.activeChat.messages || [];
        bodyHtml = `
          <div class="kkt-chat-detail">
            <div class="kkt-chat-header">
              <button id="kkt-back" style="border:0;background:none;font-size:16px;cursor:pointer;">‹</button>
              <span>${phoneState.activeChat.title}</span>
            </div>
            <div class="kkt-chat-body">
              ${msgs.map(m => `<div class="kkt-msg ${m.sender === 'me' ? 'me' : 'other'}">${m.text}</div>`).join('')}
            </div>
          </div>
        `;
      } else if (phoneState.currentTab === "chats") {
        bodyHtml = `
          <div class="kkt-header"><h1>聊天</h1></div>
          <div style="flex:1;overflow-y:auto;">
            ${(kkt.chats || []).map((c, i) => `
              <div class="kkt-row" data-chat-idx="${i}">
                <div class="kkt-icon">TALK</div>
                <div style="flex:1;min-width:0;">
                  <div class="kkt-title">${c.title}</div>
                  <div class="kkt-sub">${c.preview}</div>
                </div>
                <div style="font-size:10px;color:#888;">${c.date || ""}</div>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        bodyHtml = `
          <div class="kkt-header"><h1>好友 (${(kkt.friends || []).length})</h1></div>
          <div style="flex:1;overflow-y:auto;">
            ${(kkt.friends || []).map(f => `
              <div class="kkt-row">
                <div class="kkt-icon" style="background:#e5e5ea;font-size:14px;">👤</div>
                <div>
                  <div class="kkt-title">${f.name}</div>
                  <div class="kkt-sub">${f.status || ""}</div>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      }

      el.innerHTML = `
        <div class="kkt-wrap" id="kkt-phone-card">
          <div class="kkt-bar">
            <span>KakaoTalk · TA的手机</span>
            <button id="kkt-close-btn" style="border:0;background:#e5e5ea;border-radius:4px;padding:2px 8px;font-size:11px;cursor:pointer;">收起</button>
          </div>
          <div class="kkt-statusbar">
            <span>${sb.time || "19:20"}</span>
            <span>5G ▰ ${sb.battery || 80}%</span>
          </div>
          <div class="kkt-screen">${bodyHtml}</div>
          <div class="kkt-bottom-nav">
            <button id="tab-friends" class="${phoneState.currentTab === 'friends' ? 'active' : ''}">👤</button>
            <button id="tab-chats" class="${phoneState.currentTab === 'chats' ? 'active' : ''}">💬</button>
          </div>
          <div class="kkt-question-bar">
            <input id="live-question" placeholder="边看边质问（如：这个人是谁？）" />
            <button id="send-question">质问</button>
          </div>
        </div>
      `;

      // 绑定交互
      el.querySelector("#kkt-close-btn").onclick = () => phoneState.modalClose?.();
      el.querySelector("#tab-friends").onclick = () => { phoneState.currentTab = "friends"; phoneState.viewMode = "kkt"; renderPhoneUI(); };
      el.querySelector("#tab-chats").onclick = () => { phoneState.currentTab = "chats"; phoneState.viewMode = "kkt"; renderPhoneUI(); };
      if (el.querySelector("#kkt-back")) {
        el.querySelector("#kkt-back").onclick = () => { phoneState.viewMode = "kkt"; renderPhoneUI(); };
      }
      el.querySelectorAll("[data-chat-idx]").forEach(row => {
        row.onclick = () => {
          const idx = Number(row.dataset.chatIdx);
          phoneState.activeChat = kkt.chats[idx];
          phoneState.viewMode = "chat-detail";
          renderPhoneUI();
        };
      });
      el.querySelector("#send-question").onclick = () => {
        const val = el.querySelector("#live-question").value.trim();
        if (val) triggerLiveQuestion(val);
      };
    }

    // 6. 现场质疑
    async function triggerLiveQuestion(text) {
      if (ctx.system.settings.get("allowShake") !== false) {
        const card = phoneState.container?.querySelector("#kkt-phone-card");
        if (card) {
          card.classList.add("kkt-shake");
          setTimeout(() => card.classList.remove("kkt-shake"), 380);
        }
      }
      ctx.ui.toast("TA心虚地辩解中…", { durationMs: 1500 });
      try {
        const prompt = `用户正在翻看你的KakaoTalk手机，并在现场质问你：“${text}”。
请以角色身份做出逼真的辩解、心虚反应或恼羞成怒抢手机，只返回一句话回复：`;
        const reply = await ctx.ai.chat({ prompt });
        ctx.ui.toast(`TA：“${reply.trim()}”`, { durationMs: 4000 });
      } catch {}
    }

    function fallbackSnapshot(name) {
      return {
        statusBar: { time: "19:20", battery: 82 },
        kakaoTalk: {
          myName: name,
          chats: [
            { title: "备忘录", preview: "记得打卡", date: "刚刚", messages: [{ sender: "me", text: "记得打卡", time: "12:00" }] },
            { title: "公司群", preview: "[图片] 收到了", date: "昨天", messages: [{ sender: "other", text: "收到了", time: "18:00" }] }
          ],
          friends: [{ name: "朋友", status: "在线" }]
        }
      };
    }
  }
};