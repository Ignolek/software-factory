import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'

const count = n => Number.isSafeInteger(n) && n >= 0
const label = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(s)
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const fields = ['input','cached','output','reasoning','total']
const counters = ['input_tokens','cached_input_tokens','output_tokens','reasoning_output_tokens','total_tokens']
const valid = a => a.every(count) && a[0]>=a[1] && a[2]>=a[3] && a[0]+a[2]===a[4]
const zero = () => fields.map(()=>0)
const unknown = {status:'unknown',comparable:false,uncached:null,knownUncached:null,cost:null,turns:[]}
function summary(a) {
  const [input,cached,output,reasoning,total]=a
  return {input,cached,uncached:input-cached,output,reasoning,total,cacheRate:input?cached/input:null,cost:null}
}

// A snapshot is recomputed from the beginning. No append, repair or replay.
async function report(source,events) {
  if(!label(source) || !events) return unknown
  const turns=[], seen=new Map()
  let prev=zero(), active=null, conflict=false, incomplete=false, broken=false
  function finish(ok,ms) {
    const {id,sum,samples,bad}=active
    const complete=ok && !bad && samples>0 && count(ms)
    const row={id,source,status:complete?'complete':'partial',ms:count(ms)?ms:null,samples,
      ...(complete?summary(sum):{uncached:null,cost:null,observed:samples?summary(sum):null})}
    if(seen.has(id)) {
      conflict=true
      seen.get(id).status='conflict'
    } else {
      turns.push(row)
      seen.set(id,row)
    }
    active=null
  }
  for await (const event of events) {
    if(event?.type==='broken') {broken=true;break}
    if(typeof event?.type!=='string') {broken=true;break}
    if(event.type!=='event_msg') continue
    const p=event.payload
    if(!p || typeof p.type!=='string') {broken=true;break}
    if(p.type==='task_started') {
      if(active) {finish(false);broken=true;break}
      if(!label(p.turn_id)) {broken=true;break}
      active={id:digest([source,p.turn_id]),samples:0,bad:false,sum:zero()}
    } else if(p.type==='token_count') {
      if(!active) {broken=true;break}
      const i=p.info
      const next=counters.map(k=>i?.total_token_usage?.[k])
      const last=counters.map(k=>i?.last_token_usage?.[k])
      if(!valid(next) || !valid(last) || i.last_usage_includes_reasoning===false ||
         (p.turn_id!=null && digest([source,p.turn_id])!==active.id) ||
         next.some((n,k)=>n-prev[k]!==last[k])) {
        active.bad=true
        if(valid(next)) prev=next
        continue
      }
      active.samples++
      active.sum=active.sum.map((n,k)=>n+last[k])
      prev=next
    } else if(['task_complete','turn_aborted'].includes(p.type)) {
      if(!active || digest([source,p.turn_id])!==active.id) {broken=true;break}
      finish(p.type==='task_complete',p.duration_ms)
    } else if(!['agent_message','agent_reasoning','user_message'].includes(p.type) &&
      /token|usage|task_|turn_/.test(p.type)) {broken=true;break}
  }
  if(active) finish(false)
  const completed=turns.filter(t=>t.status==='complete')
  incomplete=broken || completed.length!==turns.length
  const status=conflict?'conflict':!turns.length?'unknown':incomplete?'partial':'complete'
  return {source,status,turns,broken,completed:completed.length,cost:null}
}

function ledgerView(ledger) {
  if(!ledger) return null
  const read=n=>count(n)?n:null
  const limits=o=>({tokens:read(o?.tokens),cost:read(o?.cost)})
  return {schedulerMs:read(ledger.used?.ms),processes:read(ledger.used?.processes),
    calls:read(ledger.used?.calls),peak:read(ledger.used?.peak),limit:limits(ledger.budget),
    allocation:limits(ledger.used),declared:limits(ledger.measurement),measuredCost:null}
}

// Scopes are explicit assertions supplied by the coordinator, never inferred from cost.
export function task(job,shared=new Set()) {
  if(!label(job?.id) || !Array.isArray(job.parts) || !job.parts.length) return unknown
  const ids=new Set(), keys=new Set()
  const inclusive=job.parts.filter(p=>p?.scope==='inclusive')
  if(inclusive.length && (inclusive.length!==1 || inclusive[0].worker!=='coordinator' ||
      job.parts.some(p=>p!==inclusive[0] && p?.worker!=='agent'))) return {...unknown,status:'conflict'}
  let known=zero(), children=zero(), covered=0, measured=0, ambiguous=false
  for(const p of job.parts) {
    if(!label(p?.id) || ids.has(p.id) || !['agent','coordinator'].includes(p.worker))
      return {...unknown,status:'conflict'}
    ids.add(p.id)
    const t=p.turn
    if(p.shared===true || shared.has(t?.id) || !['disjoint','inclusive'].includes(p.scope)) ambiguous=true
    if(t==null) continue
    if(!label(t.id) || keys.has(t.id)) return {...unknown,status:'conflict'}
    keys.add(t.id)
    if(t.status==='conflict') return {...unknown,status:'conflict'}
    if(t.status!=='complete') continue
    const values=fields.map(k=>t[k])
    if(!valid(values) || t.uncached!==t.input-t.cached || !count(t.ms) ||
       t.cacheRate!==(t.input?t.cached/t.input:null) || t.cost!==null ||
       !label(t.source) || !count(t.samples) || !t.samples) return {...unknown,status:'conflict'}
    if(inclusive.length && p!==inclusive[0]) {
      children=children.map((n,k)=>n+values[k])
      continue
    }
    known=known.map((n,k)=>n+values[k])
    if(!valid(known)) return {...unknown,status:'conflict'}
    measured++
    covered+=inclusive.length?job.parts.length:1
  }
  if(inclusive.length && measured && (!valid(children) || children.some((n,k)=>n>known[k]) ||
     children[0]-children[1]>known[0]-known[1] || children[2]-children[3]>known[2]-known[3]))
    return {...unknown,status:'conflict'}
  const complete=!ambiguous && covered===job.parts.length
  const totals=measured && !ambiguous?summary(known):null
  return {id:job.id,status:complete?'complete':'partial',accepted:job.accepted===true,
    comparable:complete && job.accepted===true,covered:ambiguous?0:covered,required:job.parts.length,
    known:totals,knownUncached:totals?.uncached??null,uncached:complete?totals.uncached:null,
    cost:null,ledger:ledgerView(job.ledger)}
}

function batch(jobs) {
  if(!Array.isArray(jobs) || !jobs.length) return unknown
  const shared=new Set(),seen=new Set(),ids=new Set()
  for(const job of jobs) {
    if(ids.has(job.id)) return {...unknown,status:'conflict'}
    ids.add(job.id)
    for(const p of job.parts) if(p.turn) {
      if(seen.has(p.turn.id)) shared.add(p.turn.id)
      seen.add(p.turn.id)
    }
  }
  const results=jobs.map(j=>task(j,shared))
  return {status:results.every(r=>r.comparable)?'complete':'partial',results}
}

async function current() {
  const id=process.env.CODEX_THREAD_ID
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id??'')) return unknown
  const home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex')
  if(!path.isAbsolute(home)) return unknown
  const root=path.join(home,'sessions')
  const matches=fs.globSync('*/*/*/rollout-*-'+id+'.jsonl',{cwd:root})
  if(matches.length!==1) return unknown
  const file=path.join(root,matches[0])
  const stat=fs.lstatSync(file)
  if(!stat.isFile() || stat.nlink!==1 || fs.realpathSync(file)!==file || !stat.size) return unknown
  async function* lines() {
    const stream=fs.createReadStream(file,{encoding:'utf8',end:stat.size-1})
    try {
      for await(const line of createInterface({input:stream,crlfDelay:Infinity})) {
        try {yield JSON.parse(line)} catch {yield {type:'broken'};return}
      }
    } finally {stream.destroy()}
  }
  return report(digest(id),lines())
}

async function run(mode) {
  if(mode==='current') return current()
  const input=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
  if(mode==='report' && Array.isArray(input.events)) return report(input.source,input.events)
  if(mode==='task') return task(input)
  if(mode==='batch') return batch(input.jobs)
  if(mode==='ledger') return {status:'unknown',cost:null,ledger:ledgerView(input)}
  return unknown
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {console.log(JSON.stringify(await run(process.argv[2])))}
  catch {console.log(JSON.stringify(unknown));process.exitCode=2}
}
