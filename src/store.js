// One SQL schema for both runtimes. `sql` is an adapter with all(query, ...params) -> rows.
//  - Node:   node:sqlite DatabaseSync      (see sqliteAdapter)
//  - Worker: Durable Object storage.sql     (see durableObjectAdapter in worker.js)
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY, badge TEXT NOT NULL, token_id INTEGER NOT NULL, pay_to TEXT NOT NULL,
  amount TEXT NOT NULL, asset TEXT NOT NULL, decimals INTEGER NOT NULL, description TEXT,
  created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL,
  zk_session TEXT, payer TEXT, tx_hash TEXT UNIQUE, block TEXT, settled INTEGER
);
CREATE TABLE IF NOT EXISTS audit (
  seq INTEGER PRIMARY KEY, ts TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL,
  prev TEXT NOT NULL, hash TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS anchors (
  id INTEGER PRIMARY KEY AUTOINCREMENT, audit_seq INTEGER NOT NULL, head TEXT NOT NULL,
  merkle TEXT NOT NULL, payload_hex TEXT NOT NULL, tx_hash TEXT, status TEXT NOT NULL,
  block TEXT, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS zk_sessions (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL, request TEXT NOT NULL, request_anchor_tx TEXT,
  created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL, result TEXT,
  audit_anchor_tx TEXT
);
CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, n INTEGER NOT NULL, window INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL);
`

export function sqliteAdapter(db) {
  db.exec('PRAGMA busy_timeout=5000;')
  return {all: (q, ...p) => db.prepare(q).all(...p)}
}

export function createStore(sql) {
  for (const statement of SCHEMA.split(';').map(s => s.trim()).filter(Boolean)) sql.all(statement)
  // Added after the first deployment: existing Durable Object tables get the column here.
  try { sql.all('ALTER TABLE invoices ADD COLUMN buyer_badge INTEGER NOT NULL DEFAULT 0') } catch {}
  const one = (q, ...p) => sql.all(q, ...p)[0] ?? null
  return {
    sql, one,
    insertInvoice(i) {
      sql.all(`INSERT INTO invoices(id,badge,token_id,pay_to,amount,asset,decimals,description,created,expires,status,zk_session,buyer_badge)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, i.id, i.badge, i.tokenId, i.payTo, i.amount, i.asset, i.decimals, i.description ?? null, i.created, i.expires, 'OPEN', i.zkSession ?? null, i.buyerBadgeRequired ? 1 : 0)
      return this.invoice(i.id)
    },
    invoice(id) {
      const r = one('SELECT * FROM invoices WHERE id=?', id)
      return r && {
        id: r.id, badge: r.badge, tokenId: Number(r.token_id), payTo: r.pay_to, amount: r.amount, asset: r.asset,
        decimals: Number(r.decimals), description: r.description, created: Number(r.created), expires: Number(r.expires),
        status: r.status, zkSession: r.zk_session, buyerBadgeRequired: Number(r.buyer_badge ?? 0) === 1, payer: r.payer, txHash: r.tx_hash, block: r.block, settled: r.settled && Number(r.settled)
      }
    },
    recentInvoices(limit = 20) {
      return sql.all('SELECT id FROM invoices ORDER BY created DESC LIMIT ?', limit).map(r => this.invoice(r.id))
    },
    /** Atomic single-use settlement: only an OPEN invoice can become PAID, and a tx hash only once. */
    markPaid(id, {payer, txHash, block, settled}) {
      const rows = sql.all(`UPDATE invoices SET status='PAID', payer=?, tx_hash=?, block=?, settled=? WHERE id=? AND status='OPEN' RETURNING id`,
        payer, txHash, block, settled, id)
      return rows.length === 1
    },
    lockInvoice(id) {
      return sql.all(`UPDATE invoices SET status='SETTLING' WHERE id=? AND status='OPEN' RETURNING id`, id).length === 1
    },
    unlockInvoice(id) { sql.all(`UPDATE invoices SET status='OPEN' WHERE id=? AND status='SETTLING'`, id) },
    finishInvoice(id, {payer, txHash, block, settled}) {
      return sql.all(`UPDATE invoices SET status='PAID', payer=?, tx_hash=?, block=?, settled=? WHERE id=? AND status='SETTLING' RETURNING id`,
        payer, txHash, block, settled, id).length === 1
    },
    /** Fixed-window counter used for demo rate limits. */
    hit(key, windowSeconds, now = Math.floor(Date.now() / 1000)) {
      const window = now - (now % windowSeconds)
      const row = one('SELECT n, window FROM counters WHERE k=?', key)
      const n = row && Number(row.window) === window ? Number(row.n) + 1 : 1
      sql.all('INSERT INTO counters(k,n,window) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET n=excluded.n, window=excluded.window', key, n, window)
      return n
    }
  }
}
