import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

const hash = value => createHash('sha256').update(value).digest('hex')
const root = fs.realpathSync('.')
function localFile(name) {
  if (typeof name !== 'string' || !name.trim() || path.isAbsolute(name) ||
      name.includes(':') || name.split(/[\\/]/).includes('..')) throw Error('Expected project-relative input')
  const relative = path.relative(root,path.resolve(root,name))
  if (!relative || path.isAbsolute(relative) || relative.split(path.sep)[0] === '..')
    throw Error('Input outside project')
  let current = root
  for (const part of relative.split(path.sep)) {
    current = path.join(current,part)
    if (fs.lstatSync(current).isSymbolicLink()) throw Error('Linked input')
  }
  if (!fs.statSync(current).isFile()) throw Error('Expected regular input')
  return relative.split(path.sep).join('/')
}

export function declaration() {
  const {SF_INPUTS, SF_ENGINE, SF_EXPERIMENT} = process.env
  if ([SF_INPUTS,SF_ENGINE,SF_EXPERIMENT].every(v=>v===undefined)) return undefined
  const files = JSON.parse(SF_INPUTS || 'null')
  if (!Array.isArray(files) || !files.length || !SF_ENGINE?.trim() || !SF_EXPERIMENT?.trim())
    throw Error('Declare SF_INPUTS, SF_ENGINE and SF_EXPERIMENT together')
  return {files:[...new Set(files.map(localFile))].sort(),engine:SF_ENGINE,experiment:SF_EXPERIMENT}
}

// Bind the actual verified version, allowing edits between planning and verification.
export function evidence(id,scope) {
  if (!scope) return {}
  const inputs = scope.files.map(name=>[name,hash(fs.readFileSync(localFile(name)))])
  return {inputs,evidenceId:hash(JSON.stringify([id,inputs]))}
}
