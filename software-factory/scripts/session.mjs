import fs from 'node:fs'
import {hash,json,read,local,exists,shape,create,fingerprint,operator,requireThat} from './project.mjs'
import {evidence} from './evidence.mjs'

const text=x=>typeof x==='string' && x.trim().length>0
const digest=x=>hash(JSON.stringify(x))
const rules=()=>hash(exists('AGENTS.md')?read('AGENTS.md'):'')
function proof(file,goal) {
  requireThat(typeof file==='string' && /^\.factory\/checks\/[0-9a-f-]{36}\.json$/.test(file),'expected verify receipt')
  const r=json(file)
  requireThat(/^[a-f0-9]{64}$/.test(r.id),'invalid plan')
  const plan=json('.factory/checks/'+r.id+'.json')
  requireThat(plan.scope?.files?.length && plan.goal===goal && digest(plan)===r.id,'different goal or plan')
  if(r.status!=='passed' || r.exit!==0) return {status:'failed'}
  requireThat(digest(plan.scope.files)===digest(r.inputs.map(pair=>pair[0])),'scope mismatch')
  const changed=[]
  if(plan.rulesHash!==rules()) changed.push('AGENTS.md')
  for(const [name,sum] of r.inputs) {
    try { if(hash(fs.readFileSync(local(name)))!==sum) changed.push(name) }
    catch { changed.push(name) }
  }
  if(changed.length) return {status:'stale',changed}
  const current=evidence(r.id,plan.scope)
  requireThat(r.evidenceId===current.evidenceId && digest(r.inputs)===digest(current.inputs),'invalid evidence')
  return {status:'passed',evidenceId:r.evidenceId,time:r.time}
}

function progress(p) {
  shape(p,['discovery','requirements','spec','decision','roadmap','tasks'])
  requireThat([p.discovery,p.requirements,p.spec,p.decision,p.roadmap].every(text) &&
    Array.isArray(p.tasks) && p.tasks.length && p.tasks.length<=256,'missing project fields')
  const tasks=new Map()
  for(const t of p.tasks) {
    shape(t,['id','goal','doneWhen','needs','receipt','reopen'])
    requireThat([t.id,t.goal,t.doneWhen].every(text) && !tasks.has(t.id) &&
      Array.isArray(t.needs) && t.needs.every(text) && [true,false,undefined].includes(t.reopen))
    tasks.set(t.id,t)
  }
  const visiting=new Set(), results=new Map()
  function visit(id) {
    requireThat(tasks.has(id),'missing dependency: '+id)
    requireThat(!visiting.has(id),'cycle: '+id)
    if(results.has(id)) return results.get(id)
    visiting.add(id)
    const t=tasks.get(id)
    const waiting=t.needs.filter(k=>visit(k).status!=='passed')
    const result=waiting.length?{status:'waiting',waiting}:t.reopen?{status:'reopened'}:
      t.receipt?proof(t.receipt,JSON.stringify([t.goal,t.doneWhen])):{status:'open'}
    results.set(id,result)
    visiting.delete(id)
    return result
  }
  for(const id of tasks.keys()) visit(id)
  const done=[...results.values()].filter(r=>r.status==='passed').length
  return {status:done===tasks.size?'complete':'incomplete',done,total:tasks.size,tasks:Object.fromEntries(results)}
}

const dir='.factory/sessions'
function last() {
  const names=exists(dir,true)?fs.readdirSync(local(dir,false,true)).sort():[]
  let previous=null, record
  for(const [index,name] of names.entries()) {
    requireThat(name===String(index+1).padStart(8,'0')+'.json','session gap')
    record=json(dir+'/'+name)
    requireThat(record.previous===previous && digest(record.data)===record.digest,'session conflict: '+name)
    previous=digest(record)
  }
  return {previous,seq:names.length,data:record?.data}
}
export function session(action,args,a) {
  requireThat(args.length===(action==='resume'?0:1))
  if(action==='progress') return progress(json(args[0]))
  const {previous,seq,data}=last()
  if(action==='save') {
    const s=json(args[0])
    shape(s,['goal','stage','result','open','next','receipt','sources','reason'])
    requireThat([s.goal,s.stage,s.result,s.open,s.next,s.reason].every(text) &&
      Array.isArray(s.sources) && s.sources.length && s.sources.every(text),'incomplete checkpoint')
    const check=proof(s.receipt,s.goal)
    requireThat(check.status==='passed','cannot save '+check.status)
    const snapshot={...s,sources:s.sources.map(n=>[n,hash(fs.readFileSync(local(n)))]),check,
      adapter:fingerprint(a),handoff:operator('prepare-handoff'),git:operator('git-summary')}
    const file=dir+'/'+String(seq+1).padStart(8,'0')+'.json'
    create(file,{data:snapshot,digest:digest(snapshot),previous})
    return {status:'saved',file,check}
  }
  requireThat(data,'no saved session')
  const changed=data.sources.filter(([n,sum])=>!exists(n)||hash(fs.readFileSync(local(n)))!==sum).map(([n])=>n)
  if(data.adapter!==fingerprint(a)) changed.push('adapter, rules, machine or referenced files')
  const result=proof(data.receipt,data.goal)
  if(result.status!=='passed' || digest(result)!==digest(data.check)) changed.push(...(result.changed||[data.receipt]))
  return {status:changed.length?'stale':'ok',changed:[...new Set(changed)],seq,checkpoint:data}
}
