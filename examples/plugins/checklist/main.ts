export default async function render(root, chat, ui) {
  const field = ui.input("Задача","Что нужно сделать?");
  const list = document.createElement("div"), status = document.createElement("p");
  let items = await ui.storage.get("items") ?? [];
  let busy = false;
  function draw() {
    list.replaceChildren();
    items.forEach((item,i) => {
      const box=document.createElement("input"); box.type="checkbox"; box.checked=item.done;
      box.onchange=()=>save(items.map((v,j)=>j===i?{...v,done:box.checked}:v));
      const label=document.createElement("label");label.style.display="block";label.append(box," "+item.title);list.append(label);
    });
  }
  async function save(next) {
    if(busy){draw();return false}
    busy=true;
    try { await ui.storage.set("items",next); items=next;status.textContent="Сохранено";return true }
    catch(e){status.textContent=String(e);return false}
    finally{busy=false;draw()}
  }
  const add=ui.button("Добавить",async()=>{
    const title=field.value.trim(); if(title && await save([...items,{title,done:false}]))field.value="";
  });
  draw();ui.storage.subscribe("items",value=>{items=value??[];draw()});
  root.append(ui.card(chat.label,ui.stack(field,add,list,status)));
}