import fs from 'node:fs'

// Recipes may only group these pre-existing, read-only actions.
// Nothing from a workspace is ever loaded as executable configuration.
const groups={git:['git','diff','commits'],workspace:['runtime','discovery','audit']}
function valid(name,actions){
  if (!Array.isArray(actions)||actions.length!==3||new Set(actions).size!==3)return false
  return Object.entries(groups).some(([group,allowed])=>
    name===group+'-summary' && actions.every(k=>allowed.includes(k)))
}
export function approved(){
  const data=JSON.parse(fs.readFileSync(new URL('./bundles.json',import.meta.url),'utf8'))
  if(!data||Array.isArray(data)||typeof data!=='object'||
     !Object.entries(data).every(([name,steps])=>valid(name,steps)))throw Error('Invalid recipe')
  return data
}
export function propose(){
  const bytes=Buffer.alloc(262145)
  let length=0
  while(length<bytes.length){
    const n=fs.readSync(0,bytes,length,bytes.length-length,null)
    if(!n)break
    length+=n
  }
  if(length===bytes.length)throw Error('Trace too long')
  const history=JSON.parse(bytes.subarray(0,length).toString())
  if(!Array.isArray(history)||history.length>2048)throw Error('Invalid trace')
  const scores=new Map()
  for(let i=0;i+2<history.length;i++){
    const steps=history.slice(i,i+3).map(e=>e?.status==='ok'?e.action:null)
    for(const group of Object.keys(groups)){
      const name=group+'-summary'
      if(!valid(name,steps))continue
      const key=steps.join(',')
      const row=scores.get(key)||{name,steps,count:0,next:0}
      if(i>=row.next){row.count++;row.next=i+3}
      scores.set(key,row)
    }
  }
  const current=approved()
  const best=[...scores.values()].filter(r=>r.count>=3 && !Object.hasOwn(current,r.name))
    .sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name))[0]
  return best?{proposal:{[best.name]:best.steps},observations:best.count,applied:false}:{proposal:null,applied:false}
}
