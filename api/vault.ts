import { get, put } from '@vercel/blob'
import type { IncomingMessage, ServerResponse } from 'node:http'

// Node.js Serverless Function (Vercel zero-config `/api` route).
// Stores one opaque, client-encrypted vault blob per username so it can be
// read back on another device. This server never sees a password or a
// decrypted plan - only the same {version, salt, iv, ciphertext} shape
// already used for local storage and manual backups, plus an updatedAt
// timestamp used to pick the freshest copy when a device is offline.

interface VercelRequest extends IncomingMessage {
  method?: string
  query: Record<string, string | string[] | undefined>
  body?: unknown
}
type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse
  json(body: unknown): void
}

const MAX_BODY_BYTES = 4_500_000

function usernameFromQuery(query: VercelRequest['query']) {
  const raw = query.username
  const value = Array.isArray(raw) ? raw[0] : raw
  const normalized = (value ?? '').trim().toLowerCase()
  if (!/^[a-z0-9_-]{3,32}$/.test(normalized)) return null
  return normalized
}

function authorized(req: VercelRequest) {
  const expected = process.env.SYNC_TOKEN
  if (!expected) return false
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  return token.length > 0 && token === expected
}

function isVaultPayload(value: unknown): value is {
  version: 1
  salt: string
  iv: string
  ciphertext: string
  updatedAt: number
} {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    record.version === 1 &&
    typeof record.salt === 'string' &&
    record.salt.length <= 100 &&
    typeof record.iv === 'string' &&
    record.iv.length <= 100 &&
    typeof record.ciphertext === 'string' &&
    record.ciphertext.length <= 4_000_000 &&
    typeof record.updatedAt === 'number' &&
    Number.isFinite(record.updatedAt)
  )
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' })

  const username = usernameFromQuery(req.query)
  if (!username) return res.status(400).json({ error: 'Invalid or missing username' })
  const pathname = `vaults/${username}.json`

  if (req.method === 'GET') {
    try {
      const result = await get(pathname, { access: 'private' })
      if (!result) return res.status(404).json({ error: 'No synced vault for this username' })
      const text = await new Response(result.stream).text()
      res.setHeader('Content-Type', 'application/json')
      return res.status(200).end(text)
    } catch {
      return res.status(502).json({ error: 'Could not read the synced vault' })
    }
  }

  if (req.method === 'PUT') {
    const raw = typeof req.body === 'string' ? safeParse(req.body) : req.body
    if (!isVaultPayload(raw)) return res.status(400).json({ error: 'Malformed vault payload' })
    const body = JSON.stringify(raw)
    if (Buffer.byteLength(body) > MAX_BODY_BYTES)
      return res.status(413).json({ error: 'Vault payload too large' })
    try {
      await put(pathname, body, {
        access: 'private',
        contentType: 'application/json',
        allowOverwrite: true,
      })
      return res.status(200).json({ ok: true })
    } catch {
      return res.status(502).json({ error: 'Could not store the synced vault' })
    }
  }

  res.setHeader('Allow', 'GET, PUT')
  return res.status(405).json({ error: 'Method not allowed' })
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
