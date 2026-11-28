export interface ThemePalette {
  background:string; surface:string; raised:string; text:string; muted:string; accent:string; glow:string
}
const tokens = ["background","surface","raised","text","muted","accent","glow"] as const;
export function parsePalette(value:unknown):ThemePalette | undefined {
  if(value===undefined)return;
  if(!value || typeof value!=="object")throw Error("Ожидается палитра темы");
  const palette={} as ThemePalette;
  for(const key of tokens){
    const color=(value as Record<string,unknown>)[key];
    if(typeof color!=="string" || !/^#[a-f0-9]{6}$/i.test(color)) throw Error("Проверьте цвет темы: "+key);
    palette[key]=color;
  }
  return palette;
}
