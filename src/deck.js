// Six-slide pitch deck for judges at /deck. Static HTML; every transaction link points at a testnet
// transaction listed in README.md. Arrow keys / PageUp / PageDown move between slides; printing gives
// one slide per landscape page (docs/pitch-deck.pdf is printed from this page).
const TX = 'https://ccdexplorer.io/testnet/transaction/'
const tx = (hash, label) => `<a href="${TX}${hash}">${label} <code>${hash.slice(0, 8)}…</code></a>`

export function renderDeck({publicUrl}) {
  const live = publicUrl.replace(/\/$/, '')
  const slides = [
    {kicker: '1 · Problem', title: 'AI agents are starting to pay each other. Who is on the other side?', body: `
      <div class="cols"><div>
        <p class="lead">An agent that pays or gets paid must know, <b>before money moves</b>: is the merchant who its badge says, does the receiving address belong to it on every chain it settles on, and is the payment that arrives the one the invoice asked for?</p>
        <p>Most payment demos check after the transfer, or not at all.</p>
      </div><div class="card">
        <h3>DalloPay Trusted Payment Agent</h3>
        <p><a href="https://dallopay.com">DalloPay</a> already moves stablecoins on Base and Solana. This agent puts <b>Concordium identity in front of those payments</b>:</p>
        <ul><li>HTTP 402 payments where the payer pays <b>0 CCD in fees</b></li><li>a guard that refuses before a transaction exists</li><li>Base / Solana payout keys bound to the verified Concordium owner</li><li>a zero-knowledge age gate and an audit log anchored on chain</li></ul>
        <p class="muted">Concordium testnet, test CCD and test EUDemo. Nothing here is a mainnet payment.</p>
      </div></div>`},
    {kicker: '2 · Payment flow', title: 'x402 with V1 sponsored transactions, behind a Pre-flight Guard', body: `
      <ol class="flow">
        <li><b>Invoice</b><span>Guard: CIS-8004 badge from the official registry &lt;12802,0&gt;, Active, card SHA-256 = on-chain hash, payTo = badge owner</span></li>
        <li><b>HTTP 402</b><span>PAYMENT-REQUIRED (x402 v2, scheme exact, CCD or a PLT), facilitator named as fee payer</span></li>
        <li><b>Payer signs</b><span>a V1 transaction as <i>sender only</i>; buyer mandate checked before signing</span></li>
        <li><b>Facilitator</b><span>official @x402/concordium rules, guard again, adds the sponsor signature, submits, waits for finality</span></li>
        <li><b>Cross-check</b><span>wallet-proxy and the node's TokenTransfer event must agree on sender, recipient, amount, token</span></li>
      </ol>
      <div class="cols"><div class="card"><h3>Refused before any transaction</h3><p>payTo ≠ badge owner → 403 · revoked badge → 403 · foreign registry → 403 · ≥ 100 CCD without ZK proof → 403 · replayed or tampered signature → nothing submitted</p></div>
      <div class="card"><h3>On chain</h3><p>${tx('3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60', '0.01 CCD, payer fee 0')}<br>${tx('08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9', '0.5 EUDemo (PLT), payer fee 0')}</p></div></div>`},
    {kicker: '3 · Registry and cross-chain', title: 'Hosted Registry MCP, CIS-8004 badge, CIS-8 keys for Base and Solana', body: `
      <div class="cols"><div class="card"><h3>CIS-8004 badge #1776</h3><p>Resolved live through Concordium's hosted Agent Registry MCP and indexer on every check; the agent card is fetched and re-hashed. The official <code>badge-check</code> reports every check true.</p><p>${tx('d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0', 'setAgentURI → deployed card')}</p></div>
      <div class="card"><h3>CIS-8 External Key Registry &lt;12801,0&gt;</h3><p>DalloPay's Base (secp256k1) and Solana (ed25519) settlement keys are registered under the badge owner; <code>owner_of_key</code> must return that owner before DalloPay settles off-Concordium.</p><p>${tx('d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec', 'Base key')}<br>${tx('af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced', 'Solana key')}</p></div>
      <div class="card"><h3>Agents check each other</h3><p>Seller #1776 checks the buyer’s badge before settlement; buyer #1981 checks the seller’s badge before signing.</p><p>${tx('6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e', 'payment with both checks')}<br>${tx('b5690b69fe660b434b3afa07ebaa8ce47a83406f97d4c4b0764011e3931e26bc', 'buyer badge #1981')}</p><p class="muted">Remote MCP <code>/mcp</code> (10 tools) · A2A agent cards</p></div></div>`},
    {kicker: '4 · Identity and accountability', title: 'Zero-knowledge 18+ proof, EU AI Act Article 12 audit log, a kill switch', body: `
      <div class="cols"><div class="card"><h3>Concordium ID · Verify &amp; Access</h3><p>Invoices of 100 CCD or more need a proof of age ≥ 18. The VerificationRequestV1 is anchored, the VerifiablePresentationV1 is verified against chain, and only the audit-record hash is anchored. No attribute is revealed or stored.</p><p>${tx('712e94e55e256258663ca409f4193f315cc0f802e7d08e1674854611d5166ff8', 'proof verified in the Worker')}</p></div>
      <div class="card"><h3>Article 12 record keeping</h3><p>Every invoice, refusal, payment and proof is a SHA-256 hash-chained entry. Head and Merkle root are CBOR-encoded and anchored with RegisterData; anyone can recompute them from chain.</p><p>${tx('bbbb787217f186649cbd6de6b207c504ab1d1a6e72a9da471d0c4e583e05a251', 'anchor after a payment')}</p></div>
      <div class="card"><h3>Human oversight (Art. 14)</h3><p>An operator kill switch stops invoices, signatures, settlement and fee sponsoring at once; halt, refusals and resume are in the anchored log.</p><p>${tx('ff074da90b9c22782cab573eafd775b6d44c1fac1473987c0583b27426ee7cda', 'kill-switch drill anchored')}</p></div></div>`},
    {kicker: '5 · Evidence', title: 'What a judge can re-check, not what we claim', body: `
      <div class="cols"><div class="card"><h3>In one agent</h3><ul class="checks">
        <li>x402 v2 + V1 sponsored tx, in CCD <b>and a PLT</b> (EUDemo)</li><li>Guard before any transaction exists</li><li>CIS-8 cross-chain payout keys</li><li>ZK 18+ gate, proof verified on chain</li><li>Anchored, re-verifiable audit log</li><li>Buyer spend mandate before signing</li><li>Agents check <b>each other’s</b> badge (#1776 ↔ #1981)</li><li>Paid <b>another team's</b> x402 agent</li><li>Operator kill switch</li><li>Anyone can pay from any wallet (memo)</li><li>50 tests incl. 10 attacks, CI + live smoke every 6 h</li></ul></div>
      <div class="card"><h3>Testnet transactions</h3><p class="txs">
        ${tx('3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60', 'x402 payment, CCD')}<br>
        ${tx('6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e', 'x402 payment, both agents’ badges checked')}<br>
        ${tx('08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9', 'x402 payment, EUDemo')}<br>
        ${tx('168b2c1438163896a35aa8893d0ff8db0472c1e6ad248ca0e910135b9817dcb9', 'paid from a wallet, invoice id as memo')}<br>
        ${tx('c6871ad06e7597d9e4e036bb235f35dd12c3709348037eae1947a83daca796e2', 'EUDemo allow list via EU-nationality proof')}<br>
        ${tx('f2d22e065033340af76d1aac98ea60f9b72d7b4f93c1546554f4aa82fddf0d7a', 'paid another team (PayOnce) over x402')}<br>
        ${tx('cdee138ad50867f58a91e0239d532e5512f56fba0b7ac045aab12cc73949f882', 'Verify &amp; Access request')}<br>
        ${tx('bf1c13ab6ea59ff367dcad0781eaef6fd5ef29b24c1094bacdfee28b595a4ec3', 'Verify &amp; Access audit record')}<br>
        ${tx('bbbb787217f186649cbd6de6b207c504ab1d1a6e72a9da471d0c4e583e05a251', 'audit anchor')}<br>
        ${tx('d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec', 'CIS-8 Base key')}<br>
        ${tx('d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0', 'badge card anchor')}</p>
        <p class="muted">Anyone can pay an invoice from their own wallet on the live demo.</p></div></div>`},
    {kicker: '6 · Path to mainnet', title: 'From testnet to DalloPay production', body: `
      <ol class="road">
        <li><b>Network profile</b> mainnet genesis, CIS-8004 / CIS-8 addresses and hosted registry, pinned and checked at start</li>
        <li><b>Sponsor operations</b> treasury-funded facilitator, per-merchant fee budgets, sponsor key in HSM/KMS, kill switch wired to alerting</li>
        <li><b>Merchants</b> mainnet identities, badges and CIS-8 links for real Base and Solana payout wallets; no settlement without an active link</li>
        <li><b>Stablecoins</b> PLT stablecoins through the same sponsored tokenUpdate path already used for EUDemo</li>
        <li><b>Identity</b> Concordium ID app for holders, per-merchant Verify &amp; Access policies (age, residence)</li>
        <li><b>Records</b> durable audit storage with retention, anchored on a schedule and after each settlement</li>
      </ol>
      <p class="links"><a href="${live}/">Live demo</a> · <a href="${live}/mcp">/mcp</a> · <a href="${live}/.well-known/agent-card.json">agent card</a> · <a href="https://github.com/Xx1132/dallopay-concordium-agent">code</a></p>`}
  ]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DalloPay Trusted Payment Agent — Pitch deck</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 rx=%277%27 fill=%27%236aa8ff%27/%3E%3Ctext x=%2716%27 y=%2722%27 font-size=%2716%27 text-anchor=%27middle%27 font-family=%27sans-serif%27 fill=%27%230b1020%27%3ED%3C/text%3E%3C/svg%3E">
<style>
:root{--bg:#0b1020;--panel:#121a33;--line:#233056;--text:#e7ecff;--muted:#93a0c8;--ok:#3ccf91;--accent:#6aa8ff}
*{box-sizing:border-box}html{scroll-snap-type:y mandatory}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.slide{min-height:100vh;scroll-snap-align:start;padding:5vh 6vw;display:flex;flex-direction:column;gap:2.2vh;border-bottom:1px solid var(--line)}
.kicker{color:var(--accent);font-weight:600;letter-spacing:.04em;text-transform:uppercase;font-size:14px}
h2{margin:0;font-size:clamp(26px,3.2vw,42px);line-height:1.15;max-width:28ch}h3{margin:0 0 8px;font-size:18px}
.lead{font-size:clamp(18px,1.6vw,22px)}.muted{color:var(--muted);font-size:14px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;align-items:start}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px 20px}.card p{margin:.4em 0}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}code{font:13px ui-monospace,Consolas,monospace;color:var(--muted)}
ul,ol{margin:.4em 0;padding-left:1.2em}li{margin:.25em 0}
.flow{list-style:none;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:10px;counter-reset:s}
.flow li{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--accent);border-radius:12px;padding:12px;font-size:14px;display:flex;flex-direction:column;gap:6px}
.flow b{font-size:16px}.checks{list-style:none;padding:0}.checks li::before{content:'✔ ';color:var(--ok)}
.txs{font-size:14px;line-height:1.9}.road li{margin:.6em 0}.road b{display:inline-block;min-width:11em;color:var(--accent)}
.links{font-size:18px}.nav{position:fixed;right:18px;bottom:14px;color:var(--muted);font-size:13px}
@media (max-width:900px){.flow{grid-template-columns:1fr}}
@media print{@page{size:13.333in 7.5in;margin:0}html{scroll-snap-type:none}body{font-size:15px}.slide{height:7.5in;min-height:0;page-break-after:always;break-after:page;overflow:hidden;padding:.45in .6in;gap:.18in;border:0}.nav{display:none}}
</style></head><body>
${slides.map((s, i) => `<section class="slide" id="s${i + 1}"><div class="kicker">${s.kicker}</div><h2>${s.title}</h2>${s.body}</section>`).join('\n')}
<div class="nav">← → or PageUp / PageDown · <a href="/">live demo</a></div>
<script>
const s=[...document.querySelectorAll('.slide')];const cur=()=>{let b=0,d=1e9;s.forEach((x,i)=>{const t=Math.abs(x.getBoundingClientRect().top);if(t<d){d=t;b=i}});return b}
addEventListener('keydown',e=>{const k=e.key;let d=0;if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||k===' ')d=1;if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp')d=-1;if(!d)return;e.preventDefault();s[Math.max(0,Math.min(s.length-1,cur()+d))].scrollIntoView({behavior:'smooth'})})
</script></body></html>`
}
