import {unzipSync} from "fflate";
type SourceFile = {path: string; text: string | null};
type Snapshot = {name: string; files: SourceFile[]; skipped: number};
type Folder = {folders: Map<string, Folder>; files: SourceFile[]};
const folder = (): Folder => ({folders:new Map(), files:[]});

const icons = {
  "folder": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z\"/></svg>",
  "file": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h8l4 4v14H6z M14 3v5h4 M9 13h6 M9 16h6\"/></svg>",
  "code": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16\"/></svg>",
  "upload": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5\"/></svg>",
  "search": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0\"/></svg>",
  "arrow": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 6 6 6-6 6\"/></svg>"
};

export default async function render(root, chat, ui) {
  root.innerHTML = `<style>
    *{box-sizing:border-box}body{margin:0}
    .workspace{--line:color-mix(in srgb,currentColor 14%,transparent);display:flex;flex-direction:column;height:100dvh;font:14px system-ui}
    header{height:54px;display:flex;align-items:center;padding:0 72px 0 18px;gap:14px;border-bottom:1px solid var(--line)}
    header strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    button,summary{cursor:pointer}button,input{font:inherit;color:inherit}button{border:0;background:none}
    .empty{flex:1;display:grid;place-content:center}.upload{background:var(--color-accent);color:var(--color-background);border-radius:10px;padding:13px 22px;font-weight:650}
    .panes{display:grid;grid-template-columns:clamp(150px,25vw,320px) minmax(0,1fr);flex:1;min-height:0}
    aside{overflow:auto;background:color-mix(in srgb,currentColor 4%,transparent);border-right:1px solid var(--line);padding:14px 8px}
    aside input{width:100%;border:1px solid var(--line);background:transparent;border-radius:7px;padding:7px 10px;margin-bottom:12px}
    summary,.file{padding:5px 6px;white-space:nowrap;text-align:left}.file{display:block;width:100%;border-radius:4px}
    .file:hover,summary:hover{background:var(--line)}.file[aria-current=true]{background:color-mix(in srgb,var(--color-accent) 20%,transparent)}
    .branch{padding-left:12px;border-left:1px solid var(--line);margin-left:9px}.symbol{color:var(--color-accent);margin-right:7px}
    .reader{min-width:0;display:flex;flex-direction:column;overflow:hidden}.path{padding:12px 16px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
    pre{flex:1;overflow:auto;padding:15px;margin:0;font:13px/1.65 Consolas,monospace;tab-size:2;user-select:text}
    .menu{position:relative;margin-left:auto}.menu button{display:block;position:relative;right:0;min-width:190px;background:var(--color-background);padding:12px;border:1px solid var(--line);z-index:1}
    footer{padding:5px 14px;border-top:1px solid var(--line);font-size:12px}footer:empty,[hidden]{display:none!important}
    .workspace{--text-muted:color-mix(in srgb,currentColor 68%,transparent);--surface:color-mix(in srgb,var(--color-background) 93%,currentColor);letter-spacing:.005em}
    .workspace svg{width:17px;height:17px;flex:none;vertical-align:middle}
    header{background:var(--surface);height:60px;padding-left:20px}
    .project-icon,.hero-icon{display:grid;place-items:center;border:1px solid var(--line);color:var(--color-accent);background:color-mix(in srgb,var(--color-accent) 10%,var(--color-background));border-radius:12px;width:36px;height:36px}
    .empty{text-align:center;background:radial-gradient(ellipse at 50% 42%,color-mix(in srgb,var(--color-accent) 12%,transparent),transparent 50%)}
    .open-zip{margin-top:8px}.hero-icon{margin:auto;width:66px;height:66px;border-radius:20px}.hero-icon svg{width:31px;height:31px}
    .empty h1{font-size:26px;margin:18px 0 6px}.empty p{color:var(--text-muted);margin:0 0 20px}.upload svg{margin-right:7px}
    aside{padding:14px 10px;background:var(--surface)}
    .searchbox{position:relative;margin:0 2px 11px}.searchbox svg{position:absolute;top:8px;left:9px;color:var(--text-muted);pointer-events:none}
    .searchbox input{padding-left:32px;margin:0}.tree-label{font-size:11px;font-weight:700;letter-spacing:.1em;color:var(--text-muted);margin:10px 7px}
    summary,.file{display:flex;gap:7px;align-items:center;width:100%;border-radius:7px;min-height:31px}
    summary{list-style:none}summary::-webkit-details-marker{display:none}
    summary .arrow{width:13px;color:var(--text-muted)}details[open]>summary .arrow{transform:rotate(90deg)}
    .name{overflow:hidden;text-overflow:ellipsis}.folder-icon{color:var(--color-accent)}.file .symbol{display:flex;margin-right:0;color:var(--text-muted)}.file .source{color:var(--color-accent)}
    .file[aria-current=true]{box-shadow:inset 2px 0 var(--color-accent)}
    .path{background:var(--surface);min-height:43px;font-size:12px;color:var(--text-muted)}
    pre{padding:20px;white-space:pre;scrollbar-width:thin}
    .menu summary{padding:5px 10px;border:1px solid var(--line)}.menu button{border-radius:8px;margin-top:4px}
    footer{color:var(--text-muted);background:var(--surface)}
    @media(max-width:540px){.panes{grid-template-columns:minmax(122px,40vw) minmax(0,1fr)}pre{padding:12px}}
  </style><section class="workspace"><header><span class="project-icon">${icons.folder}</span><strong></strong><details class="menu" hidden><summary>Проект</summary><button>Заменить папку…</button><button class="zip-action">Открыть ZIP…</button></details></header><div class="empty"><div class="hero-icon">${icons.folder}</div><h1>Откройте проект</h1><p>Выберите папку, чтобы просматривать её файлы в чате.</p><button class="upload snapi-button">${icons.upload} Загрузить проект</button><button class="snapi-button open-zip">Открыть ZIP</button></div><div class="panes" hidden><aside><div class="searchbox">${icons.search}<input class="snapi-input" type="search" placeholder="Найти файл" aria-label="Найти файл"></div><div class="tree-label">ПРОВОДНИК</div><div class="tree"></div></aside><section class="reader"><div class="path"></div><pre></pre></section></div><footer role="status"></footer><input type="file" webkitdirectory hidden><input class="zip-input" type="file" accept=".zip,application/zip" hidden></section>`;
  const find = (selector) => root.querySelector(selector);
  const picker=find("[type=file]"), status=find("footer"), search=find("[type=search]"), tree=find(".tree");
  let snapshot: Snapshot | undefined, selected="", model=folder();
  function select(file:SourceFile){
    selected=file.path;find(".path").textContent=file.path;
    find("pre").textContent=file.text ?? "Двоичный файл · сохранено только имя";
    tree.querySelector('[aria-current=true]')?.removeAttribute("aria-current");
  }
  function fileButton(file:SourceFile, label:string){
    const b=document.createElement("button");b.className="file";b.title=file.path;
    const icon=document.createElement("span");const isCode = /\.(ts|tsx|js|jsx|vue|css|html|py|rs|go|json)$/i.test(file.path);
    icon.className=isCode?"symbol source":"symbol";
    icon.innerHTML=isCode?icons.code:icons.file;
    const name=document.createElement("span");name.className="name";name.textContent=label;
    b.append(icon,name);if(file.path===selected)b.setAttribute("aria-current","true");
    b.onclick=()=>{select(file);b.setAttribute("aria-current","true")};return b;
  }
  function branches(parent:HTMLElement,node:Folder){
    for(const [name,child] of node.folders){
      const d=document.createElement("details"), title=document.createElement("summary"), content=document.createElement("div");
      const arrow=document.createElement("span");arrow.className="arrow";arrow.innerHTML=icons.arrow;
      const icon=document.createElement("span");icon.className="folder-icon";icon.innerHTML=icons.folder;
      const label=document.createElement("span");label.className="name";label.textContent=name;
      title.title=name;title.append(arrow,icon,label);content.className="branch";d.append(title,content);
      d.ontoggle=()=>{if(d.open && !content.childElementCount)branches(content,child)};
      parent.append(d);
    }
    for(const f of node.files)parent.append(fileButton(f,f.path.split("/").pop()!));
  }
  function redraw(){
    tree.replaceChildren();const query=search.value.trim().toLowerCase();
    if(!query){branches(tree,model);return}
    const matches=snapshot?.files.filter(f=>f.path.toLowerCase().includes(query))??[];
    for(const f of matches)tree.append(fileButton(f,f.path));
    if(!matches.length)tree.textContent="Файлы не найдены";
  }
  function show(value:Snapshot|undefined){
    snapshot=value;find("header strong").textContent=value?.name??chat.label;
    find(".empty").hidden=!!value;find(".panes").hidden=!value;find(".menu").hidden=!value;
    if(!value)return;
    model=folder();
    for(const f of value.files){
      let node=model;const parts=f.path.split("/");
      for(const part of parts.slice(0,-1)){if(!node.folders.has(part))node.folders.set(part,folder());node=node.folders.get(part)!}
      node.files.push(f);
    }
    const first=value.files.find(f=>f.path===selected)??value.files.find(f=>f.text!==null)??value.files[0];
    if(first)select(first);redraw();status.textContent="Файлов: "+value.files.length+" · Пропущено: "+value.skipped;
  }
  search.oninput=redraw;
  find(".upload").onclick=()=>picker.click();
  find(".menu button").onclick=()=>{find(".menu").open=false;picker.click()};
  async function importProject(selection:File[], archive?:File){
    if(!selection.length && !archive)return;
    const controls=[find(".upload"),find(".menu button"),find(".open-zip"),find(".zip-action")];controls.forEach(b=>b.disabled=true);
    try{
      const files:SourceFile[]=[];let bytes=0,skipped=0;
      const decoder=new TextDecoder("utf-8",{fatal:true});
      const limit=Number(ui.settings?.maxMiB??0)*1024*1024;
      const types=String(ui.settings?.extensions??"").toLowerCase().split(/[,;\s]+/).map(s=>s.replace(/^\*?\./,"")).filter(Boolean);
      status.textContent="Чтение проекта…";
      let projectName = archive?.name.replace(/\.zip$/i,"") ?? selection[0].webkitRelativePath.split("/")[0];
      let entries = selection.map(file=>({
        path:file.webkitRelativePath.split("/").slice(1).join("/") || file.name,
        size:file.size, read:async()=>new Uint8Array(await file.arrayBuffer()), name:file.name,
      }));
      if (archive) {
        let expanded=0;
        const ceiling = limit>0 ? Math.min(limit,100*1024*1024) : 100*1024*1024;
        if(archive.size>100*1024*1024) throw Error("ZIP превышает 100 МиБ.");
        const unpacked=unzipSync(new Uint8Array(await archive.arrayBuffer()),{filter(entry){
          if(entry.name.endsWith("/"))return false;
          expanded+=entry.originalSize;
          if(expanded>ceiling)throw Error("Распакованный ZIP превышает допустимый размер.");
          return true;
        }});
        entries=Object.entries(unpacked).map(([path,data])=>({path,size:data.byteLength,read:async()=>data,name:path.split("/").pop()!}));
      }
      for(const file of entries){
        const path=file.path.replace(/\\/g,"/");
        const parts=path.split("/");
        if(parts.some(part=>!part || part==="." || part==="..")){skipped++;continue;}
        if(parts.some(p=>[".git","node_modules","dist","target",".env"].includes(p)||p.startsWith(".env.")) ||
          (types.length && !types.some(ext=>file.name.toLowerCase().endsWith("."+ext)))){skipped++;continue}
        bytes+=file.size;if(limit>0 && bytes>limit)throw Error("Превышен лимит размера в настройках плагина.");
        const raw=await file.read();let text:string|null=null;
        if(!raw.includes(0)){try{text=decoder.decode(raw)}catch{/* Preserve binary paths. */}}
        files.push({path,text});
      }
      if(!files.length)throw Error("Подходящих файлов нет. Проверьте фильтр расширений.");
      files.sort((a,b)=>a.path.localeCompare(b.path));
      const next={name:projectName,files,skipped};
      await ui.storage.set("snapshot",next);show(next);
    }catch(e){status.textContent=String(e)}finally{controls.forEach(b=>b.disabled=false)}
  }
  const zipPicker=find(".zip-input");
  find(".open-zip").onclick=()=>zipPicker.click();
  find(".zip-action").onclick=()=>{find(".menu").open=false;zipPicker.click()};
  picker.onchange=()=>{const files=Array.from(picker.files) as File[];picker.value="";void importProject(files)};
  zipPicker.onchange=()=>{const zip=zipPicker.files?.[0];zipPicker.value="";if(zip)void importProject([],zip)};
  show(await ui.storage.get("snapshot"));ui.storage.subscribe("snapshot",show);
}