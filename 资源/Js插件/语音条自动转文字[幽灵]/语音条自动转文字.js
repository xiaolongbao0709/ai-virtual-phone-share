/* 语音条 · 自动转文字  v2.2  |  apiVersion 1  |  author 可丽饼
 * 看到语音条，就自动替你长按 + 点宿主自带的那个「转文字」。
 * 不在界面上加任何东西：转出来的文字就是宿主自己显示的，能收起、能复制，和手动点一模一样。
 * 纯本地操作：不调 AI、不消耗 token。
 */

const SEL_BUBBLE = '[data-ui^="bubble-"]';
const MENU_WORDS = { '转文字': 1, '转成文字': 1, '语音转文字': 1 };

function textOf(el) {
  return String((el && el.textContent) || '').replace(/\s+/g, '');
}

/* 去掉「语音 / 播放 / 秒」这类标签后，只剩数字和符号的，就是时长：4"、12″、0:05 */
function labelStripped(s) {
  return String(s || '').replace(/语音|語音|播放|转文字|秒/gi, '').replace(/\s+/g, '');
}

function looksVoice(el, t) {
  if (!el) return false;
  try { if (el.querySelector('audio,video')) return true; } catch (e) {}
  const s = labelStripped(t);
  if (!s) return false;
  if (s.length <= 8 && /\d/.test(s) && !/[A-Za-z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s)) return true;
  return false;
}

/* 气泡里已经是一大段中文了，说明文字已经显示出来了，不用再点 */
function alreadyTranscribed(t) {
  const s = String(t || '').replace(/语音|語音|播放|转文字/g, '');
  return /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]{2,}/.test(s);
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); });
}

function fire(el, type, x, y, button) {
  if (!el || !el.dispatchEvent) return;
  const opts = {
    bubbles: true, cancelable: true, composed: true,
    view: (typeof window !== 'undefined' ? window : null),
    clientX: x, clientY: y, button: button || 0, buttons: button === 2 ? 0 : 1,
  };
  try {
    if (type.indexOf('pointer') === 0 && typeof PointerEvent !== 'undefined') {
      opts.pointerId = 1; opts.pointerType = 'touch'; opts.isPrimary = true; opts.width = 1; opts.height = 1;
      el.dispatchEvent(new PointerEvent(type, opts));
      return;
    }
    if (type.indexOf('touch') === 0 && typeof TouchEvent !== 'undefined' && typeof Touch !== 'undefined') {
      const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 4, radiusY: 4, force: 1 });
      const ended = type === 'touchend' || type === 'touchcancel';
      el.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, composed: true,
        touches: ended ? [] : [touch],
        targetTouches: ended ? [] : [touch],
        changedTouches: [touch],
      }));
      return;
    }
    el.dispatchEvent(new MouseEvent(type, opts));
  } catch (e) {}
}

function centerOf(el) {
  try {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  } catch (e) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }
}

/* 长按：抬起之前一直不松，让宿主自己的长按计时器到点 */
async function press(el, ms, mode) {
  const c = centerOf(el);
  if (!c.w || !c.h) return false;
  const down = mode === 'touch' ? 'touchstart' : 'pointerdown';
  const up = mode === 'touch' ? 'touchend' : 'pointerup';
  fire(el, down, c.x, c.y);
  if (mode !== 'touch') fire(el, 'mousedown', c.x, c.y);
  await sleep(ms);
  fire(el, up, c.x, c.y);
  if (mode !== 'touch') fire(el, 'mouseup', c.x, c.y);
  return true;
}

function visible(el) {
  try {
    const c = centerOf(el);
    return c.w > 0 && c.h > 0;
  } catch (e) { return false; }
}

function rowOf(el) {
  try {
    if (el && el.closest) {
      const hit = el.closest('.chat-msg-content-wrap');
      if (hit) return hit;
    }
  } catch (e) {}
  return (el && el.parentElement) || el;
}

/* 页面上所有看得见的「转文字」字样 */
function menuWordCandidates() {
  if (typeof document === 'undefined') return [];
  const all = document.querySelectorAll('body *');
  const found = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.children && el.children.length > 3) continue;
    const t = String(el.textContent || '').trim();
    if (!MENU_WORDS[t]) continue;
    if (!visible(el)) continue;
    let depth = 0;
    try { depth = el.getElementsByTagName('*').length; } catch (e) { depth = 0; }
    found.push({ el: el, depth: depth });
  }
  found.sort(function (a, b) { return a.depth - b.depth; });
  return found;
}

/* 确认这个「转文字」是在那条消息操作菜单里：往上几层能同时看到「复制」和「删除」。
   菜单长什么样、多大、有几行插件条目都不影响这个判断。 */
function findTranscribeItem() {
  const list = menuWordCandidates();
  for (let i = 0; i < list.length; i++) {
    let p = list[i].el;
    for (let up = 0; up < 8 && p; up++) {
      const t = String(p.textContent || '');
      if (t.indexOf('复制') >= 0 && t.indexOf('删除') >= 0) return list[i].el;
      p = p.parentElement;
    }
  }
  // 兜底：菜单里没有删除项时，只要看得见就点
  return list.length ? list[0].el : null;
}

async function waitForMenu(ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const item = findTranscribeItem();
    if (item) return item;
    await sleep(80);
  }
  return findTranscribeItem();
}

/* 菜单项只点一次 click：多派一次 pointerdown 会先把菜单关掉，click 就落空了 */
function clickMenuItem(el) {
  try { el.click(); return true; } catch (e) {}
  try {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  } catch (e) {}
  return false;
}

/* 没点成的时候把菜单收掉，免得挡住聊天 */
function closeMenu() {
  if (!findTranscribeItem()) return;
  try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); } catch (e) {}
  try {
    const w = (typeof window !== 'undefined' && window.innerWidth) || 360;
    const x = Math.round(w / 2);
    const y = 130;
    const el = document.elementFromPoint ? document.elementFromPoint(x, y) : null;
    if (el && !(el.closest && el.closest(SEL_BUBBLE))) {
      fire(el, 'pointerdown', x, y);
      fire(el, 'pointerup', x, y);
      fire(el, 'click', x, y);
    }
  } catch (e) {}
}

export default {
  manifest: {
    id: 'voice-auto-transcript',
    name: '语音条自动转文字',
    apiVersion: 1,
    version: '2.2.0',
    author: '可丽饼',
    description: '看到语音条就自动替你长按并点「转文字」，用的还是宿主自己那个功能。',
    permissions: ['chat.read', 'ui'],
    settings: [
      { key: 'enabled', label: '自动点「转文字」', type: 'boolean', default: true },
      {
        key: 'scope', label: '给谁自动点', type: 'select', default: 'both',
        options: [
          { value: 'both', label: 'TA 和我的都点' },
          { value: 'char', label: '只点 TA 的语音条' },
          { value: 'me', label: '只点我的语音条' },
        ],
      },
      { key: 'holdMs', label: '长按多少毫秒（默认 650）', type: 'number', default: 650 },
      { key: 'waitSec', label: '点完等几秒看结果（默认 8）', type: 'number', default: 8 },
      { key: 'everySec', label: '每隔几秒看一次（默认 3）', type: 'number', default: 3 },
    ],
  },

  setup(ctx) {
    const settings = (ctx.system && ctx.system.settings) || { get: function () {}, onChange: function () {} };
    const log = (ctx.system && ctx.system.log) || function () {};
    const timers = (ctx.system && ctx.system.timers) || null;

    let alive = true;
    let busy = false;
    let lastClickAt = 0;
    const attemptTimes = [];
    const tried = {};
    const diag = { bubbles: 0, voice: 0, done: 0, tries: 0, ok: 0, last: '', samples: [], row: '' };

    function get(k, d) {
      try { const v = settings.get(k); return v === undefined || v === null ? d : v; } catch (e) { return d; }
    }

    function root() {
      if (typeof document === 'undefined') return null;
      return document.querySelector('[data-ui="phone-screen"]') || document.body;
    }

    function bubblesNow() {
      const r = root();
      if (!r) return [];
      return Array.prototype.slice.call(r.querySelectorAll(SEL_BUBBLE));
    }

    function collect() {
      const bubbles = bubblesNow();
      diag.bubbles = bubbles.length;
      const scope = String(get('scope', 'both'));
      const out = [];
      for (let i = 0; i < bubbles.length; i++) {
        const el = bubbles[i];
        let role = '';
        const ui = String(el.getAttribute('data-ui') || '');
        if (ui === 'bubble-user' || ui === 'bubble-me') role = 'user';
        else if (ui === 'bubble-bot' || ui === 'bubble-char') role = 'assistant';
        if (scope === 'char' && role === 'user') continue;
        if (scope === 'me' && role !== 'user') continue;
        const t = textOf(el);
        if (!t) continue;
        if (alreadyTranscribed(t)) continue;
        if (!looksVoice(el, t)) continue;
        out.push({ el: el, key: i + '|' + t, text: t });
      }
      diag.voice = out.length;
      diag.samples = out.slice(0, 8).map(function (o) { return o.text.slice(0, 12); });
      return out;
    }

    /* 点完之后盯一会儿：气泡里出现中文，或者气泡那一行整体变长，都算转好 */
    async function verify(el, before, beforeRow, waitMs) {
      const until = Date.now() + waitMs;
      let target = el;
      while (Date.now() < until) {
        if (!target || !target.isConnected) {
          const cands = bubblesNow();
          target = null;
          for (let i = 0; i < cands.length; i++) {
            if (textOf(cands[i]) === before) { target = cands[i]; break; }
          }
        }
        if (target) {
          const now = textOf(target);
          const nowRow = textOf(rowOf(target));
          if (alreadyTranscribed(now)) return true;
          if (now.length > before.length + 3) return true;
          if (beforeRow && nowRow.length > beforeRow.length + 3) return true;
          diag.row = nowRow.slice(0, 24);
        }
        await sleep(200);
      }
      return false;
    }

    async function tryOne(item) {
      const el = item.el;
      if (!el || !el.isConnected) return { ok: false, clicked: false };
      const before = textOf(el);
      const beforeRow = textOf(rowOf(el));
      const holdMs = Math.min(1600, Math.max(250, Number(get('holdMs', 650)) || 650));
      const waitMs = Math.min(20000, Math.max(3000, (Number(get('waitSec', 8)) || 8) * 1000));
      diag.tries++;

      // ① 菜单本来就开着（可能是上一轮留下的）：直接点
      let word = findTranscribeItem();
      if (word) {
        clickMenuItem(word);
        if (await verify(el, before, beforeRow, waitMs)) { diag.last = '点已开着的菜单 → 成功'; return { ok: true, clicked: true }; }
        diag.last = '点了「转文字」，等 ' + Math.round(waitMs / 1000) + ' 秒没变化';
        closeMenu();
        return { ok: false, clicked: true };
      }

      // ② 右键事件（最轻，不会误碰播放）
      const c = centerOf(el);
      fire(el, 'contextmenu', c.x, c.y, 2);
      word = await waitForMenu(400);
      if (word) {
        clickMenuItem(word);
        if (await verify(el, before, beforeRow, waitMs)) { diag.last = '右键事件 → 成功'; return { ok: true, clicked: true }; }
        diag.last = '点了「转文字」，等 ' + Math.round(waitMs / 1000) + ' 秒没变化';
        closeMenu();
        return { ok: false, clicked: true };
      }

      // ③ 长按（指针事件）
      await press(el, holdMs, 'pointer');
      word = await waitForMenu(900);
      if (word) {
        clickMenuItem(word);
        if (await verify(el, before, beforeRow, waitMs)) { diag.last = '指针长按 → 成功'; return { ok: true, clicked: true }; }
        diag.last = '点了「转文字」，等 ' + Math.round(waitMs / 1000) + ' 秒没变化';
        closeMenu();
        return { ok: false, clicked: true };
      }

      // ④ 长按（触摸事件，老 WebView 只认这个）
      await press(el, holdMs, 'touch');
      word = await waitForMenu(900);
      if (word) {
        clickMenuItem(word);
        if (await verify(el, before, beforeRow, waitMs)) { diag.last = '触摸长按 → 成功'; return { ok: true, clicked: true }; }
        diag.last = '点了「转文字」，等 ' + Math.round(waitMs / 1000) + ' 秒没变化';
        closeMenu();
        return { ok: false, clicked: true };
      }

      diag.last = '长按之后没弹出那条菜单';
      return { ok: false, clicked: false };
    }

    async function tick() {
      if (!alive || busy) return;
      if (get('enabled', true) === false) return;
      busy = true;
      try {
        const list = collect();
        let acted = 0;
        for (let i = 0; i < list.length && acted < 2; i++) {
          const item = list[i];
          const rec = tried[item.key];
          const cool = rec ? (rec.ok ? 6 * 3600 * 1000 : (rec.clicked ? 20 * 60 * 1000 : 10 * 60 * 1000)) : 0;
          if (rec && Date.now() - rec.at < cool) continue;
          const now0 = Date.now();
          while (attemptTimes.length && now0 - attemptTimes[0] > 60000) attemptTimes.shift();
          if (attemptTimes.length >= 5) break;
          attemptTimes.push(now0);
          if (Date.now() - lastClickAt < 1200) await sleep(600);
          lastClickAt = Date.now();
          const res = await tryOne(item);
          tried[item.key] = { at: Date.now(), ok: !!res.ok, clicked: !!res.clicked };
          if (res.ok) diag.ok++;
          acted++;
          await sleep(400);
          if (!alive) return;
        }
        diag.done = diag.ok;
      } catch (e) {
        log('自动转文字出错', e && e.message);
      } finally {
        busy = false;
      }
    }

    function startTimer() {
      try {
        const sec = Math.min(60, Math.max(1, Number(get('everySec', 3)) || 3));
        const fn = function () { tick(); };
        if (timers && timers.setInterval) timers.setInterval(fn, sec * 1000);
        else setInterval(fn, sec * 1000);
      } catch (e) {
        log('定时器没起来', e && e.message);
      }
    }

    try {
      settings.onChange && settings.onChange(function () {
        try { ctx.ui.toast('已保存'); } catch (e) {}
      });
    } catch (e) {}

    /* 设置页里的自检 */
    function openDiag() {
      collect();
      const menuOpen = !!findTranscribeItem();
      const lines = [
        '聊天气泡：' + diag.bubbles + ' 个',
        '其中像语音条的：' + diag.voice + ' 个',
        '已经自动转好：' + diag.done + ' 个',
        '尝试次数：' + diag.tries + '，成功：' + diag.ok,
        '最后一次结果：' + (diag.last || '还没试过'),
        '此刻菜单是开着的吗：' + (menuOpen ? '开着' : '没开'),
      ];
      if (diag.samples.length) lines.push('认出来的语音条：' + diag.samples.join('、'));
      if (diag.row) lines.push('点完之后气泡那一行：' + diag.row);
      const txt = lines.join('\n');
      try {
        ctx.ui.openModal(function (el, api) {
          el.style.cssText = 'width:min(92vw,420px);max-height:76vh;overflow:auto;padding:18px 16px;display:flex;flex-direction:column;gap:10px;';
          const h = document.createElement('div');
          h.textContent = '语音条自动转文字 · 自检';
          h.style.cssText = 'font-size:15px;font-weight:600;';
          const pre = document.createElement('pre');
          pre.textContent = txt;
          pre.style.cssText = 'white-space:pre-wrap;font-size:12px;line-height:1.7;margin:0;padding:10px 12px;border-radius:10px;background:rgba(128,128,128,.14);';
          const row = document.createElement('div');
          row.style.cssText = 'display:flex;gap:8px;';
          const cp = document.createElement('button');
          cp.textContent = '复制';
          cp.style.cssText = 'flex:1;padding:9px;border-radius:10px;border:1px solid rgba(128,128,128,.45);background:transparent;color:inherit;font-size:13px;';
          cp.addEventListener('click', function () {
            try {
              if (navigator.clipboard) navigator.clipboard.writeText(txt);
              else {
                const ta = document.createElement('textarea');
                ta.value = txt; document.body.appendChild(ta); ta.select();
                document.execCommand('copy'); document.body.removeChild(ta);
              }
              cp.textContent = '已复制';
            } catch (e) {}
          });
          const close = document.createElement('button');
          close.textContent = '关闭';
          close.style.cssText = 'flex:1;padding:9px;border-radius:10px;border:0;background:rgba(128,128,128,.22);color:inherit;font-size:13px;';
          close.addEventListener('click', function () { try { api.close(); } catch (e) {} });
          row.appendChild(cp); row.appendChild(close);
          el.appendChild(h); el.appendChild(pre); el.appendChild(row);
        });
      } catch (e) { log(txt); }
    }

    try {
      ctx.ui.slot('settings.section', function (el) {
        try {
          const btn = document.createElement('button');
          btn.textContent = '看看识别到了什么';
          btn.style.cssText = 'margin:10px 0 2px;padding:9px 14px;border-radius:10px;border:1px solid rgba(128,128,128,.45);background:transparent;color:inherit;font-size:13px;';
          btn.addEventListener('click', function () { try { openDiag(); } catch (e) {} });
          el.appendChild(btn);
        } catch (e) {}
      });
    } catch (e) {}

    try {
      ctx.hooks.on('session.opened', function () { setTimeout(tick, 800); });
      ctx.hooks.on('app.ready', function () { setTimeout(tick, 1200); });
    } catch (e) {}

    startTimer();
    setTimeout(tick, 1200);

    return function cleanup() {
      alive = false;
    };
  },
};
