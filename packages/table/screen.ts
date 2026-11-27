export default async function render(root,chat,ui) {
  const name=ui.input("Название","Название"), value=ui.input("Значение","Значение");
  const table=document.createElement("table"), status=document.createElement("p");
  const head=table.createTHead().insertRow();
  for(const title of ["Название","Значение"]) head.append(Object.assign(document.createElement("th"),{textContent:title}));
  const body=table.createTBody();
  let rows=await ui.storage.get("rows") ?? [];
  function draw(){body.replaceChildren();for(const row of rows){const tr=body.insertRow();for(const text of row)tr.insertCell().textContent=text}}
  draw();
  const add=ui.button("Добавить строку",async()=>{
    if(!name.value.trim())return name.focus();
    add.disabled=true;
    try{const next=[...rows,[name.value.trim(),value.value.trim()]];await ui.storage.set("rows",next);rows=next;draw();name.value=value.value="";status.textContent="Сохранено"}catch(e){status.textContent=String(e)}finally{add.disabled=false}
  });
  root.append(ui.card(chat.label,ui.stack(table,name,value,add,status)));
}