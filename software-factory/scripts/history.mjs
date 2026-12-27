// Read-only views. Only fixed categories and numeric counts leave a project.
import fs from 'node:fs'
import path from 'node:path'
import {hash,root,requireThat as need} from './project.mjs'
import {readObservations} from './learn.mjs'

const testLike = name => /(^|[/\\])(?:tests?|__tests__)[/\\]|(^|[/\\])test_[^/\\]+\.py$|_test\.py$|\.(?:spec|test)\.[cm]?[jt]sx?$/i.test(name)
function difference(a,b) {
  if(!a.inputs || !b.inputs) return 'unknown'
  let tests=false, other=false
  for(const [i,[name,value]] of a.inputs.entries()) {
    if(value===b.inputs[i][1]) continue
    if(testLike(name)) tests=true
    else other=true
  }
  return tests ? (other?'mixed':'testOnly') : (other?'otherOnly':'unchanged')
}

function directory(dir) {
  // Check each component, including junctions and links that point back into the tree.
  const parsed=path.parse(dir)
  let current=parsed.root
  for(const part of dir.slice(current.length).split(path.sep).filter(Boolean)) {
    current=path.join(current,part)
    const stat=fs.lstatSync(current)
    need(stat.isDirectory() && !stat.isSymbolicLink() && fs.realpathSync(current)===current)
  }
  return dir
}

export function records(dir=root) {
  const rows=[]
  const folder=directory(path.join(dir,'.factory','checks'))
  const legacy=readObservations((r,o)=>{
    const end=Date.parse(r.time), start=end-o.ms
    need(typeof r.time==='string' && Number.isSafeInteger(start) &&
      new Date(end).toISOString()===r.time && start>=0)
    if(r.inputs) {
      const names=r.inputs.map(pair=>pair[0])
      need(names.length && new Set(names).size===names.length && names.every(n=>typeof n==='string' && n))
    }
    rows.push({plan:r.id,inputs:r.inputs,status:r.status,run:o.run,ms:o.ms,issue:o.issue,start,end})
  },folder)
  rows.sort((a,b)=>a.start-b.start || a.end-b.end || a.run.localeCompare(b.run))
  return {rows,legacy}
}

// Binary search the first start at or beyond this end (touching is excluded).
function before(rows,end) {
  let lo=0, hi=rows.length
  while(lo<hi) {
    const mid=(lo+hi)>>1
    if(rows[mid].start<end) lo=mid+1
    else hi=mid
  }
  return lo
}

// Sweep sorted starts and ends. Count each positive-length intersection once.
function timing(rows) {
  const positive=rows.filter(r=>r.ms>0)
  const ends=positive.map(r=>r.end).sort((a,b)=>a-b)
  let stopped=0, pairs=0
  const byPlan=new Map()
  for(const [i,r] of positive.entries()) {
    while(ends[stopped]<=r.start) stopped++
    pairs+=i-stopped
    r.peers=before(positive,r.end)-stopped-1
    const longest=byPlan.get(r.plan)
    if(longest && longest.end>r.start) {
      longest.ambiguous=r.ambiguous=true
    }
    if(!longest || longest.end<r.end) byPlan.set(r.plan,r)
  }
  // A zero-length sample within another attempt cannot establish their order.
  const last=new Map()
  for(const r of rows) {
    const prev=last.get(r.plan)
    if(prev && r.end<=prev.end && !r.ms) prev.ambiguous=r.ambiguous=true
    if(!prev || r.end>=prev.end) last.set(r.plan,r)
  }
  return pairs
}

function episodes(rows) {
  const pending=new Map(), result=[]
  function close(plan,success) {
    const failed=pending.get(plan)
    if(!failed) return
    const chain=success?[...failed,success]:failed
    const steps=chain.slice(1).map((next,i)=>difference(chain[i],next))
    result.push({status:success?'recovered':'open',failures:failed.length,
      change:success?steps.at(-1):null,steps,runs:chain.map(r=>r.run)})
    pending.delete(plan)
  }
  for(const r of rows) {
    if(r.ambiguous || r.status==='blocked') close(r.plan)
    else if(r.status==='passed') close(r.plan,r)
    else {
      if(!pending.has(r.plan)) pending.set(r.plan,[])
      pending.get(r.plan).push(r)
    }
  }
  for(const plan of pending.keys()) close(plan)
  return result
}

function blank() {
  return {runs:0,passed:0,failed:0,blocked:0,declared:0,legacy:0,ms:0,timeouts:0,
    timeoutMs:0,overlaps:0,ambiguous:0,recovered:0,testOnly:0,mixed:0,otherOnly:0,
    unchanged:0,unknown:0,open:0}
}
function checkTotals(t) {
  need(Object.values(t).every(Number.isSafeInteger))
  return t
}
function analyze({rows,legacy}) {
  const totals=blank()
  totals.runs=rows.length
  totals.legacy=legacy
  totals.overlaps=timing(rows)
  for(const r of rows) {
    totals[r.status]++
    totals.ms+=r.ms
    if(r.inputs) totals.declared++
    if(r.ambiguous) totals.ambiguous++
    if(r.issue==='timeout') {
      totals.timeouts++
      totals.timeoutMs+=r.ms
    }
  }
  const chains=episodes(rows)
  for(const e of chains) {
    totals[e.status]++
    if(e.change) totals[e.change]++
  }
  return {status:'ok',totals:checkTotals(totals),episodes:chains}
}

export function history() {
  const data=records()
  const view=analyze(data)
  // Run references stay in the local view. Never expose a command or log.
  const attention=data.rows.filter(r=>r.peers || r.ambiguous || r.issue==='timeout')
    .map(r=>({run:r.run,issue:r.issue,ms:r.ms,overlapping:r.peers||0,ambiguous:!!r.ambiguous}))
  const checks=[]
  if(view.totals.timeouts) checks.push('Inspect durable outputs and locate the slow step before considering a retry.')
  if(view.totals.overlaps) checks.push('Check competing workers, locks and timestamp precision. The intervals are estimates.')
  if(view.totals.testOnly || view.totals.mixed) checks.push('Recheck the original acceptance example and a failing control independently.')
  return {...view,attention,checks}
}

const templates=[
  ['testOnly','Review the changed test against the original acceptance example.',
    'Check both an intended behavior and a deliberately broken implementation.'],
  ['mixed','Review changes to the implementation and test expectations separately.',
    'Compare both revisions with an independent, unchanged acceptance example.'],
  ['timeout','Inspect existing effects and concurrent attempts before diagnosing a timeout.',
    'Use a disposable slow step and a fast control. Verify interruption cannot duplicate work.']
]
function drafts(projects) {
  const proposals=[]
  for(const [signal,lesson,check] of templates) {
    const key=signal==='timeout'?'timeouts':signal
    const supporting=projects.filter(p=>p[key]>0)
    if(supporting.length<2) continue
    const item={signal,lesson,check}
    const sum=k=>supporting.reduce((n,p)=>n+p[k],0)
    proposals.push({...item,digest:hash(JSON.stringify(item)),projects:supporting.length,
      support:sum(key),controls:sum('passed')})
  }
  return proposals
}

function normalize(name) {
  need(typeof name==='string' && path.isAbsolute(name) && !name.includes('\0'))
  if(process.platform==='win32') need(/^[a-z]:[\\/]/i.test(name) && !name.slice(2).includes(':'))
  need(!name.split(/[\\/]/).includes('..'))
  return path.resolve(name)
}
const outside=(a,b)=>{
  const rel=path.relative(a,b)
  return rel==='..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel)
}
export function portfolio(roots) {
  need(Array.isArray(roots) && roots.length>=1 && roots.length<=16)
  const dirs=roots.map(normalize)
  for(const [i,a] of dirs.entries()) for(const b of dirs.slice(i+1)) need(outside(a,b) && outside(b,a))
  const projects=[], totals=blank(), seen=new Set(), failed=[]
  for(const [i,dir] of dirs.entries()) {
    const slot=i+1
    try {
      const data=records(dir)
      need(!data.rows.some(r=>seen.has(r.run)))
      const t=analyze(data).totals
      for(const r of data.rows) seen.add(r.run)
      projects.push({slot,status:'ok',...t})
      for(const k of Object.keys(totals)) totals[k]+=t[k]
    } catch {
      projects.push({slot,status:'unavailable'})
      failed.push(slot)
    }
  }
  return {status:failed.length?'partial':'ok',projects,failed,totals:checkTotals(totals),
    proposals:failed.length?[]:drafts(projects)}
}
