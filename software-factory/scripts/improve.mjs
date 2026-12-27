import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {local,create,json,shape,requireThat as check} from './project.mjs'

const label=x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x)
const amount=x=>Number.isFinite(x) && x>=0
const dir='.factory/v068/improve'
function valid(r) {
  shape(r,['run','suite','failed','total','passed','ms','cost'])
  check(label(r.run) && label(r.suite) && Array.isArray(r.failed) && r.failed.every(label)
    && new Set(r.failed).size===r.failed.length && Number.isSafeInteger(r.total) && r.total>0
    && r.passed===r.total-r.failed.length && r.passed>=0 && amount(r.ms)
    && (r.cost===undefined || amount(r.cost)),'invalid measurement')
  return r
}
export function analyze(rows) {
  const seen=new Set(), issues=new Map()
  let ms=0, failedRunMs=0, cost=0, total=0, passed=0
  for(const r of rows) {
    valid(r)
    check(!seen.has(r.run),'duplicate run')
    seen.add(r.run)
    ms+=r.ms
    total+=r.total
    passed+=r.passed
    cost=cost===null || r.cost===undefined?null:cost+r.cost
    if(r.failed.length) failedRunMs+=r.ms
    for(const id of r.failed) {
      const key=r.suite+'/'+id
      const item=issues.get(key)??{key,count:0,affectedMs:0}
      item.count++
      item.affectedMs+=r.ms
      issues.set(key,item)
    }
  }
  const ranked=[...issues.values()].sort((a,b)=>b.count-a.count || b.affectedMs-a.affectedMs || a.key.localeCompare(b.key))
  return {runs:seen.size,total,passed,ms,failedRunMs,cost,ranked,candidates:ranked.filter(x=>x.count>=2)}
}

// Only the reviewed recipe below can produce source. Events never supply code.
export function train(source,rows) {
  const keys=new Set(analyze(rows).candidates.map(x=>x.key))
  check(['preview','apply'].every(k=>keys.has('init/ambiguous-'+k)),'no supported recurrent issue')
  const anchor='    const current=validate(json(adapter))'
  check(source.split(anchor).length===2 && !source.includes('tests.length>1 && !current.test'),'unsupported source')
  return source.replace(anchor,anchor+'\n    if(tests.length>1 && !current.test) return {status:\'conflict\',current,tests}')
}

export function decide(rows,required,checks) {
  const metrics=analyze(rows)
  check(Array.isArray(required) && required.length && required.every(label))
  const ok=rows.length===4 && rows.every((r,i)=>r.suite===rows[0].suite && r.total===rows[0].total &&
    r.run===['A1','B1','B2','A2'][i] && (i===0 || i===3 ? required.every(k=>r.failed.includes(k)) : !r.failed.length))
  const gates=['frozen','regression','fresh','restore','package','engine']
  return {decision:ok && gates.every(k=>Object.hasOwn(checks,k) && checks[k]===true)?'propose':'retain',metrics}
}
function main([action,suite,...rest]) {
  check(!rest.length && label(suite))
  const folder=dir+'/'+suite
  if(action==='record') {
    const row=valid({...JSON.parse(fs.readFileSync(0,'utf8')),suite})
    const path=folder+'/'+row.run+'.json'
    create(path,row)
    return {path}
  }
  check(action==='rank')
  const rows=fs.readdirSync(local(folder,false,true)).sort().map(name=>{
    const row=json(folder+'/'+name)
    check(row.suite===suite && name===row.run+'.json')
    return row
  })
  return analyze(rows)
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)))) }
  catch(e) { console.log(JSON.stringify({status:'blocked',reason:e.message})); process.exitCode=2 }
}
