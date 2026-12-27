import fs from "node:fs"
import path from "node:path"
import {fileURLToPath} from "node:url"
const root=fileURLToPath(new URL("../",import.meta.url))
const out=path.join(root,".release","fitai-"+Date.now())
fs.mkdirSync(path.join(out,"api"),{recursive:true})
const copy=(source,dest=source)=>fs.cpSync(path.join(root,source),path.join(out,dest),{recursive:true,filter:s=>!/(^|[\\/])(__pycache__|\.env.*|\.git|\.review|node_modules|\.next|\.media|\.models)([\\/]|$)|\.pyc$/i.test(s)})
for(const item of ["src","public","package.json","package-lock.json","tsconfig.json","next.config.mjs","postcss.config.mjs"])copy("frontend/"+item,item)
for(const item of ["app","migrations","ecorche.meshopt.glb"])copy("backend/"+item)
copy("deployment/index.py","api/index.py")
const deps=fs.readFileSync(path.join(root,"backend/requirements.txt"),"utf8").split(/\r?\n/).filter(l=>l&&!/^(pytest|uvicorn|av|onnxruntime|tokenizers)/.test(l))
fs.writeFileSync(path.join(out,"requirements.txt"),deps.join("\n")+"\n")
fs.writeFileSync(path.join(out,".python-version"),"3.12\n")
fs.writeFileSync(path.join(out,".gitignore"),".vercel/\n.env*\n.next/\nnode_modules/\n__pycache__/\n")
fs.writeFileSync(path.join(out,"vercel.json"),JSON.stringify({framework:"nextjs",functions:{"api/index.py":{includeFiles:"backend/**",maxDuration:60}},rewrites:[{source:"/api/v1/:path*",destination:"/api/index?__fit_route=:path*"}]},null,2))
fs.writeFileSync(path.join(out,".vercelignore"),".env*\n**/__pycache__/**\n**/*.pyc\nnode_modules/\n.next/\n")
const files=fs.readdirSync(out,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
if(files.some(f=>f.name.startsWith('.env')||f.name.endsWith('.log')||f.name.endsWith('.pem')))throw Error("Unexpected sensitive file")
console.log(out,files.length)
