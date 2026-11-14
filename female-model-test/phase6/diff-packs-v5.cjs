const fs=require("fs");
const L=v=>JSON.parse(fs.readFileSync(`../output/pack-${v}/body-lite.json`,"utf8"));
const rm=JSON.parse(fs.readFileSync("../input/regionMap.json","utf8"));
const flat=m=>{const o=new Map();for(const p of m.parts)for(const x of p.meshes)o.set(x[0],{region:p.region,layer:p.layer,key:p.key,nv:x[2],nt:x[4]});return o;};
const M=L("male"),F=L("female-v5"),a=flat(M),b=flat(F);
const out=[];const log=s=>{console.log(s);out.push(s)};
log(`meshes male ${a.size} female ${b.size}`);
const onlyA=[...a.keys()].filter(k=>!b.has(k)),onlyB=[...b.keys()].filter(k=>!a.has(k));
log(`names only in male ${onlyA.length}, only in female ${onlyB.length}`);
let dReg=0,dLayer=0,dNv=0,dNt=0;const layerD=[],regD=[];
for(const [k,x] of a){const y=b.get(k);if(!y)continue;
 if(x.region!==y.region){dReg++;regD.push(`${k}: ${x.region} -> ${y.region}`);}
 if(x.layer!==y.layer){dLayer++;layerD.push(`${k}: ${x.layer} -> ${y.layer}`);}
 if(x.nv!==y.nv)dNv++; if(x.nt!==y.nt)dNt++;}
log(`REGION differences: ${dReg}`);regD.slice(0,20).forEach(s=>log("  "+s));
log(`layer (render-only exposure heuristic) differences: ${dLayer}`);layerD.slice(0,30).forEach(s=>log("  "+s));
log(`meshes whose decimated vertex count differs: ${dNv}, triangle count differs: ${dNt}`);
const unm=[...b.values()].filter(x=>x.region==="unmapped").length, unmA=[...a.values()].filter(x=>x.region==="unmapped").length;
log(`unmapped meshes: male ${unmA}, female ${unm}`);
const reg=m=>{const o={};for(const x of m.values())o[x.region]=(o[x.region]||0)+1;return o};
const ra=reg(a),rb=reg(b);const keys=new Set([...Object.keys(ra),...Object.keys(rb)]);
let cd=0;for(const k of keys)if(ra[k]!==rb[k])cd++;
log(`regions: male ${Object.keys(ra).length}, female ${Object.keys(rb).length}; per-region mesh-count differences: ${cd}`);
const pk=m=>m.parts.map(p=>p.key).sort().join("|");
log(`part keys (layer|region) identical sets: ${pk(M)===pk(F)}`);
log(`regionMap lookups consistent with packs: ${[...b].every(([k,x])=>(rm[k]||"unmapped")===x.region)}`);
fs.writeFileSync("../output/phase6-classifier-diff-v5.txt",out.join("\n")+"\n");
