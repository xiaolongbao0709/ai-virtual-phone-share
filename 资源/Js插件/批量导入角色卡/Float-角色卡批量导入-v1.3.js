const FLOAT_CARD_FILE_LIMIT = 16 * 1024 * 1024;
const FLOAT_CARD_METADATA_LIMIT = 6 * 1024 * 1024;
const FLOAT_CARD_AVATAR_LIMIT = 5 * 1024 * 1024;
const floatCardPngSignature = [137,80,78,71,13,10,26,10];
const floatCardUtf8 = new TextDecoder("utf-8", { fatal: true });

function floatCardB64(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 0x6000) {
    raw += String.fromCharCode(...bytes.subarray(i, i + 0x6000));
  }
  return btoa(raw);
}

async function floatCardInflate(bytes) {
  if (typeof DecompressionStream === "undefined") throw new Error("当前浏览器不支持这种 PNG 角色资料压缩；请导出 JSON 再试。");
  const reader = new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream("deflate")).getReader();
  const chunks = [];
  let n = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > FLOAT_CARD_METADATA_LIMIT) throw new Error("PNG 里的角色资料解压后太大。");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(n);
  let p = 0;
  for (const chunk of chunks) { result.set(chunk, p); p += chunk.byteLength; }
  return result;
}

function floatCardReadPayload(bytes) {
  if (bytes.length > FLOAT_CARD_METADATA_LIMIT) throw new Error("内嵌角色资料太大。");
  let s = floatCardUtf8.decode(bytes).trim();
  if (s.startsWith("{")) return JSON.parse(s);
  // The PNG role-card convention is UTF-8 JSON encoded as Base64.
  s = s.replace(/[\r\n\t ]/g, "");
  const raw = atob(s);
  return JSON.parse(floatCardUtf8.decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
}

function floatCardNormalize(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("文件不是角色卡。");
  const native = obj.schema === "ai_phone_character";
  const spec = typeof obj.spec === "string" && /^chara_card_v[23]$/i.test(obj.spec);
  const body = ((native || spec) && obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) ? obj.data : obj;
  const nameValue = body.name ?? obj.name;
  const name = typeof nameValue === "string" ? nameValue.trim() : "";
  const text = (v) => typeof v === "string" ? v : "";
  const sources = ["description","persona","personality","scenario","first_mes","mes_example","alternate_greetings","greeting"];
  if (!name || name.length > 200 || (!native && !spec && !sources.some(k => Object.hasOwn(body,k)))) {
    throw new Error("未找到角色名和角色卡字段（不是角色卡 JSON）。");
  }
  let description = text(body.description ?? body.persona ?? obj.description ?? obj.persona);
  const personality = text(body.personality ?? obj.personality);
  const notes = [];
  const scenario = text(body.scenario ?? obj.scenario);
  const sample = text(body.mes_example ?? obj.mes_example);
  if (scenario.trim()) { description += (description ? "\n\n" : "") + "【场景设定】\n" + scenario; notes.push("场景已并入人设"); }
  if (sample.trim()) { description += (description ? "\n\n" : "") + "【示例对话】\n" + sample; notes.push("示例对话已并入人设"); }
  if (text(body.first_mes ?? body.greeting ?? obj.first_mes ?? obj.greeting).trim() ||
      [body.alternate_greetings, obj.alternate_greetings, body.group_only_greetings, obj.group_only_greetings]
        .some(v => Array.isArray(v) && v.some(x => typeof x === "string" && x.trim()))) notes.push("开场白未导入");
  if (body.character_book ?? obj.character_book) notes.push("内嵌世界书未导入");
  if ([body.extensions?.regex_scripts, obj.extensions?.regex_scripts, body.regex_scripts, obj.regex_scripts].some(v => Array.isArray(v) && v.length)) notes.push("正则脚本未导入");
  if ([body.system_prompt, body.post_history_instructions, body.extensions?.depth_prompt?.prompt,
    obj.system_prompt, obj.post_history_instructions, obj.extensions?.depth_prompt?.prompt].some(v => text(v).trim())) notes.push("酒馆专用提示词未导入");
  const rawTags = body.tags ?? obj.tags;
  const tags = Array.isArray(rawTags) ? [...new Set(rawTags.filter(t => typeof t === "string").map(t => t.trim()).filter(t => t && t.length <= 100))].slice(0, 100) : [];
  const rawAvatar = text(body.avatar ?? obj.avatar).trim();
  const avatar = rawAvatar.length <= Math.ceil(FLOAT_CARD_AVATAR_LIMIT / 3) * 4 + 45 &&
    (/^data:image\/(?:png|jpeg|webp|gif|avif|bmp);base64,[a-z0-9+/]+={0,2}$/i.test(rawAvatar) ||
      /^https:\/\/[^\s]+$/i.test(rawAvatar)) ? rawAvatar : null;
  if (rawAvatar && rawAvatar !== "none" && !avatar) notes.push("原头像地址未导入");
  if (description.length + personality.length > 1200000) throw new Error("角色人设太长（上限 120 万字符）。");
  return { name, description, personality, tags, avatar, notes };
}

async function floatCardExtractPng(bytes) {
  if (!floatCardPngSignature.every((v, i) => bytes[i] === v)) throw new Error("PNG 文件头无效。");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pieces = [bytes.subarray(0, 8)];
  const chunks = new Map();
  let endFound = false, imageFound = false, count = 0;
  for (let p = 8; p + 12 <= bytes.length;) {
    const len = view.getUint32(p), end = p + len + 12;
    if (end > bytes.length || ++count > 100000) throw new Error("PNG 图片数据不完整。");
    const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    if (p === 8 && (type !== "IHDR" || len !== 13)) throw new Error("PNG 图片头无效。");
    if (type === "IDAT") imageFound = true;
    if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
      const b = bytes.subarray(p + 8, p + 8 + len);
      const nul = b.subarray(0, 80).indexOf(0);
      if (nul > 0) {
        const key = String.fromCharCode(...b.subarray(0, nul)).toLowerCase();
        if (["ccv3", "chara", "ai_phone_character"].includes(key) && !chunks.has(key)) chunks.set(key, { type, b, nul });
      }
    } else if (type !== "eXIf") {
      // Avatar retains the image and rendering chunks, not the original card text or EXIF.
      pieces.push(bytes.subarray(p, end));
    }
    p = end;
    if (type === "IEND") { endFound = true; break; }
  }
  if (!endFound || !imageFound) throw new Error("PNG 图片数据不完整。");
  let card, error;
  for (const key of ["ccv3","chara","ai_phone_character"]) {
    const meta = chunks.get(key);
    if (!meta) continue;
    try {
      const { type, b, nul } = meta;
      if (b.length > FLOAT_CARD_METADATA_LIMIT + 512) throw new Error("内嵌角色资料太大。");
      const p = nul + 1;
      let payload;
      if (type === "tEXt") payload = b.subarray(p);
      if (type === "zTXt") {
        if (b[p] !== 0) throw new Error("PNG 角色资料压缩方式不受支持。");
        payload = await floatCardInflate(b.subarray(p + 1));
      }
      if (type === "iTXt") {
        const flag = b[p], method = b[p + 1];
        const langEnd = b.indexOf(0, p + 2);
        const keywordEnd = langEnd < 0 ? -1 : b.indexOf(0, langEnd + 1);
        if (keywordEnd < 0 || (flag !== 0 && flag !== 1) || method !== 0) throw new Error("PNG 角色资料格式不完整。");
        payload = b.subarray(keywordEnd + 1);
        if (flag === 1) payload = await floatCardInflate(payload);
      }
      card = floatCardNormalize(floatCardReadPayload(payload));
      break;
    } catch (e) { error = e; }
  }
  if (!card) {
    if (error?.message?.includes("不支持")) throw error;
    if (error?.message?.includes("太大")) throw error;
    throw new Error(chunks.size ? "PNG 里有角色卡标记，但资料无法解析；请导出原卡 JSON 再试。" : "这张 PNG 只有图片，没有酒馆或 Float 角色卡资料。");
  }
  const b = new Blob(pieces, { type: "image/png" });
  if (b.size <= FLOAT_CARD_AVATAR_LIMIT) {
    card.avatar = "data:image/png;base64," + floatCardB64(new Uint8Array(await b.arrayBuffer()));
    card.notes = card.notes.filter(n => n !== "原头像地址未导入");
  } else {
    card.notes.push("PNG 头像超过 5 MB，未从原图导入");
  }
  return card;
}

async function readCardFile(file) {
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) throw new Error("文件为空。");
  if (file.size > FLOAT_CARD_FILE_LIMIT) throw new Error("单张角色卡不能超过 16 MB。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (floatCardPngSignature.every((v,i) => bytes[i] === v)) return floatCardExtractPng(bytes);
  if (/\.png$/i.test(file.name ?? "")) throw new Error("文件不是有效的 PNG。");
  let obj;
  try { obj = JSON.parse(floatCardUtf8.decode(bytes).replace(/^\uFEFF/, "")); }
  catch { throw new Error("这不是可读取的角色卡 JSON 或 PNG。"); }
  return floatCardNormalize(obj);
}

/* Float 角色卡导入 · 自用插件。文件内容只解析为数据，不作为代码执行。 */
const IMPORT_DB = "AiPhoneKvDB";
const ROSTER_KEY = "ai_phone_characters_v1";
const MAX_FILE = 32 * 1024 * 1024;
const MAX_ITEM = 8 * 1024 * 1024;
const MAX_CARDS = 100;
const REPORT_KEY = "float_card_import_report_v1";
const normName = name => name.trim().normalize("NFKC").toLocaleLowerCase();
const fileOf = name => /\.(json|png)$/i.test(name);
const basename = path => path.split(/[\\/]/).pop() || path;
function readError(error) { return error instanceof Error ? error.message : String(error); }

async function readZipCards(file) {
  if (file.size > MAX_FILE) throw Error("ZIP 超过 32 MB。");
  const data = new Uint8Array(await file.arrayBuffer());
  const v = new DataView(data.buffer);
  const u16 = i => v.getUint16(i, true);
  const u32 = i => v.getUint32(i, true);
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === data.length) { end = i; break; }
  }
  if (end < 0) throw Error("不是完整的 ZIP 压缩包。");
  const count = u16(end + 10), start = u32(end + 16), size = u32(end + 12);
  if (u16(end + 4) || u16(end + 6) || count !== u16(end + 8) || count > 500 || start + size > end) throw Error("不支持分卷、ZIP64 或过多文件的 ZIP。");
  const decoder = new TextDecoder();
  const result = [];
  const errors = [];
  let offset = start, total = 0;
  for (let j = 0; j < count; j++) {
    if (offset + 46 > start + size || u32(offset) !== 0x02014b50) throw Error("ZIP 文件目录损坏。");
    const flags = u16(offset + 8), method = u16(offset + 10), packed = u32(offset + 20), plain = u32(offset + 24), local = u32(offset + 42);
    const n = u16(offset + 28), extra = u16(offset + 30), comment = u16(offset + 32);
    const next = offset + 46 + n + extra + comment;
    if (next > start + size) throw Error("ZIP 文件名或目录越界。");
    const name = decoder.decode(data.subarray(offset + 46, offset + 46 + n));
    offset = next;
    if (!fileOf(name) || name.startsWith("__MACOSX/") || basename(name).startsWith("._")) continue;
    try {
      if (result.length >= MAX_CARDS || plain > MAX_ITEM || total + plain > MAX_FILE) throw Error("达到批次体积或数量限制。");
      if ((flags & 1) || (method !== 0 && method !== 8)) throw Error("不支持加密或这种压缩方式。");
      if (local + 30 > start || u32(local) !== 0x04034b50 || u16(local + 8) !== method || (u16(local + 6) & 1)) throw Error("文件头损坏。");
      const pos = local + 30 + u16(local + 26) + u16(local + 28);
      if (pos + packed > start) throw Error("文件内容越界。");
      const slice = data.subarray(pos, pos + packed);
      let bytes = slice;
      if (method === 8) {
        let stream;
        try { stream = new DecompressionStream("deflate-raw"); }
        catch { throw Error("当前浏览器不能直接解压此 ZIP，请解压后多选 JSON/PNG。"); }
        const reader = new Blob([slice]).stream().pipeThrough(stream).getReader();
        const parts = [];
        let len = 0;
        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          len += value.byteLength;
          if (len > plain || len > MAX_ITEM) { await reader.cancel(); throw Error("解压体积与目录不符。"); }
          parts.push(value);
        }
        bytes = new Uint8Array(len);
        let at = 0;
        for (const part of parts) { bytes.set(part, at); at += part.byteLength; }
      }
      if (bytes.byteLength !== plain) throw Error("解压体积与目录不符。");
      total += plain;
      result.push(new File([bytes], basename(name), {type: /\.png$/i.test(name) ? "image/png" : "application/json"}));
    } catch (e) { errors.push({name:basename(name),reason:readError(e)}); }
  }
  if (!result.length && !errors.length) throw Error("ZIP 里面没有 JSON 或 PNG 卡。");
  return {files:result, errors};
}

async function parseImportBatch(selected) {
  const rows = [], errors = [];
  let totalBytes = 0, seenFiles = 0;
  for (const item of selected) {
    try {
      const unpacked = /\.zip$/i.test(item.name) ? await readZipCards(item) : {files:[item],errors:[]};
      errors.push(...unpacked.errors);
      for (const f of unpacked.files) {
        if (++seenFiles > MAX_CARDS) { errors.push({name:f.name,reason:"每批最多 100 个角色卡文件。"}); continue; }
        totalBytes += f.size;
        if (totalBytes > MAX_FILE || f.size > MAX_ITEM) { errors.push({name:f.name,reason:"文件或本批数据太大。"}); continue; }
        try { rows.push({file:f.name, card:await readCardFile(f), checked:true}); }
        catch (e) { errors.push({name:f.name,reason:readError(e)}); }
      }
    } catch (e) { errors.push({name:item.name,reason:readError(e)}); }
  }
  return { rows, errors };
}

function openExistingRosterDB() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(Error("当前浏览器没有可用的角色数据库。")); return; }
    const req = indexedDB.open(IMPORT_DB);
    req.onupgradeneeded = () => req.transaction?.abort(); // 不创建数据库、不改结构
    req.onblocked = () => reject(Error("角色库正在被其他页面更新，请稍后重试。"));
    req.onerror = () => reject(Error("当前版本的角色数据库不匹配。"));
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("entries")) { db.close(); reject(Error("当前版本的角色库结构不匹配。")); }
      else resolve(db);
    };
  });
}

function newRosterRows(existing, cards) {
  const names = new Set(existing.map(x => normName(x.name)));
  const phones = new Set(existing.map(x => x.wechatID).filter(Boolean));
  const now = new Date().toISOString();
  const added = [], skipped = [];
  for (const c of cards) {
    const key = normName(c.name);
    if (names.has(key)) { skipped.push(c.name); continue; }
    names.add(key);
    let phone;
    do { phone = "138" + String(Math.floor(Math.random() * 1e8)).padStart(8,"0"); } while (phones.has(phone));
    phones.add(phone);
    const rng = globalThis.crypto?.randomUUID?.() || (Date.now() + "_" + Math.random().toString(36).slice(2));
    added.push({id:"char_"+rng, name:c.name, persona:c.description, avatar:c.avatar||null,
      ...(c.personality ? {personality:c.personality} : {}), tags:c.tags||[], wechatID:phone, createdAt:now, updatedAt:now});
  }
  return {added, skipped};
}

const WORLDS_KEY = "ai_phone_character_worlds_v1";
const DEFAULT_WORLD = "world_default";
const defaultGroup = (memberIds, now) => ({
  id:DEFAULT_WORLD, name:"默认世界", description:"", memberIds, relations:[], createdAt:now, updatedAt:now
});
function parseRoster(row) {
  const value=row===undefined?[]:JSON.parse(row.value);
  if(!Array.isArray(value)||value.some(c=>!c||typeof c.id!=="string"||typeof c.name!=="string")||new Set(value.map(c=>c.id)).size!==value.length)throw Error("角色库结构不匹配，未写入。");
  return value;
}
function worldGroups(raw, roster) {
  const groups=raw===null?[]:JSON.parse(raw);
  const valid=new Set(roster.map(c=>c.id)), assigned=new Set(), ids=new Set();
  if(!Array.isArray(groups))throw Error("世界列表格式不匹配，未写入。");
  for(const g of groups){
    if(!g||typeof g.id!=="string"||!g.id||typeof g.name!=="string"||ids.has(g.id)||!Array.isArray(g.memberIds)||!Array.isArray(g.relations))throw Error("世界列表格式不匹配，未写入。");
    ids.add(g.id);
    for(const id of g.memberIds){
      if(typeof id!=="string"||!valid.has(id)||assigned.has(id))throw Error("世界成员数据尚未同步。先打开一次角色库，再重试。");
      assigned.add(id);
    }
  }
  if(!ids.has(DEFAULT_WORLD))groups.unshift(defaultGroup(roster.filter(c=>!assigned.has(c.id)).map(c=>c.id),new Date().toISOString()));
  // 已存在默认世界时，Float 会把还没明确归组的角色视作其中成员。
  return groups;
}
function fmtWorld(g){return g.name.trim()||"未命名世界";}
function readWorldRoster(ctx){
  if(localStorage.getItem(ROSTER_KEY)!==null||localStorage.getItem(WORLDS_KEY)!==null)throw Error("旧数据正在搬迁。先打开一次 Float 的角色库，再试。");
  return JSON.stringify(ctx.data.characters.list());
}
async function readWorldOptions(ctx){
  const snapshot=readWorldRoster(ctx);
  const db=await openExistingRosterDB();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction("entries","readonly"),s=tx.objectStore("entries");
      const chars=s.get(ROSTER_KEY), worlds=s.get(WORLDS_KEY);
      tx.onabort=()=>reject(Error("读取世界列表失败。"));
      tx.oncomplete=()=>{
        try {
          const roster=parseRoster(chars.result);
          if(snapshot!==JSON.stringify(roster))throw Error("角色库正在同步，刷新 Float 后再试。");
          const raw=worlds.result===undefined?null:worlds.result.value;
          if(raw!==null&&typeof raw!=="string")throw Error("世界列表格式不匹配。");
          resolve({raw,groups:worldGroups(raw,roster)});
        }catch(e){reject(e);}
      };
    });
  }finally{db.close();}
}
function classifyImport(roster,groups,cards,target,allowMove){
  const byName=new Map();
  for(const c of roster){const key=normName(c.name);const same=byName.get(key)||[];same.push(c);byName.set(key,same);}
  const memberOf=new Map(), linked=new Set();
  for(const g of groups){
    for(const id of g.memberIds)memberOf.set(id,g.id);
    for(const e of g.relations){if(e){linked.add(e.fromCharacterId);linked.add(e.toCharacterId);}}
  }
  const seen=new Set();
  return cards.map(card=>{
    const key=normName(card.name), matches=byName.get(key)||[];
    if(seen.has(key))return {kind:"skip",reason:"这批里有同名卡"};
    seen.add(key);
    if(!matches.length)return {kind:"add"};
    if(matches.length!==1)return {kind:"skip",reason:"角色库有多个同名，不自动移动"};
    const old=matches[0], from=memberOf.get(old.id)||DEFAULT_WORLD;
    if(from===target)return {kind:"skip",reason:"已在目标世界"};
    if(from!==DEFAULT_WORLD)return {kind:"skip",reason:"同名角色已在其他世界"};
    if(!allowMove||!target||target===DEFAULT_WORLD)return {kind:"skip",reason:"默认世界已有同名角色"};
    if(old.persona!==card.description||(old.personality||"")!==(card.personality||""))return {kind:"skip",reason:"同名但人设不一致，不自动移动"};
    if(linked.has(old.id))return {kind:"skip",reason:"已有世界关系线，不自动移动"};
    return {kind:"move",id:old.id};
  });
}
function planWorldImport(roster,groups,cards,target,allowMove){
  if(!groups.some(g=>g.id===target))throw Error("目标世界不存在，请重新选择。");
  const choices=classifyImport(roster,groups,cards,target,allowMove);
  const {added}=newRosterRows(roster,cards.filter((_,i)=>choices[i].kind==="add"));
  const moved=choices.filter(x=>x.kind==="move").map(x=>x.id);
  const moving=new Set(moved), arriving=[...moved,...added.map(x=>x.id)];
  const now=new Date().toISOString();
  const nextGroups=groups.map(g=>{
    const remaining=g.memberIds.filter(id=>!moving.has(id));
    if(g.id===target&&arriving.length)return {...g,memberIds:remaining.concat(arriving),updatedAt:now};
    if(remaining.length!==g.memberIds.length)return {...g,memberIds:remaining,updatedAt:now};
    return g;
  });
  return {added,moved,nextGroups,skipped:choices.filter(x=>x.kind==="skip").length};
}
async function appendRosterToWorld(ctx,cards,target,allowMove,expectedWorlds){
  const snapshot=readWorldRoster(ctx), db=await openExistingRosterDB();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction("entries","readwrite"), s=tx.objectStore("entries");
      let result,problem,done=0;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(problem||Error("写入失败，本次修改已取消。"));
      const fail=e=>{problem=e;tx.abort();};
      if(s.keyPath!=="key"){fail(Error("角色库结构不匹配。"));return;}
      const chars=s.get(ROSTER_KEY), worlds=s.get(WORLDS_KEY);
      const apply=()=>{
        if(++done!==2)return;
        try{
          const old=parseRoster(chars.result), raw=worlds.result===undefined?null:worlds.result.value;
          if(snapshot!==JSON.stringify(old)||snapshot!==readWorldRoster(ctx)||raw!==expectedWorlds)throw Error("角色库或世界列表刚有改动，未导入。关闭面板再打开一次。");
          const groups=worldGroups(raw,old);
          result=planWorldImport(old,groups,cards,target,allowMove);
          if(result.added.length)s.put({key:ROSTER_KEY,value:JSON.stringify(old.concat(result.added))});
          if(result.added.length||result.moved.length)s.put({key:WORLDS_KEY,value:JSON.stringify(result.nextGroups)});
        }catch(e){fail(e);}
      };
      chars.onsuccess=apply;worlds.onsuccess=apply;
    });
  }finally{db.close();}
}

function mountImporter(el, api, ctx, initialWorld = "") {
  const h=(tag,text,parent=el)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;parent.append(n);return n;};
  const button=(text,parent=el,primary=false)=>{const b=h("button",text,parent);b.type="button";b.className="ui-btn "+(primary?"ui-btn-primary":"ui-btn-outline");return b;};
  el.style.cssText+=";width:min(94vw,540px);max-height:80vh;overflow:auto;padding:16px;box-sizing:border-box;";
  const top=h("div",null);top.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px";
  h("strong","导入酒馆角色卡",top);button("关闭",top).onclick=()=>api.close();
  const desc=h("p","支持单张、多选和 ZIP。角色会直接归入你选的世界。");
  desc.style.cssText="margin:8px 0;opacity:.72;font-size:13px";
  const targetLabel=h("label",null);targetLabel.style.cssText="display:grid;gap:5px;margin:8px 0;";
  h("span","目标世界（角色库的卷宗）",targetLabel);
  const select=h("select",null,targetLabel);select.className="ui-input";select.disabled=true;
  const empty=h("option","正在加载世界…",select);empty.value="";empty.selected=true;empty.disabled=true;
  const migration=h("label",null);migration.style.cssText="display:flex;gap:8px;align-items:flex-start;margin:10px 0;font-size:13px;";
  const move=h("input",null,migration);move.type="checkbox";move.disabled=true;move.checked=false;
  h("span","把默认世界里与文件人设一致的同名角色移过去（不重导）",migration);
  const pick=button("选择角色卡或 ZIP");
  const input=h("input",null);input.type="file";input.multiple=true;input.accept=".json,.png,.zip,application/json,image/png,application/zip";input.hidden=true;
  pick.onclick=()=>input.click();
  const summary=h("p","加载世界中…");summary.setAttribute("role","status");summary.style.cssText="margin:10px 0;font-size:13px";
  const list=h("div",null);list.style.cssText="display:grid;gap:8px;";
  const bottom=h("div",null);bottom.style.cssText="display:flex;justify-content:flex-end;margin-top:12px";
  const submit=button("导入并刷新",bottom,true);submit.disabled=true;
  let current={rows:[],errors:[]}, busy=false, alive=true, worldInfo=null, target="", worldError="", rendered=[];

  function render(){
    if(!alive||busy)return;
    list.replaceChildren();
    move.disabled=!target||target===DEFAULT_WORLD;
    const roster=ctx.data.characters.list();
    const states=classifyImport(roster,worldInfo?.groups||[],current.rows.map(r=>r.card),target,move.checked);
    rendered=[];
    for(let i=0;i<current.rows.length;i++){
      const row=current.rows[i], state=states[i];
      const box=h("label",null,list);box.style.cssText="display:flex;align-items:flex-start;gap:8px;padding:8px;border:1px solid var(--c-card-border,#ddd);border-radius:8px";
      const tick=h("input",null,box);tick.type="checkbox";tick.disabled=state.kind==="skip";tick.checked=!tick.disabled&&row.checked;
      tick.onchange=()=>{row.checked=tick.checked;syncCount();};
      const info=h("span",null,box);
      h("strong",row.card.name+(state.kind==="move"?"（移动已有角色）":state.kind==="skip"?"（"+state.reason+"）":""),info);
      h("br",null,info);
      const detail=h("small",[row.file,...(row.card.notes||[])].join(" · "),info);detail.style.opacity=".7";
      rendered.push({row,state});
    }
    for(const item of current.errors){const e=h("div",item.name+"：跳过，"+item.reason,list);e.style.cssText="font-size:12px;opacity:.72;overflow-wrap:anywhere";}
    syncCount();
  }
  function syncCount(){
    const add=rendered.filter(x=>x.row.checked&&x.state.kind==="add").length;
    const moving=rendered.filter(x=>x.row.checked&&x.state.kind==="move").length;
    const skips=rendered.filter(x=>x.state.kind==="skip").length;
    submit.disabled=busy||!worldInfo||!target||!(add+moving);
    submit.textContent=(add||moving)?[add?"导入 "+add+" 张":"",moving?"移动 "+moving+" 张":""].filter(Boolean).join("、")+"并刷新":"导入并刷新";
    summary.textContent=worldError||(!worldInfo?"加载世界中…":!target?"先选择目标世界。":!current.rows.length&&!current.errors.length?"尚未选择文件。":"新增 "+add+" 张 · 移动 "+moving+" 张 · 跳过 "+skips+" 张 · 无法解析 "+current.errors.length);
  }
  select.onchange=()=>{target=select.value;if(target===DEFAULT_WORLD)move.checked=false;render();};
  move.onchange=render;
  input.onchange=async()=>{
    const files=Array.from(input.files||[]);input.value="";
    if(!files.length||busy)return;
    busy=true;pick.disabled=true;select.disabled=true;move.disabled=true;submit.disabled=true;summary.textContent="正在本地读取角色卡…";
    try{current=await parseImportBatch(files);}
    catch(e){current={rows:[],errors:[{name:"导入",reason:readError(e)}]};}
    finally{busy=false;pick.disabled=false;select.disabled=!worldInfo;render();}
  };
  readWorldOptions(ctx).then(info=>{
    if(!alive)return;worldInfo=info;empty.textContent="请选择目标世界";
    for(const g of info.groups){const option=h("option",fmtWorld(g),select);option.value=g.id;}
    if(info.groups.some(g=>g.id===initialWorld)){target=initialWorld;select.value=target;}
    select.disabled=busy;
    render();
  }).catch(e=>{if(alive){worldError=readError(e);render();}});

  submit.onclick=async()=>{
    if(busy||!target||!worldInfo)return;
    const cards=rendered.filter(x=>x.row.checked&&x.state.kind!=="skip").map(x=>x.row.card);
    if(!cards.length)return;
    busy=true;pick.disabled=true;select.disabled=true;move.disabled=true;submit.disabled=true;summary.textContent="正在保存角色和世界归属…";
    try{
      const {added,moved}=await appendRosterToWorld(ctx,cards,target,move.checked,worldInfo.raw);
      if(!added.length&&!moved.length){busy=false;pick.disabled=false;select.disabled=false;render();summary.textContent="没有需要导入或移动的角色。";return;}
      const label=fmtWorld(worldInfo.groups.find(x=>x.id===target));
      const report=[added.length?"已导入 "+added.length+" 张":"",moved.length?"已移动 "+moved.length+" 张":""].filter(Boolean).join("，")+" → "+label;
      summary.textContent=report;
      try{sessionStorage.setItem(REPORT_KEY,report);}catch{}
      location.reload();
    }catch(e){
      busy=false;pick.disabled=false;select.disabled=false;if(alive){render();summary.textContent=readError(e);}
    }
  };
  return ()=>{alive=false;};
}

function addArchiveImporter(ctx) {
  const mounted = new Map();
  let frame = 0, stopped = false;
  const findTabs = canvas => Array.from(canvas.parentElement?.children || [])
    .find(node => node.matches('.wt-strip[aria-label="世界卷宗"]'));
  function sync() {
    frame = 0;
    if (stopped) return;
    for (const [canvas, button] of mounted) {
      if (!canvas.isConnected || button.parentElement !== canvas || !findTabs(canvas)) {
        button.remove(); mounted.delete(canvas);
      }
    }
    for (const canvas of document.querySelectorAll(".char-infinite-canvas")) {
      if (mounted.has(canvas) || !findTabs(canvas)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ui-btn ui-btn-outline";
      button.textContent = "批量导入";
      button.setAttribute("aria-label", "批量导入角色卡");
      button.style.cssText = "position:absolute;right:10px;top:46px;z-index:10000;padding:6px 10px;font-size:12px;line-height:1.2;min-height:30px;touch-action:manipulation;background:var(--c-card-bg,#fff);";
      for (const type of ["pointerdown","pointerup","pointermove","pointercancel","contextmenu"]) {
        button.addEventListener(type, event => event.stopPropagation());
      }
      button.onclick = event => {
        event.stopPropagation();
        const id = findTabs(canvas)?.querySelector('button[data-world-tab-id][aria-selected="true"]')
          ?.getAttribute("data-world-tab-id") || "";
        ctx.ui.openModal((container, api) => mountImporter(container, api, ctx, id));
      };
      canvas.append(button);
      mounted.set(canvas, button);
    }
  }
  const observer = new MutationObserver(() => {
    if (!frame && !stopped) frame = requestAnimationFrame(sync);
  });
  observer.observe(document.body, { childList:true, subtree:true });
  sync();
  return () => {
    stopped = true;
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    for (const button of mounted.values()) button.remove();
    mounted.clear();
  };
}

const floatCardImporter = {
  manifest:{ id:"float-tavern-card-import", name:"酒馆角色卡 · 批量导入", apiVersion:1, version:"1.3.0",
    description:"可从角色库批量导入酒馆 JSON/PNG 和 NPC ZIP，支持选择目标世界和移动旧卡。", permissions:["ui","storage"] },
  setup(ctx) {
    try {const last=sessionStorage.getItem(REPORT_KEY);if(last){sessionStorage.removeItem(REPORT_KEY);ctx.ui.toast(/^\d+$/.test(last)?"已成功导入 "+last+" 张角色卡":last);}} catch {}
    return addArchiveImporter(ctx);
  }
};
export default floatCardImporter;
