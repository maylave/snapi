<script setup lang="ts">
import DesktopNavigation from "@/components/ChatHome/layout/DesktopNavigation.vue";
import {computed, onMounted, ref} from "vue";
import {ArrowLeft, ArrowUpFromLine, Check, Code2, FileArchive, Package, Puzzle, Search, Trash2, X} from "lucide-vue-next";
import {pluginState, commitPlugins, chooseView} from "@/services/plugins/packs";
import {extensions,enabled,change} from "@/services/plugins/catalog";
import {useModalStore} from "@/stores/appModal";
const modals=useModalStore();
import {readPack} from "@/services/plugins/importPack";
import {useRouter} from "vue-router";
import {useNodeStore} from "@/stores/node";
import {workspaceNavigation} from "@/components/ChatHome/layout/workspaceNavigation";
const router = useRouter();
const nodes = useNodeStore();
const currentChat = computed(() => nodes.nodes.find(n => n.id === nodes.activeChatId && n.type === "chat"));
async function openPlugin(id: string | null) {
  if (!currentChat.value) return;
  const chatId = currentChat.value.id;
  const p=extensions.value.find(p=>p.id===id);
  if(p?.view)return;
  if(p?.modal){await router.push("/home");modals.open(p.modal.id);return}
  chooseView(chatId, p?.layout ? "" : id ?? "");
  if (p?.layout) workspaceNavigation.value = {chatId, action:"code"};
  await router.push("/home");
}
function palettePreview(colors?:string[]){
  if(!Array.isArray(colors) || colors.length!==3 || !colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)))return;
  const [night,mint,violet]=colors;return {background:`radial-gradient(ellipse at 18% -30%, ${mint} 0%, transparent 62%),radial-gradient(ellipse at 85% 125%, ${violet} 0%, transparent 64%),${night}`};
}
const query = ref("");
const enabledOnly = ref(false);
const picker = ref<HTMLInputElement>();
const status = ref("");
const working = ref(false);
import {downloads,refreshCatalog,installWithDependencies,fetchPack} from "@/services/plugins/distribution";
onMounted(()=>refreshCatalog().catch(e=>{status.value=String(e)}));
const available=computed(()=>downloads.value.filter(p=>!enabledOnly.value && !extensions.value.some(e=>e.id===p.id) && p.name.toLowerCase().includes(query.value.trim().toLowerCase())));
async function downloadPack(url:string){
  working.value=true;
  try{
    const pack=await fetchPack(url);
    await installWithDependencies(pack);status.value="Установлен плагин «"+pack.name+"»";
  }catch(e){status.value=String(e)}finally{working.value=false}
}
const cards=computed(()=>extensions.value.map(p=>({...p,enabled:enabled(p)})));
const filtered = computed(() => cards.value.filter(p => (!enabledOnly.value || p.enabled) &&
  (p.name+" "+p.description).toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase())));
async function importFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0]; input.value = "";
  if (!file) return;
  working.value = true;
  try {
    const pack = await readPack(file);
    await installWithDependencies(pack);
    query.value = ""; enabledOnly.value = false;
    status.value = "Плагин «"+pack.name+"» установлен. Выберите его в меню чата.";
  } catch(e){status.value = "Не удалось установить пакет. "+(e instanceof Error ? e.message : String(e))}
  finally {working.value = false}
}
function toggle(id:string|null, enabled:boolean) {
  try {
    change(id!,!enabled);
    status.value=enabled?"Плагин выключен.":"Плагин включён вместе с необходимыми расширениями.";
  } catch(e){status.value=String(e)}
}
function remove(id:string) {
  try { change(id,false); commitPlugins({packs:pluginState.value.packs.filter(p=>p.id!==id)}); status.value="Пакет удалён. Данные чатов сохранены."; }
  catch(e){status.value=String(e)}
}
</script>
<template>
<div class="plugin-page">
<DesktopNavigation />
<main class="library"><div class="shell">
  <header><RouterLink to="/home"><ArrowLeft :size="17"/> К чатам</RouterLink><span><Puzzle :size="17"/> Snapi</span></header>
  <h1>Плагины</h1>
  <p class="intro">Добавьте в чат нужные инструменты или создайте свой в редакторе.</p>
  <div class="tools">
    <label class="search"><Search :size="19"/><input v-model="query" type="search" placeholder="Найти плагин" aria-label="Найти плагин"/></label>
    <button class="import" :disabled="working" @click="picker?.click()"><ArrowUpFromLine :size="17"/>{{working?'Установка…':'Загрузить пакет'}}</button>
    <input ref="picker" hidden type="file" accept=".zip,.json" @change="importFile">
  </div>
  <nav aria-label="Фильтр плагинов"><button :aria-pressed="!enabledOnly" @click="enabledOnly=false">Все плагины <small>{{cards.length+downloads.filter(p=>!extensions.some(e=>e.id===p.id)).length}}</small></button><button :aria-pressed="enabledOnly" @click="enabledOnly=true">Включённые <small>{{cards.filter(p=>p.enabled).length}}</small></button></nav>
  <p v-if="status" role="status" class="notice">{{status}} <button aria-label="Закрыть сообщение" @click="status=''"><X :size="16"/></button></p>
  <section v-if="filtered.length || available.length" class="gridlist" aria-label="Каталог плагинов">
    <article v-for="p in available" :key="p.id" class="card"><div class="art external" :style="palettePreview(p.preview)"><div v-if="!p.preview" class="gridpaper"></div><div v-if="!p.preview" class="glyph"><FileArchive/></div></div><div class="content"><h2>{{p.name}}</h2><p>{{p.description}}</p><footer><button class="switch" :disabled="working" @click="downloadPack(p.url)">Установить</button><a :href="p.url" download>Скачать ZIP</a></footer></div></article>
    <article v-for="p in filtered" :key="p.id ?? 'editor'" class="card">
      <div class="art" :class="{external:p.id}" :style="p.theme ? palettePreview([p.theme.background,p.theme.accent,p.theme.glow]) : undefined"><div class="gridpaper"></div><div class="glyph"><component :is="p.layout?Code2:Package" :size="33"/></div></div>
      <div class="content"><div class="heading"><h2>{{p.name}}</h2><span v-if="p.enabled" class="active"><Check :size="13"/> Включён</span></div>
        <p>{{p.description}}</p><p v-if="p.enabled && p.view">Открывается через кнопку ⓘ справа вверху.</p><a v-if="downloads.some(d=>d.id===p.id)" :href="downloads.find(d=>d.id===p.id)!.url" download>Скачать ZIP</a><button v-if="downloads.some(d=>d.id===p.id)" class="secondary" :disabled="working" @click="downloadPack(downloads.find(d=>d.id===p.id)!.url)">Обновить из каталога</button><small v-if="p.dependencies?.length">Требуется {{p.dependencies.map(id=>extensions.find(item=>item.id===id)?.name ?? id).join(", ")}}</small><footer><button v-if="p.enabled && !p.view && !p.theme && currentChat" class="switch" @click="openPlugin(p.id)">Открыть в чате</button><button :class="p.enabled && !p.view && !p.theme && currentChat ? 'secondary' : 'switch'" @click="toggle(p.id,p.enabled)">{{p.enabled?'Выключить':'Включить'}}</button><button v-if="pluginState.packs.some(c=>c.id===p.id)" class="delete" :aria-label="'Удалить '+p.name" title="Удалить пакет" @click="remove(p.id)"><Trash2 :size="17"/></button></footer>
      </div>
    </article>
  </section>
  <section v-else class="empty"><Search :size="24"/><h2>{{query?'Ничего не найдено':'Пока нет включённых плагинов'}}</h2><button @click="query='';enabledOnly=false">Показать все плагины</button></section>
  <nav class="catalog-phone-nav" aria-label="Навигация Snapi">
    <RouterLink to="/home">Чаты</RouterLink>
    <RouterLink :to="{name:'home',query:{settings:'appearance'}}">Настройки</RouterLink>
    <RouterLink :to="{name:'home',query:{settings:'device'}}">Устройства</RouterLink>
  </nav>
  <aside><FileArchive :size="20"/><p>Есть свой плагин? Выберите «Загрузить пакет» и откройте файл ZIP или JSON.</p></aside>
</div></main>
</div>
</template>
<style scoped>
.plugin-page{display:flex;min-width:0;height:var(--snapi-viewport-height, 100dvh)}
.library{flex:1;min-width:0}
.library{--bg:var(--color-background);--panel:var(--color-surface-container);--ink:var(--color-on-surface);--accent:var(--color-accent);--muted:color-mix(in srgb,var(--ink) 72%,var(--panel));--line:color-mix(in srgb,var(--ink) 16%,var(--panel));min-height:100%;height:var(--snapi-viewport-height, 100dvh);overflow:auto;background:radial-gradient(ellipse at 80% 5%,color-mix(in srgb,var(--accent) 10%,transparent),transparent 55%),var(--bg);color:var(--ink)}
.shell{max-width:1120px;margin:auto;padding:0 clamp(20px,5vw,72px) 48px}header,.tools,header a,header span,button,.search,nav,.heading,footer,.active,aside,.notice{display:flex;align-items:center;gap:9px}header{height:70px;justify-content:space-between;border-bottom:1px solid var(--line)}header a{color:var(--muted)}header span{font-weight:700}h1{font-size:clamp(36px,6vw,58px);letter-spacing:-.045em;line-height:1.1;font-weight:700;margin:48px 0 12px}.intro,.content p,aside{color:var(--muted)}.tools{margin:28px 0 22px;flex-wrap:wrap}.search,.import,.switch,.secondary,.delete{border:1px solid var(--line);border-radius:12px;background:var(--panel);min-height:44px;padding:0 15px}.search{flex:1 1 200px}.search input{width:100%;background:transparent;outline:0}.search:focus-within,button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.import,.switch{background:var(--accent);color:var(--bg);font-weight:650;justify-content:center}button{cursor:pointer}button:hover{filter:brightness(1.12)}nav{border-bottom:1px solid var(--line);gap:20px}nav button{padding:10px 0;border-bottom:2px solid transparent;color:var(--muted)}nav button[aria-pressed=true]{border-color:var(--accent);color:var(--ink)}small,.active{font-size:12px;background:var(--panel);border-radius:20px;padding:2px 8px}.gridlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,275px),1fr));gap:18px;margin-top:24px}.card{border:1px solid var(--line);background:var(--panel);border-radius:18px;overflow:hidden;display:flex;flex-direction:column}.art{position:relative;height:100px;display:grid;place-items:center;isolation:isolate;background:linear-gradient(115deg,color-mix(in srgb,var(--accent) 30%,var(--panel)),var(--panel))}.gridpaper{position:absolute;inset:0;z-index:-1;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:19px 19px;mask-image:linear-gradient(110deg,transparent,#000,transparent)}.glyph{display:grid;place-items:center;width:58px;height:58px;border-radius:16px;background:var(--panel);color:var(--accent);border:1px solid var(--line);transform:rotate(-6deg);box-shadow:4px 5px 0 var(--line)}.external .glyph{transform:rotate(5deg)}.content{padding:20px;display:flex;flex-direction:column;flex:1}.heading{justify-content:space-between}h2{font-size:20px;font-weight:650;overflow-wrap:anywhere}.active{color:var(--accent);border:1px solid var(--line)}.content p{font-size:14px;line-height:1.55;margin:10px 0 22px}footer{margin-top:auto}.switch{width:100%}.delete{color:var(--muted)}aside,.notice{margin-top:20px;font-size:14px;line-height:1.5}.notice,.empty{border:1px solid var(--line);border-radius:12px;padding:16px}.notice button{margin-left:auto}.empty{display:grid;justify-items:center;gap:12px;margin-top:20px}.empty button{color:var(--accent)}aside svg{flex-shrink:0}
.catalog-phone-nav{display:none}
@media(max-width:767px){
.catalog-phone-nav{display:flex;position:fixed;inset:auto 12px calc(8px + env(safe-area-inset-bottom));z-index:40;justify-content:space-around;min-height:48px;border-radius:24px;background:var(--panel);border:1px solid var(--line)}
.catalog-phone-nav a{flex:1;display:grid;place-items:center;font-size:12px}
.library{padding-bottom:calc(70px + env(safe-area-inset-bottom))}
.shell{padding-inline:16px;padding-bottom:max(20px,env(safe-area-inset-bottom))}
header{padding-top:env(safe-area-inset-top)}footer{flex-wrap:wrap}
.gridlist{gap:12px}.content{padding:16px}h1{margin-top:28px}
}
</style>