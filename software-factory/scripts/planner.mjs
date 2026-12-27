import fs from 'node:fs'
import {root,hash,read,exists,shape,local,requireThat as need} from './project.mjs'

const ops={health:'project-health',discovery:'project-discovery',git:'git-summary',
  runtime:'runtime',audit:'workspace-audit',search:'code-inspection'}
const workers={architecture:'codex',integrate:'codex',conflict:'codex',classify:'codex',
  implement:'agent',review:'agent',document:'agent',judge:'judge'}
export const registry={
  operator:{mode:'local-read',actions:ops},
  codex:{mode:'handoff',skills:['architecture','integrate','conflict','classify','implement','review','document']},
  agent:{mode:'handoff',skills:['implement','review','document']},
  judge:{mode:'independent-handoff',skills:['judge']},
  scout:{mode:'disabled',reason:'no reviewed model connector'}
}
export const digest=x=>hash(JSON.stringify(x))
export const id=x=>typeof x==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(x)
export const text=x=>typeof x==='string' && x.trim() && x.length<=512 && !/[\x00-\x1f]/.test(x)
const bounds=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const overlaps=(x,y)=>x===y || x.startsWith(y+'/') || y.startsWith(x+'/')
function pathKey(name){
  need(text(name) && !name.split('/').some(s=>s.startsWith('.')),'invalid write')
  local(name,true)
  return name.toLowerCase()
}
function expand({goal,flow}){
  need(text(goal),'goal required')
  const analysis=[{id:'survey',kind:'discovery'},{id:'state',kind:'git'}]
  if(flow==='diagnose')return [...analysis,{id:'audit',kind:'audit'},{id:'runtime',kind:'runtime'}]
  need(flow==='delivery','unknown flow')
  return [...analysis,{id:'design',kind:'architecture',needs:['survey','state']},
    {id:'build',kind:'implement',needs:['design']},{id:'docs',kind:'document',needs:['design']},
    {id:'verify',kind:'review',needs:['build']},{id:'merge',kind:'integrate',needs:['verify','docs']},
    {id:'accept',kind:'judge',needs:['merge']}]
}
export function plan(p){
  shape(p,['goal','tasks','flow','budget','agents','ticket'])
  need(!('goal' in p)||text(p.goal))
  need(!('ticket' in p)||id(p.ticket))
  need(!('agents' in p)||typeof p.agents==='boolean')
  need(('tasks' in p)!==('flow' in p))
  const list='flow' in p?expand(p):p.tasks
  need(Array.isArray(list)&&list.length>0&&list.length<=32)
  if('budget' in p)shape(p.budget,['parallel','ms','calls','tokens','cost'])
  const budget={parallel:2,ms:30000,calls:32,tokens:0,cost:0,...p.budget}
  need(bounds(budget.parallel,1,4)&&bounds(budget.ms,1,120000)&&bounds(budget.calls,0,64)
    &&bounds(budget.tokens,0,10000000)&&bounds(budget.cost,0,100000000),'invalid budget')
  const seen=new Set(),writes=new Map()
  const tasks=list.map(t=>{
    shape(t,['id','kind','needs','query','writes','goal','doneWhen','risk','tokens','cost'])
    need(id(t.id)&&!seen.has(t.id)&&typeof t.kind==='string')
    seen.add(t.id)
    const {kind}=t, op=Object.hasOwn(ops,kind)
    need(op||Object.hasOwn(workers,kind),'unknown kind')
    need(kind==='search'?text(t.query)&&t.query.length<=80:!('query' in t))
    for(const k of ['goal','doneWhen'])need(!(k in t)||text(t[k]))
    const needs='needs' in t?t.needs.slice?.():[]
    need(Array.isArray(needs)&&needs.every(id)&&new Set(needs).size===needs.length)
    const paths='writes' in t?t.writes:[]
    need(Array.isArray(paths)&&paths.length<=16&&(!op||!paths.length))
    const keys=paths.map(pathKey)
    for(const [prior,other] of writes)
      if(keys.some(x=>other.some(y=>overlaps(x,y)))&&!needs.includes(prior))needs.push(prior)
    writes.set(t.id,keys)
    need([undefined,'normal','high'].includes(t.risk))
    let worker=op?'operator':workers[kind]
    if(worker==='agent'&&(p.agents===false||t.risk==='high'))worker='codex'
    const tokens='tokens' in t?t.tokens:0,cost='cost' in t?t.cost:0
    need(bounds(tokens,0,op?0:budget.tokens)&&bounds(cost,0,op?0:budget.cost),'over budget')
    return {...t,worker,needs,writes:paths,tokens,cost,action:op?ops[kind]:undefined,
      goal:t.goal??p.goal??kind,doneWhen:t.doneWhen??(op?'Operator ok with report':'Reviewed evidence and resolved findings')}
  })
  const resolved=new Set()
  while(resolved.size<tasks.length){
    const t=tasks.find(x=>!resolved.has(x.id)&&x.needs.every(k=>resolved.has(k)))
    need(t,'dependency cycle or missing task')
    resolved.add(t.id)
  }
  const sources=['planner.mjs','orchestrate.mjs','scan.mjs','operator.mjs','recipes.mjs','bundles.json','project.mjs','improve.mjs']
  const context=[root,process.version,...['AGENTS.md','.factory/adapter.json'].map(n=>exists(n)?hash(read(n)):null),
    ...sources.map(n=>hash(fs.readFileSync(new URL(n,import.meta.url))))]
  return {status:'planned',hash:digest([context,p,tasks,budget]),tasks,budget}
}
