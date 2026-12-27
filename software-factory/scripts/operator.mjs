import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {propose, approved} from './recipes.mjs'
import {pathToFileURL} from 'node:url'

const root = fs.realpathSync('.')
const [action, ...args] = process.argv.slice(2)
const blocked = () => { throw Error('blocked') }
const need = condition => { if (!condition) blocked() }
const hash = data => createHash('sha256').update(data).digest('hex')
const paths = new Set()
let scanned = false
let truncated = false
const skip = /^(?:[.]|node_modules$|vendor$|coverage$|dist$|build$|target$|__pycache__$|venv$|secrets?$|credentials?)/i
const source = /\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|rb|md|ts|toml|css|html|sh|ps1)$/i
function inventory(){
  if (scanned) return
  let budget = 6000
  function visit(dir,depth){
    if (depth>8 || budget<=0) {truncated=true;return}
    const entries=fs.readdirSync(path.join(root,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))
    for (const e of entries){
      if (--budget<0){truncated=true;break}
      if (skip.test(e.name)||e.isSymbolicLink()||/[\x00-\x1f\\:]/.test(e.name)) continue
      const rel=dir?dir+'/'+e.name:e.name
      if(e.isDirectory()) visit(rel,depth+1)
      else if(e.isFile() && source.test(e.name)) paths.add(rel)
    }
  }
  visit('',0)
  scanned=true
}
function checked(file){
  need(typeof file==='string' && !/[\\:\x00-\x1f]/.test(file))
  let p=root
  for(const name of file.split('/')){
    need(name && !skip.test(name) && !/[. ]$/.test(name))
    p=path.join(p,name)
    need(!fs.lstatSync(p).isSymbolicLink())
  }
  const stat=fs.statSync(p)
  need(fs.realpathSync(p)===p && stat.isFile() && stat.nlink===1)
  return stat
}
const manifests=['package.json','pyproject.toml','Cargo.toml','go.mod','requirements.txt','pom.xml','Gemfile','composer.json','pnpm-lock.yaml','package-lock.json','uv.lock']
function discovery(){
  inventory()
  const counts=new Map()
  for (const f of paths){
    const ext=path.extname(f).toLowerCase()
    counts.set(ext,(counts.get(ext)||0)+1)
  }
  return {manifests:manifests.filter(n=>fs.existsSync(n)&&checked(n)),extensions:Object.fromEntries([...counts].sort((a,b)=>b[1]-a[1]).slice(0,12)),sourceFiles:paths.size,truncated}
}
function audit(stats){
  inventory()
  let bytes=0,files=0,excluded=0
  const dirs=new Map()
  for(const name of paths){
    let st
    try {st=stats?.get(name)??checked(name)} catch {excluded++;continue}
    const dir=name.includes('/')?name.split('/')[0]:'.'
    const d=dirs.get(dir)||{files:0,bytes:0}
    d.files++;d.bytes+=st.size;dirs.set(dir,d)
    bytes+=st.size;files++
  }
  return {files,bytes,excluded,truncated,largest:[...dirs].sort((a,b)=>b[1].bytes-a[1].bytes).slice(0,8)}
}
function inspect(){return scan([args[0]],false).results[0]}
// One read-only worker, one inventory and byte budget shared by all literals.
export function scan(queries,includeAudit){
  need(Array.isArray(queries) && queries.length<=32)
  for(const q of queries)need(typeof q==='string' && q.trim() && q.length<=80 && !/[\x00-\x1f]/.test(q))
  inventory()
  let bytes=0,excluded=0
  const stats=new Map(),results=queries.map(()=>({hits:0,matches:[]}))
  for(const name of paths){
    let st
    try {st=checked(name)} catch {excluded++;continue}
    if(includeAudit)stats.set(name,st)
    if(!queries.length)continue
    if(st.size>262144 || st.size+bytes>4000000){excluded++;continue}
    const data=fs.readFileSync(name,'utf8')
    bytes+=st.size
    data.split(/\r?\n/).forEach((line,i)=>{
      queries.forEach((q,j)=>{
        if(!line.includes(q))return
        const r=results[j]
        r.hits++
        if(r.matches.length<12)r.matches.push({path:name,line:i+1})
      })
    })
  }
  for(const r of results)Object.assign(r,{excluded,truncated:truncated||excluded>0||r.hits>r.matches.length})
  return {results,discovery:discovery(),audit:includeAudit?audit(stats):undefined}
}
function cmd(bin,argv,timeout=10000){
  const env={...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'}
  for(const name of Object.keys(env)) if (/^(NODE_OPTIONS|NODE_PATH|GIT_DIR|GIT_WORK_TREE|GIT_INDEX_FILE)$/i.test(name)) delete env[name]
  const r=spawnSync(bin,argv,{env,shell:false,windowsHide:true,encoding:'utf8',timeout,maxBuffer:2097152})
  if (r.error||r.signal||r.status===null) throw Error('unavailable')
  return r
}
function git(...argv){
  const r=cmd('git',['--no-pager','-c','core.fsmonitor=false','-c','core.untrackedCache=false',...argv])
  if(r.status!==0) throw Error('unavailable')
  return r.stdout
}
function status(){
  let tracked=0,untracked=0
  const rows=git('status','--porcelain=v1','--untracked-files=normal','--ignore-submodules=all','-z').split('\0')
  for(let i=0;i<rows.length;i++){
    if(!rows[i])continue
    if(rows[i].startsWith('??'))untracked++
    else tracked++
    if(/[RC]/.test(rows[i].slice(0,2)))i++
  }
  return {tracked,untracked}
}
function diff(){
  const count=(...extra)=>git('diff','--no-ext-diff','--no-textconv','--name-only','-z',...extra,'--').split('\0').filter(Boolean).length
  return {staged:count('--cached'),unstaged:count()}
}
function commits(){
  const head=cmd('git',['rev-parse','--verify','--quiet','HEAD'])
  if(head.status===1)return []
  if(head.status!==0)throw Error('unavailable')
  return git('log','--format=%h','--no-show-signature','-5','HEAD').trim().split(/\s+/)
}
function test(){
  const file=args[0]
  need(/(?:^|\/)[A-Za-z0-9._-]+[.]test[.](?:mjs|cjs|js)$/.test(file))
  need(!/[?*{}[\]]/.test(file))
  checked(file)
  const before=hash(fs.readFileSync(file))
  const r=cmd(process.execPath,['--test','--test-reporter=tap',path.resolve(file)],60000)
  const number=key=>Number(r.stdout.match(new RegExp('^# '+key+' ([0-9]+)','m'))?.[1]||0)
  const tests=number('tests'),passed=number('pass'),failed=number('fail')
  checked(file)
  const stable=before===hash(fs.readFileSync(file))
  return {ok:r.status===0 && tests>0 && passed>0 && failed===0 && stable,tests,passed,failed,skipped:number('skipped'),exit:r.status,stable,sha256:before}
}
function gpu(){
  const r=cmd('nvidia-smi',['--query-gpu=name,memory.free,memory.total','--format=csv,noheader,nounits'])
  if(r.status!==0)throw Error('unavailable')
  return r.stdout.trim().split(/\r?\n/).slice(0,4).map(s=>{
    const [name,free,total]=s.split(',')
    if(!(Number(total)>0 && Number(free)>=0 && Number(free)<=Number(total)))throw Error('unavailable')
    return {name,freeMiB:Number(free),totalMiB:Number(total)}
  })
}
const tools={git:status,diff,commits,discovery,audit,inspect,test,gpu,
  runtime:()=>({node:process.version,platform:process.platform,logicalCPU:os.cpus().length,freeMiB:Math.floor(os.freemem()/1048576)}),
  rules:()=>({present:fs.existsSync('AGENTS.md') && checked('AGENTS.md').size<=262144,sha256:fs.existsSync('AGENTS.md')?hash(fs.readFileSync('AGENTS.md')):null})}
const scenarios={
  'project-discovery':['runtime','discovery','rules'],
  'project-health':['runtime','discovery','git','diff'],
  'code-inspection':['discovery','inspect'],
  'test-and-report':['test'],
  'model-manager':['runtime','gpu'],
  'prepare-handoff':['rules','discovery','git','diff','commits'],
  'workspace-audit':['discovery','audit'],
  ...Object.fromEntries(['git','diff','commits','runtime','discovery','audit'].map(k=>[k,[k]])),
  ...approved()
}
function run(){
  need(args.length===Number(['code-inspection','test-and-report'].includes(action)))
  if(action==='list')return {status:'ok',report:scenarios}
  if(action==='learn')return {status:'ok',report:propose()}
  need(Object.hasOwn(scenarios,action))
  const report={},failed=[]
  for (const name of scenarios[action]){
    try {
      report[name]=tools[name]()
      if(report[name].ok===false)failed.push(name)
    } catch(e){
      if(e.message==='blocked'||['ENOENT','ENOTDIR'].includes(e.code))blocked()
      failed.push(name)
    }
  }
  return {status:failed.length?(failed.length===scenarios[action].length?'failed':'partial'):'ok',report,failed}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  let out
  try {out=run()}catch {out={status:'blocked',report:{}}}
  console.log(JSON.stringify(out))
  process.exitCode=out.status==='ok'?0:out.status==='blocked'?2:1
}
