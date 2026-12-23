import { createHash } from 'node:crypto'

// In-memory subset of the Workers R2 API for local tests only.
export class MockBucket {
  objects = new Map()

  async put(key, value, options) {
    const { onlyIf, sha256, httpMetadata } = options
    if (onlyIf?.get('If-None-Match') !== '*') throw Error('Missing create-only condition')
    if (this.objects.has(key)) return null
    const bytes = Buffer.from(value)
    const digest = createHash('sha256').update(bytes).digest()
    if (digest.toString('hex') !== sha256) throw Error('Checksum mismatch')
    const checksums = { sha256: Uint8Array.from(digest).buffer }
    this.objects.set(key, { size: bytes.length, checksums, httpMetadata, bytes })
    return this.head(key)
  }

  async head(key) {
    const entry = this.objects.get(key)
    if (!entry) return null
    const { size, checksums, httpMetadata } = entry
    return { size, checksums, httpMetadata }
  }

  async get(key, { range } = {}) {
    const info = await this.head(key)
    if (!info) return null
    let { bytes } = this.objects.get(key)
    if (range) {
      const offset = range.suffix ? Math.max(0, bytes.length - range.suffix) : range.offset
      if (offset >= bytes.length) throw Error('Invalid range (10039)')
      bytes = bytes.subarray(offset, range.length ? offset + range.length : undefined)
      info.range = { offset, length: bytes.length }
    }
    return { ...info, body: new Response(bytes).body }
  }
}
