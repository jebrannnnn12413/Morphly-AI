import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL(".", import.meta.url));
const work = join(root, ".build");
const base = process.env.DEMO_BASE_PATH ?? "/Morphly-AI";
if (base !== "" && !/^\/[a-zA-Z0-9._-]+$/.test(base)) {
  throw Error("Use an empty path or a single GitHub Pages project path.");
}
mkdirSync(work, {recursive: true});
for (const dir of ["app", "lib", "public", "components"]) {
  rmSync(join(work,dir),{force:true,recursive:true});
  cpSync(join(root,"../frontend",dir),join(work,dir),{recursive:true});
}
for (const file of ["tsconfig.json","postcss.config.mjs","next-env.d.ts"]) {
  cpSync(join(root,"../frontend",file),join(work,file));
}
for (const file of ["package.json","package-lock.json","copy-assets.mjs"]) {
  cpSync(join(root,file),join(work,file));
}
cpSync(join(root,"overrides"),work,{recursive:true});
writeFileSync(join(work,"next.config.mjs"), "export default "+JSON.stringify({
  basePath:base,output:"export",images:{unoptimized:true},devIndicators:false
}));
for (const file of ["app/layout.tsx","components/Art.tsx","components/Landing.tsx","components/Studios.tsx","lib/local.ts","lib/App.tsx"]) {
  const dest=join(work,file);
  const source=readFileSync(dest,"utf8")
    .replace(/"\/(mark\.svg|Solar-pilot\.pdf|Algorithms-lecture\.txt|pdf\.worker\.min\.mjs|slides\.js)"/g,(_,name)=>JSON.stringify(base+"/"+name))
    .replace('history.pushState(null, "", "/" + hash)', 'history.pushState(null, "", location.pathname + hash)');
  writeFileSync(dest,source);
}
const npm = process.platform==="win32"?"npm.cmd":"npm";
for (const args of [["ci","--no-fund","--no-audit"],["run","build"]]) {
  execFileSync(npm,args,{cwd:work,stdio:"inherit",shell:process.platform==="win32",env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"}});
}
for (const path of ["index.html","mark.svg","pdf.worker.min.mjs","Solar-pilot.pdf","slides.js"]) {
  if(!existsSync(join(work,"out",path))) throw Error("Missing "+path);
}
writeFileSync(join(work,"out",".nojekyll"),"");
