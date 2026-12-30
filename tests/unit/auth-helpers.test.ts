import { describe, expect, it } from 'vitest'
import { safeNextPath } from '@/lib/auth'
import { buildCsp } from '@/lib/env'

describe('safeNextPath', () => {
  it.each(['/signals', '/signals?cursor=12', '/alerts'])('accepts %s', (value) => {
    expect(safeNextPath(value)).toBe(value)
  })

  it.each(['//evil.test', 'https://evil.test', '/\\evil.test', 'signals', '', null, undefined])(
    'rejects %s',
    (value) => {
      expect(safeNextPath(value)).toBe('/watch')
    },
  )

  it('rejects a scheme hidden after the leading slash', () => {
    expect(safeNextPath('/https://evil.test')).toBe('/watch')
  })
})

describe('buildCsp', () => {
  it('uses a nonce in production and allows no unsafe script source', () => {
    const csp = buildCsp('nonce-123', false)
    expect(csp).toContain("script-src 'self' 'nonce-nonce-123' 'strict-dynamic'")
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })

  it('allows eval only in development', () => {
    expect(buildCsp('n', true)).toContain("'unsafe-eval'")
  })
})
