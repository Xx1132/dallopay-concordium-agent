// EU AI Act Article 12 style record keeping: an append-only, SHA-256 hash-chained event log.
// Each entry commits to its predecessor; the Merkle root over all entry hashes and the head
// hash are what gets anchored on Concordium with a RegisterData transaction (see anchor.js).
// Entries never contain personal data: accounts, badges, hashes and verdicts only.
import { canonicalJson, sha256, sha256Hex, toHex, fromHex } from './util.js'

export const GENESIS = '0'.repeat(64)

export const entryHash = e => sha256Hex(canonicalJson({seq: e.seq, ts: e.ts, type: e.type, data: e.data, prev: e.prev}))

export async function merkleRoot(hashes) {
  if (!hashes.length) return GENESIS
  let level = hashes.map(fromHex)
  while (level.length > 1) {
    const next = []
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i], right = level[i + 1] ?? level[i]
      const both = new Uint8Array(65)
      both[0] = 1 // domain-separate interior nodes from leaves
      both.set(left, 1); both.set(right, 33)
      next.push(await sha256(both))
    }
    level = next
  }
  return toHex(level[0])
}

const node = async (left, right) => { const both = new Uint8Array(65); both[0] = 1; both.set(left, 1); both.set(right, 33); return sha256(both) }

/**
 * Inclusion proof of leaf `index` in the tree merkleRoot() builds over `hashes`: the sibling at each
 * level, bottom up. The last node of an odd level is paired with itself, as in merkleRoot().
 */
export async function merkleProof(hashes, index) {
  if (!Number.isInteger(index) || index < 0 || index >= hashes.length) throw Error('leaf index out of range')
  let level = hashes.map(fromHex), i = index
  const path = []
  while (level.length > 1) {
    const sibling = i % 2 ? level[i - 1] : (level[i + 1] ?? level[i])
    path.push({position: i % 2 ? 'left' : 'right', hash: toHex(sibling)})
    const next = []
    for (let k = 0; k < level.length; k += 2) next.push(await node(level[k], level[k + 1] ?? level[k]))
    level = next
    i = Math.floor(i / 2)
  }
  return path
}

/** Fold a leaf hash with its proof path; the result must equal the anchored Merkle root. */
export async function merkleFold(leafHex, path) {
  let acc = fromHex(leafHex)
  for (const step of path) acc = step.position === 'left' ? await node(fromHex(step.hash), acc) : await node(acc, fromHex(step.hash))
  return toHex(acc)
}

export function createAuditLog(store, {agent} = {}) {
  let queue = Promise.resolve()
  const rows = (from = 0, limit = 1e9) => store.sql.all('SELECT * FROM audit WHERE seq>? ORDER BY seq LIMIT ?', from, limit)
    .map(r => ({seq: Number(r.seq), ts: r.ts, type: r.type, data: JSON.parse(r.data), prev: r.prev, hash: r.hash}))
  const log = {
    /** Append one event. Serialized so concurrent requests can never fork the chain. */
    append(type, data) {
      const run = queue.then(async () => {
        const last = store.one('SELECT seq, hash FROM audit ORDER BY seq DESC LIMIT 1')
        const entry = {seq: last ? Number(last.seq) + 1 : 1, ts: new Date().toISOString(), type, data: {agent, ...data}, prev: last?.hash ?? GENESIS}
        entry.hash = await entryHash(entry)
        store.sql.all('INSERT INTO audit(seq,ts,type,data,prev,hash) VALUES (?,?,?,?,?,?)', entry.seq, entry.ts, entry.type, canonicalJson(entry.data), entry.prev, entry.hash)
        return entry
      })
      queue = run.catch(() => {})
      return run
    },
    entries: rows,
    async head() {
      const all = rows()
      return {seq: all.at(-1)?.seq ?? 0, head: all.at(-1)?.hash ?? GENESIS, merkle: await merkleRoot(all.map(e => e.hash)), count: all.length}
    },
    /** Recompute every hash and link. Returns the first broken sequence number, if any. */
    async verify(entries = rows()) {
      let prev = GENESIS
      for (const e of entries) {
        if (e.prev !== prev) return {valid: false, brokenAt: e.seq, reason: 'prev link mismatch'}
        if (await entryHash(e) !== e.hash) return {valid: false, brokenAt: e.seq, reason: 'entry hash mismatch'}
        prev = e.hash
      }
      return {valid: true, count: entries.length, head: prev, merkle: await merkleRoot(entries.map(e => e.hash))}
    }
  }
  return log
}
