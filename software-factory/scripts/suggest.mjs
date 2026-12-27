// Advisory literal files only. No shell expansion, import resolution or content reads.
import path from 'node:path'
import {local,requireThat as need} from './project.mjs'

const nodeFiles=['package.json','package-lock.json','npm-shrinkwrap.json','yarn.lock','pnpm-lock.yaml','tsconfig.json']
const pythonFiles=['pyproject.toml','poetry.lock','uv.lock','Pipfile','Pipfile.lock','requirements.txt','setup.cfg']
const source=/\.(?:[cm]?[jt]sx?|pyi?|go|rs|java|cs|rb|css|html|ps1|sh)$/i
const privatePart=/(?:^\.|^(?:node_modules|vendor|dist|build|venv|__pycache__)$|(?:secret|credential|password|passwd|private[-_]?key|api[-_]?key|access[-_]?token|auth[-_]?token|id_rsa))/i
function checked(name) {
  need(typeof name==='string' && !path.isAbsolute(name) && !name.startsWith('-'))
  const file=name.replaceAll('\\','/').replace(/^(?:\.\/)+/,'')
  need(file.length && file.split('/').every(part=>part && !privatePart.test(part)))
  const base=path.posix.basename(file)
  need(source.test(base) || nodeFiles.includes(base) || pythonFiles.includes(base))
  local(file)
  return file
}

export function suggest(files,{automatic=false,executable=''}={}) {
  need(Array.isArray(files) && (automatic || (files.length>0 && files.length<=128)))
  const found=new Set()
  function optional(file) {
    try {found.add(checked(file))} catch { /* Missing or unreviewable. Never expand scope. */ }
  }
  if(automatic) {
    for(const arg of files.slice(0,128)) if(source.test(arg)) optional(arg)
  } else {
    for(const file of files) found.add(checked(file))
  }
  const runner=path.basename(executable).toLowerCase().replace(/\.exe$/,'')
  const candidates=[...found]
  if(/^(node|npm|pnpm|yarn|npx)$/.test(runner) ||
      candidates.some(f=>/\.[cm]?[jt]sx?$/i.test(f) || nodeFiles.includes(f))) nodeFiles.forEach(optional)
  if(/^(py|python([23](\.\d+)?)?)$/.test(runner) ||
      candidates.some(f=>/\.pyi?$/i.test(f) || pythonFiles.includes(f))) pythonFiles.forEach(optional)
  return [...found].sort()
}
