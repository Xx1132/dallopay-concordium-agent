// Live demo page for judges. Plain HTML + fetch; every number on it comes from a live API call.
export function renderUi({publicUrl}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DalloPay Trusted Payment Agent — Concordium Live Demo</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 rx=%277%27 fill=%27%236aa8ff%27/%3E%3Ctext x=%2716%27 y=%2722%27 font-size=%2716%27 text-anchor=%27middle%27 font-family=%27sans-serif%27 fill=%27%230b1020%27%3ED%3C/text%3E%3C/svg%3E">
<style>
:root{--bg:#0b1020;--panel:#121a33;--line:#233056;--text:#e7ecff;--muted:#93a0c8;--ok:#3ccf91;--bad:#ff6b6b;--accent:#6aa8ff;--warn:#ffc061}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text)}
header{padding:20px 24px;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between}
h1{font-size:20px;margin:0}h1 small{color:var(--muted);font-weight:400;font-size:13px;display:block}
main{max-width:1180px;margin:0 auto;padding:20px 24px 60px;display:grid;gap:18px}
section{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px}
section h2{margin:0 0 4px;font-size:16px}section p.lead{margin:0 0 12px;color:var(--muted)}
.num{display:inline-flex;width:24px;height:24px;border-radius:50%;background:var(--accent);color:#06122b;align-items:center;justify-content:center;font-weight:700;margin-right:8px;font-size:13px}
button{background:var(--accent);color:#06122b;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
button.ghost{background:transparent;color:var(--accent);border:1px solid var(--accent)}button.danger{background:var(--bad);color:#200}
button:disabled{opacity:.5;cursor:wait}input,select{background:#0b1226;color:var(--text);border:1px solid var(--line);border-radius:8px;padding:7px 10px;font:inherit}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:500}
.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}.muted{color:var(--muted)}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}pre{background:#0b1226;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto;max-height:320px;white-space:pre-wrap;word-break:break-all}
.pill{display:inline-block;padding:2px 8px;border-radius:999px;border:1px solid var(--line);font-size:12px;margin:2px 4px 2px 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:860px){.grid2{grid-template-columns:1fr}}
a{color:var(--accent)}.status span{margin-right:14px}.step{border-left:3px solid var(--line);padding:6px 10px;margin:8px 0}.step.done{border-color:var(--ok)}.step.fail{border-color:var(--bad)}
</style></head><body>
<header><h1>DalloPay Trusted Payment Agent<small>Concordium Testnet · x402 V1 sponsored payments · CIS-8004 + CIS-8 · Concordium ID · on-chain audit trail · <a href="/deck">pitch deck</a></small></h1>
<div class="status muted" id="status">Loading live status…</div></header>
<main>
<section><h2><span class="num">1</span>Merchant identity: CIS-8004 badge &amp; CIS-8 cross-chain owner</h2>
<p class="lead">Resolved live through Concordium's hosted Agent Registry MCP. The agent card is fetched and re-hashed here; DalloPay's Base and Solana payout keys are checked with CIS-8 <code>owner_of_key</code>.</p>
<div class="row"><input id="badge" size="28" value="JyP9YR7FtcBfA9LCHLQHU"><button onclick="verifyBadge()">Verify badge</button></div>
<div id="badgeOut"></div>
<div class="row"><select id="xchain" onchange="fillKey(true)"><option value="base">Base (secp256k1 uncompressed)</option><option value="solana">Solana (ed25519)</option></select><input id="xkey" size="60" placeholder="external public key hex"><button class="ghost" onclick="checkKey()">owner_of_key</button></div>
<div id="keyOut"></div></section>

<section><h2><span class="num">2</span>Pre-flight Guard: blocked before any transaction exists</h2>
<p class="lead">Each scenario calls the real invoice API. The guard re-checks badge status, card hash and payTo ownership, then refuses with 403/400/409 and records the refusal in the audit log.</p>
<div class="row"><button class="danger" onclick="guardWrongPayTo()">payTo ≠ badge owner</button><button class="danger" onclick="guardRevoked()">Revoked CIS-8004 badge</button><button class="danger" onclick="guardForeign()">Badge from a non-official registry</button><button class="danger" onclick="guardHighValue()">150 CCD without Concordium ID proof</button></div>
<div id="guardOut"></div></section>

<section><h2><span class="num">3</span>HTTP 402 payment with a V1 sponsored transaction</h2>
<p class="lead">The demo payer agent signs as <b>sender only</b>; the facilitator adds the <b>sponsor</b> signature, submits to testnet and waits for finality. The payer's fee is 0 CCD.</p>
<div class="row">Amount <input id="amount" value="0.01" size="8"> <select id="asset" onchange="assetChanged()"><option value="CCD">CCD (demo max 0.05)</option><option value="EUDemo">EUDemo PLT, smallest units (demo max 1000000 = 1 EUDemo)</option></select> <button onclick="startPayment()" id="payBtn">Run full x402 flow</button> <button class="ghost" onclick="replay()" id="replayBtn" disabled>Replay the signature on a new invoice</button></div>
<div id="payOut"></div></section>

<section><h2><span class="num">4</span>EU AI Act Article 12 audit trail, anchored on chain</h2>
<p class="lead">Every invoice, guard decision, payment and proof is a SHA-256 hash-chained entry. The head hash and Merkle root are registered on Concordium with <code>RegisterData</code>; verification re-reads the bytes from chain and recomputes them from the log.</p>
<div class="row"><button onclick="loadAudit()">Refresh &amp; verify chain</button><button class="ghost" onclick="anchorNow()">Anchor head now</button></div>
<div class="grid2"><div id="auditOut"></div><div id="anchorOut"></div></div></section>

<section><h2><span class="num">5</span>Concordium ID (Verify &amp; Access) zero-knowledge gate</h2>
<p class="lead">High-value invoices (≥ 100 CCD) and merchant settlement need a proof of age ≥ 18. The request is anchored on chain (CCDVRA); the wallet answers with a zero-knowledge presentation; only an audit-record hash is kept and anchored (CCDVAA). No personal data is stored.</p>
<div class="row"><button onclick="zkRequest()">Create anchored verification request</button><button class="ghost" id="zkWalletBtn" onclick="zkProve()" disabled>Prove with Concordium Wallet</button><button class="ghost" id="zkDemoBtn" onclick="zkDemo()" disabled>No wallet? Prove with the DalloPay testnet demo identity</button></div>
<div id="zkOut"></div></section>

<section class="grid2"><div><h2>Protocol-Level Tokens</h2><p class="lead">PLT payments use the same sponsored <code>tokenUpdate</code> path; decimals are read from chain, never from the server.</p><button class="ghost" onclick="loadPlt()">List testnet PLTs</button><div id="pltOut"></div></div>
<div><h2>For agents</h2><p class="lead">Remote MCP (Streamable HTTP) and A2A card:</p><pre>POST ${publicUrl}/mcp
GET  ${publicUrl}/.well-known/agent-card.json
GET  ${publicUrl}/x402/invoices/{id}   (402 → PAYMENT-SIGNATURE → 200)
GET  ${publicUrl}/facilitator/supported</pre><button class="ghost" onclick="mcpList()">tools/list via /mcp</button><div id="mcpOut"></div></div></section>
</main>
<script>
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const short=h=>h?esc(h.slice(0,10))+'…'+esc(h.slice(-6)):'—', tx=h=>h?'<a target=_blank href="https://ccdexplorer.io/testnet/transaction/'+h+'">'+short(h)+' ↗</a>':'—';
const acct=a=>a?'<a target=_blank href="https://ccdexplorer.io/testnet/account/'+a+'">'+short(a)+'</a>':'—';
const mark=b=>b?'<span class=ok>✔</span>':'<span class=bad>✘</span>';
const pre=o=>'<pre>'+esc(typeof o==='string'?o:JSON.stringify(o,null,2))+'</pre>';
const b64=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))));
async function api(path,opt={}){const r=await fetch(path,{...opt,headers:{'content-type':'application/json',...(opt.headers||{})}});let body;try{body=await r.json()}catch{body=null}return{status:r.status,body,headers:r.headers}}
async function busy(btn,fn){btn&&(btn.disabled=true);try{await fn()}catch(e){alert(e.message)}finally{btn&&(btn.disabled=false)}}
let STATUS=null,LAST=null;function fillKey(force){const k=STATUS?.settlementKeys?.[$('xchain').value];if(k&&(force||!$('xkey').value))$('xkey').value=k}
async function loadStatus(){const {body:s}=await api('/api/status');STATUS=s;fillKey(false);$('status').innerHTML='<span>'+(s.node?'<span class=ok>●</span> testnet genesis '+short(s.node.genesis)+' · finalized '+short(s.node.lastFinalizedBlock):'<span class=warn>●</span> node: '+esc(s.nodeError))+'</span><span>fee payer '+acct(s.facilitator?.feePayer)+'</span><span>audit #'+s.audit.seq+'</span><span>last anchor '+tx(s.lastAnchor?.txHash)+'</span>'}
async function verifyBadge(){busy(event?.target,async()=>{const {status,body:b}=await api('/api/badge/'+encodeURIComponent($('badge').value.trim()));if(status!==200){$('badgeOut').innerHTML=pre(b);return}
const c=b.checks;$('badgeOut').innerHTML='<table><tr><th>Check</th><th>Result</th></tr>'+Object.entries(c).map(([k,v])=>'<tr><td>'+k+'</td><td>'+mark(v)+'</td></tr>').join('')+
'<tr><td>owner</td><td>'+acct(b.owner)+'</td></tr><tr><td>agent wallet</td><td>'+acct(b.agentWallet)+'</td></tr><tr><td>card</td><td><a target=_blank href="'+esc(b.agentUri)+'">'+esc(b.agentUri)+'</a><br>sha256 '+short(b.card?.sha256)+' · on-chain '+short(b.metadataHash)+'</td></tr>'+
(b.crossChain||[]).map(x=>'<tr><td>CIS-8 '+esc(x.chain)+'</td><td>'+mark(x.linked)+' key '+short(x.key.public_key_hex)+' → owner '+acct(x.owner)+(x.metadata?' <span class=muted>'+esc(JSON.stringify(x.metadata))+'</span>':'')+'</td></tr>').join('')+'</table><p>'+(b.verified?'<b class=ok>Badge verified</b>':'<b class=bad>Badge NOT verified</b>')+'</p>'})}
async function checkKey(){busy(event?.target,async()=>{const r=await api('/api/cis8?chain='+$('xchain').value+'&key='+encodeURIComponent($('xkey').value.trim()));$('keyOut').innerHTML=pre(r.body)})}
function guardView(title,r){return '<div class="step '+(r.status>=400?'done':'fail')+'"><b>'+esc(title)+'</b> → HTTP <b class='+(r.status>=400?'bad':'ok')+'>'+r.status+'</b> '+esc(r.body?.error||'')+' — '+esc(r.body?.message||'')+
(r.body?.checks?'<table>'+r.body.checks.map(c=>'<tr><td>'+mark(c.pass)+'</td><td>'+esc(c.label)+'</td><td class=muted>'+esc(c.detail)+'</td></tr>').join('')+'</table>':'')+'</div>'}
async function guardWrongPayTo(){busy(event?.target,async()=>{const r=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:'0.01',payTo:STATUS?.demoPayer||'4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F',description:'guard demo: wrong payTo'})});$('guardOut').innerHTML=guardView('Invoice to an address that is not the badge owner',r)+$('guardOut').innerHTML;loadStatus()})}
async function guardRevoked(){busy(event?.target,async()=>{const rb=await api('/api/demo/revoked-badge');if(!rb.body?.badge){$('guardOut').innerHTML=pre(rb.body);return}const r=await api('/api/invoices',{method:'POST',body:JSON.stringify({badge:rb.body.badge,amount:'0.01',description:'guard demo: revoked badge'})});$('guardOut').innerHTML=guardView('Invoice for revoked testnet agent #'+rb.body.tokenId+' ('+rb.body.badge+')',r)+$('guardOut').innerHTML;loadStatus()})}
async function guardForeign(){busy(event?.target,async()=>{const r=await api('/api/invoices',{method:'POST',body:JSON.stringify({badge:'Mf22soLh1NuZYFgBK8iSs',amount:'0.01'})});$('guardOut').innerHTML=guardView('Badge token from another contract',r)+$('guardOut').innerHTML})}
async function guardHighValue(){busy(event?.target,async()=>{const r=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:'150',description:'guard demo: high value'})});$('guardOut').innerHTML=guardView('150 CCD invoice without a verified Concordium ID session',r)+$('guardOut').innerHTML;loadStatus()})}
let LASTSIG=null;function assetChanged(){$('amount').value=$('asset').value==='CCD'?'0.01':'250000'}
async function startPayment(){busy($('payBtn'),async()=>{const out=$('payOut');out.innerHTML='';const step=(t,h,cls='done')=>out.insertAdjacentHTML('beforeend','<div class="step '+cls+'"><b>'+t+'</b>'+h+'</div>');
const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:$('amount').value,asset:$('asset').value,description:'Live demo x402 payment'})});if(c.status!==201){step('Create invoice → HTTP '+c.status,pre(c.body),'fail');return}
const inv=c.body.invoice;step('1. Invoice '+esc(inv.id),' payTo '+acct(inv.payTo)+' · '+esc(inv.amountDisplay)+' · guard passed ('+c.body.guard.checks.length+' checks)');
const r1=await fetch(inv.x402Url.replace(location.origin,''));const pr=r1.headers.get('PAYMENT-REQUIRED');step('2. GET '+esc(new URL(inv.x402Url).pathname)+' → HTTP '+r1.status,' PAYMENT-REQUIRED (decoded):'+pre(pr?b64(pr).accepts[0]:await r1.text()),r1.status===402?'done':'fail');if(r1.status!==402)return;
const s=await api('/api/demo/payer/sign',{method:'POST',body:JSON.stringify({invoiceId:inv.id})});if(s.status!==200){step('3. Payer signature → HTTP '+s.status,pre(s.body),'fail');return}
LASTSIG=s.body.paymentSignature;$('replayBtn').disabled=false;const t=s.body.payload.payload.signedTransaction;step('3. Payer agent signed V1 transaction',' sender '+acct(t.header.sender)+' · sponsor '+acct(t.header.sponsor.account)+' · nonce '+t.header.nonce+' · signatures: sender ✔, sponsor slot empty'+pre(t));
step('4. GET with PAYMENT-SIGNATURE',' facilitator verifies 9 rules, adds sponsor signature, submits, waits for finality… <span class=muted id=wait>⏳</span>','');
const t0=Date.now();const r2=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':LASTSIG}});const body=await r2.json();const resp=r2.headers.get('PAYMENT-RESPONSE');
step('5. HTTP '+r2.status+' in '+((Date.now()-t0)/1000).toFixed(1)+'s',r2.status===200?' <b class=ok>PAID</b> · tx '+tx(body.receipt.txHash)+' · payer fee <b>0 CCD</b> · sponsor fee '+(body.receipt.sponsorFeeMicroCcd/1e6)+' CCD · PAYMENT-RESPONSE:'+pre(resp?b64(resp):null)+'Independent wallet-proxy cross-check:'+pre(body.settlement?.crossCheck):pre(body),r2.status===200?'done':'fail');
loadStatus();loadAudit()})}
async function replay(){busy($('replayBtn'),async()=>{const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:$('amount').value,asset:$('asset').value,description:'replay attempt'})});const inv=c.body.invoice;const r=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':LASTSIG}});
$('payOut').insertAdjacentHTML('beforeend','<div class="step done"><b>Replay of the previous PAYMENT-SIGNATURE on '+esc(inv.id)+' → HTTP '+r.status+'</b>'+pre(await r.json())+'</div>')})}
async function loadAudit(){const {body:a}=await api('/api/audit?limit=500');const e=a.entries.slice(-14).reverse();
$('auditOut').innerHTML='<p>'+(a.verification.valid?'<b class=ok>Hash chain valid</b>':'<b class=bad>Chain broken at '+a.verification.brokenAt+'</b>')+' · '+a.head.count+' entries<br><span class=muted>head</span> <code>'+short(a.head.head)+'</code> <span class=muted>merkle</span> <code>'+short(a.head.merkle)+'</code></p><table><tr><th>#</th><th>event</th><th>hash</th></tr>'+e.map(x=>'<tr><td>'+x.seq+'</td><td>'+esc(x.type)+'</td><td><code>'+short(x.hash)+'</code></td></tr>').join('')+'</table>';
$('anchorOut').innerHTML='<table><tr><th>anchored #</th><th>RegisterData tx</th><th>status</th><th></th></tr>'+a.anchors.map(x=>'<tr><td>'+x.auditSeq+'</td><td>'+tx(x.txHash)+'</td><td>'+esc(x.status)+'</td><td>'+(x.txHash?'<button class=ghost onclick="verifyAnchor(\\''+x.txHash+'\\')">verify</button>':'')+'</td></tr>').join('')+'</table><div id=anchorVerify></div>'}
async function anchorNow(){busy(event?.target,async()=>{const r=await api('/api/audit/anchor',{method:'POST'});if(r.status!==200)alert(JSON.stringify(r.body));loadAudit();loadStatus()})}
async function verifyAnchor(h){const {body:v}=await api('/api/audit/anchors/'+h);$('anchorVerify').innerHTML='<p>'+(v.matches?'<b class=ok>On-chain anchor matches the recomputed log</b>':'<b class=bad>Mismatch</b>')+'</p><table><tr><th></th><th>on chain ('+tx(v.txHash)+')</th><th>recomputed</th></tr><tr><td>entries</td><td>'+v.anchored?.seq+'</td><td>'+v.recomputed?.entries+'</td></tr><tr><td>head</td><td><code>'+short(v.anchored?.head)+'</code></td><td><code>'+short(v.recomputed?.head)+'</code></td></tr><tr><td>merkle</td><td><code>'+short(v.anchored?.merkle)+'</code></td><td><code>'+short(v.recomputed?.merkle)+'</code></td></tr></table>'}
let ZK=null;
async function zkRequest(){busy(event?.target,async()=>{$('zkOut').innerHTML='<p class=muted>Anchoring the request on chain (RegisterData, ~10 s)…</p>';const r=await api('/api/zk/request',{method:'POST',body:JSON.stringify({purpose:'high-value-invoice'})});if(r.status!==201){$('zkOut').innerHTML=pre(r.body);return}ZK=r.body;$('zkWalletBtn').disabled=false;$('zkDemoBtn').disabled=false;
$('zkOut').innerHTML='<p>Session <code>'+esc(ZK.sessionId)+'</code> · request anchor '+tx(ZK.requestAnchorTx)+'</p>'+pre(ZK.request)})}
async function zkDemo(){busy($('zkDemoBtn'),async()=>{$('zkOut').insertAdjacentHTML('beforeend','<p class=muted>The demo identity (issued by the testnet Test IDP) builds a zero-knowledge proof of age 18+ for this anchored request, as a wallet would. No attribute is revealed…</p>');const p=await api('/api/zk/demo-holder',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId})});if(p.status!==200){$('zkOut').insertAdjacentHTML('beforeend',pre(p.body));return}$('zkOut').insertAdjacentHTML('beforeend','<p>Presentation ('+JSON.stringify(p.body.presentation).length+' bytes) from '+esc(p.body.holder)+'. Verifying against chain and anchoring the audit record…</p>');const r=await api('/api/zk/verify',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId,presentation:p.body.presentation})});$('zkOut').insertAdjacentHTML('beforeend',r.status===200?'<p class=ok>Verified · audit record anchor '+tx(r.body.auditAnchorTx)+'</p>'+pre(r.body):pre(r.body))})}
async function zkProve(){busy($('zkWalletBtn'),async()=>{if(!window.concordium){$('zkOut').insertAdjacentHTML('beforeend','<p class=warn>Concordium Wallet for Web was not detected in this browser. Install it, create a testnet identity, then retry. The anchored request above stays valid for 30 minutes.</p>');return}
const mod=await import('/zk-wallet.js');const presentation=await mod.prove(ZK.request);const r=await api('/api/zk/verify',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId,presentation})});$('zkOut').insertAdjacentHTML('beforeend',pre(r.body))})}
async function loadPlt(){busy(event?.target,async()=>{const {body}=await api('/api/plt');$('pltOut').innerHTML='<table><tr><th>token</th><th>name</th><th>decimals</th><th>paused</th></tr>'+body.slice(0,12).map(t=>'<tr><td>'+esc(t.tokenId)+'</td><td>'+esc(t.name)+'</td><td>'+t.decimals+'</td><td>'+t.paused+'</td></tr>').join('')+'</table>'})}
async function mcpList(){busy(event?.target,async()=>{const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});const j=await r.json();$('mcpOut').innerHTML=pre(j.result?.tools?.map(t=>t.name)??j)})}
loadStatus();verifyBadge();loadAudit();
</script></body></html>`
}
