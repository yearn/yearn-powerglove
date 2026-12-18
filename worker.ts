// Cloudflare Worker entry. Serves dist/ and runs the Vercel api/ handlers unchanged through a small
// req/res shim. Routing mirrors vercel.json rewrites; the SPA fallback is the assets not_found_handling.
import envio from './api/envio'
import vaultPage, { VAULT_PATH } from './api/vault-page'
import yearnData, { DATA_ROUTES } from './api/yearn-data'
import yvusdAprs from './api/yvusd/aprs'

type Env = { ASSETS: { fetch: (req: Request | URL) => Promise<Response> } }
type Handler = (req: any, res: any, ...rest: any[]) => unknown

const handlers: Record<string, Handler> = {
  '/api/envio': envio,
  '/api/vault-page': vaultPage,
  '/api/yearn-data': yearnData,
  '/api/yvusd/aprs': yvusdAprs
}

// Vercel's req.query: repeated keys become arrays.
function query(url: URL) {
  const out: Record<string, string | string[]> = {}
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key)
    out[key] = values.length > 1 ? values : values[0]
  }
  return out
}

async function run(handler: Handler, req: Request, url: URL, ...rest: unknown[]): Promise<Response> {
  let body: unknown
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = await req.text()
    if (req.headers.get('content-type')?.includes('application/json') && body) {
      try {
        body = JSON.parse(body as string)
      } catch {
        return new Response('Invalid JSON', { status: 400 })
      }
    }
  }
  let status = 200
  let out: Response | undefined
  const headers = new Headers()
  const res = {
    setHeader(name: string, value: string) {
      headers.set(name, value)
      return res
    },
    status(code: number) {
      status = code
      return res
    },
    json(value: unknown) {
      headers.set('content-type', 'application/json; charset=utf-8')
      return res.end(JSON.stringify(value))
    },
    writeHead(code: number, h: Record<string, string> = {}) {
      status = code
      for (const [k, v] of Object.entries(h)) headers.set(k, v)
      return res
    },
    end(chunk?: string) {
      out = new Response(chunk ?? null, { status, headers })
      return res
    }
  }
  await handler({ method: req.method, url: url.pathname + url.search, query: query(url), headers: req.headers, body }, res, ...rest)
  return out ?? new Response(null, { status: 500 })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname
    if (DATA_ROUTES.has(path)) {
      url.searchParams.set('__statsPath', path)
      url.pathname = '/api/yearn-data'
    }
    const vault = VAULT_PATH.exec(path)
    if (vault) {
      url.searchParams.set('chainId', vault[1])
      url.searchParams.set('address', vault[2])
      url.pathname = '/api/vault-page'
    }
    const handler = handlers[url.pathname]
    if (handler === vaultPage) return run(handler, req, url, async () => (await env.ASSETS.fetch(new URL('/', url))).text())
    if (handler) return run(handler, req, url)
    if (path.startsWith('/api/')) return new Response('Not Found', { status: 404 })
    return env.ASSETS.fetch(req)
  }
}
