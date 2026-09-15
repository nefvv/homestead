import { z } from 'zod'
import { parseImport, type Plan } from './finance'

const prefix = 'homestead:v1:'
const syncTokenKey = 'homestead:sync-token'
const iterations = 600000
const vaultSchema = z.object({
  version: z.literal(1),
  salt: z.string().max(100),
  iv: z.string().max(100),
  ciphertext: z.string().max(4_000_000),
  updatedAt: z.number().default(0),
})
export type Vault = z.infer<typeof vaultSchema>
export type Session = { username: string; key: CryptoKey; salt: string }

function encode(bytes: Uint8Array<ArrayBuffer>) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
}

function decode(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

export function normalizeUsername(username: string) {
  const normalized = username.trim().toLowerCase()
  if (!/^[a-z0-9_-]{3,32}$/.test(normalized))
    throw new Error('Use 3-32 letters, numbers, underscores, or hyphens for your username.')
  return normalized
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle)
    throw new Error('A secure HTTPS connection or localhost is required to unlock your vault.')
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptPlan(plan: Plan, session: Session): Promise<Vault> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    session.key,
    new TextEncoder().encode(JSON.stringify(plan)),
  )
  return {
    version: 1,
    salt: session.salt,
    iv: encode(iv),
    ciphertext: encode(new Uint8Array(ciphertext)),
    updatedAt: Date.now(),
  }
}

export async function createSession(username: string, password: string): Promise<Session> {
  const normalized = normalizeUsername(username)
  if (password.length < 12 || password.length > 256)
    throw new Error('Use a password between 12 and 256 characters.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { username: normalized, key: await deriveKey(password, salt), salt: encode(salt) }
}

export async function decryptVault(username: string, password: string, value: unknown) {
  const vault = vaultSchema.parse(value)
  const session = {
    username: normalizeUsername(username),
    key: await deriveKey(password, decode(vault.salt)),
    salt: vault.salt,
  }
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(vault.iv) },
      session.key,
      decode(vault.ciphertext),
    )
    return { session, plan: parseImport(new TextDecoder().decode(plaintext)) }
  } catch {
    throw new Error('Unable to unlock. Check your username and password, or the backup file.')
  }
}

export function readVault(username: string) {
  const value = localStorage.getItem(prefix + normalizeUsername(username))
  return value ? vaultSchema.parse(JSON.parse(value)) : null
}

function cacheVault(username: string, vault: Vault) {
  localStorage.setItem(prefix + normalizeUsername(username), JSON.stringify(vault))
}

export async function saveVault(plan: Plan, session: Session): Promise<{ synced: boolean }> {
  const vault = await encryptPlan(plan, session)
  cacheVault(session.username, vault)
  const token = getSyncToken()
  if (!token) return { synced: false }
  try {
    await pushVault(vault, session.username, token)
    return { synced: true }
  } catch {
    return { synced: false }
  }
}

// --- Cross-device sync -----------------------------------------------------
// The vault above is already an opaque, client-encrypted blob before it ever
// leaves this module. Syncing it just stores that same blob behind a small
// API (see /api/vault.ts) so another device can fetch it. The server never
// sees a password or a decrypted plan. Access to the API is gated by a
// shared token rather than per-user accounts, since this is meant for one
// person keeping their own vault in step across their own devices.

export function getSyncToken() {
  try {
    return localStorage.getItem(syncTokenKey) ?? ''
  } catch {
    return ''
  }
}

export function setSyncToken(token: string) {
  try {
    const trimmed = token.trim()
    if (trimmed) localStorage.setItem(syncTokenKey, trimmed)
    else localStorage.removeItem(syncTokenKey)
  } catch {
    // Storage unavailable (e.g. private browsing); sync stays off for this session.
  }
}

export async function pushVault(vault: Vault, username: string, token: string) {
  const response = await fetch(`/api/vault?username=${encodeURIComponent(username)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(vault),
  })
  if (!response.ok) throw new Error('Could not sync to the cloud right now.')
}

export async function pullVault(username: string, token: string): Promise<Vault | null> {
  const response = await fetch(`/api/vault?username=${encodeURIComponent(username)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Could not reach the sync server.')
  return vaultSchema.parse(await response.json())
}

/**
 * Returns the freshest known vault for a username: whichever of the local
 * copy and the synced copy has the newer `updatedAt`. When the sync fetch
 * wins, it is cached locally so this device stays current without needing
 * another round trip.
 */
export async function resolveVault(username: string): Promise<Vault | null> {
  const local = readVault(username)
  const token = getSyncToken()
  if (!token) return local
  let synced: Vault | null
  try {
    synced = await pullVault(username, token)
  } catch {
    return local
  }
  if (!synced) return local
  if (!local || synced.updatedAt > local.updatedAt) {
    cacheVault(username, synced)
    return synced
  }
  return local
}
