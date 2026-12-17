const ENVIO_PROXY_PATH = '/api/envio'

const headers: Record<string, string> = {
  'Content-Type': 'application/json'
}

export async function queryEnvio<T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: { signal?: AbortSignal }
): Promise<T> {
  const response = await fetch(ENVIO_PROXY_PATH, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
    signal: options?.signal
  })

  if (!response.ok) {
    throw new Error(`Envio request failed: ${response.status} ${response.statusText}`)
  }

  const json = (await response.json()) as { data?: T; errors?: Array<{ message: string }> }

  if (json.errors && json.errors.length > 0) {
    throw new Error(`Envio GraphQL error: ${json.errors.map((e) => e.message).join(', ')}`)
  }

  return json.data as T
}
