import { get, put } from '@vercel/blob'
import { randomBytes } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'

// Storage backend for the /api routes (the leading underscore keeps Vercel
// from treating this file as a route). Vercel Blob is used when
// BLOB_READ_WRITE_TOKEN is set, as it is on Vercel. Otherwise JSON files live
// under STORAGE_DIR (default /data), which is how the self-hosted Docker image
// runs. Files are written to a temp file first and renamed into place, so a
// crash or full disk never leaves a half-written vault behind.

function blobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

function localPath(pathname: string) {
  const base = path.resolve(process.env.STORAGE_DIR ?? '/data')
  const full = path.resolve(base, pathname)
  if (!full.startsWith(base + path.sep)) throw new Error('Storage path escapes STORAGE_DIR')
  return full
}

export async function readText(pathname: string): Promise<string | null> {
  if (blobConfigured()) {
    const result = await get(pathname, { access: 'private' })
    if (!result) return null
    return await new Response(result.stream).text()
  }
  try {
    return await readFile(localPath(pathname), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function writeText(pathname: string, body: string, contentType = 'application/json') {
  if (blobConfigured()) {
    await put(pathname, body, { access: 'private', allowOverwrite: true, contentType })
    return
  }
  const target = localPath(pathname)
  const dir = path.dirname(target)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const temp = `${target}.${randomBytes(6).toString('hex')}.tmp`
  try {
    const file = await open(temp, 'wx', 0o600)
    try {
      await file.writeFile(body, 'utf8')
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(temp, target)
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
  // Persist the rename itself, not just the file contents.
  const handle = await open(dir, 'r')
  try {
    await handle.sync()
  } finally {
    await handle.close()
  }
}
