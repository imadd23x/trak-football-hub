import { describe, expect, it } from 'vitest'
import { defaultFormation } from '@/lib/season-plan-page'

describe('season plan pitch-ready page', () => {
  it('picks the default formation, the biggest format first, and none without a default', () => {
    expect(defaultFormation([{ id: 'a', isDefault: true, format: 7 }, { id: 'b', isDefault: true, format: 11 }, { id: 'c', isDefault: false, format: 11 }])?.id).toBe('b')
    expect(defaultFormation([{ id: 'c', isDefault: false, format: 11 }])).toBeNull()
  })
})
