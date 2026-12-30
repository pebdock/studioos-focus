"use strict";
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process"),crypto=require("node:crypto");
const ROOT=process.cwd(),BASE="4e46755b47300522ebd62696981431fbe269c9ca",DIGEST="d9ccf2ba4d6533e6587f5d02c2319e739823bf42348118a8fd0a00a24e666319";
const git=(...args)=>cp.execFileSync("git",args,{cwd:ROOT,maxBuffer:8*1024*1024}).toString().trim();
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
function contract(base){
 const reviewed=base===BASE?{path:".github/ui-check/functional-r29.json",digest:DIGEST}:base==="fae9440b081078e3cc3e188c7e9398b6e313383c"?{path:".github/ui-check/functional-r30.json",digest:"8d60e348441353181629d612e704b13ae75ac901e8248ab20f2eb85c07d67952"}:null;
 if(!reviewed)return null;
 try{const p=path.join(ROOT,reviewed.path),data=fs.readFileSync(p);if(crypto.createHash("sha256").update(data).digest("hex")!==reviewed.digest)return null;
  const c=JSON.parse(data);if(c.schema!=="STUDIOOS_EXACT_FUNCTIONAL_REVIEW_V1"||c.base!==base)return null;
  const old=new Set(git("ls-tree","-r","--name-only",base).split("\n")),changed=git("diff","--name-only",base,"HEAD").split("\n").sort(),expected=[...Object.keys(c.files),...c.ci_support_paths].sort();
  if(JSON.stringify(changed)!==JSON.stringify(expected))return null;
  for(const [name,h] of Object.entries(c.files)){const p=path.join(ROOT,name),before=old.has(name)?git("rev-parse",base+":"+name):null;if(before!==h.old||!fs.statSync(p).isFile()||fs.lstatSync(p).isSymbolicLink()||blob(fs.readFileSync(p))!==h.new)return null}
  return c;
 }catch(e){return null}
}
module.exports={contract,blob};
