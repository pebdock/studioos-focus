"use strict";
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process"),crypto=require("node:crypto");
const ROOT=process.cwd(),BASE="85819f2da1598bc3a5143ff784ea588bb79e47a2",DIGEST="04695e18643db918776d4b9cc3f1e9e01fffa373b157647c2c38a50aee04d913";
const git=(...args)=>cp.execFileSync("git",args,{cwd:ROOT,maxBuffer:8*1024*1024}).toString().trim();
const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
function contract(base){
 if(base!==BASE)return null;
 try{const p=path.join(ROOT,".github/ui-check/functional-r29.json"),data=fs.readFileSync(p);if(crypto.createHash("sha256").update(data).digest("hex")!==DIGEST)return null;
  const c=JSON.parse(data);if(c.schema!=="STUDIOOS_EXACT_FUNCTIONAL_REVIEW_V1"||c.base!==base)return null;
  const old=new Set(git("ls-tree","-r","--name-only",base).split("\n")),changed=git("diff","--name-only",base,"HEAD").split("\n").sort(),expected=[...Object.keys(c.files),...c.ci_support_paths].sort();
  if(JSON.stringify(changed)!==JSON.stringify(expected))return null;
  for(const [name,h] of Object.entries(c.files)){const p=path.join(ROOT,name),before=old.has(name)?git("rev-parse",base+":"+name):null;if(before!==h.old||!fs.statSync(p).isFile()||fs.lstatSync(p).isSymbolicLink()||blob(fs.readFileSync(p))!==h.new)return null}
  return c;
 }catch(e){return null}
}
module.exports={contract,blob};
