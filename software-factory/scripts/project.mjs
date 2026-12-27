import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const root = fs.realpathSync('.')
export const adapter = '.factory/adapter.json'
export const hash = data => createHash('sha256').update(data).digest('hex')
export function requireThat(ok, message='invalid declaration') {
  if (!ok) throw Error(message)
}
export function shape(value, keys) {
  requireThat(value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).every(k=>keys.includes(k)))
}
export function local(name, optional=false, directory=false) {
  requireThat(typeof name==='string' && name.length<=240,'invalid path')
  let current=root
  const parts=name.split('/')
  for(const [i,s] of parts.entries()) {
    requireThat(/^[a-zA-Z0-9._-]+$/.test(s) && !s.endsWith('.') &&
      !/^(con|prn|aux|nul|com\d|lpt\d|\.git)(\.|$)/i.test(s),'unsafe path')
    current=path.join(current,s)
    const stat=fs.lstatSync(current,{throwIfNoEntry:false})
    if(!stat && optional) continue
    requireThat(stat && !stat.isSymbolicLink() && fs.realpathSync(current)===current &&
      (i<parts.length-1 || directory ? stat.isDirectory() : stat.isFile() && stat.nlink===1 && stat.size<=2097152),
      'missing or unsafe: '+name)
  }
  return current
}
export const exists = (name,dir=false)=>fs.existsSync(local(name,true,dir))
export const read = name=>fs.readFileSync(local(name),'utf8')
export const json = name=>JSON.parse(read(name))
export function create(name,data) {
  const target=local(name,true)
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.writeFileSync(target,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
}
export function machine() {
  const file=process.env.SF_MACHINE
  if(!file) return {node:process.version}
  requireThat(path.isAbsolute(file),'absolute profile required')
  const profile=JSON.parse(fs.readFileSync(file,'utf8'))
  shape(profile,['version','python','scout'])
  requireThat(profile.version===1 && [true,false,undefined].includes(profile.scout))
  if(profile.python) {
    requireThat(typeof profile.python==='string' && path.isAbsolute(profile.python) &&
      fs.statSync(profile.python).isFile(),'invalid interpreter')
  }
  return {node:process.version,python:profile.python,scout:profile.scout===true}
}
export function validate(a) {
  shape(a,['version','state','decisions','test','context','library'])
  requireThat(a.version===1,'unsupported version')
  for(const k of ['state','decisions','library']) if(k in a) {
    requireThat(typeof a[k]==='string' && a[k].endsWith('.md'))
    local(a[k])
  }
  if('context' in a) {
    requireThat(a.context==='context.py')
    local(a.context)
  }
  if('test' in a) {
    shape(a.test,['kind','file'])
    const {file,kind}=a.test
    requireThat(typeof file==='string' && (kind==='node' ? /^tests?\/[\w.-]+\.test\.[cm]?js$/.test(file)
      : kind==='python' && /^tests?\/test_\w+\.py$/.test(file)),'unsupported test')
    local(file)
  }
  return a
}
export function fingerprint(a,action='status') {
  const names=[adapter,'AGENTS.md',a.test?.file,a.context,a.state,a.decisions,a.library].filter(Boolean)
  return hash(JSON.stringify([action,root,machine(),names.map(n=>[n,exists(n)?hash(fs.readFileSync(local(n))):null])]))
}
export function run(a,action,approval) {
  const m=machine()
  requireThat(approval===fingerprint(a,action),'review required')
  let command
  if(action==='test' && a.test) {
    const [dir,file]=a.test.file.split('/')
    command=a.test.kind==='node' ? [process.execPath,'--test',a.test.file] :
      [m.python,'-B','-X','utf8','-m','unittest','discover','-s',dir,'-p',file]
  } else if(action==='context' && a.context) command=[m.python,'-B','-X','utf8',a.context,'map']
  requireThat(command?.[0],'unsupported or missing runtime')
  const r=spawnSync(command[0],command.slice(1),{encoding:'utf8',timeout:120000,shell:false})
  return {status:r.status===0 && approval===fingerprint(a,action)?'passed':'failed',exit:r.status,
    stdout:r.stdout,stderr:r.stderr,error:r.error?.code}
}
export function operator(action) {
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('./operator.mjs',import.meta.url)),action],
    {encoding:'utf8',timeout:120000})
  const result=JSON.parse(r.stdout)
  requireThat(r.status===0 && result.status==='ok' && !result.failed?.length,'operator '+action+' '+JSON.stringify(result))
  return result.report
}
