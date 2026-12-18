// Smoke check for worker.ts routing and the api/ req/res shim. Run: bun scripts/check-worker.ts
import assert from 'node:assert/strict'
import worker from '../worker'

const ADDRESS = '0x00000000000000000000000000000000000000aA'
const HTML =
  '<meta property="og:image" content="https://og.yearn.fi/api/og/powerglove"><meta property="og:url" content="https://yearn-powerglove.vercel.app">'
const upstream: Request[] = []
const assets: string[] = []

process.env.YEARN_DATA_API_URL = 'https://data.example'
process.env.ENVIO_GRAPHQL_URL = 'https://envio.example/v1/graphql'
process.env.ENVIO_PASSWORD = 'pw'
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  upstream.push(new Request(input, init))
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'max-age=5' } })
}) as typeof fetch
const env = {
  ASSETS: {
    fetch: async (req: Request | URL) => {
      assets.push(new URL(req instanceof Request ? req.url : req).pathname)
      return new Response(HTML)
    }
  }
}
const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://pg.example${path}`, init), env)

let res = await call('/api/tvl?scope=a')
assert.equal(res.status, 200)
assert.equal(res.headers.get('cache-control'), 'max-age=5')
assert.equal(upstream.pop()?.url, 'https://data.example/api/tvl?scope=a')

res = await call('/api/yearn-data?__statsPath=/api/fees/stack')
assert.equal(res.status, 200)
assert.equal(upstream.pop()?.url, 'https://data.example/api/fees/stack')

res = await call('/api/tvl', { method: 'POST' })
assert.equal(res.status, 405)
assert.equal(res.headers.get('allow'), 'GET')

assert.equal((await call('/api/nope')).status, 404)
assert.equal((await call('/api/tvl/')).status, 404)

res = await call('/api/envio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"query":"{a}"}' })
assert.equal(res.status, 200)
const sent = upstream.pop()!
assert.equal(sent.url, 'https://envio.example/v1/graphql')
assert.equal(sent.headers.get('authorization'), 'Bearer pw')
assert.equal(await sent.text(), '{"query":"{a}"}')
assert.equal((await call('/api/envio')).status, 405)

res = await call('/api/yvusd/aprs?chainId=1')
assert.equal(res.status, 200)
assert.equal(res.headers.get('cache-control'), 'public, s-maxage=30, stale-while-revalidate=120')
assert.equal(upstream.pop()?.url, 'https://yvusd-api.yearn.fi/api/aprs?chainId=1')

res = await call(`/vaults/1/${ADDRESS}/`)
assert.equal(res.status, 200)
assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8')
const html = await res.text()
assert.ok(html.includes(`content="https://og.yearn.fi/api/og/powerglove/vault/1/${ADDRESS.toLowerCase()}"`))
assert.ok(html.includes(`content="https://yearn-powerglove.vercel.app/vaults/1/${ADDRESS}"`))
assert.equal(assets.pop(), '/')
assert.equal((await call(`/vaults/1/${ADDRESS}`, { method: 'POST' })).status, 405)

res = await call('/vaults/0/0x1')
assert.equal(res.status, 200)
assert.equal(assets.pop(), '/vaults/0/0x1')

console.log('worker check passed')
