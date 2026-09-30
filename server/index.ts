import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import vaultHandler from '../api/vault.js'

// Self-hosted entry point used by the Docker image. Serves the built app from
// STATIC_DIR with the same headers vercel.json sets, and runs the existing
// Vercel function for /api/vault behind a small adapter that provides the
// request/response helpers it relies on (req.query, req.body, res.status,
// res.json). Vercel itself never loads this file.

const PORT = Number(process.env.PORT ?? 3000)
const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? 'dist')
const MAX_REQUEST_BYTES = 5_000_000

// Keep in sync with vercel.json.
const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

class PayloadTooLarge extends Error {}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_REQUEST_BYTES) throw new PayloadTooLarge()
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL) {
  const query: Record<string, string | string[]> = {}
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key)
    query[key] = values.length === 1 ? values[0] : values
  }

  let body: unknown
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const text = await readBody(req)
    // Like Vercel: parse JSON bodies, fall back to the raw string.
    body = text
    if ((req.headers['content-type'] ?? '').includes('application/json')) {
      try {
        body = JSON.parse(text)
      } catch {
        body = text
      }
    }
  }

  type VercelResponse = ServerResponse & {
    status(code: number): VercelResponse
    json(value: unknown): void
  }
  const vercelReq = Object.assign(req, { query, body })
  const vercelRes = res as VercelResponse
  vercelRes.status = (code) => {
    res.statusCode = code
    return vercelRes
  }
  vercelRes.json = (value) => sendJson(res, res.statusCode, value)
  await vaultHandler(vercelReq, vercelRes)
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return sendJson(res, 405, { error: 'Method not allowed' })
  }

  let pathname: string
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    return sendJson(res, 400, { error: 'Bad request' })
  }
  if (pathname.endsWith('/')) pathname += 'index.html'
  const file = path.resolve(STATIC_DIR, '.' + pathname)
  if (!file.startsWith(STATIC_DIR + path.sep)) return sendJson(res, 404, { error: 'Not found' })

  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    return res.end('Not found')
  }

  res.setHeader('Content-Type', MIME_TYPES[path.extname(file)] ?? 'application/octet-stream')
  res.setHeader('Content-Length', info.size)
  // Vite fingerprints everything under /assets/; the HTML must never be cached.
  if (pathname.startsWith('/assets/'))
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  else if (url.pathname === '/' || file.endsWith('.html'))
    res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
}

const server = createServer(async (req, res) => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
  const url = new URL(req.url ?? '/', 'http://localhost')
  try {
    if (url.pathname === '/healthz') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      return res.end('ok')
    }
    if (url.pathname === '/api/vault') return await handleApi(req, res, url)
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' })
    return await serveStatic(req, res, url)
  } catch (error) {
    if (error instanceof PayloadTooLarge) return sendJson(res, 413, { error: 'Payload too large' })
    console.error(error)
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error' })
    else res.destroy()
  }
})

server.listen(PORT, () => {
  console.log(`prr listening on :${PORT}, static files from ${STATIC_DIR}`)
})

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
