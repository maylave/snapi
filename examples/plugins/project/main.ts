type SourceFile = {path: string; text: string | null};
type Snapshot = {name: string; files: SourceFile[]; skipped: number};
type Folder = {folders: Map<string, Folder>; files: SourceFile[]};
const folder = (): Folder => ({folders:new Map(), files:[]});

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
    .menu{position:relative;margin-left:auto}.menu button{position:absolute;right:0;min-width:190px;background:var(--color-background);padding:12px;border:1px solid var(--line);z-index:1}
    footer{padding:5px 14px;border-top:1px solid var(--line);font-size:12px}footer:empty,[hidden]{display:none!important}
  </style><section class="workspace"><header><span aria-hidden="true">▦</span><strong></strong><details class="menu" hidden><summary>Проект</summary><button>Заменить папку…</button></details></header><div class="empty"><button class="upload snapi-button">Загрузить проект</button></div><div class="panes" hidden><aside><input class="snapi-input" type="search" placeholder="Найти файл" aria-label="Найти файл"><div class="tree"></div></aside><section class="reader"><div class="path"></div><pre></pre></section></div><footer role="status"></footer><input type="file" webkitdirectory hidden></section>`;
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
    const icon=document.createElement("span");icon.className="symbol";icon.textContent="‹›";
    b.append(icon,label);if(file.path===selected)b.setAttribute("aria-current","true");
    b.onclick=()=>{select(file);b.setAttribute("aria-current","true")};return b;
  }
  function branches(parent:HTMLElement,node:Folder){
    for(const [name,child] of node.folders){
      const d=document.createElement("details"), title=document.createElement("summary"), content=document.createElement("div");
      title.textContent="📁 "+name;content.className="branch";d.append(title,content);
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
  picker.onchange=async()=>{
    const selection=Array.from(picker.files) as File[];picker.value="";if(!selection.length)return;
    const controls=[find(".upload"),find(".menu button")];controls.forEach(b=>b.disabled=true);
    try{
      const files:SourceFile[]=[];let bytes=0,skipped=0;
      const decoder=new TextDecoder("utf-8",{fatal:true});
      const limit=Number(ui.settings?.maxMiB??0)*1024*1024;
      const types=String(ui.settings?.extensions??"").toLowerCase().split(/[,;\s]+/).map(s=>s.replace(/^\*?\./,"")).filter(Boolean);
      status.textContent="Чтение проекта…";
      for(const file of selection){
        const parts=file.webkitRelativePath.split("/").slice(1), path=parts.join("/");
        if(parts.some(p=>[".git","node_modules","dist","target",".env"].includes(p)||p.startsWith(".env.")) ||
          (types.length && !types.some(ext=>file.name.toLowerCase().endsWith("."+ext)))){skipped++;continue}
        bytes+=file.size;if(limit>0 && bytes>limit)throw Error("Превышен лимит размера в настройках плагина.");
        const raw=new Uint8Array(await file.arrayBuffer());let text:string|null=null;
        if(!raw.includes(0)){try{text=decoder.decode(raw)}catch{/* Preserve binary paths. */}}
        files.push({path,text});
      }
      if(!files.length)throw Error("Подходящих файлов нет. Проверьте фильтр расширений.");
      files.sort((a,b)=>a.path.localeCompare(b.path));
      const next={name:selection[0].webkitRelativePath.split("/")[0],files,skipped};
      await ui.storage.set("snapshot",next);show(next);
    }catch(e){status.textContent=String(e)}finally{controls.forEach(b=>b.disabled=false)}
  };
  show(await ui.storage.get("snapshot"));ui.storage.subscribe("snapshot",show);
}