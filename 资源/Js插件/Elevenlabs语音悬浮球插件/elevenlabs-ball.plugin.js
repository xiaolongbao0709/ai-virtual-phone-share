export default {
  manifest: {
    apiVersion: 1,
    id: 'elevenlabs-ball',
    name: 'ElevenLabs 悬浮球',
    version: '1.0.0',
    description: '透明悬浮球，接入 ElevenLabs 语音，并可接管 Minimax 语音请求',
    author: 'me'
  },
  setup(ctx) {
// ==/UserScript==
(function () {
  if (window.__elBall) return;
  window.__elBall = 1;

  const K = 'el_ball_cfg';
  const def = { key: '', voice: 'JBFqnCBsd6RMkjVDRZzb', model: 'eleven_multilingual_v2',
    speed: 1, stab: 0.5, takeover: true, x: 12, y: 160 };
  let cfg = Object.assign({}, def);
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(K, JSON.stringify(cfg)); } catch (e) {} };

  /* ---------- ElevenLabs TTS ---------- */
  async function tts(text) {
    const r = await _fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(cfg.voice) + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text, model_id: cfg.model,
        voice_settings: { stability: +cfg.stab, similarity_boost: 0.75, speed: +cfg.speed }
      })
    });
    if (!r.ok) throw new Error('ElevenLabs ' + r.status + ' ' + (await r.text()).slice(0, 120));
    return await r.arrayBuffer();
  }
  const toHex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  window.ElevenLabsTTS = {
    speak: async t => { const b = await tts(t); const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))); await a.play(); return a; },
    synth: tts
  };

  /* ---------- 接管 Minimax 语音请求 ---------- */
  const _fetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (cfg.takeover && cfg.key && /minimax/i.test(url) && /t2a/i.test(url)) {
        let body = init && init.body;
        if (!body && input instanceof Request) body = await input.clone().text();
        const text = JSON.parse(body).text;
        const buf = await tts(text);
        setStatus('已用 ElevenLabs 朗读');
        return new Response(JSON.stringify({
          data: { audio: toHex(buf), status: 2 },
          extra_info: { audio_format: 'mp3' },
          base_resp: { status_code: 0, status_msg: 'success' }
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    } catch (e) { console.warn('[EL ball] 失败，回退原请求', e); setStatus('EL失败：' + e.message); }
    return _fetch(input, init);
  };

  /* ---------- UI ---------- */
  const ball = document.createElement('div');
  ball.textContent = 'E';
  ball.style.cssText = 'position:fixed;z-index:2147483646;width:30px;height:30px;border-radius:50%;' +
    'background:rgba(255,255,255,.25);border:1px solid rgba(0,0,0,.15);color:rgba(0,0,0,.5);' +
    'font:700 14px/30px sans-serif;text-align:center;backdrop-filter:blur(4px);touch-action:none;' +
    'left:' + cfg.x + 'px;top:' + cfg.y + 'px';
  document.body.appendChild(ball);

  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);' +
    'width:min(92vw,360px);max-height:82vh;overflow:auto;background:#fff;color:#111;border-radius:16px;' +
    'box-shadow:0 8px 40px rgba(0,0,0,.35);padding:14px;font:14px sans-serif;display:none';
  const inp = 'width:100%;box-sizing:border-box;padding:9px;margin:4px 0 10px;border:0;border-radius:10px;background:#f1f1f4;font-size:14px';
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b>ElevenLabs 语音</b><span id="el_x" style="padding:4px 10px;font-size:18px">✕</span></div>
    <label>API Key</label><input id="el_key" type="password" placeholder="xi-api-key" style="${inp}">
    <label>音色（点同步后可选）</label>
    <select id="el_sel" style="${inp}"></select>
    <input id="el_voice" placeholder="或手动填 Voice ID" style="${inp}">
    <button id="el_sync" style="${inp};background:#e6e6ec">同步我的音色列表</button>
    <label>模型</label>
    <select id="el_model" style="${inp}">
      <option value="eleven_multilingual_v2">multilingual_v2（质量好，中文推荐）</option>
      <option value="eleven_flash_v2_5">flash_v2_5（最快、便宜）</option>
      <option value="eleven_turbo_v2_5">turbo_v2_5</option>
      <option value="eleven_v3">v3（最有表现力）</option>
    </select>
    <label>语速 <span id="el_sv"></span></label>
    <input id="el_speed" type="range" min="0.7" max="1.2" step="0.05" style="width:100%;margin:4px 0 10px">
    <label>稳定度 <span id="el_tv"></span></label>
    <input id="el_stab" type="range" min="0" max="1" step="0.05" style="width:100%;margin:4px 0 10px">
    <label style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <input id="el_take" type="checkbox"> 接管小手机里 Minimax 的语音（选了Minimax就改用EL）</label>
    <input id="el_text" value="你好，这是一段测试语音。" style="${inp}">
    <button id="el_test" style="${inp};background:#111;color:#fff">测试朗读</button>
    <div id="el_st" style="font-size:12px;color:#666;word-break:break-all"></div>`;
  document.body.appendChild(panel);
  const $ = id => panel.querySelector('#' + id);
  function setStatus(s) { const e = $('el_st'); if (e) e.textContent = s; }

  function fill() {
    $('el_key').value = cfg.key; $('el_voice').value = cfg.voice; $('el_model').value = cfg.model;
    $('el_speed').value = cfg.speed; $('el_stab').value = cfg.stab; $('el_take').checked = cfg.takeover;
    $('el_sv').textContent = cfg.speed; $('el_tv').textContent = cfg.stab;
  }
  function read() {
    cfg.key = $('el_key').value.trim(); cfg.voice = $('el_voice').value.trim() || def.voice;
    cfg.model = $('el_model').value; cfg.speed = +$('el_speed').value; cfg.stab = +$('el_stab').value;
    cfg.takeover = $('el_take').checked; $('el_sv').textContent = cfg.speed; $('el_tv').textContent = cfg.stab; save();
  }
  panel.addEventListener('input', read);
  $('el_sel').onchange = () => { $('el_voice').value = $('el_sel').value; read(); };
  $('el_x').onclick = () => panel.style.display = 'none';

  $('el_sync').onclick = async () => {
    read(); setStatus('同步中…');
    try {
      const r = await _fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': cfg.key } });
      if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 100));
      const j = await r.json();
      $('el_sel').innerHTML = j.voices.map(v => `<option value="${v.voice_id}">${v.name}</option>`).join('');
      $('el_sel').value = cfg.voice; setStatus('已同步 ' + j.voices.length + ' 个音色');
    } catch (e) { setStatus('同步失败：' + e.message); }
  };
  $('el_test').onclick = async () => {
    read(); setStatus('合成中…');
    try { await window.ElevenLabsTTS.speak($('el_text').value); setStatus('播放中'); }
    catch (e) { setStatus('失败：' + e.message); }
  };

  /* 拖动 + 点击 */
  let sx, sy, ox, oy, moved;
  ball.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; ox = ball.offsetLeft; oy = ball.offsetTop; moved = false; }, { passive: true });
  ball.addEventListener('touchmove', e => {
    const t = e.touches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    ball.style.left = ox + dx + 'px'; ball.style.top = oy + dy + 'px'; e.preventDefault();
  }, { passive: false });
  ball.addEventListener('touchend', () => {
    if (moved) { cfg.x = ball.offsetLeft; cfg.y = ball.offsetTop; save(); }
    else { fill(); panel.style.display = 'block'; }
  });
  ball.addEventListener('click', () => { if (!('ontouchstart' in window)) { fill(); panel.style.display = 'block'; } });
})();
  }
};
