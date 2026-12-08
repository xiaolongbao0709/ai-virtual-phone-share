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
  try{localStorage.setItem(UNREAD_PREFIX+key,JSON.stringify(state));}catch{}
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
  const byName=new Map(),updated=[];
  for(const item of raw.entries){
    const path=item.path.trim().replace(/^\/+|\/+$/g,"");
    if(!Object.hasOwn(current.rows,path))continue;
    const [date,digest]=current.rows[path];
    const rev=revision([date,digest]);
    const kind=state.pending[path]?.[0]===rev?state.pending[path][1]:"";
    const entry={path,folder:item.folder,kind,date,rev,thumb:str(item.images?.[0]),fileCount:Array.isArray(item.files)?item.files.length:0};
    const key=plain(item.name);
    if(!byName.has(key))byName.set(key,[]);
    byName.get(key).push(entry);
    if(kind==="updated")updated.push(entry);
  }
  updated.sort((a,b)=>b.date-a.date||a.path.localeCompare(b.path));
  return {byName,updated};
}
function entryFor(row,folder,search,catalog){
  const title=plain(row.querySelector(".rh-entry-title")?.textContent);
  const meta=str(row.querySelector(".rh-entry-meta")?.textContent).trim();
  const pieces=meta.split(" · ").map(v=>v.trim());
  const count=pieces.find(v=>/^\d+ 个文件$/.test(v));
  const day=pieces.find(v=>/^\d{4}-\d{2}-\d{2}$/.test(v));
  const base=(catalog.byName.get(title)||[]).filter(e=>
    (search?pieces[0]===e.folder:!folder||e.folder===folder)&&
    (!day||localDay(e.date)===day)&&(!count||Number.parseInt(count)===e.fileCount)
  );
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
  manifest:{id:"float-resource-hub-visit-updates",name:"资源集市 · 更新统计",apiVersion:1,version:"1.2.0",permissions:["ui","network","storage"],description:"统计上次打开资源集市后新上架和已更新的资源数。仅比较 Float 已加载的公开目录，不额外发请求。"},
  setup(){
    const priorFetch=window.fetch;
    if(typeof priorFetch!=="function")return;
    const states=new Map(), heads=new Map();
    let frame=0,live=true;
    function clearMarks(view){
      for(const chip of view.chips||[])chip.remove();
      view.chips?.clear();
      view.marked?.removeAttribute("data-float-market-located");
      view.marked=null;
      if(view.markTimer)clearTimeout(view.markTimer);
      if(view.jumpTimer)clearTimeout(view.jumpTimer);
      if(view.bannerTimer)clearTimeout(view.bannerTimer);
      view.jump?.remove();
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
    function jumpTo(view,body,hit){
      highlight(view,body,hit.row);
      markRead(view,hit.entry);
      schedule();
    }
    const style=document.createElement("style");
    style.textContent=[
      ".rh-root .rh-window,.rh-root .rh-entry,.rh-root .rh-folder{position:relative;}",
      ".rh-root .float-market-transient{position:absolute;z-index:8;top:35px;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;box-sizing:border-box;padding:6px 9px;background:#252525;color:#fff;border-radius:4px;font-size:12px;pointer-events:none;}",
      ".rh-root .rh-search-row .float-market-jump{margin-left:auto;min-width:28px;min-height:26px;padding:0 6px;flex:none;font-size:15px;line-height:1;}",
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
        view.jump?.remove();
        if(view.banner)view.banner.remove();
        return;
      }
      if(view.opened&&Date.now()-view.opened.at>=1200)view.opened=null;
      const searchRow=view.root.querySelector(".rh-search-row");
      if(searchRow&&(!view.jump?.isConnected||view.jump.parentElement!==searchRow)){
        view.jump?.remove();
        const jump=document.createElement("button");
        jump.type="button";jump.className="rh-btn float-market-jump";
        jump.textContent="⌖";
        jump.title="定位更新";
        jump.setAttribute("aria-label","定位更新");
        searchRow.append(jump);view.jump=jump;
      }
      const catalog=view.catalog;
      const folders=[...body.querySelectorAll(".rh-folder")];
      const folderName=str(view.root.querySelector(".rh-address")?.textContent).trim().split(String.fromCharCode(92)).at(-1);
      const search=!!view.root.querySelector(".rh-search-input")?.value?.trim();
      const visible=new Map(),keep=new Set();
      for(const row of body.querySelectorAll(ROW)){
        const entry=catalog?entryFor(row,folderName,search,catalog):null;
        let badge=row.querySelector(BADGE);
        if(!entry?.kind){badge?.remove();continue;}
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
        if(!entry.kind||!folderByName.has(entry.folder))continue;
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
          if(hit.entry.kind==="updated")jumpTo(view,body,hit);
        }
      }
      const inList=[...visible.values()].filter(({entry})=>entry.kind==="updated");
      const homeTarget=!search&&catalog?.updated.find(e=>e.kind==="updated"&&folderByName.has(e.folder));
      if(!view.jump)return;
      const disabled=!inList.length&&!homeTarget;
      if(view.jump.disabled!==disabled)view.jump.disabled=disabled;
      view.jump.onclick=()=>{
        if(inList.length&&inList[0].entry.kind==="updated")jumpTo(view,body,inList[0]);
        else if(homeTarget?.kind==="updated"){
          view.pending=homeTarget.path;
          if(view.jumpTimer)clearTimeout(view.jumpTimer);
          view.jumpTimer=setTimeout(()=>{view.pending=null;},2000);
          folderByName.get(homeTarget.folder)?.click();
          schedule();
        }
      };
    }
    function noteClick(event){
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
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","disabled","data-active"]});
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
