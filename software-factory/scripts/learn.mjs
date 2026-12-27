import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {root, hash, local, requireThat as need} from './project.mjs'
import {analyze} from './improve.mjs'
import {evidence} from './evidence.mjs'

const modes=['Quick','Build','Research','Improve']
const runners=['node','python','other']
const catalog={
  missing:['Check the executable location and working directory before starting.',
    'Compare availability under the same runtime and a deliberately missing executable.'],
  denied:['Review file access and executable permissions without expanding privileges.',
    'Check one allowed fixture and one denied fixture under the same account.'],
  timeout:['Isolate the slow step and inspect receipts before considering another run.',
    'Measure elapsed time and verify that interruption cannot duplicate work.'],
  drift:['Check the declared inputs for concurrent writers or generated output.',
    'Compare a stable fixture with a controlled change during verification.'],
  unavailable:['Verify that the declared inputs remain readable throughout the check.',
    'Compare a stable fixture with a removed input.'],
  interrupted:['Reconcile prior effects before continuing an interrupted check.',
    'Use a disposable interruption case and check for duplicated effects.'],
  blocked:['Inspect the runner and environment before scheduling verification.',
    'Distinguish a runner failure from an application failure on a controlled fixture.'],
  failed:['Isolate the first failing assertion and preserve a minimal reproduction.',
    'Compare the failing fixture with a passing control. Confirm the same symptom before generalizing.']
}
const digest=x=>hash(JSON.stringify(x))
const hex=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
const checks='.factory/checks'
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.json$/
function runner(plan){
  const name=path.basename(plan.executable).toLowerCase().replace(/\.exe$/,'')
  return name==='node'?'node':/^(py|python([23](\.\d+)?)?)$/.test(name)?'python':'other'
}
function reason(r){
  if(r.status!=='blocked')return r.status
  const types=new Map([['ENOENT','missing'],['EACCES','denied'],['EPERM','denied'],
    ['ETIMEDOUT','timeout'],['INPUT_CHANGED','drift'],['INPUT_UNAVAILABLE','unavailable']])
  return types.get(r.reason)??(/^SIG[A-Z]+$/.test(r.reason)?'interrupted':'blocked')
}
function template(mode,engine,issue){
  need(modes.includes(mode) && runners.includes(engine) && Object.hasOwn(catalog,issue))
  const [lesson,check]=catalog[issue]
  return {version:1,mode,runner:engine,issue,lesson,check}
}
export function observation(record,run,ms){
  const event={version:1,run,ms,outcome:record.status,issue:reason(record)}
  return {...event,seal:digest([record,event])}
}

// Both reports consume the same verified observations. A reader never runs the plan.
export function readObservations(visit,folder=fs.existsSync(checks)?local(checks,false,true):null){
  const plans=new Map()
  const files=folder?fs.readdirSync(folder).filter(n=>uuid.test(n)).sort():[]
  need(files.length<=4096)
  let bytes=0,planBytes=0,legacy=0
  function load(name,plan=false){
    const file=path.join(folder,name+'.json'),stat=fs.lstatSync(file)
    need(stat.isFile() && stat.nlink===1 && stat.size<=2097152 && fs.realpathSync(file)===file)
    if(plan)need((planBytes+=stat.size)<=32*1024*1024)
    else need((bytes+=stat.size)<=32*1024*1024)
    return JSON.parse(fs.readFileSync(file,'utf8'))
  }
  for(const name of files){
    const {observation:o,...r}=load(name.slice(0,-5))
    if(o===undefined){legacy++;continue}
    need(hex(r.id) && o?.run===name.slice(0,-5) && Number.isSafeInteger(o.ms) && o.ms>=0)
    need(digest(o)===digest(observation(r,o.run,o.ms)))
    need(['passed','failed','blocked'].includes(r.status) && (r.status==='blocked' ||
      (Number.isSafeInteger(r.exit) && (r.status==='passed')===(r.exit===0))))
    if(!plans.has(r.id)){
      const plan=load(r.id,true)
      need(digest(plan)===r.id && modes.includes(plan.mode))
      plans.set(r.id,plan)
    }
    const plan=plans.get(r.id)
    if(plan.scope){
      need(Array.isArray(r.inputs) && hex(r.evidenceId) && digest([r.id,r.inputs])===r.evidenceId)
      need(r.inputs.every(pair=>Array.isArray(pair)&&pair.length===2&&hex(pair[1])))
      need(digest(r.inputs.map(pair=>pair[0]))===digest(plan.scope.files))
    }else need(r.inputs===undefined && r.evidenceId===undefined)
    visit(r,o,plan)
  }
  return legacy
}

// Keep strict evidence matching separate from advisory timelines.
function report(){
  const rows=[],groups=new Map(),plans=new Map()
  const counts={passed:0,failed:0,blocked:0}
  const legacy=readObservations((r,o,plan)=>{
    plans.set(r.id,plan)
    counts[r.status]++
    const key=digest([r.id,r.evidenceId??null])
    if(!groups.has(key))groups.set(key,{planId:r.id,evidenceId:r.evidenceId??null,successes:0,issues:new Map()})
    const group=groups.get(key)
    const ok=r.status==='passed'
    const code=digest([o.issue,r.exit,r.reason])
    if(ok)group.successes++
    else{
      if(!group.issues.has(code))group.issues.set(code,{issue:o.issue,examples:[]})
      const list=group.issues.get(code).examples
      if(list.length<2)list.push(o.run)
    }
    rows.push({run:o.run,suite:key,total:1,passed:ok?1:0,failed:ok?[]:[code],ms:o.ms})
  })
  const metrics=analyze(rows)
  const proposals=metrics.candidates.map(item=>{
    const [key,code]=item.key.split('/')
    const {planId,evidenceId,successes,issues}=groups.get(key)
    const {issue,examples}=issues.get(code)
    const plan=plans.get(planId)
    const lesson=template(plan.mode,runner(plan),issue)
    return {...lesson,digest:digest(lesson),symptom:code,count:item.count,affectedMs:item.affectedMs,
      successes,planId,evidenceId,examples,scope:evidenceId?'declared':'unversioned'}
  })
  return {status:'ok',runs:rows.length,legacy,counts,ms:metrics.ms,proposals}
}

// A trusted, separately designated, single-writer directory. Only finite templates cross projects.
function library(){
  const name=process.env.SF_LIBRARY
  need(name && path.isAbsolute(name))
  const dir=path.resolve(name)
  need(fs.realpathSync(dir)===dir && fs.statSync(dir).isDirectory())
  const outside=(a,b)=>{const rel=path.relative(a,b);return rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)}
  need(outside(root,dir) && outside(dir,root))
  const entries=fs.readdirSync(dir).sort()
  need(entries.length<=4096)
  const active=new Map()
  let previous=null,seq=0
  for(const name of entries){
    need(name===String(++seq).padStart(8,'0')+'.json')
    const file=path.join(dir,name),stat=fs.lstatSync(file)
    need(stat.isFile() && stat.nlink===1 && stat.size<=4096 && fs.realpathSync(file)===file)
    const raw=fs.readFileSync(file,'utf8')
    const {action,lesson}=JSON.parse(raw)
    const value=template(lesson.mode,lesson.runner,lesson.issue)
    const event={action,lesson:value,previous}
    need(['approve','revoke'].includes(action) && raw===JSON.stringify(event))
    const id=digest(value)
    need(active.has(id)===(action==='revoke'))
    if(action==='approve')active.set(id,value)
    else active.delete(id)
    previous=digest(event)
  }
  return {active,append(action,lesson){
    need(seq<4096)
    const file=path.join(dir,String(seq+1).padStart(8,'0')+'.json')
    fs.writeFileSync(file,JSON.stringify({action,lesson,previous}),{flag:'wx',mode:0o600})
  }}
}
function localHints(id,plan){
  const proposals=report().proposals.filter(p=>p.planId===id)
  if(!proposals.length)return []
  const current=evidence(id,plan.scope).evidenceId??null
  return proposals.filter(p=>p.evidenceId===current)
}
export function planning(id,plan){
  const hints=[],warnings=[]
  try{
    for(const p of localHints(id,plan))hints.push({source:'local',...p})
  }catch{warnings.push('local-unavailable')}
  if(process.env.SF_LIBRARY){
    try{
      for(const [key,value] of library().active){
        if(value.mode===plan.mode && value.runner===runner(plan))
          hints.push({source:'library',digest:key,...value})
      }
    }catch{warnings.push('library-unavailable')}
  }
  return {status:warnings.length?'partial':'ok',warnings,hints}
}
export function feedback(record){
  const {ms,outcome,issue,run}=record.observation
  const result={ms,outcome,issue,run}
  try{
    const proposals=report().proposals.filter(p=>p.planId===record.id &&
      p.evidenceId===(record.evidenceId??null) && p.symptom===digest([issue,record.exit,record.reason]))
    return {...result,status:'ok',proposals}
  }catch{return {...result,status:'partial',warnings:['local-unavailable'],proposals:[]}}
}
function main([action,key,...rest]){
  need(!rest.length)
  if(action==='report' && !key)return report()
  const db=library()
  if(action==='list' && !key)return {status:'ok',lessons:Array.from(db.active,([digest,lesson])=>({digest,...lesson}))}
  need(hex(key) && ['approve','revoke'].includes(action))
  if(action==='approve'){
    const p=report().proposals.find(x=>x.digest===key)
    need(p && !db.active.has(key))
    db.append(action,template(p.mode,p.runner,p.issue))
  }else{
    need(db.active.has(key))
    db.append(action,db.active.get(key))
  }
  return {status:'ok',action,digest:key}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(JSON.stringify(main(process.argv.slice(2))))}
  catch{console.log(JSON.stringify({status:'blocked',reason:'invalid operation, history, library or digest'}));process.exitCode=2}
}
