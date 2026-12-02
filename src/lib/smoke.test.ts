import { describe, expect, it, vi } from 'vitest'

describe('supabase client', () => {
  it('is created when env is set', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    const { supabase } = await import('./supabase')
    expect(supabase).toBeDefined()
  })
})
