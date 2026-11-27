export default async function render(root,chat,ui) {
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  svg.style.cssText="width:100%;height:70vh;touch-action:none;cursor:crosshair;background:var(--color-background)";
  const layer=document.createElementNS(ns,"g");svg.append(layer);
  let strokes=await ui.storage.get("lines")??[], pan=false, x=0,y=0, start, points, line;
  function path(points){const p=document.createElementNS(ns,"polyline");p.setAttribute("fill","none");p.setAttribute("stroke","currentColor");p.setAttribute("stroke-width","3");p.setAttribute("points",points.join(" "));layer.append(p);return p}
  strokes.forEach(path);
  const mode=ui.button("Режим: рисование",()=>{pan=!pan;mode.textContent=pan?"Режим: перемещение":"Режим: рисование"});
  const status=document.createElement("p");let queue=Promise.resolve();
  svg.onpointerdown=e=>{if(start)return;svg.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,x,y];if(!pan){const r=svg.getBoundingClientRect();points=[[e.clientX-r.left-x,e.clientY-r.top-y]];line=path(points)}};
  svg.onpointermove=e=>{if(!start)return;if(pan){x=start[2]+e.clientX-start[0];y=start[3]+e.clientY-start[1];layer.setAttribute("transform","translate("+x+" "+y+")")}else{const r=svg.getBoundingClientRect();points.push([e.clientX-r.left-x,e.clientY-r.top-y]);line.setAttribute("points",points.join(" "))}};
  svg.onpointerup=svg.onpointercancel=()=>{if(!start)return;start=null;if(points){strokes=[...strokes,points];points=null;const snapshot=strokes;status.textContent="Сохранение…";queue=queue.then(()=>ui.storage.set("lines",snapshot)).then(()=>{status.textContent="Сохранено"}).catch(e=>{status.textContent=String(e)})}};
  root.append(ui.card(chat.label,ui.stack(mode,svg,status)));
}