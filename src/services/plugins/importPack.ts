import { parsePack } from "./packs";

const sizeLimit = 2 * 1024 * 1024;
export async function readPack(file: File) {
  if (file.size > sizeLimit) throw Error("Выберите пакет размером до 2 МБ.");
  if (/\.json$/i.test(file.name)) return parsePack(JSON.parse(await file.text()));
  if (!/\.zip$/i.test(file.name)) throw Error("Поддерживаются файлы ZIP и JSON.");

  const {unzipSync, strFromU8} = await import("fflate");
  let expanded = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {filter(entry) {
    expanded += entry.originalSize;
    if (expanded > sizeLimit) throw Error("Содержимое пакета превышает 2 МБ.");
    return !entry.name.endsWith("/");
  }});
  function read(path: unknown): string {
    if (typeof path !== "string" || !Object.hasOwn(files, path)) throw Error("В архиве отсутствует файл " + String(path));
    return strFromU8(files[path]);
  }
  const manifest = JSON.parse(read("manifest.json"));
  if((manifest.capability || manifest.theme) && !manifest.entry)return parsePack(manifest);
  const helpers = manifest.scripts ?? [];
  if (!Array.isArray(helpers) || ![...helpers, manifest.entry].every(s => typeof s === "string" && /\.[jt]s$/i.test(s)))
    throw Error("В manifest.json укажите entry и файлы скриптов с расширением .ts или .js.");
  return parsePack({...manifest, source:[...helpers, manifest.entry].map(read).join("\n;\n")});
}
