import {readFile,writeFile} from "node:fs/promises";
const [id,name,entry,output]=process.argv.slice(2);
if (!output || !/^[a-z][a-z0-9.-]{1,63}$/.test(id) || !name.trim()) {
  throw Error('Usage: node pack.mjs <plugin-id> <name> <entry.ts> <output.json>');
}
const source=await readFile(entry,"utf8");
await writeFile(output,JSON.stringify({apiVersion:1,id,name,source},null,2));
