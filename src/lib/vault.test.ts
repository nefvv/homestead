import { describe, expect, it } from 'vitest'
import { emptyPlan } from './finance'
import { createSession, decryptVault, encryptPlan, normalizeUsername } from './vault'

describe('encrypted vault', () => {
  it('encrypts private data, uses fresh IVs, and unlocks with the correct password', async () => {
    const plan = emptyPlan()
    const session = await createSession('My_Name', 'test-only-long-password')
    const encrypted = await encryptPlan(plan, session)
    expect(JSON.stringify(encrypted)).not.toContain('My first home')
    expect((await encryptPlan(plan, session)).iv).not.toBe(encrypted.iv)
    const result = await decryptVault('My_Name', 'test-only-long-password', encrypted)
    expect(result.plan).toEqual(plan)
    expect(result.session.username).toBe('my_name')
    await expect(decryptVault('My_Name', 'wrong-password', encrypted)).rejects.toThrow(
      'Unable to unlock',
    )
    await expect(
      decryptVault('My_Name', 'test-only-long-password', {
        ...encrypted,
        ciphertext: encrypted.ciphertext.slice(8),
      }),
    ).rejects.toThrow()
  })
  it('requires a long password and a valid username', async () => {
    await expect(createSession('user', 'short')).rejects.toThrow('12')
    expect(() => normalizeUsername('bad name')).toThrow()
  })
})
