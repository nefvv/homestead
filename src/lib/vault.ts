import { z } from 'zod'
import { parseImport, type Plan } from './finance'

const prefix = 'homestead:v1:'
const iterations = 600000
const vaultSchema = z.object({
  version: z.literal(1),
  salt: z.string().max(100),
  iv: z.string().max(100),
  ciphertext: z.string().max(4_000_000),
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

export async function saveVault(plan: Plan, session: Session) {
  const vault = await encryptPlan(plan, session)
  localStorage.setItem(prefix + session.username, JSON.stringify(vault))
}
