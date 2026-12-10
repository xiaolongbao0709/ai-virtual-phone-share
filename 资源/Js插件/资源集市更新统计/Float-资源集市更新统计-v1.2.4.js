/* Float 资源集市：对比本浏览器上次读到的正式目录，不发额外网络请求。 */
const ROOT=".rh-root";
const STORE_PREFIX="float-market-update-snapshot-v1:";
const HIDDEN_FOLDERS=new Set(["netlify","scripts","node_modules",".github",".git"]);
const SHA=/^[0-9a-f]{40}$/i;
const REPO_PART=/^[\w.-]{1,100}$/;

function decode(s){try{return decodeURIComponent(s);}catch{return "";}}
function parseAddress(raw){
  let u;try{u=new URL(raw);}catch{return null;}
  if(u.protocol!=="https:"||u.port||u.username||u.password)return null;
  const p=u.pathname.split("/").filter(Boolean).map(decode);
  if(u.hostname==="api.github.com"&&p[0]==="repos"&&p[3]==="commits"&&p.length>=5&&p[4]){
    return REPO_PART.test(p[1])&&REPO_PART.test(p[2])?{kind:"head",repo:(p[1]+"/"+p[2]).toLowerCase(),ref:p.slice(4).join("/")}:null;
  }
  if(p.at(-1)!=="_index.json")return null;
  if(u.hostname==="raw.githubusercontent.com"&&p.length>=4&&REPO_PART.test(p[0])&&REPO_PART.test(p[1])){
    return {kind:"index",repo:(p[0]+"/"+p[1]).toLowerCase(),ref:p.slice(2,-1).join("/")};
  }
  if((u.hostname==="cdn.jsdelivr.net"||u.hostname==="fastly.jsdelivr.net")&&p[0]==="gh"&&p.length===4){
    const at=p[2].indexOf("@"), name=p[2].slice(0,at),ref=p[2].slice(at+1);
    if(at>0&&REPO_PART.test(p[1])&&REPO_PART.test(name)&&ref)return {kind:"index",repo:(p[1]+"/"+name).toLowerCase(),ref};
  }
  return null;
}
function hash(value){
  let h=2166136261;
  for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
}
const str=v=>typeof v==="string"?v:"";
const names=v=>Array.isArray(v)?v.filter(x=>typeof x==="string").sort():[];
const time=v=>typeof v==="string"?Date.parse(v)||0:0;

function takeSnapshot(index){
  if(index?.schema!=="ai_phone_share_index"||!Array.isArray(index.entries)||
     !Array.isArray(index.folders)||index.entries.length>20000||index.schemaVersion===0)return null;
  const rows=Object.create(null);
  let n=0;
  for(const item of index.entries){
    if(!item||!str(item.path)||!str(item.folder)||!str(item.name))return null;
    if(HIDDEN_FOLDERS.has(item.folder))continue;
    const path=item.path.trim().replace(/^\/+|\/+$/g,"");
    if(!path||path.length>1000||Object.hasOwn(rows,path))return null;
    rows[path]=[time(item.updatedAt),hash(JSON.stringify([
      str(item.name),str(item.folder),str(item.type),names(item.files),names(item.images),
      str(item.description),str(item.author),str(item.avatar)
    ]))];
    n++;
  }
  return {generated:time(index.generatedAt),rows,n};
}
function compare(prior,current){
  let added=0,changed=0;
  if(!prior)return {added,changed};
  for(const [path,[date,signature]] of Object.entries(current.rows)){
    if(!Object.hasOwn(prior.rows,path)){added++;continue;}
    const [before,hash]=prior.rows[path];
    // Lower revision timestamps can be a stale mirror; don't count them as an update.
    if(date>before||(date>=before&&signature!==hash))changed++;
  }
  return {added,changed};
}
const BADGE=".float-market-change-chip";
const FOLDER_BADGES=".float-market-folder-badges";
const UNREAD_PREFIX="float-market-unread-v1:";
const TOAST_MS=4000;
function blankUnread(){return {pending:Object.create(null),seen:Object.create(null)};}
function readUnread(key){
  const result=blankUnread();
  try{
    const data=JSON.parse(localStorage.getItem(UNREAD_PREFIX+key)||"null");
    for(const [k,v] of Object.entries(data?.pending||{})){
      if(Array.isArray(v)&&typeof v[0]==="string"&&(v[1]==="new"||v[1]==="updated"))result.pending[k]=v;
    }
    for(const [k,v] of Object.entries(data?.seen||{}))if(typeof v==="string")result.seen[k]=v;
  }catch{}
  return result;
}
function saveUnread(key,state){
  try{localStorage.setItem(UNREAD_PREFIX+key,JSON.stringify(state));return true;}catch{return false;}
}
const revision=value=>JSON.stringify(value);
function trackUnread(state,prior,current){
  for(const k of [...Object.keys(state.pending),...Object.keys(state.seen)]){
    if(!Object.hasOwn(current.rows,k)){delete state.pending[k];delete state.seen[k];}
  }
  for(const [path,row] of Object.entries(current.rows)){
    const [date,digest]=row, rev=revision(row);
    const old=prior&&Object.hasOwn(prior.rows,path)?prior.rows[path]:null;
    if(state.seen[path]===rev){delete state.pending[path];continue;}
    if(!prior)continue;
    if(!old||date>old[0]||(date>=old[0]&&digest!==old[1])){
      state.pending[path]=[rev,!old||state.pending[path]?.[1]==="new"?"new":"updated"];
    }
  }
  return state;
}
const ROW=".rh-entry:not(.rh-entry-pending)";
const plain=v=>str(v).normalize("NFKC").replace(/\s+/g," ").trim();
function localDay(ts){
  if(!ts)return "";
  const d=new Date(ts),pad=n=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
}
function buildCatalog(raw,current,state){
  const byName=new Map(),byPath=new Map(),unread=[];
  for(const item of raw.entries){
    const path=item.path.trim().replace(/^\/+|\/+$/g,"");
    if(!Object.hasOwn(current.rows,path))continue;
    const [date,digest]=current.rows[path];
    const rev=revision([date,digest]);
    const kind=state.pending[path]?.[0]===rev?state.pending[path][1]:"";
    const entry={path,folder:item.folder,kind,date,rev,thumb:str(item.images?.[0]),fileCount:Array.isArray(item.files)?item.files.length:0};
    byPath.set(path,entry);
    const key=plain(item.name);
    if(!byName.has(key))byName.set(key,[]);
    byName.get(key).push(entry);
    if(kind)unread.push(entry);
  }
  unread.sort((a,b)=>Number(b.kind==="updated")-Number(a.kind==="updated")||b.date-a.date||a.path.localeCompare(b.path));
  return {byName,byPath,unread};
}
// Native Float uses the resource path as the React key on the row button.
function nativeRowPath(row){
  const expando=Object.keys(row).find(key=>key.startsWith("__reactFiber$"));
  const fiber=expando&&row[expando];
  if(fiber?.type!=="button"||fiber.stateNode!==row||typeof fiber.key!=="string")return "";
  return fiber.key.trim().replace(/^\/+|\/+$/g,"");
}
// Count only the revision Float actually committed to its resource hub.
const nativeSnapshots=new WeakMap();
function nativeMarketSnapshot(root){
  const expando=Object.keys(root).find(key=>key.startsWith("__reactFiber$"));
  const raw=expando&&root[expando];
  if(!raw||raw.stateNode!==root)return null;
  const committed=fiber=>{
    if(!fiber)return false;
    let top=fiber;
    for(let i=0;top.return&&i<100;i++)top=top.return;
    return top.tag===3&&top.stateNode?.current===top;
  };
  const current=committed(raw)?raw:committed(raw.alternate)?raw.alternate:null;
  if(!current)return null;
  let owner=current.return;
  for(let depth=0;owner&&depth<8;depth++,owner=owner.return){
    if(typeof owner.type!=="function")continue;
    for(let hook=owner.memoizedState,n=0;hook&&n<32;hook=hook.next,n++){
      const index=hook.memoizedState;
      if(index?.schema!=="ai_phone_share_index"||!Array.isArray(index.entries)||!Array.isArray(index.folders))continue;
      if(!nativeSnapshots.has(index)){
        const rows=takeSnapshot(index.schemaVersion===0?{...index,schemaVersion:1}:index);
        nativeSnapshots.set(index,rows);
      }
      return nativeSnapshots.get(index);
    }
  }
  return null;
}
function inNativeMarket(entry,native){
  if(!native)return true;
  const found=native.rows[entry.path];
  return Boolean(found&&revision(found)===entry.rev);
}
function entryFor(row,folder,search,catalog){
  const title=plain(row.querySelector(".rh-entry-title")?.textContent);
  const meta=str(row.querySelector(".rh-entry-meta")?.textContent).trim();
  const pieces=meta.split(" · ").map(v=>v.trim());
  const count=pieces.find(v=>/^\d+ 个文件$/.test(v));
  const day=pieces.find(v=>/^\d{4}-\d{2}-\d{2}$/.test(v));
  const matches=e=>(search?pieces[0]===e.folder:!folder||e.folder===folder)&&
    (!day||localDay(e.date)===day)&&(!count||Number.parseInt(count)===e.fileCount);
  const path=nativeRowPath(row);
  if(path){
    const exact=catalog.byPath.get(path);
    return exact&&matches(exact)?exact:null;
  }
  const base=(catalog.byName.get(title)||[]).filter(matches);
  if(base.length===1)return base[0];
  const img=row.querySelector("img.rh-entry-thumb")?.getAttribute("src");
  if(img&&base.length>1){
    let path;try{path=decode(new URL(img,location.href).pathname);}catch{}
    const matching=path?base.filter(e=>e.thumb&&path.endsWith("/"+e.thumb)):base;
    if(matching.length===1)return matching[0];
  }
  return null;
}
function readSnapshot(key){
  try{
    const o=JSON.parse(localStorage.getItem(STORE_PREFIX+key)||"null");
    if(o?.rows&&typeof o.rows==="object"&&!Array.isArray(o.rows)&&
       typeof o.generated==="number"&&typeof o.n==="number"&&
       Object.values(o.rows).every(v=>Array.isArray(v)&&typeof v[0]==="number"&&typeof v[1]==="string"))return o;
  }catch{}
  return null;
}
function storeSnapshot(key,snapshot){
  try{localStorage.setItem(STORE_PREFIX+key,JSON.stringify(snapshot));return true;}catch{return false;}
}
function repoFor(root){
  return root.querySelector(".rh-statusbar > span:last-child")?.textContent?.match(/([\w.-]+\/[\w.-]+)\s*$/)?.[1]?.toLowerCase()||"";
}
function marketIsVisible(root,body){
  const tab=root.querySelector(".rh-tab[data-active]");
  return !body.classList.contains("rh-body-detail")&&(!tab||tab.textContent.trim()==="浏览集市");
}

export default {
  manifest:{id:"float-resource-hub-visit-updates",name:"资源集市 · 更新统计",apiVersion:1,version:"1.2.4",permissions:["ui","network","storage"],description:"统计上次打开资源集市后新上架和已更新的资源数。仅比较 Float 已加载的公开目录，不额外发请求。"},
  setup(){
    const priorFetch=window.fetch;
    if(typeof priorFetch!=="function")return;
    const states=new Map(), heads=new Map();
    let frame=0,live=true;
    let panelCount=0;
    function expandTools(view,open){
      const tools=view.tools;
      if(!tools)return;
      tools.panel.hidden=!open;
      tools.toggle.setAttribute("aria-expanded",open?"true":"false");
      tools.toggle.setAttribute("aria-label",open?"收起集市工具":"展开集市工具");
      tools.toggle.title=open?"收起集市工具":"集市工具";
    }
    function paintTools(view,body,kind,jumpAction,canClear,show=true){
      const anchor=view.root.querySelector(".rh-window");
      if(!anchor||!body||!show){view.tools?.wrap.remove();view.tools=null;return;}
      if(!view.tools?.wrap.isConnected||view.tools.wrap.parentElement!==anchor){
        view.tools?.wrap.remove();
        const wrap=document.createElement("div");
        wrap.className="float-market-tools";
        const panel=document.createElement("div");
        panel.className="float-market-tool-panel";
        panel.id="float-market-tool-panel-"+(++panelCount);
        panel.setAttribute("role","group");
        panel.setAttribute("aria-label","集市工具");
        const heading=document.createElement("div");
        heading.className="float-market-tools-heading";heading.textContent="集市工具";
        panel.append(heading);
        const action=(cls,glyph,text)=>{
          const button=document.createElement("button");
          button.type="button";button.className="float-market-tool-action "+cls;
          const icon=document.createElement("span");
          icon.className="float-market-tool-icon";icon.textContent=glyph;icon.setAttribute("aria-hidden","true");
          const label=document.createElement("span");
          label.textContent=text;
          button.append(icon,label);panel.append(button);
          return {button,label};
        };
        const locate=action("float-market-locate","⌖","定位新增／更新");
        const clear=action("float-market-clear","✓","清空标记");
        const toggle=document.createElement("button");
        toggle.type="button";toggle.className="float-market-orb";
        toggle.setAttribute("aria-controls",panel.id);
        const emblem=document.createElement("span");
        emblem.textContent="✦";emblem.setAttribute("aria-hidden","true");
        toggle.append(emblem);
        wrap.append(panel,toggle);anchor.append(wrap);
        view.tools={wrap,panel,locate,clear,toggle};
        expandTools(view,false);
        toggle.onclick=()=>expandTools(view,panel.hidden);
        wrap.addEventListener("keydown",event=>{
          if(event.key==="Escape"&&!panel.hidden){
            event.stopPropagation();expandTools(view,false);toggle.focus();
          }
        });
      }
      const {locate,clear,toggle}=view.tools;
      const finish=()=>{expandTools(view,false);toggle.focus();};
      const label=kind==="new"?"定位新增":kind==="updated"?"定位更新":"定位新增／更新";
      if(locate.label.textContent!==label)locate.label.textContent=label;
      if(locate.button.disabled!==!jumpAction)locate.button.disabled=!jumpAction;
      if(clear.button.disabled!==!canClear)clear.button.disabled=!canClear;
      locate.button.onclick=()=>{if(jumpAction){finish();jumpAction();}};
      clear.button.onclick=()=>{if(canClear){finish();clearAllMarks(view);}};
    }
    function clearMarks(view){
      for(const chip of view.chips||[])chip.remove();
      view.chips?.clear();
      view.marked?.removeAttribute("data-float-market-located");
      view.marked=null;
      if(view.markTimer)clearTimeout(view.markTimer);
      if(view.jumpTimer)clearTimeout(view.jumpTimer);
      if(view.bannerTimer)clearTimeout(view.bannerTimer);
      view.tools?.wrap.remove();
      view.tools=null;
      view.banner?.remove();
    }
    function highlight(view,body,row){
      if(view.markTimer)clearTimeout(view.markTimer);
      view.marked?.removeAttribute("data-float-market-located");
      view.marked=row;
      row.setAttribute("data-float-market-located","");
      if(typeof body.scrollTo==="function"){
        const delta=row.getBoundingClientRect().top-body.getBoundingClientRect().top;
        body.scrollTo({top:Math.max(0,body.scrollTop+delta-Math.max(8,(body.clientHeight-row.clientHeight)/3)),behavior:"smooth"});
      }else row.scrollIntoView({block:"center",behavior:"smooth"});
      view.markTimer=setTimeout(()=>{
        row.removeAttribute("data-float-market-located");
        if(view.marked===row)view.marked=null;
      },2400);
    }
    function makeBanner(view,text){
      if(view.bannerTimer)clearTimeout(view.bannerTimer);
      view.banner?.remove();
      const anchor=view.root.querySelector(".rh-window");
      if(!anchor)return;
      const box=document.createElement("div");
      box.className="float-market-transient";
      box.setAttribute("role","status");
      box.textContent=text;
      anchor.append(box);
      view.banner=box;
      view.bannerTimer=setTimeout(()=>{
        box.remove();
        if(view.banner===box)view.banner=null;
      },TOAST_MS);
    }
    function markRead(view,entry){
      if(!entry?.kind||!view.key||!view.unread)return false;
      const state=readUnread(view.key);
      const saved=state.pending[entry.path];
      // A newer revision seen by another tab remains unread.
      if(saved&&saved[0]!==entry.rev)return false;
      if(view.unread.pending[entry.path]?.[0]!==entry.rev)return false;
      state.seen[entry.path]=entry.rev;
      delete state.pending[entry.path];
      saveUnread(view.key,state);
      view.unread.seen[entry.path]=entry.rev;
      delete view.unread.pending[entry.path];
      entry.kind="";
      return true;
    }
    function clearAllMarks(view){
      if(!view.key||!view.unread||!view.catalog)return;
      const entries=view.catalog.unread.filter(entry=>entry.kind&&view.unread.pending[entry.path]?.[0]===entry.rev);
      if(!entries.length)return;
      const state=readUnread(view.key);
      for(const entry of entries){
        // Do not clear a newer revision recorded by another tab.
        const saved=state.pending[entry.path];
        if(saved&&saved[0]!==entry.rev)continue;
        state.seen[entry.path]=entry.rev;
        delete state.pending[entry.path];
      }
      if(!saveUnread(view.key,state)){
        makeBanner(view,"没能保存清除结果，标记未改。");
        return;
      }
      for(const entry of entries){
        view.unread.seen[entry.path]=entry.rev;
        delete view.unread.pending[entry.path];
        entry.kind="";
      }
      view.pending=null;
      view.opened=null;
      if(view.jumpTimer)clearTimeout(view.jumpTimer);
      if(view.markTimer)clearTimeout(view.markTimer);
      view.marked?.removeAttribute("data-float-market-located");
      view.marked=null;
      makeBanner(view,"已清除 "+entries.length+" 条标记");
      paint(view);
    }
    function jumpTo(view,body,hit){
      highlight(view,body,hit.row);
      markRead(view,hit.entry);
      schedule();
    }
    const style=document.createElement("style");
    style.textContent=[
      ".rh-root .rh-window,.rh-root .rh-entry,.rh-root .rh-folder{position:relative;}",
      ".rh-root .float-market-transient{position:absolute;z-index:8;top:35px;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;box-sizing:border-box;padding:6px 9px;background:#252525;color:#fff;border-radius:4px;font-size:12px;pointer-events:none;}",
      ".rh-root .rh-window > .float-market-tools{position:absolute;left:12px;bottom:calc(22px + 10px * var(--app-text-scale,1));z-index:4;display:flex;flex-direction:column;align-items:flex-start;gap:8px;color:#1f3349;}",
      ".rh-root .float-market-orb{position:relative;width:42px;height:42px;padding:0;border:1px solid #fcf3dfbd;border-radius:50%;background:linear-gradient(145deg,#416482,#24374f 70%);color:#ffe4ac;font-size:22px;line-height:1;box-shadow:0 4px 12px #0b304557;cursor:pointer;}",
      ".rh-root .float-market-orb::after{content:'';position:absolute;right:9px;bottom:8px;width:4px;height:4px;border-right:1px solid currentColor;border-bottom:1px solid currentColor;transform:rotate(225deg);}",
      ".rh-root .float-market-orb[aria-expanded='true']::after{transform:rotate(45deg);}",
      ".rh-root .float-market-tool-panel{box-sizing:border-box;min-width:146px;padding:5px;border:1px solid #c2cbd2;border-radius:13px;background:#fcfaf4;box-shadow:0 5px 16px #182d4940;}",
      ".rh-root .float-market-tool-panel[hidden]{display:none;}",
      ".rh-root .float-market-tools-heading{padding:6px 9px 4px;color:#4d6378;font-weight:600;font-size:11px;}",
      ".rh-root .float-market-tool-action{box-sizing:border-box;min-height:36px;width:100%;display:flex;align-items:center;gap:8px;padding:3px 9px;border:0;border-radius:7px;background:transparent;color:#243c57;text-align:left;white-space:nowrap;font-size:12px;cursor:pointer;}",
      ".rh-root .float-market-tool-action:active:not(:disabled){background:#e1e9f0;}",
      ".rh-root .float-market-tool-action:disabled{color:#81909a;cursor:default;}",
      ".rh-root .float-market-tool-icon{display:inline-block;width:15px;text-align:center;font-size:15px;}",
      ".rh-root .float-market-tools button:focus-visible{outline:2px solid #557893;outline-offset:1px;}",
      ".rh-root .float-market-change-chip,.rh-root .float-market-folder-badges{position:absolute;top:3px;z-index:1;display:flex;gap:3px;pointer-events:none;}",
      ".rh-root .float-market-change-chip{left:3px;}.rh-root .float-market-folder-badges{right:3px;}",
      ".rh-root .float-market-count,.rh-root .float-market-change-chip{border-radius:3px;padding:1px 4px;color:#fff;font-size:10px;font-weight:700;line-height:1.3;}",
      ".rh-root [data-market-kind='new']{background:#1b6a46;}.rh-root [data-market-kind='updated']{background:#245592;}",
      ".rh-root .rh-entry[data-float-market-located]{outline:2px solid #1d56a2;outline-offset:-2px;background:#e7f1ff;}"
    ].join("\n");
    document.head.append(style);
    function paint(view){
      const body=view.root.querySelector(".rh-body");
      if(!body||!marketIsVisible(view.root,body)){
        if(body?.classList.contains("rh-body-detail")&&view.opened&&Date.now()-view.opened.at<1200){
          markRead(view,view.opened.entry);
          view.opened=null;
        }
        view.visibleRows=new Map();
        paintTools(view,body,null,null,false,false);
        if(view.banner)view.banner.remove();
        return;
      }
      if(view.opened&&Date.now()-view.opened.at>=1200)view.opened=null;
      const catalog=view.catalog;
      const native=catalog?nativeMarketSnapshot(view.root):null;
      const folders=[...body.querySelectorAll(".rh-folder")];
      const folderName=str(view.root.querySelector(".rh-address")?.textContent).trim().split(String.fromCharCode(92)).at(-1);
      const search=!!view.root.querySelector(".rh-search-input")?.value?.trim();
      const visible=new Map(),keep=new Set();
      for(const row of body.querySelectorAll(ROW)){
        const entry=catalog?entryFor(row,folderName,search,catalog):null;
        let badge=row.querySelector(BADGE);
        if(!entry?.kind||!inNativeMarket(entry,native)){badge?.remove();continue;}
        visible.set(row,{entry,row});
        if(!badge){
          badge=document.createElement("span");badge.className=BADGE.slice(1);
          row.append(badge);
        }
        const label=entry.kind==="new"?"新":"更";
        const description=entry.kind==="new"?"新上架":"已更新";
        if(badge.textContent!==label){
          badge.setAttribute("data-market-kind",entry.kind);
          badge.setAttribute("aria-label",description);
          badge.title=description;
          badge.textContent=label;
        }
        keep.add(badge);
      }
      view.visibleRows=visible;
      const folderByName=new Map(folders.map(el=>[str(el.querySelector(".rh-folder-name")?.textContent).trim(),el]));
      const counts=new Map();
      if(catalog)for(const group of catalog.byName.values())for(const entry of group){
        if(!entry.kind||!folderByName.has(entry.folder)||!inNativeMarket(entry,native))continue;
        if(!counts.has(entry.folder))counts.set(entry.folder,{new:0,updated:0});
        counts.get(entry.folder)[entry.kind]++;
      }
      for(const [name,folder] of folderByName){
        const count=counts.get(name);
        let wrapper=folder.querySelector(FOLDER_BADGES);
        if(!count){wrapper?.remove();continue;}
        if(!wrapper){
          wrapper=document.createElement("span");wrapper.className=FOLDER_BADGES.slice(1);
          folder.append(wrapper);
        }
        const key=count.updated+":"+count.new;
        if(wrapper.getAttribute("data-counts")!==key){
          wrapper.setAttribute("data-counts",key);
          wrapper.replaceChildren();
          for(const [kind,label] of [["updated","待看更新"],["new","新上架"]]){
            if(!count[kind])continue;
            const chip=document.createElement("span");
            chip.className="float-market-count";
            chip.setAttribute("data-market-kind",kind);
            chip.title=label+" "+count[kind];
            chip.setAttribute("aria-label",chip.title);
            chip.textContent=String(count[kind]);wrapper.append(chip);
          }
        }
        keep.add(wrapper);
      }
      view.chips??=new Set();
      for(const chip of view.chips)if(!keep.has(chip))chip.remove();
      view.chips=keep;
      if(view.pending){
        const hit=[...visible.values()].find(x=>x.entry.path===view.pending);
        if(hit){
          view.pending=null;
          if(view.jumpTimer)clearTimeout(view.jumpTimer);
          if(hit.entry.kind)jumpTo(view,body,hit);
        }
      }
      const inList=[...visible.values()].filter(({entry})=>entry.kind);
      const listTarget=inList.find(({entry})=>entry.kind==="updated")||inList[0];
      const homeTarget=!search&&catalog?.unread.find(e=>e.kind&&folderByName.has(e.folder)&&inNativeMarket(e,native));
      const kind=listTarget?.entry.kind||homeTarget?.kind;
      const jumpAction=kind?()=>{
        if(listTarget?.entry.kind)jumpTo(view,body,listTarget);
        else if(homeTarget?.kind){
          view.pending=homeTarget.path;
          if(view.jumpTimer)clearTimeout(view.jumpTimer);
          view.jumpTimer=setTimeout(()=>{view.pending=null;},2000);
          folderByName.get(homeTarget.folder)?.click();
          schedule();
        }
      }:null;
      paintTools(view,body,kind,jumpAction,Boolean(catalog?.unread.some(entry=>entry.kind)));
    }
    function noteClick(event){
      const inside=event.target?.closest?.(".float-market-tools");
      for(const view of states.values()){
        if(view.tools&&!view.tools.panel.hidden&&inside!==view.tools.wrap)expandTools(view,false);
      }
      const row=event.target?.closest?.(ROW);
      const root=row?.closest(ROOT),view=root&&states.get(root);
      const entry=view?.visibleRows?.get(row)?.entry;
      if(entry?.kind){
        view.opened={entry,at:Date.now()};
        schedule();
      }
    }
    document.addEventListener("click",noteClick,true);
    function sync(){
      if(!live)return;
      for(const [root,view] of states)if(!root.isConnected){
        clearMarks(view);states.delete(root);heads.delete(root);
      }
      for(const root of document.querySelectorAll(ROOT)){
        const repo=repoFor(root);
        if(!repo)continue;
        let view=states.get(root);
        if(!view||view.repo!==repo){
          if(view)clearMarks(view);
          view={root,repo,visits:new Map()};
          states.set(root,view);
        }
        paint(view);
      }
    }
    function schedule(){
      if(live&&!frame)frame=requestAnimationFrame(()=>{frame=0;sync();});
    }
    function receive(view,branch,index){
      if(!live||!view.root.isConnected||states.get(view.root)!==view||repoFor(view.root)!==view.repo)return;
      const snapshot=takeSnapshot(index);
      if(!snapshot)return;
      const key=view.repo+"@"+branch;
      let visit=view.visits.get(key);
      if(!visit){
        const prior=readSnapshot(key);
        visit={prior,latest:prior};
        view.visits.set(key,visit);
      }
      const last=visit.latest;
      if((last?.generated&&snapshot.generated&&snapshot.generated<last.generated)||
         (!snapshot.n&&last?.n&&!snapshot.generated))return;
      const {added,changed}=compare(visit.prior,snapshot);
      const state=trackUnread(readUnread(key),visit.prior,snapshot);
      saveUnread(key,state);
      view.key=key;view.unread=state;
      view.catalog=buildCatalog(index,snapshot,state);
      const saved=storeSnapshot(key,snapshot);
      if(saved)visit.latest=snapshot;
      const announcement=visit.prior?"自上次打开：新上架 "+added+" · 已更新 "+changed:
        saved?"已记下本次目录，下次打开会显示新增和更新数。":"无法保存本次目录。";
      if(!visit.announcement||visit.announcement!==announcement&&(added>0||changed>0)){
        visit.announcement=announcement;
        makeBanner(view,announcement);
      }
      paint(view);
    }
    function marketFetch(...args){
      let hit,view,branch;
      try{
        const input=args[0],method=args[1]?.method||input?.method||"GET";
        hit=String(method).toUpperCase()==="GET"?parseAddress(typeof input==="string"?input:input?.url||input?.href):null;
        if(hit){
          const root=[...document.querySelectorAll(ROOT)].find(x=>repoFor(x)===hit.repo);
          if(root){
            if(states.get(root)?.repo!==hit.repo)sync();
            view=states.get(root);
            if(view&&hit.kind==="head"){
              heads.set(root,{repo:hit.repo,ref:hit.ref});
            }else if(hit.kind==="index"){
              const head=heads.get(root);
              branch=SHA.test(hit.ref)?(head?.repo===hit.repo?head.ref:null):hit.ref;
            }
          }
        }
      }catch{}
      const request=Reflect.apply(priorFetch,this,args);
      if(view&&branch&&hit?.kind==="index"){
        void request.then(res=>{
          if(!live||!res?.ok)return;
          return res.clone().json().then(index=>receive(view,branch,index));
        }).catch(()=>{});
      }
      return request;
    }
    try{window.fetch=marketFetch;}catch{return;}
    if(window.fetch!==marketFetch)return;
    const observer=new MutationObserver(schedule);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:["class","disabled","data-active"]});
    sync();
    return ()=>{
      live=false;observer.disconnect();if(frame)cancelAnimationFrame(frame);
      if(window.fetch===marketFetch)window.fetch=priorFetch;
      document.removeEventListener("click",noteClick,true);
      for(const view of states.values())clearMarks(view);
      style.remove();
      states.clear();heads.clear();
    };
  }
};
