// Writes openapi.json for generating native clients. test/openapi.test.ts fails when it's out of date.
import { api } from '../src/index'
import { openapi } from '../src/lib/openapi'

const path = new URL('../openapi.json', import.meta.url)
await Bun.write(path, JSON.stringify(await openapi(api), null, 2) + '\n')
console.log('Wrote', path.pathname)
