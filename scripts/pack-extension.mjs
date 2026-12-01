import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve,relative,isAbsolute,dirname} from "node:path";
import {zipSync} from "fflate";
const [folder,output]=process.argv.slice(2);
if(!folder || !output) throw Error("Usage: node scripts/pack-extension.mjs <folder> <output.zip>");
const manifest=await readFile(resolve(folder,"manifest.json"));
const {entry,scripts=[],bundleEntry}=JSON.parse(manifest);
const files={"manifest.json":manifest};
for(const name of [...scripts,...(entry?[entry]:[])]){
  const path=resolve(folder,name);
  if(relative(folder,path).startsWith("..") || isAbsolute(relative(folder,path))) throw Error("Invalid script path");
  files[name]=await readFile(path);
}
if (entry && bundleEntry) {
  const {build}=await import("esbuild");
  const result=await build({entryPoints:[resolve(folder,entry)],bundle:true,write:false,format:"esm",minify:true,target:"es2022"});
  files[entry]=result.outputFiles[0].contents;
}
await mkdir(dirname(output),{recursive:true});
await writeFile(output,zipSync(files));
