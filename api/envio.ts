type Response = {
  status: (code: number) => { json: (body: unknown) => unknown }
  setHeader: (name: string, value: string) => void
}

export default async function handler(req: { method?: string; body?: unknown }, res: Response) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const url = process.env.ENVIO_GRAPHQL_URL
  const password = process.env.ENVIO_PASSWORD
  if (!url || !password) return res.status(503).json({ error: 'Envio is not configured' })

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${password}` },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(55_000)
    })
    return res.status(response.status).json(await response.json())
  } catch (error) {
    console.error('Error proxying Envio request:', error)
    return res.status(502).json({ error: 'Envio is unavailable' })
  }
}
