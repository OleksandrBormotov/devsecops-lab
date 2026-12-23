import {existsSync,readFileSync,readdirSync,lstatSync} from 'node:fs'
import {resolve,join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export function verify(directory){
  const root=resolve(directory)
  const home=readFileSync(join(root,'index.html'),'utf8')
  const links = new Set()
  for(const [,value] of home.matchAll(/(?:href|src)=["']([^"']+)["']/g)){
    const url=new URL(value,'https://portfolio.invalid/')
    if(url.origin!=='https://portfolio.invalid') continue
    links.add(url.pathname+url.hash)
    const file=resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''))
    assert(file.startsWith(root+sep)&&existsSync(file)&&lstatSync(file).isFile(),'Missing local asset: '+value)
  }
  for(const route of ['/cloudscope/','/cloudscope/#Scans','/tracepoint/index.html','/tracepoint/index.html#scan']){
    assert(links.has(route),'Missing project link: '+route)
  }
  // Supplemental guard for common private files. Not a substitute for an explicit release manifest.
  for(const name of readdirSync(root,{recursive:true})){
    assert(!lstatSync(join(root,name)).isSymbolicLink(),'Unexpected link: '+name)
    assert(!/(^|[\\/])(?:\.env[^\\/]*|\.git|\.aws|node_modules)(?:[\\/]|$)|\.(?:db|sqlite3?|log|tfstate(?:\.backup)?|tfvars|pem|key|zip|docx?|py|map)$/i.test(name),'Private file: '+name)
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  verify(process.argv[2]||'site')
  console.log('PASS: homepage assets, project links and private-file checks')
}
