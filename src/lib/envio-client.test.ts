import { afterEach, describe, expect, it, vi } from 'vitest'
import { queryEnvio } from '@/lib/envio-client'

describe('envio-client', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('posts requests to the same-origin proxy', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: { ping: true } })
    } as Response)

    await expect(queryEnvio<{ ping: boolean }>('{ ping }')).resolves.toEqual({ ping: true })
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/envio',
      expect.objectContaining({
        method: 'POST'
      })
    )
  })
})
