import fs from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const [id,payload,modulePath] = process.argv.slice(2)
if (!id || payload === undefined || !modulePath) throw Error('Expected id, payload, adapter')
const hash = text => createHash('sha256').update(text).digest('hex')
const dir = '.factory/operations'
const file = dir+'/'+hash(id)+'.json'
const key = hash(JSON.stringify([id,payload,resolve(modulePath)]))
function save(status,artifact) {
  const temp = file+'.'+randomUUID()+'.tmp'
  fs.writeFileSync(temp, JSON.stringify({key,status,artifact}), {flag:'wx'})
  fs.renameSync(temp,file)
}
function accept(receipt) {
  if (receipt?.id !== id || receipt.payload !== payload ||
      typeof receipt.artifact !== 'string' || !receipt.artifact.trim()) {
    save('conflict')
    return {status:'conflict'}
  }
  save('done',receipt.artifact)
  return {status:'done',artifact:receipt.artifact}
}
async function run() {
  fs.mkdirSync(dir,{recursive:true})
  if (fs.existsSync(file)) {
    const prior = JSON.parse(fs.readFileSync(file,'utf8'))
    if (prior.key !== key || prior.status === 'conflict') return {status:'conflict'}
    if (prior.status === 'done' && typeof prior.artifact === 'string' && prior.artifact.trim())
      return {status:'done',artifact:prior.artifact}
    if (prior.status !== 'pending') return {status:'uncertain'}
    const adapter = await import(pathToFileURL(resolve(modulePath)).href)
    if (typeof adapter.lookup !== 'function') return {status:'uncertain'}
    const receipt = await adapter.lookup(id,payload)
    // Only an authoritative absence permits another attempt.
    if (receipt === undefined) return {status:'uncertain'}
    if (receipt !== null) return accept(receipt)
    return accept(await adapter.execute(id,payload))
  }
  const adapter = await import(pathToFileURL(resolve(modulePath)).href)
  fs.writeFileSync(file,JSON.stringify({key,status:'pending'}),{flag:'wx'})
  return accept(await adapter.execute(id,payload))
}
const result = await run().catch(() => ({status:'uncertain'}))
console.log(JSON.stringify(result))
process.exitCode = result.status === 'done' ? 0 : 2
