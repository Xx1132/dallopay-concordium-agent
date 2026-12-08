// Nine-slide pitch deck for judges at /deck: one headline, one picture, a few short chips per slide.
// Every picture is a screenshot of a live page (public/static/slides/); every transaction link points at a
// testnet transaction listed in README.md. Arrow keys / PageUp / PageDown move between slides; printing gives
// one slide per landscape page (docs/pitch-deck.pdf is printed from this page).
import { svg, FAVICON } from './brand.js'
const TX = 'https://ccdexplorer.io/testnet/transaction/'
// The settlement shown in the screenshots (December 8, 2026) and other transactions from README.md.
const RUN = {source: '5ad9bafb0e979c0fc45f700d56131e942500d95e08019f4164a0103a47ed411e', base: '0xd76c0879fdd46e065a9b1f885e5b7c282453a565292b4dcfb8f29ad89c45bb9f', sol: '4a9zUaoQsX3WFL5QkdABMYBvd1vEg8pfUeoh8LXSpPsL4UxEKfABqyWHyRPApsHyusQxUwkptJoRTCi92mz8fHUr'}
const PQ = {key: 'ecd22d601ae361c59608fba5e0e6fce240827de64d35b72caafa58531d883b35', anchor: '41bfe3e7bf0a30c0d5431f22bfa1722bb1a6ec4e8ae27effc5f2b76b54887926'}
const tx = (hash, label) => `<a href="${TX}${hash}">${label} ↗</a>`
const base = (hash, label) => `<a href="https://sepolia.basescan.org/tx/${hash}">${label} ↗</a>`
const sol = (sig, label) => `<a href="https://explorer.solana.com/tx/${sig}?cluster=devnet">${label} ↗</a>`
const REPO = 'https://github.com/Xx1132/dallopay-concordium-agent'

const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const I = {
  card: ic('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="12" r="2.4"/><path d="M14 10h4M14 14h3"/>'),
  shield: ic('<path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/>'),
  bridge: ic('<path d="M3 17h18M5 17V9M19 17V9M5 9c3 4 11 4 14 0M9 17v-5M15 17v-5M12 17v-6"/>'),
  who: ic('<circle cx="11" cy="8" r="4"/><path d="M3 21c1.5-4 4.5-6 8-6 1.6 0 3.1.4 4.3 1.2"/><path d="M17.5 14.5a2.5 2.5 0 1 1 2.5 2.5c-.6 0-1 .5-1 1v.5M19 21h.01"/>'),
  replay: ic('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  ok: ic('<circle cx="12" cy="12" r="9"/><path d="m8 12 2.8 2.8L16 9.5"/>'),
  no: ic('<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>'),
  flask: ic('<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>'),
  coin: ic('<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5v11"/>'),
  lock: ic('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  people: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.6-.3 4.6 1.2 5.5 4.3"/>'),
}
const chip = (icon, text, tone = '') => `<span class="chip ${tone}">${I[icon]}<span>${text}</span></span>`
const shot = (src, label, cls = '') => `<figure class="shot ${cls}"><img src="${src}" alt="${label}"><figcaption>${label}</figcaption></figure>`

export function renderDeck({publicUrl}) {
  const live = publicUrl.replace(/\/$/, '')
  const img = n => `${live}/slides/${n}.jpg`
  const slides = [
    {kicker: 'DalloPay × Concordium', title: '', body: `
      <div class="cover"><div class="cover-l">
        ${svg('icon', 104, 'cv')}
        <h1>Stablecoin payments<br>for AI agents.</h1>
        <p class="tag">Identity first. Then the money moves.</p>
        <div class="chips">${chip('coin', '<b>dallopay.com</b> · live payment service', 'ok')}${chip('flask', 'This agent · Concordium testnet')}</div>
      </div><div class="cover-r">
        ${shot(img('home'), 'dallopay.com · live')}
        ${shot(`${live}/demo-hero.jpg`, 'This agent · live demo (testnet)', 'over')}
      </div></div>`},
    {kicker: '1 · The problem', title: 'An AI agent pays. Two questions come first.', body: `
      <div class="two">
        ${shot(img('pay'), 'Today: a person pays a link (dallopay.com demo mode)', 'tall')}
        <div class="qs">
          <div class="q"><div class="qi">${I.who}</div><div><b>Who gets paid?</b><span>${chip('ok', 'CIS-8004 badge + ZK 18+ proof', 'ok')}</span></div></div>
          <div class="q"><div class="qi">${I.replay}</div><div><b>Can it be replayed?</b><span>${chip('no', 'Refused · HTTP 402', 'bad')}</span></div></div>
          <p class="say">Concordium answers both <b>before any money moves</b>.</p>
        </div>
      </div>`},
    {kicker: '2 · How it works', title: 'One click, end to end.', body: `
      <ol class="pipe">
        <li><span class="pn">1</span><div class="pi">${svg('mark', 40, 'pm')}</div><b>DalloPay Merchant</b><small>x402 invoice · HTTP 402</small></li>
        <li><span class="pn">2</span><div class="pi">${I.shield}</div><b>Concordium ZK &amp; Guard</b><small>badge · ZK 18+ · 0 CCD fee</small></li>
        <li><span class="pn">3</span><div class="pi">${I.bridge}</div><b>Cross-Chain Settlement</b><small>Base + Solana</small></li>
      </ol>
      ${shot(img('receipt'), 'Every gate ✓ · both chains settled · post-quantum signed', 'crop')}
      <p class="verify">Verify: ${tx(RUN.source, 'Concordium payment')} · ${base(RUN.base, 'Base Sepolia')} · ${sol(RUN.sol, 'Solana devnet')}</p>`},
    {kicker: '3 · Under the hood', title: 'What happens in those 45 seconds.', body: `
      <ol class="hood">
        <li><span class="hn">1</span><div class="hi">${I.coin}</div><b>Invoice → HTTP 402</b><p>The agent asks for the resource and gets an x402 v2 offer: amount, asset, payTo.</p><code>PAYMENT-REQUIRED · scheme exact · CCD or a PLT</code></li>
        <li><span class="hn">2</span><div class="hi">${I.card}</div><b>Guard reads the badge</b><p>Seller badge Active in the official registry, card bytes hash to the on-chain hash, payTo is the badge owner.</p><code>CIS-8004 &lt;12802,0&gt; · SHA-256 card hash</code></li>
        <li><span class="hn">3</span><div class="hi">${I.who}</div><b>Zero-knowledge 18+</b><p>An anchored request; the buyer answers with a proof. Nothing personal is revealed or stored.</p><code>VerificationRequestV1 → VerifiablePresentationV1</code></li>
        <li><span class="hn">4</span><div class="hi">${I.shield}</div><b>Pay with 0 CCD fee</b><p>The payer signs as sender only; the facilitator adds the sponsor signature and waits for finality.</p><code>V1 sponsored transaction · PAYMENT-SIGNATURE</code></li>
        <li><span class="hn">5</span><div class="hi">${I.replay}</div><b>Replay check</b><p>Every used payment is in a ledger. Same hash, wrong payee or one unit short → refused.</p><code>tx hash + signed nonce · exact BigInt → 402</code></li>
        <li><span class="hn">6</span><div class="hi">${I.bridge}</div><b>Settle and prove</b><p>Only to the Base and Solana keys the badge binds; the receipt is signed post-quantum and anchored.</p><code>CIS-8 owner_of_key · ML-DSA-65 · Merkle root (RegisterData)</code></li>
      </ol>`},
    {kicker: '4 · Live proof', title: 'Real transactions on Base and Solana.', body: `
      <div class="chips big">${chip('ok', '0 CCD payer fee', 'ok')}${chip('ok', 'Only to badge-bound wallets', 'ok')}${chip('ok', 'Memo = the Concordium payment', 'ok')}</div>
      <div class="collage">${shot(img('base'), 'Base Sepolia · Success')}${shot(img('solana'), 'Solana devnet · memo names the Concordium payment', 'over')}</div>
      <p class="verify">Verify: ${base(RUN.base, 'Base Sepolia tx')} · ${sol(RUN.sol, 'Solana devnet tx')}</p>`},
    {kicker: '5 · Attacks', title: 'Attacks refused with HTTP 402.', body: `
      <div class="tiles">
        <div class="tile bad">${I.no}<b>Replay</b><span>402 · payment_replayed</span></div>
        <div class="tile bad">${I.no}<b>1 unit short</b><span>402 · insufficient_amount</span></div>
        <div class="tile bad">${I.no}<b>Wrong payee</b><span>402 · wrong_recipient</span></div>
        <div class="tile ok">${I.ok}<b>Sent to chain</b><span>nothing</span></div>
      </div>
      ${shot(img('attacks'), 'Live: 3 of 3 attempts refused')}`},
    {kicker: '6 · Trust', title: 'Every receipt is provable.', body: `
      <div class="two even">
        <div class="stack">${shot(img('merkle'), 'Merkle proof · checked in your browser against Concordium')}${shot(img('export'), 'EU AI Act Art. 12 export · ML-DSA-65 + Ed25519 signed')}</div>
        ${shot(img('doctor'), 'x402 Doctor (independent) · verified')}
      </div>
      <p class="verify">Verify: ${tx(PQ.anchor, 'signed anchor')} · ${tx(PQ.key, 'post-quantum key on chain')} · <a href="https://x402-doctor.fizzl.eu">x402 Doctor ↗</a></p>`},
    {kicker: '7 · Open source', title: 'Open source: one npx line.', body: `
      <div class="two wide">
        ${shot(img('npx'), 'npx x402-guard · a production seller with a mainnet badge · PASS')}
        <div class="stack">
          ${shot(img('action'), 'Same guard as a GitHub Action')}
          <div class="stat"><div class="sn">10</div><div><b>other teams' sellers checked</b><span>${chip('ok', '3 paid', 'ok')}${chip('no', '6 refused before signing', 'bad')}</span></div></div>
        </div>
      </div>
      <p class="verify"><code>npx github:Xx1132/dallopay-concordium-agent check &lt;url&gt;</code> · zero dependencies</p>`},
    {kicker: '8 · In numbers', title: 'Built, tested, re-checkable.', body: `
      <div class="nums">
        <div class="num"><b>0</b><span>CCD payer fee</span></div>
        <div class="num"><b>3</b><span>chains: Concordium · Base · Solana</span></div>
        <div class="num"><b>402</b><span>for every replay</span></div>
        <div class="num"><b>1</b><span>badge revoke stops all 3 chains</span></div>
        <div class="num"><b>92</b><span>tests · 20 live checks every 6 h</span></div>
        <div class="num"><b>PQ</b><span>ML-DSA-65 signed receipts</span></div>
      </div>
      <div class="next"><span class="nl">Next → mainnet</span>${chip('card', 'Mainnet badges')}${chip('lock', 'Sponsor key in HSM')}${chip('coin', 'USDC &amp; PLT stablecoins')}${chip('people', 'Concordium ID app')}</div>
      <p class="links"><a href="${live}/">Live demo</a> · <a href="${REPO}">Code</a> · <a href="https://dallopay.com">dallopay.com</a> · <a href="${REPO}/blob/main/docs/MAINNET.md">Mainnet plan</a></p>`}
  ]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DalloPay Trusted Payment Agent — Pitch deck</title>
<link rel="icon" href="${FAVICON}">
<style>
:root{--bg:#071226;--panel:#0f1c38;--line:rgba(214,228,255,.14);--text:#eef3ff;--muted:#9fb0d4;--ok:#4ade80;--bad:#fb7185;--accent:#8fb4ff}
*{box-sizing:border-box}html{scroll-snap-type:y mandatory}body{margin:0;background:var(--bg);color:var(--text);font:18px/1.45 'Segoe UI',system-ui,-apple-system,Roboto,sans-serif}
.slide{height:100vh;min-height:620px;scroll-snap-align:start;padding:3.6vh 5vw 5vh;display:flex;flex-direction:column;gap:2.2vh;border-bottom:1px solid var(--line);overflow:hidden;position:relative;background:radial-gradient(1100px 620px at 80% -12%,rgba(37,99,235,.24),transparent 62%)}
.shead{display:flex;align-items:center;justify-content:space-between;gap:24px}.sbrand{display:flex;align-items:center;gap:10px;font-size:18px;letter-spacing:-.03em;white-space:nowrap}.sbrand svg{border-radius:8px;flex:0 0 auto}
.kicker{color:var(--accent);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:15px}
h2{margin:0;font-size:clamp(34px,4.2vw,58px);line-height:1.05;letter-spacing:-.02em;font-weight:800}
.foot{position:absolute;left:5vw;right:5vw;bottom:1.6vh;display:flex;justify-content:space-between;color:var(--muted);font-size:13px}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}code{font:15px 'Cascadia Mono',Consolas,monospace;color:#cfe0ff}
.chips{display:flex;flex-wrap:wrap;gap:10px}.chips.big .chip{font-size:20px;padding:10px 18px}
.chip{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;background:rgba(143,180,255,.1);border:1px solid rgba(143,180,255,.28);font-size:16px;font-weight:600;white-space:nowrap}
.chip svg{width:20px;height:20px;flex:0 0 auto}.chip.ok{background:rgba(74,222,128,.1);border-color:rgba(74,222,128,.35)}.chip.ok svg{color:var(--ok)}.chip.bad{background:rgba(251,113,133,.1);border-color:rgba(251,113,133,.38)}.chip.bad svg{color:var(--bad)}
.shot{margin:0;display:flex;flex-direction:column;gap:8px;min-height:0;min-width:0}.shot img{display:block;width:auto;height:auto;max-width:100%;max-height:var(--mh,52vh);border-radius:14px;border:1px solid var(--line);box-shadow:0 18px 50px rgba(0,0,0,.45)}.shot figcaption{color:var(--muted);font-size:15px;font-weight:600}
.shot.tall{--mh:64vh}
#s3{--mh:50vh}#s6{--mh:48vh}#s7{--mh:40vh}#s8 .two>.shot{--mh:60vh}#s8 .stack .shot{--mh:34vh}
.two{display:grid;grid-template-columns:auto 1fr;gap:4vw;align-items:center;flex:1;min-height:0}.two.even{grid-template-columns:1fr 1fr;align-items:start;flex:0 1 auto}.two.wide{grid-template-columns:1.35fr 1fr;align-items:start;flex:0 1 auto}
.collage{position:relative;padding-bottom:17vh;--mh:none}.collage>.shot:first-child{width:min(56%,82vh)}.collage>.over{position:absolute;right:0;top:15vh;width:min(50%,80vh)}.collage>.over img{border:2px solid rgba(143,180,255,.45)}
.cover{display:grid;grid-template-columns:1fr 1.1fr;gap:4vw;align-items:center;flex:1}.cover-l svg{border-radius:24px;box-shadow:0 14px 40px rgba(0,0,0,.5)}
.cover h1{font-size:clamp(44px,5.4vw,78px);line-height:1.02;letter-spacing:-.03em;margin:28px 0 12px;font-weight:800}.cover .tag{font-size:clamp(22px,2vw,30px);color:#c9d8f2;margin:0 0 26px}
.cover-r{position:relative;padding-bottom:14vh}.cover-r .over{position:absolute;width:60%;right:-1vw;bottom:0}.cover-r .over img{border:2px solid rgba(143,180,255,.45)}
.qs{display:flex;flex-direction:column;gap:22px}.q{display:flex;gap:20px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:22px 26px}
.q b{display:block;font-size:clamp(26px,2.6vw,38px);margin-bottom:10px;letter-spacing:-.01em}.qi{width:72px;height:72px;border-radius:18px;background:rgba(143,180,255,.12);display:grid;place-items:center;color:var(--accent);flex:0 0 auto}.qi svg{width:40px;height:40px}
.say{font-size:24px;color:#c9d8f2;margin:4px 0 0}
.pipe{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:56px}
.pipe li{position:relative;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:20px 22px;display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:16px;align-items:center}
.pipe li:not(:last-child)::after{content:'';position:absolute;right:-44px;top:50%;width:32px;height:3px;background:var(--accent);border-radius:2px}
.pipe li:not(:last-child)::before{content:'';position:absolute;right:-46px;top:calc(50% - 7px);border:8px solid transparent;border-left:11px solid var(--accent);border-right:0}
.pipe .pn{position:absolute;top:-12px;left:-12px;width:30px;height:30px;border-radius:50%;background:#2563eb;display:grid;place-items:center;font-weight:800;font-size:15px}
.pipe .pi{grid-row:1/3;width:60px;height:60px;border-radius:16px;background:rgba(143,180,255,.12);display:grid;place-items:center;color:var(--accent)}.pipe .pi svg{width:34px;height:34px}
.pipe b{font-size:22px}.pipe small{color:var(--muted);font-size:16px}
.hood{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:22px;flex:1;align-content:stretch;grid-auto-rows:1fr;max-height:64vh}
.hood li{position:relative;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:20px 22px;display:flex;flex-direction:column;gap:8px}
.hood .hn{position:absolute;top:-11px;left:-11px;width:30px;height:30px;border-radius:50%;background:#2563eb;display:grid;place-items:center;font-weight:800;font-size:15px}
.hood .hi{width:60px;height:60px;border-radius:14px;background:rgba(143,180,255,.12);display:grid;place-items:center;color:var(--accent)}.hood .hi svg{width:30px;height:30px}
.hood b{font-size:26px}.hood p{margin:0;color:#c9d8f2;font-size:19px;line-height:1.45}.hood code{font-size:15px;color:#9fb4d8;margin-top:auto}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.tile{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:18px 12px;border-radius:18px;border:1px solid var(--line);background:var(--panel)}
.tile svg{width:44px;height:44px}.tile b{font-size:24px}.tile span{color:var(--muted);font-size:15px;font-family:'Cascadia Mono',Consolas,monospace}
.tile.bad svg{color:var(--bad)}.tile.bad{border-color:rgba(251,113,133,.35)}.tile.ok svg{color:var(--ok)}.tile.ok{border-color:rgba(74,222,128,.35)}
.stack{display:flex;flex-direction:column;gap:22px}.stat{display:flex;gap:20px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:18px 22px}
.sn{font-size:72px;font-weight:800;line-height:1;color:var(--accent)}.stat b{display:block;font-size:22px;margin-bottom:10px}.stat span{display:flex;gap:8px;flex-wrap:wrap}
.nums{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.next{margin-top:1vh}.num{background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:34px 32px}
.num b{display:block;font-size:clamp(56px,6.4vw,104px);line-height:1;font-weight:800;color:var(--accent);letter-spacing:-.03em}.num span{display:block;margin-top:12px;font-size:23px;color:#d6e2fb}
.next{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.nl{font-weight:800;font-size:20px;margin-right:6px}
.verify{margin:0;color:var(--muted);font-size:15px}.links{margin:0;font-size:22px;font-weight:600}
@media (max-height:820px){.hood li{padding:12px 18px;gap:6px}.hood p{font-size:15.5px}.hood b{font-size:21px}.hood .hi{width:42px;height:42px}.hood .hi svg{width:24px;height:24px}}
@media (max-width:900px){.slide{height:auto;min-height:100vh}.two,.two.even,.two.wide,.cover,.pipe,.tiles,.nums,.hood{grid-template-columns:1fr}.pipe li:not(:last-child)::after,.pipe li:not(:last-child)::before{display:none}.cover-r .over,.collage>.over{position:static;width:100%}.collage>.shot:first-child{width:100%}.collage{padding:0}.cover-r{padding:0}.foot{position:static}.shot img{height:auto!important;max-height:none!important}}
@media print{@page{size:13.333in 7.5in;margin:0}html{scroll-snap-type:none}.slide{height:7.5in;min-height:0;page-break-after:always;break-after:page;padding:.38in .55in .45in;gap:.17in;border:0}.foot{bottom:.16in;left:.55in;right:.55in}#s3{--mh:44vh}#s6{--mh:42vh}.hood li{padding:14px 18px}.hood p{font-size:15px}.hood b{font-size:20px}.num{padding:20px 24px}.num b{font-size:60px}.num span{font-size:18px}.nums{gap:16px}}
</style></head><body>
${slides.map((s, i) => `<section class="slide" id="s${i + 1}"><div class="shead"><div class="kicker">${s.kicker}</div><div class="sbrand">${svg('icon', 30, 's' + i)}<b>DalloPay</b></div></div>${s.title ? `<h2>${s.title}</h2>` : ''}${s.body}<div class="foot"><span>Test networks: Concordium testnet · Base Sepolia · Solana devnet</span><span>${i ? '' : '← → to move · '}${i + 1} / ${slides.length}</span></div></section>`).join('\n')}
<script>
const s=[...document.querySelectorAll('.slide')];const cur=()=>{let b=0,d=1e9;s.forEach((x,i)=>{const t=Math.abs(x.getBoundingClientRect().top);if(t<d){d=t;b=i}});return b}
addEventListener('keydown',e=>{const k=e.key;let d=0;if(k==='ArrowRight'||k==='ArrowDown'||k==='PageDown'||k===' ')d=1;if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp')d=-1;if(!d)return;e.preventDefault();s[Math.max(0,Math.min(s.length-1,cur()+d))].scrollIntoView({behavior:'smooth'})})
</script></body></html>`
}
