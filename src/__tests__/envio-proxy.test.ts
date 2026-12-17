import { afterEach, expect, it, vi } from 'vitest'
import handler from '../../api/envio'

function response() {
  const json = vi.fn()
  return { json, status: vi.fn(() => ({ json })), setHeader: vi.fn() }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('forwards the GraphQL body with the server-side bearer password', async () => {
  vi.stubEnv('ENVIO_GRAPHQL_URL', 'https://envio.example/v1/graphql')
  vi.stubEnv('ENVIO_PASSWORD', 'server-secret')
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { ping: true } })))
  vi.stubGlobal('fetch', fetch)
  const res = response()
  const body = { query: '{ ping }', variables: { a: 1 } }
  await handler({ method: 'POST', body }, res)
  const [url, options] = fetch.mock.calls[0]
  expect(url).toBe('https://envio.example/v1/graphql')
  expect(options.headers.Authorization).toBe('Bearer server-secret')
  expect(options.body).toBe(JSON.stringify(body))
  expect(res.status).toHaveBeenCalledWith(200)
  expect(res.json).toHaveBeenCalledWith({ data: { ping: true } })
})

it.each([
  ['GET', 'https://envio.example/graphql', 'pw', 405],
  ['POST', '', 'pw', 503],
  ['POST', 'https://envio.example/graphql', '', 503]
])('rejects %s without upstream call (url=%j password=%j)', async (method, url, password, status) => {
  vi.stubEnv('ENVIO_GRAPHQL_URL', url)
  vi.stubEnv('ENVIO_PASSWORD', password)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const res = response()
  await handler({ method, body: {} }, res)
  expect(res.status).toHaveBeenCalledWith(status)
  expect(fetch).not.toHaveBeenCalled()
})
