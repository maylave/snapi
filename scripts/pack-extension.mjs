import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,relative,isAbsolute,dirname} from "node:path";
import {zipSync} from "fflate";
const [folder,output]=process.argv.slice(2);
if(!folder || !output) throw Error("Usage: node scripts/pack-extension.mjs <folder> <output.zip>");
const manifest=await readFile(resolve(folder,"manifest.json"));
const {entry,scripts=[]}=JSON.parse(manifest);
const files={"manifest.json":manifest};
for(const name of [...scripts,...(entry?[entry]:[])]){
  const path=resolve(folder,name);
  if(relative(folder,path).startsWith("..") || isAbsolute(relative(folder,path))) throw Error("Invalid script path");
  files[name]=await readFile(path);
}
await mkdir(dirname(output),{recursive:true});
await writeFile(output,zipSync(files));
