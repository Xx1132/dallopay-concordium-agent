// Six-slide pitch deck for judges at /deck. Static HTML; every transaction link points at a testnet
// transaction listed in README.md. Arrow keys / PageUp / PageDown move between slides; printing gives
// one slide per landscape page (docs/pitch-deck.pdf is printed from this page).
import { svg, FAVICON } from './brand.js'
const TX = 'https://ccdexplorer.io/testnet/transaction/'
// Transactions of December 8, 2026 (README "Cross-chain, ecosystem and post-quantum").
const SETTLE = {source: '567858eb76d4b0edfe26f1de9fde1b264ed8f7d917f300780f8bffcbb24e88be', zk: 'dea7f1ff346fba9b43b2d60963d683a181fff0bd8c6f9acebc873d045360c53e', base: '0xf9f0e7b6e9b0f488a7c9170d57a17e26e0e6d0ec4ff97b29808542c0f559fb7a', sol: '4MWnix4Db8Kinc2A83bjiYr8hCRrAFiHMWyfokQF98Jsg8bvY2PD1uPGrt7PQzf1X32Vg8SbAzP8AN2VnGPBPRes', token: '0x3b00e7e43ab26a6a6d3e1425dcc5a5f2fbdc428a'}
const sol = (sig, label) => `<a href="https://explorer.solana.com/tx/${sig}?cluster=devnet">${label} <code>${sig.slice(0, 8)}…</code></a>`
const base = (hash, label) => `<a href="https://sepolia.basescan.org/tx/${hash}">${label} <code>${hash.slice(0, 10)}…</code></a>`
const PQ = {key: 'ecd22d601ae361c59608fba5e0e6fce240827de64d35b72caafa58531d883b35', anchor: '41bfe3e7bf0a30c0d5431f22bfa1722bb1a6ec4e8ae27effc5f2b76b54887926'}
const INTEROP = {cleartopay: '6b5f7841a95a8acebb9a9ffd76d4ce3679249d4c77360a419eb81a924d9a4447', mainsmarker: '65c58e26195e6399bea6b3d34c5c2d160ee7ee5cadfdc1bd5308ac48b32845bc', oraclescout: 'fef1723a32d0e2247e90bbe0eb89ac7fdac30bd09c23fb12c956712344642e79'}
const tx = (hash, label) => `<a href="${TX}${hash}">${label} <code>${hash.slice(0, 8)}…</code></a>`

export function renderDeck({publicUrl}) {
  const live = publicUrl.replace(/\/$/, '')
  const slides = [
    {kicker: '1 · Problem', title: 'AI agents are starting to pay each other. Who is on the other side?', body: `
      <div class="cols"><div>
        <p class="lead">An agent that pays or gets paid must know, <b>before money moves</b>: is the merchant who its badge says, does the receiving address belong to it on every chain, and is the payment the one the invoice asked for?</p>
        <div class="card">
        <p><a href="https://dallopay.com">DalloPay</a> moves stablecoins on Base and Solana. This agent puts <b>Concordium identity in front of those payments</b>:</p>
        <ul><li>x402 payments, payer fee <b>0 CCD</b></li><li>a guard that refuses before a transaction exists, on our invoices and on <b>other teams'</b> sellers</li><li>settlement <b>only</b> to the CIS-8-bound Base / Solana wallet, after a ZK age proof</li><li>anchored audit log, <b>post-quantum</b> receipts (ML-DSA-65)</li></ul></div>
      </div><figure class="shot"><a href="${live}/"><img src="${live}/demo-hero.jpg" alt="The live demo: hero, four results, one main action, five tabs"></a><figcaption>The live demo: one button runs the whole chain in about 45 seconds. Test networks only.</figcaption></figure></div>`},
    {kicker: '2 · Payment flow', title: 'Identity-gated: pay on Concordium, settle on Solana / Base', body: `
      <ol class="flow">
        <li><b>Invoice</b><span>Guard: CIS-8004 badge from the official registry &lt;12802,0&gt;, Active, card SHA-256 = on-chain hash, payTo = badge owner</span></li>
        <li><b>HTTP 402</b><span>PAYMENT-REQUIRED (x402 v2, scheme exact, CCD or a PLT), facilitator named as fee payer</span></li>
        <li><b>Payer signs</b><span>a V1 transaction as <i>sender only</i>; buyer mandate checked before signing</span></li>
        <li><b>Facilitator</b><span>official @x402/concordium rules, guard again, adds the sponsor signature, submits, waits for finality</span></li>
        <li><b>Cross-check</b><span>wallet-proxy and the node's TokenTransfer event must agree on sender, recipient, amount, token</span></li>
        <li><b>Settle cross-chain</b><span>badges, ZK proof and CIS-8 re-checked; live quote; real Base Sepolia settlement, memo = Concordium tx; ML-DSA-65 receipt</span></li>
      </ol>
      <div class="cols"><div class="card"><h3>Refused before any transaction</h3><p>payTo ≠ badge owner → 403 · revoked badge → 403 · foreign registry → 403 · ≥ 100 CCD without ZK proof → 403 · settlement without ZK proof or buyer badge → 403</p><p><b>Anti-replay paywall:</b> a payment that already settled an invoice → 402 <code>payment_replayed</code> · wrong recipient → 402 <code>payment_wrong_recipient</code> · one unit short → 402 <code>payment_insufficient_amount</code> (BigInt)</p></div>
      <div class="card"><h3>On chain</h3><p>${tx('3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60', '0.01 CCD, payer fee 0')}<br>${tx('08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9', '0.5 EUDemo (PLT), payer fee 0')}<br>${tx(SETTLE.source, '0.25 EUDemo by #2008 after a ZK proof')}<br>${base(SETTLE.base, '→ settled on Base Sepolia')} · ${sol(SETTLE.sol, 'Solana devnet')}</p><p class="muted">One click on the live demo. The Base contract settles a payment once; source verified.</p></div></div>`},
    {kicker: '3 · Registry and the ecosystem', title: 'CIS-8004 and CIS-8, and a guard that works on other teams’ agents too', body: `
      <div class="cols"><div class="card"><h3>CIS-8004 badge #1776</h3><p>Resolved live through Concordium's hosted Agent Registry MCP and indexer on every check; the agent card is fetched and re-hashed. The official <code>badge-check</code> reports every check true.</p><p>${tx('d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0', 'setAgentURI → deployed card')}</p></div>
      <div class="card"><h3>CIS-8 External Key Registry &lt;12801,0&gt;</h3><p>DalloPay's Base (secp256k1) and Solana (ed25519) settlement keys are registered under the badge owner; <code>owner_of_key</code> must return that owner before DalloPay settles off-Concordium.</p><p>${tx('d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec', 'Base key')}<br>${tx('af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced', 'Solana key')}</p></div>
      <div class="card"><h3>Ecosystem interop</h3><p>Buyer #1981 ran its guard on <b>10 live x402 sellers from other teams</b>: payTo must be the wallet of the agent the seller's own card names. <b>3 paid</b>, <b>6 refused before signing</b>, 1 asked for a buyer proof.</p><p>${tx(INTEROP.cleartopay, 'Clear to Pay #1287')}<br>${tx(INTEROP.mainsmarker, 'MainsMarker #990')}<br>${tx(INTEROP.oraclescout, 'Oracle Scout #1253')}</p><p><b>Production, mainnet badge:</b> our open-source <code>x402-guard</code> verified x402 Doctor (#5120, registry &lt;10082,0&gt;): card bytes = on-chain hash, Base payTo = its CIS-8 key. Its own payee check of DalloPay: pass.</p><p class="muted">Seller #1776 and buyer #1981 also check each other: ${tx('6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e', 'both checks')} · MCP <code>/mcp</code> (14 tools)</p></div></div>`},
    {kicker: '4 · Identity and accountability', title: 'Zero-knowledge 18+ proof, an Article 12 log signed post-quantum, a kill switch', body: `
      <div class="cols"><div class="card"><h3>Concordium ID · Verify &amp; Access</h3><p>Invoices of 100 CCD or more need a proof of age ≥ 18. The VerificationRequestV1 is anchored, the VerifiablePresentationV1 is verified against chain, and only the audit-record hash is anchored. No attribute is revealed or stored.</p><p>${tx('712e94e55e256258663ca409f4193f315cc0f802e7d08e1674854611d5166ff8', 'proof verified in the Worker')}</p></div>
      <div class="card"><h3>Article 12 record keeping, post-quantum</h3><p>Every invoice, refusal, payment and proof is a SHA-256 hash-chained entry; head and Merkle root are anchored with RegisterData. Each anchor and each receipt is signed with <b>ML-DSA-65 (FIPS 204)</b> and Ed25519; the key fingerprint is itself on chain. OpenSSL verifies them, no DalloPay code needed. <b>One click exports the whole evidence bundle</b>, and any receipt has a <b>Merkle inclusion proof</b> checked in the browser against the root on chain.</p><p>${tx(PQ.anchor, 'anchor, ML-DSA-65 signed')}<br>${tx(PQ.key, 'PQ key pinned on chain')}</p></div>
      <div class="card"><h3>Kill switch (Art. 14)</h3><p><b>The badge is the switch.</b> Test seller #2012 was paid and settled while Active; its owner revoked the badge on chain, and 6 s later its invoice, x402 offer and Base + Solana settlement were refused. Nothing signed.</p><p>${tx('638bee989ac2ebdf0e6e1a8da37327c9d578856a6a7cfc6ea6d4b2ca2f93e43f', 'the revoke of #2012')}</p><p class="muted">Plus an operator halt for every money path: ${tx('ff074da90b9c22782cab573eafd775b6d44c1fac1473987c0583b27426ee7cda', 'drill anchored')}</p></div></div>`},
    {kicker: '5 · Evidence', title: 'What a judge can re-check, not what we claim', body: `
      <div class="cols"><div class="card"><h3>In one agent</h3><ul class="checks">
        <li>x402 v2 + V1 sponsored tx, in CCD <b>and a PLT</b> (EUDemo)</li><li>Guard before any transaction exists; a used payment → <b>402 payment_replayed</b></li><li><b>Identity-gated cross-chain settlement</b>: real Base Sepolia and Solana devnet txs at a live quote</li><li>ZK 18+ gate, proof verified on chain</li><li>Audit log anchored, <b>ML-DSA-65 signed</b>, one-click Art. 12 evidence export</li><li>Agents check <b>each other’s</b> badge; buyer #2008 has its own identity</li><li>Guard on <b>10 other teams'</b> sellers: 3 paid, 6 refused</li><li><b>Badge kill switch</b>: one revoke stops 3 chains · operator halt</li><li><b>x402 Doctor: verified</b>, incl. a seller ZK proof (adult, ID valid, outside embargo)</li><li>Pay or pin a card hash <b>with your own Concordium wallet</b>, one click</li><li>92 tests, threat model, OpenAPI 3.1, CI + 20 live checks every 6 h</li><li><b>One line, any seller:</b> <code>npx github:Xx1132/dallopay-concordium-agent check &lt;url&gt;</code> · also a GitHub Action</li></ul></div>
      <div class="card"><h3>Testnet transactions</h3><p class="txs">
        ${tx(SETTLE.source, 'payment (EUDemo) before settlement')}<br>
        ${base(SETTLE.base, 'its settlement on Base Sepolia')} · ${sol(SETTLE.sol, 'Solana devnet')}<br>
        ${tx(SETTLE.zk, 'ZK 18+ result for that settlement')}<br>
        ${tx(PQ.key, 'ML-DSA-65 key pinned on chain')}<br>
        ${tx(INTEROP.mainsmarker, 'paid another team: MainsMarker')}<br>
        ${tx('3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60', 'x402 payment, CCD')}<br>
        ${tx('6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e', 'x402 payment, both agents’ badges checked')}<br>
        ${tx('08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9', 'x402 payment, EUDemo')}<br>
        ${tx('168b2c1438163896a35aa8893d0ff8db0472c1e6ad248ca0e910135b9817dcb9', 'paid from a wallet, invoice id as memo')}<br>
        ${tx('d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec', 'CIS-8 Base key')}<br>
        ${tx('d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0', 'badge card anchor')}</p>
        <p class="muted">Anyone can pay an invoice from their own wallet on the live demo.</p></div></div>`},
    {kicker: '6 · Path to mainnet', title: 'From testnet to DalloPay production', body: `
      <ol class="road">
        <li><b>Network profile</b> mainnet genesis, CIS-8004 / CIS-8 addresses and hosted registry, pinned and checked at start</li>
        <li><b>Sponsor operations</b> treasury-funded facilitator, per-merchant fee budgets, sponsor key in HSM/KMS, kill switch wired to alerting</li>
        <li><b>Merchants</b> mainnet identities, badges and CIS-8 links for real Base and Solana payout wallets; no settlement without an active link</li>
        <li><b>Stablecoins</b> PLT stablecoins through the same sponsored tokenUpdate path already used for EUDemo; the Base leg's test dollar becomes USDC from DalloPay's treasury, at the same kind of quote</li>
        <li><b>Identity</b> Concordium ID app for holders, per-merchant Verify &amp; Access policies (age, residence)</li>
        <li><b>Records</b> durable audit storage with retention, anchored on a schedule and after each settlement</li>
      </ol>
      <p class="muted">What is verified on testnet today and what each mainnet step still needs, without overclaiming: <a href="https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/MAINNET.md">docs/MAINNET.md</a></p>
      <p class="links"><a href="${live}/">Live demo</a> · <a href="${live}/api/health">live health</a> · <a href="${live}/mcp">/mcp</a> · <a href="${live}/.well-known/agent-card.json">agent card</a> · <a href="https://github.com/Xx1132/dallopay-concordium-agent">code</a></p>`}
  ]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DalloPay Trusted Payment Agent — Pitch deck</title>
<link rel="icon" href="${FAVICON}">
<style>
:root{--bg:#0b1020;--panel:#121a33;--line:#233056;--text:#e7ecff;--muted:#93a0c8;--ok:#3ccf91;--accent:#6aa8ff}
*{box-sizing:border-box}html{scroll-snap-type:y mandatory}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.slide{min-height:100vh;scroll-snap-align:start;padding:5vh 6vw;display:flex;flex-direction:column;gap:2.2vh;border-bottom:1px solid var(--line)}
.shead{display:flex;align-items:center;justify-content:space-between;gap:24px}.sbrand{display:flex;align-items:center;gap:10px;font-size:18px;letter-spacing:-.03em;white-space:nowrap}.sbrand svg{border-radius:8px;flex:0 0 auto}.sbrand span{font-size:14px;color:var(--muted,#8ea2c4);letter-spacing:0;font-weight:500}#s1 .sbrand{font-size:24px}#s1 .sbrand svg{border-radius:11px}
.kicker{color:var(--accent);font-weight:600;letter-spacing:.04em;text-transform:uppercase;font-size:14px}
h2{margin:0;font-size:clamp(26px,3.2vw,42px);line-height:1.15;max-width:28ch}h3{margin:0 0 8px;font-size:18px}
.lead{font-size:clamp(18px,1.6vw,22px)}.muted{color:var(--muted);font-size:14px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;align-items:start}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px 20px}.card p{margin:.4em 0}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}code{font:13px ui-monospace,Consolas,monospace;color:var(--muted)}
ul,ol{margin:.4em 0;padding-left:1.2em}li{margin:.25em 0}
.flow{list-style:none;padding:0;display:grid;grid-template-columns:repeat(6,1fr);gap:10px;counter-reset:s}
.flow li{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--accent);border-radius:12px;padding:12px;font-size:14px;display:flex;flex-direction:column;gap:6px}
.flow b{font-size:16px}.checks{list-style:none;padding:0}.checks li::before{content:'✔ ';color:var(--ok)}
.txs{font-size:14px;line-height:1.9}.road li{margin:.6em 0}.road b{display:inline-block;min-width:11em;color:var(--accent)}
.links{font-size:18px}.shot{margin:0}.shot img{display:block;width:100%;height:auto;border-radius:14px;border:1px solid var(--line)}.shot figcaption{margin-top:8px;color:var(--muted);font-size:14px}.nav{position:fixed;right:18px;bottom:14px;color:var(--muted);font-size:13px}
@media (max-width:900px){.flow{grid-template-columns:1fr}}
@media print{@page{size:13.333in 7.5in;margin:0}html{scroll-snap-type:none}body{font-size:15px}.slide{height:7.5in;min-height:0;page-break-after:always;break-after:page;overflow:hidden;padding:.45in .6in;gap:.18in;border:0}.nav{display:none}}
</style></head><body>
${slides.map((s, i) => `<section class="slide" id="s${i + 1}"><div class="shead"><div class="kicker">${s.kicker}</div><div class="sbrand">${svg('icon', i ? 30 : 44, 's' + i)}<b>DalloPay</b>${i ? '' : '<span>Trusted Payment Agent · Concordium</span>'}</div></div><h2>${s.title}</h2>${s.body}</section>`).join('\n')}
<div class="nav">← → or PageUp / PageDown · <a href="/">live demo</a></div>
<script>
const s=[...document.querySelectorAll('.slide')];const cur=()=>{let b=0,d=1e9;s.forEach((x,i)=>{const t=Math.abs(x.getBoundingClientRect().top);if(t<d){d=t;b=i}});return b}
addEventListener('keydown',e=>{const k=e.key;let d=0;if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||k===' ')d=1;if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp')d=-1;if(!d)return;e.preventDefault();s[Math.max(0,Math.min(s.length-1,cur()+d))].scrollIntoView({behavior:'smooth'})})
</script></body></html>`
}
