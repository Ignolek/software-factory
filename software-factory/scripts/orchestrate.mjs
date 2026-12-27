import fs from 'node:fs'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {local,exists,create,json,shape,requireThat as need} from './project.mjs'
import {plan,registry,digest,text,id} from './planner.mjs'
import {analyze} from './improve.mjs'

const [command,approval,extra,...rest]=process.argv.slice(2)
function input(){
  const data=Buffer.alloc(65537)
  let n=0
  while(n<data.length){
    const size=fs.readSync(0,data,n,data.length-n,null)
    if(!size)break
    n+=size
  }
  need(n<data.length,'request too large')
  return JSON.parse(data.subarray(0,n).toString())
}
function journal(hash){
  const dir='.factory/v068/orchestration/'+hash
  let seq=0,previous=null,state
  const name=()=>dir+'/'+String(seq).padStart(4,'0')+'.json'
  if(exists(dir,true)){
    const names=fs.readdirSync(local(dir,false,true)).sort()
    need(names.length>0&&names.length<=256,'invalid journal')
    for(const entry of names){
      need(name()===dir+'/'+entry,'journal gap')
      const row=json(name())
      need(row.previous===previous&&row.state.hash===hash&&row.digest===digest([previous,row.state]),'journal changed')
      state=row.state
      previous=row.digest
      seq++
    }
  }
  return {state,head:()=>previous,save(s){
    need(seq<256,'journal full')
    const row={previous,state:s,digest:digest([previous,s])}
    need(Buffer.byteLength(JSON.stringify(row,null,2))<2097152,'state too large')
    create(name(),row)
    previous=row.digest
    seq++
  }}
}
function child(script,args,stdin,timeout){
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^NODE_OPTIONS$|^NODE_PATH$|^SF_/i.test(k)))
  return new Promise((resolve,reject)=>{
    const p=execFile(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),...args],
      {env,timeout,windowsHide:true,maxBuffer:1048576},(error,out)=>{
        if(error)return reject(Error(error.killed?'timeout':'worker failed'))
        try{resolve(JSON.parse(out))}catch{reject(Error('invalid report'))}
      })
    p.stdin.on('error',()=>{})
    p.stdin.end(stdin)
  })
}
const grouped=t=>['search','audit'].includes(t.kind)
async function execute(group,timeout){
  const t=group[0],start=performance.now()
  try{
    need(timeout>0,'timeout')
    if(grouped(t)){
      const payload={queries:group.filter(x=>x.kind==='search').map(x=>x.query),audit:group.some(x=>x.kind==='audit')}
      const r=await child('scan.mjs',[],JSON.stringify(payload),timeout)
      need(r.discovery&&r.results.length===payload.queries.length)
      let j=0
      for(const x of group)x.report=x.kind==='audit'?{discovery:r.discovery,audit:r.audit}:{discovery:r.discovery,inspect:r.results[j++]}
    }else{
      const r=await child('operator.mjs',[t.action],undefined,timeout)
      need(r.status==='ok'&&!r.failed?.length&&r.report,'partial report')
      t.report=r.report
    }
    for(const x of group)x.status='passed'
  }catch(e){
    for(const x of group){x.status='failed';x.reason=e.message}
  }
  for(const x of group)x.ms=Math.ceil(performance.now()-start)
}
function merge(tasks){
  const facts=new Map(),conflicts=[]
  for(const t of tasks){
    for(const [key,value] of Object.entries(t.result?.facts??{})){
      if(facts.has(key)&&facts.get(key)!==value)conflicts.push(key)
      else facts.set(key,value)
    }
  }
  for(const key of conflicts)facts.delete(key)
  return {facts:Object.fromEntries(facts),conflicts:[...new Set(conflicts)]}
}
async function schedule(s,log){
  const {tasks,budget:b,used:u}=s
  const start=performance.now(),prior=u.ms
  const elapsed=()=>prior+Math.ceil(performance.now()-start)
  while(elapsed()<b.ms&&u.calls<b.calls&&!merge(tasks).conflicts.length){
    const ready=tasks.filter(x=>x.status==='waiting'&&x.needs.every(k=>tasks.find(y=>y.id===k).status==='passed'))
    const groups=[]
    let active=tasks.filter(y=>y.status==='delegated').length
    let batch
    for(const x of ready){
      if(u.calls>=b.calls)break
      if(x.worker!=='operator'){
        if(active+groups.length>=b.parallel)continue
        if(u.tokens+x.tokens>b.tokens||u.cost+x.cost>b.cost)continue
        u.tokens+=x.tokens
        u.cost+=x.cost
        x.status='delegated'
        active++
      }else{
        if(groups.length+active>=b.parallel&&!(grouped(x)&&batch))continue
        if(grouped(x)){
          if(!batch){batch=[];groups.push(batch)}
          batch.push(x)
        }else groups.push([x])
        x.status='running'
      }
      x.attempts++
      u.calls++
    }
    if(!groups.length)break
    u.processes+=groups.length
    u.peak=Math.max(u.peak,groups.length)
    u.ms=elapsed()
    log.save(s)
    await Promise.all(groups.map(g=>execute(g,b.ms-elapsed())))
    u.ms=elapsed()
    log.save(s)
  }
  u.ms=elapsed()
  log.save(s)
}
function report(s,log){
  const {tasks,used,budget}=s
  const joined=merge(tasks)
  const failed=tasks.filter(t=>t.status==='failed').map(t=>t.id)
  const pending=tasks.filter(t=>t.status!=='passed').map(t=>t.id)
  const limit=used.ms>=budget.ms||tasks.some(t=>t.status==='waiting'&&
    (used.calls>=budget.calls||t.tokens+used.tokens>budget.tokens||t.cost+used.cost>budget.cost))
  const status=!pending.length&&!joined.conflicts.length&&used.ms<=budget.ms?'complete':'partial'
  const done=tasks.filter(t=>['passed','failed'].includes(t.status))
  const measurement=done.length?{run:'r'+s.hash.slice(0,32),suite:'orchestration',total:done.length,
    passed:done.length-failed.length,failed,ms:used.ms,cost:done.reduce((sum,t)=>sum+(t.result?.cost??0),0)}:null
  return {status,hash:s.hash,head:log.head(),tasks,used,budget,failed,pending,limit,...joined,
    measurement,metrics:measurement?analyze([measurement]):null,briefs:tasks.filter(t=>t.status==='delegated').map(t=>({
      task:t.id,worker:t.worker,goal:t.goal,doneWhen:t.doneWhen,allowedWrites:t.writes,
      inputs:t.needs.map(k=>({id:k,digest:digest(tasks.find(x=>x.id===k))})),tokens:t.tokens,cost:t.cost}))}
}
function accept(s,r){
  shape(r,['id','worker','evidence','facts','tokens','cost','head'])
  const t=s.tasks.find(x=>x.id===r.id)
  need(t?.status==='delegated'&&t.worker===r.worker&&text(r.evidence),'unexpected result')
  need(r.facts&&typeof r.facts==='object'&&!Array.isArray(r.facts)&&Object.keys(r.facts).length<=12)
  for(const [k,v] of Object.entries(r.facts))need(id(k)&&text(v))
  for(const k of ['tokens','cost']){
    need(Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=t[k],'over allocation')
    s.used[k]-=t[k]-r[k]
  }
  t.result=r
  t.status='passed'
}
async function main(){
  need(!rest.length)
  if(command==='registry'&&!approval)return {status:'ready',registry}
  const data=input(),receiving=['review','accept'].includes(command)
  if(receiving)shape(data,['request','result'])
  const p=plan(receiving?data.request:data)
  if(command==='plan'&&!approval)return p
  need(approval===p.hash&&['run','resume','continue','review','accept','retry','fallback'].includes(command),'review plan')
  const log=journal(p.hash)
  let s=log.state
  if(command==='run'){
    need(!s&&!extra,'existing run')
    s={hash:p.hash,budget:p.budget,tasks:p.tasks.map(t=>({...t,status:'waiting',attempts:0})),
      used:{ms:0,calls:0,processes:0,peak:0,tokens:0,cost:0}}
    log.save(s)
  }else{
    need(s,'missing run')
    if(command==='resume'&&!extra)return report(s,log)
    need(!s.tasks.some(t=>t.status==='running'),'interrupted worker requires review')
    if(command==='continue'){
      need(extra===log.head()&&s.tasks.some(t=>t.status==='waiting'&&
        t.needs.every(k=>s.tasks.find(x=>x.id===k).status==='passed')),'no resumable work')
      need(!merge(s.tasks).conflicts.length&&s.used.ms<s.budget.ms&&s.used.calls<s.budget.calls)
    }else if(receiving){
      need(data.result.head===log.head(),'stale result')
      accept(s,data.result)
      const receipt=digest([s.hash,data.result])
      if(command==='review'&&!extra)return {status:'review',receipt,...merge(s.tasks),result:data.result}
      need(command==='accept'&&extra===receipt,'review result')
    }else{
      const t=s.tasks.find(t=>t.id===extra)
      need(t&&t.attempts===1&&s.used.calls<s.budget.calls&&s.used.ms<s.budget.ms)
      if(command==='retry'){
        need(t.status==='failed'&&t.worker==='operator')
        t.previousFailure=t.reason
        delete t.reason
        t.status='waiting'
      }else{
        need(command==='fallback'&&t.status==='delegated'&&t.worker==='agent'&&!t.writes.length&&!t.tokens&&!t.cost)
        t.worker='codex'
        t.attempts++
        s.used.calls++
      }
    }
    if(command!=='continue')log.save(s)
  }
  await schedule(s,log)
  return report(s,log)
}
try{
  const result=await main()
  console.log(JSON.stringify(result))
  if(result.status==='partial')process.exitCode=1
}catch(e){
  console.log(JSON.stringify({status:'blocked',reason:e.message}))
  process.exitCode=2
}
