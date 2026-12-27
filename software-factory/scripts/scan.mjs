import fs from 'node:fs'
import {scan} from './operator.mjs'
const {queries,audit}=JSON.parse(fs.readFileSync(0,'utf8'))
console.log(JSON.stringify(scan(queries,audit)))
