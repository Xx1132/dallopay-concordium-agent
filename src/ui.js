// Live demo page for judges. Plain HTML + fetch; every number on it comes from a live API call.
import { svg, FAVICON } from './brand.js'
export function renderUi({publicUrl}) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DalloPay Trusted Payment Agent — Concordium Live Demo</title>
<meta name="description" content="Identity-gated agent payments on Concordium: CIS-8004 badges, a zero-knowledge age proof, 0-fee x402 payments, settlement on Base and Solana, post-quantum receipts.">
<link rel="icon" href="${FAVICON}">
<style>
:root{--text:#f8fafc;--soft:#c3d1e7;--muted:#9fb0cc;--link:#9cc5ff;--action:#2563eb;--action-hover:#1d4ed8;--ok:#34d399;--bad:#f87171;--warn:#fbbf24;--line:rgba(214,228,255,.12);--line-strong:rgba(214,228,255,.2);--pill:rgba(214,228,255,.1);--pill-hover:rgba(214,228,255,.16);--ivory:#f4f1e8;--ink:#0b1830;--control:#0a1a36;
--edge:inset 0 1px 0 rgba(255,255,255,.14),inset 0 -1px 0 rgba(1,6,18,.3);--drop:0 10px 22px -14px rgba(1,6,18,.72);
--grain:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22200%22%20height%3D%22200%22%3E%3Cfilter%20id%3D%22n%22%3E%3CfeTurbulence%20type%3D%22fractalNoise%22%20baseFrequency%3D%22.85%22%20numOctaves%3D%222%22%20stitchTiles%3D%22stitch%22%2F%3E%3CfeColorMatrix%20values%3D%220%200%200%200%201%200%200%200%200%201%200%200%200%200%201%200%200%200%20.34%20-.13%22%2F%3E%3C%2Ffilter%3E%3Crect%20width%3D%22200%22%20height%3D%22200%22%20filter%3D%22url(%23n)%22%2F%3E%3C%2Fsvg%3E");--block:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22200%22%20height%3D%22200%22%3E%3Cfilter%20id%3D%22n%22%3E%3CfeTurbulence%20type%3D%22fractalNoise%22%20baseFrequency%3D%22.85%22%20numOctaves%3D%222%22%20stitchTiles%3D%22stitch%22%2F%3E%3CfeColorMatrix%20values%3D%220%200%200%200%201%200%200%200%200%201%200%200%200%200%201%200%200%200%20.34%20-.13%22%2F%3E%3C%2Ffilter%3E%3Crect%20width%3D%22200%22%20height%3D%22200%22%20filter%3D%22url(%23n)%22%2F%3E%3C%2Fsvg%3E") 0 0/200px 200px,linear-gradient(rgba(4,14,34,.38),rgba(4,14,34,.38)),radial-gradient(ellipse 60% 90% at 18% 0%,rgba(44,82,134,.42) 0,rgba(44,82,134,0) 100%),radial-gradient(ellipse 50% 80% at 104% 60%,rgba(1,0,30,.6) 0,rgba(1,0,30,0) 100%),linear-gradient(96deg,rgba(7,38,69,.82) 0,rgba(11,45,86,.82) 26%,rgba(10,41,80,.82) 46%,rgba(6,28,66,.82) 62%,rgba(2,16,45,.82) 78%,rgba(1,0,30,.82) 100%);--accent:var(--link)}
*{box-sizing:border-box}html{background:#030915;scroll-behavior:smooth;scroll-padding-top:132px}
html::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(0deg,#07111f 0,rgba(7,17,31,0) 22%),var(--grain) 0 0/200px 200px,radial-gradient(ellipse 34% 96% at 106% 56%,#01001e 0,rgba(1,0,30,.82) 42%,rgba(1,0,30,0) 100%),radial-gradient(ellipse 18% 42% at 68% 40%,rgba(44,82,134,.6) 0,rgba(44,82,134,0) 100%),radial-gradient(ellipse 30% 30% at 56% 4%,rgba(40,78,128,.6) 0,rgba(40,78,128,0) 100%),radial-gradient(ellipse 34% 42% at 20% 104%,rgba(98,130,168,.55) 0,rgba(98,130,168,0) 100%),radial-gradient(ellipse 44% 62% at 26% 44%,rgba(38,70,112,.92) 0,rgba(38,70,112,0) 100%),linear-gradient(96deg,#072645 0,#0b2d56 26%,#0a2950 46%,#061c42 62%,#02102d 78%,#01001e 100%)}
body{margin:0;background:transparent;color:var(--text);font:15px/1.55 Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-variant-ligatures:none;-webkit-font-smoothing:antialiased}
a{color:var(--link);text-decoration:none}a:hover{text-decoration:underline}
:focus-visible{outline:2px solid #8ab4ff;outline-offset:2px;border-radius:8px}
.wrap{max-width:1180px;margin:0 auto;padding:0 24px}
.top{position:sticky;top:0;z-index:30;background:rgba(5,16,36,.72);-webkit-backdrop-filter:blur(22px) saturate(135%);backdrop-filter:blur(22px) saturate(135%);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px;flex-wrap:wrap;padding-top:8px;padding-bottom:8px}
.brand{display:flex;align-items:center;gap:10px;color:var(--text);font-weight:750;font-size:19px;letter-spacing:-.04em}.brand:hover{text-decoration:none}
.brand svg{flex:0 0 auto;width:34px;height:34px;border-radius:9px;box-shadow:var(--edge)}
.brand small{font-weight:500;font-size:13px;letter-spacing:0;color:var(--muted);margin-left:2px}
.status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:var(--soft)}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:999px;background:var(--pill);border:1px solid var(--line);font-size:12.5px;color:var(--soft);white-space:nowrap}
.chip a{color:inherit}.chip.live{color:#a7f3d0;background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.28)}.chip.live::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--ok)}
.chip.down{color:#fde68a;background:rgba(251,191,36,.1);border-color:rgba(251,191,36,.3)}
.health{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.hp{display:inline-flex;align-items:center;gap:7px;padding:4px 11px 4px 9px;border-radius:999px;background:var(--pill);border:1px solid var(--line);font-size:12.5px;font-weight:600;color:var(--soft);white-space:nowrap}
.hp:hover{text-decoration:none;border-color:var(--line-strong)}
.hp i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--muted)}
.hp small{font-weight:500;font-size:11.5px;opacity:.78}
.hp.ok{color:#a7f3d0;background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.28)}.hp.ok i{background:var(--ok);box-shadow:0 0 0 3px rgba(52,211,153,.18)}
.hp.warn{color:#fde68a;background:rgba(251,191,36,.1);border-color:rgba(251,191,36,.3)}.hp.warn i{background:var(--warn);box-shadow:0 0 0 3px rgba(251,191,36,.16)}
.hp.bad{color:#fecaca;background:rgba(248,113,113,.11);border-color:rgba(248,113,113,.34)}.hp.bad i{background:var(--bad);box-shadow:0 0 0 3px rgba(248,113,113,.18)}
.hp.ping i{animation:hping .9s ease-out 1}@keyframes hping{0%{transform:scale(.55)}55%{transform:scale(1.5)}100%{transform:scale(1)}}
a.btn{display:inline-flex;align-items:center;gap:8px;min-height:42px;padding:9px 16px;border-radius:12px;background:var(--pill);color:var(--text);border:1px solid var(--line);font-weight:650;font-size:14.5px;box-shadow:var(--edge)}a.btn:hover{text-decoration:none;background:var(--pill-hover);border-color:var(--line-strong)}
.hp.doc{border-style:solid}.hp.doc b{font-weight:750}
button.cta.wallet{background:linear-gradient(180deg,rgba(156,197,255,.22),rgba(37,99,235,.18));border-color:rgba(156,197,255,.55);box-shadow:var(--edge),0 14px 30px -16px rgba(96,165,250,.85)}
button.cta.wallet:hover{background:linear-gradient(180deg,rgba(156,197,255,.32),rgba(37,99,235,.28))}
.wgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin:14px 0 4px}.wgrid>*{min-width:0}
.wcol{padding:16px;border-radius:16px;background:rgba(214,228,255,.05);border:1px solid var(--line)}.wcol h3{margin:0 0 4px}.wcol p{margin:4px 0 10px;font-size:13.5px;color:var(--soft)}
.wacct{display:inline-flex;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.3);color:#a7f3d0;font-size:13px;font-weight:600}
@media(max-width:980px){.wgrid{grid-template-columns:1fr}}
#wAcct{display:block;flex:1 1 100%;min-width:0}#wAcct b.warn,#wAcct b.bad{display:inline;white-space:normal;border-radius:12px;line-height:1.7;-webkit-box-decoration-break:clone;box-decoration-break:clone}#wallet .row{flex-wrap:wrap}
.mpath{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0 4px;font-size:12.5px;color:var(--muted)}
.mpath span{padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:rgba(214,228,255,.06);font-family:ui-monospace,Consolas,monospace;color:#d7e3f8}
.mpath span.leaf{border-color:rgba(156,197,255,.45);color:#cfe3ff}.mpath span.root{border-color:rgba(52,211,153,.4);color:#a7f3d0}
.atk{margin:10px 0;padding:12px 14px 12px 16px;border-radius:14px;background:rgba(214,228,255,.05);border:1px solid var(--line);border-left:3px solid var(--bad);overflow-wrap:anywhere}
.atk.open{border-left-color:var(--ok)}.atk h4{margin:0 0 4px;font-size:14.5px;font-weight:650;letter-spacing:-.01em}.atk p{margin:4px 0;font-size:13.5px;color:var(--soft)}
.atk code.err{display:inline-block;padding:1px 9px;border-radius:999px;background:rgba(248,113,113,.12);border:1px solid rgba(248,113,113,.34);color:#fecaca;font-weight:650}
.hero{padding:56px 0 28px}.hero .wrap{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:40px;align-items:center}
.kicker{display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:var(--pill);border:1px solid var(--line);font-size:12.5px;color:var(--soft);letter-spacing:.02em}
.kicker::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--ok)}
h1{margin:18px 0 14px;font-size:clamp(32px,3.7vw,50px);line-height:1.04;letter-spacing:-.045em;font-weight:760}
h1 em{font-style:normal;color:var(--link)}
.sub{margin:0 0 26px;font-size:clamp(16px,1.35vw,18.5px);color:var(--soft);max-width:54ch}
.cta-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.fine{margin:16px 0 0;font-size:13px;color:var(--muted)}
.hero .wrap>.hlead{grid-column:1/-1}.hero h1{margin-bottom:22px}
.pipe{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:34px;counter-reset:none}
.pipe li{position:relative;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:18px;background:var(--block);border:1px solid var(--line);box-shadow:var(--edge),var(--drop)}
.pipe li+li::before{content:"";position:absolute;left:-30px;top:50%;width:22px;height:2px;background:var(--link);opacity:.75}
.pipe li+li::after{content:"";position:absolute;left:-14px;top:calc(50% - 5px);border:5px solid transparent;border-left:7px solid var(--link);opacity:.75}
.pipe .pn{position:absolute;top:-9px;left:14px;font-size:11px;font-weight:700;line-height:18px;padding:0 7px;border-radius:9px;background:var(--action);color:#fff}
.pipe .pi{flex:0 0 46px;height:46px;display:grid;place-items:center;border-radius:13px;background:rgba(214,228,255,.07);color:var(--link)}
.pipe b{display:block;font-size:16.5px;letter-spacing:-.02em}.pipe small{display:block;margin-top:3px;font-size:13px;line-height:1.4;color:var(--soft)}
.hero .kicker a{color:inherit;text-decoration:underline;text-underline-offset:3px}
@media(max-width:980px){.pipe{grid-template-columns:1fr;gap:22px}.pipe li+li::before{left:50%;top:-20px;width:2px;height:16px}.pipe li+li::after{left:calc(50% - 5px);top:-8px;border:5px solid transparent;border-top:7px solid var(--link)}}
.kpis{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.kpi{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;text-align:left;width:100%;min-height:100%;padding:18px 18px 16px;border-radius:20px;background:var(--block);border:1px solid var(--line);box-shadow:var(--edge),var(--drop);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:var(--text);cursor:pointer;font:inherit;transition:border-color .16s ease}
.kpi:hover{border-color:var(--line-strong);background:var(--block)}
.kpi .ico{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--pill);color:var(--link);margin-bottom:12px}
.kpi b{display:block;font-size:clamp(24px,2.5vw,32px);line-height:1.05;letter-spacing:-.03em;font-weight:740;font-variant-numeric:tabular-nums}
.kpi span{display:block;margin-top:6px;font-size:14px;font-weight:600;color:var(--text)}
.kpi small{display:block;margin-top:4px;font-size:12.5px;color:var(--muted);line-height:1.45}
button{appearance:none;border:1px solid transparent;border-radius:12px;min-height:42px;padding:9px 16px;font:inherit;font-weight:650;font-size:14.5px;cursor:pointer;background:var(--action);color:#fff;box-shadow:var(--edge);transition:background-color .14s ease,border-color .14s ease,transform .12s ease}
button:hover{background:var(--action-hover)}button:active{transform:scale(.985)}
button.ghost{background:var(--pill);color:var(--text);border-color:var(--line)}button.ghost:hover{background:var(--pill-hover);border-color:var(--line-strong)}
button.danger{background:rgba(248,113,113,.1);color:#fecaca;border-color:rgba(248,113,113,.32)}button.danger:hover{background:rgba(248,113,113,.18)}
button:disabled{opacity:.5;cursor:not-allowed;transform:none}
button.cta{min-height:52px;padding:12px 22px;font-size:16px;border-radius:14px;display:inline-flex;align-items:center;gap:10px;box-shadow:var(--edge),0 14px 30px -16px rgba(37,99,235,.9)}
button.cta.ghost{box-shadow:var(--edge)}
button.cta.kill{background:linear-gradient(180deg,rgba(248,113,113,.26),rgba(220,38,38,.2));color:#fff;border-color:rgba(248,113,113,.62);box-shadow:var(--edge),0 14px 30px -16px rgba(239,68,68,.95)}
button.cta.kill:hover{background:linear-gradient(180deg,rgba(248,113,113,.36),rgba(220,38,38,.3));border-color:rgba(252,165,165,.85)}
button.cta.kill .dot{width:10px;height:10px;border-radius:50%;background:#f87171;box-shadow:0 0 0 4px rgba(248,113,113,.22)}
.cta-links{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;margin-top:14px;font-size:14.5px}
.cta-links button{min-height:0;padding:0;background:none;border:0;box-shadow:none;color:var(--link);font-weight:600;font-size:inherit;text-decoration:underline;text-underline-offset:3px}.cta-links button:hover{background:none;color:#cfe3ff}
.killwrap{padding:0 0 26px}.killcard{border-color:rgba(248,113,113,.34)}.killcard.armed{border-color:rgba(52,211,153,.3)}
.khead{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin-bottom:6px}.khead h2{margin:0}
.kstate{display:inline-flex;align-items:center;gap:8px;padding:5px 13px;border-radius:999px;font-size:12.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;border:1px solid}
.kstate::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}
.kstate.tripped{color:#fecaca;background:rgba(248,113,113,.14);border-color:rgba(248,113,113,.4)}.kstate.armed{color:#a7f3d0;background:rgba(52,211,153,.12);border-color:rgba(52,211,153,.34)}
.kgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.92fr) minmax(0,1.16fr);gap:14px;margin:16px 0 6px}
.kcol{padding:16px 16px 12px;border-radius:16px;background:rgba(214,228,255,.05);border:1px solid var(--line);min-width:0}
.kcol.switch.on{background:rgba(248,113,113,.09);border-color:rgba(248,113,113,.36)}.kcol.now.on{border-color:rgba(248,113,113,.36)}
.kcol ul{list-style:none;margin:10px 0 0;padding:0}.kcol li{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line)}.kcol li:first-child{border-top:0}
.kcol li i{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;font-style:normal;font-weight:800;font-size:13px}
.kcol li.pass i{background:rgba(52,211,153,.16);color:#6ee7b7}.kcol li.stop i{background:rgba(248,113,113,.2);color:#fca5a5}.kcol li.wait i{background:var(--pill);color:var(--muted)}
.kcol li b{display:block;font-size:14.5px;font-weight:650}.kcol li span{display:block;font-size:12.5px;color:var(--muted);overflow-wrap:anywhere;line-height:1.45}
.kcol li.stop b{color:#fecaca}
.kbig{margin:10px 0 4px;font-size:22px;line-height:1.15;font-weight:740;letter-spacing:-.02em}.kcol.switch.on .kbig{color:#fecaca}
.kmeta{font-size:13px;color:var(--soft);line-height:1.55;overflow-wrap:anywhere}
.kfoot{margin:12px 0 0;font-size:13px;color:var(--muted)}.kfoot summary{cursor:pointer;color:var(--link);font-weight:600}
@media(max-width:980px){.kgrid{grid-template-columns:1fr}}
.tabs{position:sticky;top:var(--top-h,64px);z-index:20;padding:10px 0;background:linear-gradient(180deg,rgba(5,16,36,.86),rgba(5,16,36,.62));-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.tablist{display:flex;gap:6px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(214,228,255,.06);width:fit-content;max-width:100%}
.tablist button{min-height:38px;padding:7px 14px;border-radius:12px;background:transparent;color:var(--soft);border:0;box-shadow:none;font-weight:600;font-size:14px;white-space:nowrap}
.tablist button:hover{background:var(--pill);color:var(--text)}
.tablist button[aria-selected=true]{background:var(--ivory);color:var(--ink)}
.tablist button .n{display:inline-block;margin-right:6px;opacity:.75;font-variant-numeric:tabular-nums}
main{padding:24px 0 72px;display:block}.panel{display:grid;gap:16px}.panel[hidden]{display:none}
.card{background:var(--block);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:var(--edge),var(--drop);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);min-width:0}
.card h2{margin:0 0 6px;font-size:19px;letter-spacing:-.02em;line-height:1.25}.card h3{margin:20px 0 8px;font-size:15.5px;letter-spacing:-.01em}
.lead{margin:0 0 14px;color:var(--soft);max-width:108ch}.card .lead:last-child{margin-bottom:0}
.eyebrow{display:block;margin-bottom:8px;font-size:12px;font-weight:650;letter-spacing:.08em;text-transform:uppercase;color:var(--link)}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.grid2>*{min-width:0}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
input,select{min-height:42px;max-width:100%;background:var(--control);color:var(--text);border:1px solid var(--line-strong);border-radius:12px;padding:8px 12px;font:inherit;font-size:14.5px}
input[type=checkbox]{min-height:0;width:16px;height:16px;accent-color:var(--action);vertical-align:-2px;margin-right:6px}
.row input[size]{flex:1 1 220px;min-width:0}input::placeholder{color:#7f92b3}
label.muted{display:inline-flex;align-items:center}
.flow{list-style:none;margin:6px 0 18px;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;counter-reset:f}
.flow li{counter-increment:f;padding:12px 12px 12px;border-radius:14px;background:rgba(214,228,255,.06);border:1px solid var(--line);font-size:13px;color:var(--soft);line-height:1.4}
.flow li::before{content:counter(f);display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--pill-hover);color:var(--text);font-size:12px;font-weight:700;margin-bottom:8px}
.flow li b{display:block;color:var(--text);font-size:13.5px;margin-bottom:2px}
table{width:100%;border-collapse:collapse;font-size:13.5px;margin:6px 0}th,td{border-bottom:1px solid var(--line);padding:9px 10px;text-align:left;vertical-align:top;overflow-wrap:break-word}td code,td a{overflow-wrap:anywhere}
th{color:var(--muted);font-weight:600;font-size:12px;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap}tr:last-child td{border-bottom:0}
.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}.muted{color:var(--muted)}
b.ok,b.bad,b.warn{display:inline-block;padding:1px 10px;border-radius:999px;font-weight:650;font-size:.93em;border:1px solid;white-space:nowrap}
b.ok{background:rgba(52,211,153,.11);border-color:rgba(52,211,153,.3);color:#a7f3d0}b.bad{background:rgba(248,113,113,.11);border-color:rgba(248,113,113,.32);color:#fecaca}b.warn{background:rgba(251,191,36,.1);border-color:rgba(251,191,36,.3);color:#fde68a}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}code{color:#d7e3f8;overflow-wrap:anywhere}
pre{background:rgba(2,9,24,.62);border:1px solid var(--line);border-radius:12px;padding:12px 14px;overflow:auto;max-height:320px;white-space:pre-wrap;word-break:break-all;color:#d7e3f8;margin:8px 0}
.pill{display:inline-block;padding:2px 9px;border-radius:999px;border:1px solid var(--line);font-size:12px;margin:2px 4px 2px 0}
.pq{display:inline-flex;align-items:center;gap:6px;padding:3px 11px;border-radius:999px;background:rgba(156,197,255,.12);border:1px solid rgba(156,197,255,.34);color:#cfe3ff;font-size:12.5px;font-weight:650}
.pq::before{content:"";width:7px;height:7px;border-radius:2px;background:var(--link);transform:rotate(45deg)}
.step{position:relative;margin:10px 0;padding:12px 14px 12px 16px;border-radius:14px;background:rgba(214,228,255,.05);border:1px solid var(--line);border-left:3px solid var(--line-strong);overflow-wrap:anywhere}
.step.done{border-left-color:var(--ok)}.step.fail{border-left-color:var(--bad)}.step>b:first-child{margin-right:6px}.step p{margin:8px 0}
#iPresets button,#gPresets button{min-height:34px;padding:5px 12px;font-size:13px;border-radius:999px}td button{min-height:32px;padding:4px 12px;font-size:13px;border-radius:10px}
.foot{border-top:1px solid var(--line);padding:22px 0 40px;color:var(--muted);font-size:13px}.foot .wrap{display:flex;flex-wrap:wrap;gap:8px 20px;justify-content:space-between}
@media(max-width:980px){.hero{padding-top:36px}.hero .wrap{grid-template-columns:1fr;gap:28px}.flow{grid-template-columns:repeat(3,minmax(0,1fr))}.grid2{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){.wrap{padding:0 16px}.top .wrap{min-height:56px}.tabs{position:static}.brand small{display:none}.card{padding:18px 16px;border-radius:18px}table{display:block;overflow-x:auto}.tablist{width:100%}.tablist button{flex:1 1 auto}}
@media(max-width:520px){.kpi{padding:14px 14px 12px;border-radius:16px}.kpi small{display:none}.kpi b{font-size:21px}.kpi .ico{margin-bottom:8px}.flow{grid-template-columns:1fr 1fr}button.cta{width:100%;justify-content:center}.status .chip.opt{display:none}}
@media(max-width:520px){.hp small{display:none}.top{position:static}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}button{transition:none}.hp.ping i{animation:none}}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.top,.tabs{background:#06142b}}
</style></head><body>
<header class="top"><div class="wrap"><a class="brand" href="/">${svg('icon', 34, 'hd')}DalloPay<small>Trusted Payment Agent · Concordium testnet</small></a>
<div class="status"><div class="health" id="health" role="status" aria-label="Live health checks">
<a class="hp" id="hpBadge" href="/api/health" target="_blank" title="Checking…"><i></i><span>Agent #1776 Badge</span></a>
<a class="hp" id="hpRpc" href="/api/health" target="_blank" title="Checking…"><i></i><span>Testnet RPC</span></a>
<a class="hp" id="hpRelay" href="/api/health" target="_blank" title="Checking…"><i></i><span>Cross-Chain Relayer</span></a>
<a class="hp doc" id="hpDoctor" href="/api/x402-doctor" target="_blank" title="x402 Doctor's Concordium seller check of this agent"><i></i><span>x402 Doctor</span></a></div>
<span id="status" class="status"></span></div></div></header>

<section class="hero"><div class="wrap"><div class="hlead">
<span class="kicker"><span><a href="https://dallopay.com" target="_blank" rel="noopener">DalloPay</a> runs stablecoin payments at dallopay.com · this agent: Concordium testnet</span></span>
<h1>Stablecoin payments for AI agents.<br><em>Identity first, then the money moves.</em></h1>
<ol class="pipe" aria-label="How a payment moves">
<li><span class="pn">1</span><div class="pi">${svg('mark', 30, 'pm')}</div><div><b>DalloPay Merchant</b><small>x402 invoice priced in USD · HTTP 402</small></div></li>
<li><span class="pn">2</span><div class="pi"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/></svg></div><div><b>Concordium ZK &amp; Guard</b><small>CIS-8004 badges · ZK 18+ proof · 0 CCD sponsored fee · replays refused</small></div></li>
<li><span class="pn">3</span><div class="pi"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18M5 17V9M19 17V9M5 9c3 4 11 4 14 0M9 17v-5M15 17v-5M12 17v-6"/></svg></div><div><b>Cross-Chain Settlement</b><small>Base Sepolia + Solana devnet · badge-bound wallets · Merkle root on Concordium</small></div></li>
</ol></div><div>
<p class="sub">When an AI agent pays instead of a person, two questions come first: who gets paid, and can this payment be replayed? This agent answers both on Concordium before any money moves, then settles the merchant on Base and Solana, with a post-quantum receipt for every step.</p>
<div class="cta-row"><button class="cta" onclick="runFromHero()"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>Run One-Click Settlement</button><button class="cta wallet" id="walletBtn" onclick="walletOpen()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 14.5h2"/></svg>Connect Concordium Wallet</button><button class="cta kill" id="killBtn" onclick="killDemo()"><span class="dot" aria-hidden="true"></span>Judge Kill-Switch Demo</button></div>
<div class="cta-links"><button onclick="goTab('x402',true);replayDemo(true)">Replay attack demo</button><button onclick="goTab('audit',true);exportAudit()">Audit evidence export</button><button onclick="goTab('audit',true)">Verify it yourself</button><a href="/deck">Pitch deck →</a></div>
<p class="fine">No wallet needed for the demo; with Concordium Wallet for Web you can pay or pin a card hash yourself. Settlement: about 45 seconds. Kill switch: revoke a seller's badge on chain and its invoices, x402 payments and Base + Solana settlement stop. A used payment is refused with HTTP 402. Testnet only.</p>
</div>
<div class="kpis" aria-label="Key results">
<button class="kpi" onclick="goTab('interop',true)"><div class="ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="6" r="1.8"/><circle cx="19.5" cy="6" r="1.8"/><circle cx="4.5" cy="18" r="1.8"/><circle cx="19.5" cy="18" r="1.8"/><path d="M9.6 10.3 6 7.2M14.4 10.3 18 7.2M9.6 13.7 6 16.8M14.4 13.7 18 16.8"/></svg></div><b id="kpiTeams">10</b><span>teams' x402 sellers checked</span><small id="kpiTeamsSub">3 paid · 6 refused before signing</small></button>
<button class="kpi" onclick="goTab('flow',true)"><div class="ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18M5 17V9M19 17V9M5 9c3 4 11 4 14 0M9 17v-5M15 17v-5M12 17v-6"/></svg></div><b>Base + Solana</b><span>cross-chain settlement</span><small id="kpiSettle">real Base Sepolia (ERC-4337) and Solana devnet transactions</small></button>
<button class="kpi" onclick="goTab('audit',true)"><div class="ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/></svg></div><b>ML-DSA-65</b><span>post-quantum signatures</span><small>FIPS 204 + Ed25519 on every receipt and audit anchor; key pinned on chain</small></button>
<button class="kpi" onclick="goTab('x402',true)"><div class="ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.2c0-1.4 1.1-2.2 2.5-2.2s2.5.8 2.5 2.2v5.6c0 1.4-1.1 2.2-2.5 2.2s-2.5-.8-2.5-2.2Z"/></svg></div><b>0 CCD</b><span>payer fee</span><small>x402 with V1 sponsored transactions, in CCD and in a PLT</small></button>
</div></div></section>

<section class="killwrap" id="wallet" hidden aria-live="polite"><div class="wrap"><div class="card">
<div class="khead"><span class="eyebrow" style="margin:0">Your own wallet · Concordium testnet</span><h2>Sign it yourself: pay over x402, or pin a card hash on chain</h2></div>
<p class="lead">The server demo needs no wallet. Here Concordium Wallet for Web signs instead, from your own testnet account: this page only asks the wallet; it never sees a key. Both need a little test CCD for the network fee (the testnet faucet is in the wallet).</p>
<div class="row"><span id="wAcct" class="muted">Not connected.</span> <button class="ghost" onclick="walletConnect()" id="wConnect">Connect Concordium Wallet</button></div>
<div class="wgrid">
<div class="wcol"><h3>Pay 0.1 test CCD over x402</h3><p>A fresh invoice answers HTTP 402. Your wallet sends the transfer with the invoice id as memo; the payment is then presented to the same x402 URL as <code>PAYMENT-SIGNATURE</code> with its transaction hash, and checked on chain (recipient, exact amount, memo, sender, not used before) before the 200. You pay the network fee yourself here; the sponsored 0-fee path is the server demo.</p>
<button onclick="walletPay()" id="wPay">Pay 0.1 test CCD with my wallet</button><div id="wPayOut"></div></div>
<div class="wcol"><h3>Pin an agent card’s hash in CIS-8004</h3><p>The agent serves a card for your account. Your wallet registers a test agent in the official registry &lt;12802,0&gt; with that card’s URL and SHA-256 (or calls <code>setAgentURI</code> on the test agent you pinned before). Then x402-guard compares the bytes served with the hash on chain.</p>
<button onclick="walletPin()" id="wPin">Pin my card hash on chain</button><div id="wPinOut"></div></div>
</div></div></div></section>

<section class="killwrap" id="kill" hidden aria-live="polite"><div class="wrap"><div class="card killcard" id="killCard"><div id="killOut"></div></div></div></section>

<nav class="tabs" id="tabs" aria-label="Sections"><div class="wrap"><div class="tablist" role="tablist">
<button role="tab" id="tabbtn-flow" aria-controls="tab-flow" aria-selected="true" onclick="goTab('flow')"><span class="n">①</span>One-Click Flow</button>
<button role="tab" id="tabbtn-identity" aria-controls="tab-identity" aria-selected="false" tabindex="-1" onclick="goTab('identity')"><span class="n">②</span>Identity &amp; Guard</button>
<button role="tab" id="tabbtn-x402" aria-controls="tab-x402" aria-selected="false" tabindex="-1" onclick="goTab('x402')"><span class="n">③</span>x402 &amp; PLT</button>
<button role="tab" id="tabbtn-interop" aria-controls="tab-interop" aria-selected="false" tabindex="-1" onclick="goTab('interop')"><span class="n">④</span>Interop (10 Teams)</button>
<button role="tab" id="tabbtn-audit" aria-controls="tab-audit" aria-selected="false" tabindex="-1" onclick="goTab('audit')"><span class="n">⑤</span>Audit &amp; PQC Verify</button>
</div></div></nav>

<main><div class="wrap">
<section class="panel" id="tab-flow" role="tabpanel" aria-labelledby="tabbtn-flow">
<div class="card"><span class="eyebrow">One click</span><h2>Identity-gated cross-chain settlement</h2>
<p class="lead">One run, every step live on chain. Nothing settles unless every identity gate holds, and it settles only to the wallets the merchant bound to its badge in CIS-8.</p>
<ol class="flow"><li><b>Seller badge</b>CIS-8004 #1776 and its CIS-8 payout keys</li><li><b>ZK age proof</b>buyer #2008 proves age ≥ 18, nothing revealed</li><li><b>x402 payment</b>0.25 EUDemo (PLT), payer fee 0 CCD</li><li><b>Live quote</b>invoice priced in USD from market sources</li><li><b>Settlement</b>real Base Sepolia and Solana devnet transactions</li><li><b>PQ receipt</b>ML-DSA-65 + Ed25519, anchored on chain</li></ol>
<div class="row"><button onclick="runSettlement()" id="xBtn">Run One-Click Settlement</button><button class="ghost" onclick="lastSettlement()">Show the latest settlement</button></div>
<div id="xOut"></div></div>
</section>

<section class="panel" id="tab-identity" role="tabpanel" aria-labelledby="tabbtn-identity" hidden>
<div class="card"><span class="eyebrow">CIS-8004 · CIS-8</span><h2>Merchant badge and cross-chain payout keys</h2>
<p class="lead">Resolved live through Concordium's hosted Agent Registry MCP. The agent card is fetched and re-hashed here; the Base and Solana payout keys are checked with CIS-8 <code>owner_of_key</code>.</p>
<div class="row"><input id="badge" size="28" value="JyP9YR7FtcBfA9LCHLQHU" aria-label="Badge token address"><button onclick="verifyBadge()">Verify badge</button></div>
<div id="badgeOut"></div>
<div class="row"><select id="xchain" onchange="fillKey(true)" aria-label="External chain"><option value="base">Base (secp256k1 uncompressed)</option><option value="solana">Solana (ed25519)</option></select><input id="xkey" size="60" placeholder="external public key hex" aria-label="External public key"><button class="ghost" onclick="checkKey()">owner_of_key</button></div>
<div id="keyOut"></div></div>
<div class="grid2">
<div class="card"><span class="eyebrow">Pre-flight Guard</span><h2>Refused before any transaction exists</h2>
<p class="lead">Each button calls the real invoice API. The guard re-checks badge status, card hash and payTo ownership, answers 403 / 400 / 409 and writes the refusal to the audit log.</p>
<div class="row"><button class="danger" onclick="guardWrongPayTo()">payTo ≠ badge owner</button><button class="danger" onclick="guardRevoked()">Revoked badge</button><button class="danger" onclick="guardForeign()">Non-official registry</button><button class="danger" onclick="guardHighValue()">150 CCD without ID proof</button></div>
<div id="guardOut"></div></div>
<div class="card"><span class="eyebrow">Concordium ID · Verify &amp; Access</span><h2>Zero-knowledge age gate</h2>
<p class="lead">The request is anchored on chain, the holder answers with a zero-knowledge presentation, and only an audit-record hash is kept and anchored. No personal data is stored.</p>
<div class="row"><button onclick="zkRequest()">Create anchored request</button><button class="ghost" id="zkWalletBtn" onclick="zkProve()" disabled>Prove with Concordium Wallet</button><button class="ghost" id="zkDemoBtn" onclick="zkDemo()" disabled>Prove with the demo identity</button></div>
<div id="zkOut"></div></div>
</div>
</section>

<section class="panel" id="tab-x402" role="tabpanel" aria-labelledby="tabbtn-x402" hidden>
<div class="card"><span class="eyebrow">HTTP 402 · V1 sponsored transaction</span><h2>x402 payment, payer fee 0 CCD</h2>
<p class="lead">The payer agent signs as <b>sender only</b>; the facilitator adds the <b>sponsor</b> signature, submits to testnet and waits for finality.</p>
<div class="row">Amount <input id="amount" value="0.01" size="8" aria-label="Amount"> <select id="asset" onchange="assetChanged()" aria-label="Asset"><option value="CCD">CCD (demo max 0.05)</option><option value="EUDemo">EUDemo PLT, smallest units (demo max 1000000 = 1 EUDemo)</option></select> <label class="muted"><input type="checkbox" id="reqBuyer"> require the payer agent’s own CIS-8004 badge</label></div>
<div class="row"><button onclick="startPayment()" id="payBtn">Run full x402 flow</button> <button class="ghost" onclick="replay()" id="replayBtn" disabled>Replay the signature on a new invoice</button></div>
<div id="payOut"></div></div>
<div class="card" id="replayCard"><span class="eyebrow">Anti-replay paywall · strict on-chain checks</span><h2>One payment settles one invoice</h2>
<p class="lead">Every payment that settles an invoice goes into a ledger: its transaction hash and its signed sender nonce. Before anything is sponsored or accepted, the paywall compares sender, recipient, asset and the exact amount (BigInt, smallest unit) and answers <b>HTTP 402</b> with its own error code: <code>payment_replayed</code>, <code>payment_wrong_recipient</code>, <code>payment_insufficient_amount</code>. The button makes three real attempts against a fresh invoice.</p>
<div class="row"><button class="danger" onclick="replayDemo()" id="rdBtn">Run Replay Attack Demo</button><span class="muted">nothing is sponsored or submitted · the fresh invoice stays open</span></div>
<div id="rdOut" aria-live="polite"></div></div>
<div class="card"><span class="eyebrow">Any wallet</span><h2>Pay from your own Concordium wallet</h2>
<p class="lead">Send the amount to the merchant with the invoice id as the memo. You pay your own network fee. The payment is accepted only if recipient, amount and memo match on chain.</p>
<div class="row">Amount <input id="dAmount" value="0.01" size="8" aria-label="Amount in CCD"> CCD <button onclick="directInvoice()" id="dBtn">Create an invoice to pay from my wallet</button></div><div id="directOut"></div></div>
<div class="grid2"><div class="card"><span class="eyebrow">PLT</span><h2>Protocol-Level Tokens</h2><p class="lead">PLT payments use the same sponsored <code>tokenUpdate</code> path; decimals are read from chain, never from the server.</p><button class="ghost" onclick="loadPlt()">List testnet PLTs</button><div id="pltOut"></div></div>
<div class="card"><span class="eyebrow">For agents</span><h2>MCP and A2A</h2><pre>POST ${publicUrl}/mcp
GET  ${publicUrl}/.well-known/agent-card.json
GET  ${publicUrl}/x402/invoices/{id}   (402 → PAYMENT-SIGNATURE → 200)
POST ${publicUrl}/api/demo/replay      (three refused attempts, as JSON)
GET  ${publicUrl}/facilitator/supported</pre><button class="ghost" onclick="mcpList()">tools/list via /mcp</button><div id="mcpOut"></div></div></div>
</section>

<section class="panel" id="tab-interop" role="tabpanel" aria-labelledby="tabbtn-interop" hidden>
<div class="card" id="guardCard"><span class="eyebrow">Open source · x402-guard · CLI, SDK and GitHub Action</span><h2>Check any x402 endpoint before an agent pays it</h2>
<p class="lead">One file, no dependencies, read-only. It reads the 402 answer, the agent card at the seller’s origin and the seller’s CIS-8004 badge on Concordium <b>testnet or mainnet</b>, compares the SHA-256 of the card bytes with the hash stored on chain (one changed byte fails), and checks each payTo against what the registry vouches for. This page runs the same file as the CLI.</p>
<div class="row"><input id="gUrl" size="70" placeholder="https://… an x402 endpoint that answers HTTP 402" aria-label="x402 endpoint"><button onclick="guardRun()" id="gBtn">Run x402-guard</button></div>
<div class="row" id="gPresets"><span class="muted">Try:</span> <button class="ghost" onclick="guardPreset('doctor')">x402 Doctor · production · mainnet badge #5120</button><button class="ghost" onclick="guardPreset('self')">a fresh DalloPay invoice</button></div>
<pre>npx github:Xx1132/dallopay-concordium-agent check &lt;url&gt;
curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/packages/guard/x402-guard.mjs | node --input-type=module - check &lt;url&gt;</pre>
<div id="gOut" aria-live="polite"></div></div>
<div class="card"><span class="eyebrow">Ecosystem interop</span><h2>Run our buyer's guard on any team's x402 seller</h2>
<p class="lead">Before it would sign, the buyer agent checks the seller: an x402 v2 402 answer, a CIS-8004 agent named in the seller's own card, that badge Active with its anchored card hash, the card bound to the seller's origin, and <b>payTo = the agent's on-chain wallet</b>, then the spend mandate. Anything it cannot confirm is a refusal. This page only checks; it never pays.</p>
<div class="row"><input id="iUrl" size="70" placeholder="https://… an x402 resource that answers HTTP 402" aria-label="Seller URL"><select id="iMethod" aria-label="Method"><option>GET</option><option>POST</option></select><input id="iBody" size="24" placeholder="POST body (JSON)" aria-label="POST body"><button onclick="interopCheck()">Run the guard live</button></div>
<div class="row" id="iPresets"></div><div id="iOut"></div></div>
<div class="card"><span class="eyebrow">Recorded run</span><h2>Paid where the guard passed, refused before signing everywhere else</h2><div id="iRuns" class="muted">Loading…</div></div>
</section>

<section class="panel" id="tab-audit" role="tabpanel" aria-labelledby="tabbtn-audit" hidden>
<div class="card"><span class="eyebrow">EU AI Act Article 12</span><h2>Audit trail, anchored on chain and signed post-quantum</h2>
<p class="lead">Every invoice, guard decision, payment and proof is a SHA-256 hash-chained entry. The head hash and Merkle root are registered on Concordium with <code>RegisterData</code>; each anchor is signed with ML-DSA-65 and Ed25519. Verification re-reads the bytes from chain and recomputes them from the log.</p>
<div class="row"><button onclick="exportAudit()" id="exBtn"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:7px"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/></svg>Export Audit Evidence (Art. 12)</button><button class="ghost" onclick="loadAudit()">Refresh &amp; verify chain</button><button class="ghost" onclick="anchorNow()">Anchor head now</button></div>
<div id="exOut" aria-live="polite"></div>
<div class="grid2"><div id="auditOut"></div><div id="anchorOut"></div></div></div>
<div class="card" id="proofCard"><span class="eyebrow">Merkle inclusion proof · checked in your browser</span><h2>Prove one receipt is under a root on Concordium</h2>
<p class="lead">Every audit entry is a leaf of a SHA-256 Merkle tree, and each anchor registers the tree’s root on chain. Give an invoice, a settlement or an entry number: this page recomputes the leaf and the root with WebCrypto and reads the anchor transaction from the Concordium wallet-proxy itself, not from DalloPay.</p>
<div class="row"><input id="mpId" size="46" placeholder="DP-… invoice, DS-… settlement, entry number or tx hash (empty: latest paid invoice)" aria-label="Entry to prove"><button onclick="proveInclusion()" id="mpBtn">Prove &amp; verify inclusion</button></div>
<div id="mpOut" aria-live="polite"></div></div>
<div class="card"><span class="eyebrow">No install · about 10 seconds</span><h2>Verify everything yourself</h2>
<p class="lead">This verifier contains no DalloPay code: Node's own OpenSSL checks the ML-DSA-65 and Ed25519 signatures, and every chain fact is read from public endpoints (Concordium wallet-proxy, the official Agent Registry, Solana devnet and Base Sepolia RPC). Node 24+ for ML-DSA.</p>
<pre>curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify.mjs | node --input-type=module -
curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-audit.mjs | node --input-type=module -
curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-proof.mjs | node --input-type=module - &lt;invoice id&gt;
curl -s -o evidence.json ${publicUrl}/api/audit/export
curl -s ${publicUrl}/.well-known/attestation-keys.json
curl -s ${publicUrl}/api/settlements | head -c 600
curl -s ${publicUrl}/api/interop/runs | head -c 600</pre>
<div id="pqKey" class="muted"></div></div>
</section>
</div></main>
<footer class="foot"><div class="wrap"><span>DalloPay Trusted Payment Agent · Concordium testnet, Base Sepolia, Solana devnet · test tokens only</span><span><a href="https://github.com/Xx1132/dallopay-concordium-agent">GitHub</a> · <a href="/deck">Pitch deck</a> · <a href="/.well-known/agent-card.json">Agent card</a> · <a href="/api/status">Status</a> · <a href="/openapi.json">OpenAPI</a> · <a href="https://dallopay.com">dallopay.com</a></span></div></footer>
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
async function loadStatus(){const {body:s}=await api('/api/status');STATUS=s;fillKey(false);$('status').innerHTML=(s.halt&&s.halt.halted?'<span class="chip down">halted by operator</span>':'')+'<span class="chip" title="Entries in the hash-chained audit log">audit #'+s.audit.seq+'</span>'}
function hp(id,cls,text,sub,title){const e=$(id);e.className='hp '+cls+' ping';e.innerHTML='<i></i><span>'+esc(text)+'</span>'+(sub?'<small>'+esc(sub)+'</small>':'');e.title=title;setTimeout(()=>e.classList.remove('ping'),1000)}
async function loadHealth(){try{const {status,body:h}=await api('/api/health');if(status!==200||!h||!h.badge)throw Error('no answer');const at=' · checked '+h.checkedAt.slice(11,19)+' UTC';
hp('hpBadge',h.badge.ok?'ok':'bad',h.badge.label,'',h.badge.registry+' through the Concordium Agent Registry · '+(h.badge.error?h.badge.error:'status '+h.badge.status+' · agent card hash '+(h.badge.cardHashMatches?'matches the chain':'does NOT match'))+' · '+h.badge.ms+' ms'+at);
hp('hpRpc',h.rpc.ok?'ok':'bad','Testnet RPC',h.rpc.ok?h.rpc.ms+' ms':'down',h.rpc.network+' node · '+(h.rpc.ok?'last finalized block '+h.rpc.lastFinalizedHeight+' · genesis matches':h.rpc.error)+at);
const r=h.relayer,part=(n,p,v)=>n+' '+(p.ok?v+' ('+p.ms+' ms)':'down: '+(p.error||'no answer'));
hp('hpRelay',r.state==='ok'?'ok':r.state==='degraded'?'warn':'bad','Cross-Chain Relayer',r.state==='ok'?'Base + Solana':r.state,part('Base Sepolia',r.baseSepolia,'block '+r.baseSepolia.block)+' · '+part('ERC-4337 bundler',r.bundler,r.bundler.host)+' · '+part('Solana devnet',r.solanaDevnet,'slot '+r.solanaDevnet.slot)+at)
}catch(e){['hpBadge','hpRpc','hpRelay'].forEach(id=>{$(id).className='hp warn';$(id).title='The health check did not answer: '+e.message})}}
let WALLET=null,WMOD=null;
async function wmod(){return WMOD||(WMOD=await import('/zk-wallet.js'))}
function walletOpen(){const p=$('wallet');p.hidden=false;p.scrollIntoView({block:'start'});if(!WALLET)walletConnect()}
async function walletConnect(){const b=$('wConnect');b.disabled=true;$('wAcct').innerHTML='Asking Concordium Wallet for Web… ⏳';
try{const m=await wmod();WALLET=await m.connect();$('wAcct').innerHTML='<span class=wacct>'+acct(WALLET.account)+'</span>'+(WALLET.testnet===false?' <b class=bad>the wallet is not on testnet: switch the network in the wallet</b>':WALLET.testnet?' <span class=muted>testnet</span>':'');$('walletBtn').innerHTML=$('walletBtn').innerHTML.replace(/Connect Concordium Wallet/,'Wallet connected')}
catch(e){WALLET=null;$('wAcct').innerHTML='<b class=warn>'+(/not found|timed out|undefined|detect/i.test(String(e&&e.message))?'Concordium Wallet for Web was not found in this browser. Install it (Chrome), create a testnet account, or use the server demo buttons, which need no wallet.':esc(e&&e.message||e))+'</b>'}finally{b.disabled=false}}
async function needWallet(out){if(!WALLET)await walletConnect();if(!WALLET){out.innerHTML='<p class=muted>Connect the wallet first.</p>';return false}if(WALLET.testnet===false){out.innerHTML='<p class=bad>Switch the wallet to Concordium testnet.</p>';return false}return true}
async function waitFinal(h,out,label){for(let i=0;i<45;i++){const r=await api('/api/tx/'+h);const st=r.body&&r.body.status;if(st==='finalized')return r.body;out.querySelector('.wwait')&&(out.querySelector('.wwait').textContent=label+' '+(st||'…')+' · '+(i*2)+' s');await new Promise(res=>setTimeout(res,2000))}throw Error('not finalized after 90 s: '+h)}
async function walletPay(){const btn=$('wPay'),out=$('wPayOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='';const step=(t,h,cls)=>out.insertAdjacentHTML('beforeend','<div class="step '+(cls||'done')+'"><b>'+t+'</b>'+h+'</div>');
try{if(!(await needWallet(out)))return;
const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:'0.1',description:'Paid from the judge’s own Concordium wallet over x402'})});if(c.status!==201){step('Invoice → HTTP '+c.status,pre(c.body),'fail');return}const inv=c.body.invoice;
const r1=await fetch(inv.x402Url.replace(location.origin,''));const pr=r1.headers.get('PAYMENT-REQUIRED');const req=pr?b64(pr):null;const acc=req&&req.accepts[0];
step('1. GET '+esc(new URL(inv.x402Url).pathname)+' → HTTP '+r1.status,' pay '+esc(acc?acc.amount:'?')+' microCCD to '+acct(acc&&acc.payTo)+' · memo <code>'+esc(inv.id)+'</code>',r1.status===402?'done':'fail');if(r1.status!==402)return;
step('2. Approve the transfer in your wallet','<span class="muted wwait">waiting for the wallet…</span>','');
const h=await (await wmod()).payWithMemo({to:acc.payTo,microCcd:acc.amount,memoHex:inv.direct.memoHex,account:WALLET.account});
out.lastElementChild.innerHTML='<b>2. Signed by your wallet</b> tx '+tx(h)+' · <span class="muted wwait">waiting for finality…</span>';
const fin=await waitFinal(h,out.lastElementChild,'finality:');out.lastElementChild.innerHTML='<b>2. Finalized on Concordium</b> tx '+tx(h)+' · from '+acct(fin.sender)+' · your fee '+(Number(fin.cost)/1e6)+' CCD';
const header=btoa(JSON.stringify({x402Version:2,resource:req.resource,accepted:acc,payload:{transactionHash:h,payer:WALLET.account}}));
const r2=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':header}});const body=await r2.json();const resp=r2.headers.get('PAYMENT-RESPONSE');
step('3. GET with PAYMENT-SIGNATURE (transaction hash) → HTTP '+r2.status,r2.status===200?' <b class=ok>PAID</b> · checked on chain: '+(body.checks||[]).filter(x=>x.pass).length+'/'+(body.checks||[]).length+' · <a target=_blank href="/api/receipts/'+esc(inv.id)+'">post-quantum signed receipt</a> · <a href="#audit" data-inv="'+esc(inv.id)+'" onclick="proveLater(this.dataset.inv);return false">prove its inclusion on chain</a>'+pre(resp?b64(resp):null):pre(body),r2.status===200?'done':'fail');
loadStatus();loadAudit()}catch(e){step('Stopped',' '+esc(e&&e.message||e),'fail')}finally{btn.disabled=false}}
async function walletPin(){const btn=$('wPin'),out=$('wPinOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='';const step=(t,h,cls)=>out.insertAdjacentHTML('beforeend','<div class="step '+(cls||'done')+'"><b>'+t+'</b>'+h+'</div>');
try{if(!(await needWallet(out)))return;
const pl=await api('/api/wallet/pin-plan?account='+encodeURIComponent(WALLET.account));if(pl.status!==200){step('Plan → HTTP '+pl.status,pre(pl.body),'fail');return}const p=pl.body;
step('1. Card for your account',' <a target=_blank href="'+esc(p.cardUrl)+'">'+esc(new URL(p.cardUrl).pathname)+'</a> · SHA-256 <code>'+short(p.sha256)+'</code> · <code>'+esc(p.entrypoint)+'</code> on &lt;'+esc(p.contract.registry)+'&gt; · '+esc(p.note));
const schema=await (await fetch('/cis8004-schema.b64')).text();
step('2. Approve '+esc(p.action)+' in your wallet','<span class="muted wwait">waiting for the wallet…</span>','');
const h=await (await wmod()).pinCard(p,schema);
out.lastElementChild.innerHTML='<b>2. Signed by your wallet</b> tx '+tx(h)+' · <span class="muted wwait">waiting for finality…</span>';
let res=null;for(let i=0;i<60;i++){const r=await api('/api/wallet/pin-result?account='+encodeURIComponent(WALLET.account)+'&tx='+h);res=r.body;if(r.status!==200||res.state==='pinned'||res.state==='refused')break;const w=out.lastElementChild.querySelector('.wwait');if(w)w.textContent=res.state+' · '+(i*3)+' s';await new Promise(ok=>setTimeout(ok,3000))}
out.lastElementChild.innerHTML='<b>2. '+(res&&res.state==='pinned'?'Finalized on Concordium':'Transaction')+'</b> tx '+tx(h);
if(!res||res.state!=='pinned'){step('3. Not confirmed yet',pre(res),'fail');return}
step('3. Agent #'+res.agentId+' holds your card’s hash · x402-guard: '+(res.verdict==='PASS'?'<b class=ok>PASS</b>':'<b class=bad>FAIL</b>'),'<table>'+res.checks.map(c=>'<tr><td>'+mark(c.pass)+'</td><td>'+esc(c.label)+'</td><td class=muted>'+esc(c.detail||'')+'</td></tr>').join('')+'</table><p class=muted>From a terminal: <code>'+esc(res.cli)+'</code> · audit #'+res.audit+'</p>',res.verdict==='PASS'?'done':'fail');
loadStatus();loadAudit()}catch(e){step('Stopped',' '+esc(e&&e.message||e),'fail')}finally{btn.disabled=false}}
function proveLater(id){goTab('audit',true);$('mpId').value=id;setTimeout(proveInclusion,9000)}
async function loadDoctor(){try{const {status,body:d}=await api('/api/x402-doctor');if(status!==200||!d)throw Error('no answer');const ok=d.verdict==='verified';
hp('hpDoctor',ok?'ok':d.verdict?'warn':'warn','x402 Doctor: '+(d.verdict||'not checked'),ok&&d.proof==='verified'?'ZK proof ✓':'',"x402 Doctor's Concordium seller check (POST x402-doctor.fizzl.eu/api/v1/concordium/seller) on "+(d.request&&d.request.body&&d.request.body.url||'')+' · badge '+(d.verdict||'—')+' · seller proof '+(d.proof||'—')+(d.facts&&d.facts.length?' ('+d.facts.join(', ')+')':'')+' · checked '+String(d.checkedAt||'').replace('T',' ').slice(0,19)+' UTC')}catch(e){$('hpDoctor').className='hp warn';$('hpDoctor').title='x402 Doctor check did not answer: '+e.message}}
async function replayDemo(scroll){const btn=$('rdBtn'),out=$('rdOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='<p class=muted>Presenting three payments the paywall must refuse… ⏳</p>';if(scroll)$('replayCard').scrollIntoView({block:'start'});
try{const r=await api('/api/demo/replay',{method:'POST'});const d=r.body;if(r.status!==200){out.innerHTML=pre(d);return}
const facts=a=>a.attack.indexOf('Replay')===0?'presented tx '+tx(a.presented.transactionHash)+(a.settledInvoice?' · it settled <code>'+esc(a.settledInvoice)+'</code> at '+esc((a.settledAt||'').replace('T',' ').slice(0,19))+' UTC':''):a.presented.signedAmount?'signed '+esc(a.presented.signedAmount)+' microCCD · invoice asks '+esc(a.presented.invoiceAmount):'signed to '+acct(a.presented.signedRecipient)+' · invoice pays '+acct(a.presented.invoicePayTo);
out.innerHTML='<div class="atk open"><h4>Settled earlier: '+esc(d.original.amountDisplay)+' · tx '+tx(d.original.txHash)+'</h4><p>invoice <code>'+esc(d.original.invoice)+'</code> · paid by '+acct(d.original.payer)+'</p></div>'+
'<div class="atk open"><h4>Fresh invoice: '+esc(d.target.amountDisplay)+' to '+acct(d.target.payTo)+'</h4><p><code>'+esc(d.target.invoice)+'</code> · after the three attempts: <b class='+(d.target.statusAfter==='OPEN'?'ok':'bad')+'>'+esc(d.target.statusAfter)+'</b></p></div>'+
d.attempts.map((a,i)=>'<div class="atk"><h4>'+(i+1)+'. '+esc(a.attack)+'</h4><p>→ HTTP <b class='+(a.blocked?'bad':'warn')+'>'+a.http+'</b> <code class="err">'+esc(a.error)+'</code> '+esc(a.message||'')+'</p><p class=muted>'+facts(a)+' · audit #'+esc(a.audit)+' · submitted to chain: <b>no</b></p></div>').join('')+
'<p>'+(d.allBlocked?'<b class=ok>'+d.attempts.length+' of '+d.attempts.length+' attempts refused</b>':'<b class=bad>An attempt was not refused</b>')+' · the ledger holds '+d.ledger.proofs+' payment proofs · '+(d.ms/1000).toFixed(1)+' s · <span class=muted>'+esc(d.note)+'</span></p>';loadStatus();loadAudit()
}catch(e){out.innerHTML=pre(e.message)}finally{btn.disabled=false}}
async function exportAudit(){const btn=$('exBtn'),out=$('exOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='<p class=muted>Building the evidence bundle… ⏳</p>';
try{const r=await fetch('/api/audit/export');const text=await r.text();if(r.status!==200){out.innerHTML=pre(text);return}const b=JSON.parse(text),m=b.signatures.manifest,la=b.anchors.list[b.anchors.list.length-1],lc=b.anchors.latestOnChainCheck;
const v=m?(await api('/api/attest/verify',{method:'POST',body:JSON.stringify(m)})).body:null;const name='dallopay-audit-evidence-seq'+(m?m.statement.lastSeq:b.log.count)+'.json';
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();a.remove();
out.innerHTML='<div class="step done"><b>Evidence bundle downloaded</b> <code>'+esc(name)+'</code> · '+Math.round(text.length/1024)+' KB<table>'+
'<tr><td>SHA-256 hash chain</td><td>'+(b.log.verification.valid?'<b class=ok>valid</b>':'<b class=bad>broken</b>')+' · '+b.log.count+' entries from genesis · head <code>'+short(b.log.head)+'</code> · Merkle root <code>'+short(b.log.merkle)+'</code></td></tr>'+
'<tr><td>On-chain anchors</td><td>'+b.anchors.count+' RegisterData transactions · latest '+tx(la&&la.txHash)+' covers entries 1…'+b.anchors.coveredThroughSeq+(lc?' · re-read from chain now: '+(lc.registerDataMatches?'<b class=ok>same bytes</b>':'<b class=warn>'+esc(lc.error||'not confirmed')+'</b>'):'')+'</td></tr>'+
'<tr><td>Signatures</td><td>'+(v?'<span class=pq>ML-DSA-65 '+(v.mldsa65?'✔':'✘')+' · Ed25519 '+(v.ed25519?'✔':'✘')+'</span> signed manifest over these exact entries · '+b.anchors.list.filter(x=>x.attestation).length+' anchors carry their own attestation':'<span class=muted>no attestation keys on this deployment</span>')+'</td></tr>'+
'<tr><td>Check it yourself</td><td><code>node scripts/verify-audit.mjs '+esc(name)+'</code> · no DalloPay code, chain facts from the Concordium wallet-proxy</td></tr></table></div>'
}catch(e){out.innerHTML=pre(e.message)}finally{btn.disabled=false}}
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
let DIRECT=null,DPOLL=null;function copyBtn(v){return ' <button class=ghost onclick="navigator.clipboard.writeText(this.dataset.v);this.textContent=&quot;copied&quot;" data-v="'+esc(v)+'">copy</button>'}async function directInvoice(){busy($('dBtn'),async()=>{clearInterval(DPOLL);const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:$('dAmount').value,description:'Paid from the payer wallet'})});if(c.status!==201){$('directOut').innerHTML=pre(c.body);return}DIRECT=c.body.invoice;const d=DIRECT.direct;$('directOut').innerHTML='<div class="step done"><b>Invoice '+esc(DIRECT.id)+'</b> · guard passed</div>'+'<table><tr><td>Send</td><td><b>'+esc(d.amountCcd)+' CCD</b> (testnet)</td></tr><tr><td>To</td><td><code>'+esc(d.payTo)+'</code>'+copyBtn(d.payTo)+'</td></tr><tr><td>Memo</td><td><code>'+esc(d.memoText)+'</code>'+copyBtn(d.memoText)+'</td></tr></table>'+'<div class=row><button onclick="directWallet()" id=dWallet>Send with Concordium Wallet for Web</button><input id=dHash size=66 placeholder="or paste the transaction hash"><button class=ghost onclick="directCheck()">Check now</button></div><div id=directState class=muted>Waiting for the payment on chain…</div>';DPOLL=setInterval(()=>directCheck(true),6000);setTimeout(()=>clearInterval(DPOLL),900000)})}async function directWallet(){busy($('dWallet'),async()=>{try{const mod=await import('/zk-wallet.js');const h=await mod.payWithMemo({to:DIRECT.direct.payTo,microCcd:DIRECT.amount,memoHex:DIRECT.direct.memoHex});$('dHash').value=h;$('directState').textContent='Submitted '+h+'. Waiting for finality…'}catch(e){$('directState').textContent='Concordium Wallet for Web: '+(e?.message||e)+'. You can also send from any wallet with the memo above.'}})}async function directCheck(auto){if(!DIRECT)return;const h=$('dHash').value.trim();const r=await api('/api/invoices/'+DIRECT.id+'/direct',{method:'POST',body:JSON.stringify(h?{txHash:h}:{})});if(r.status===200&&r.body.status==='PAID'){clearInterval(DPOLL);$('directState').innerHTML='<b class=ok>PAID</b> by '+acct(r.body.receipt.payer)+' · tx '+tx(r.body.receipt.txHash)+' · recipient, amount and memo checked on chain'+pre(r.body.checks);loadStatus();loadAudit();return}if(r.status===200){if(!auto)$('directState').textContent='Not on chain yet. Payments appear here a few seconds after finality.';return}if(auto&&r.status>=500)return;$('directState').innerHTML=pre(r.body)}let LASTSIG=null;function assetChanged(){$('amount').value=$('asset').value==='CCD'?'0.01':'250000'}
async function startPayment(){busy($('payBtn'),async()=>{const out=$('payOut');out.innerHTML='';const step=(t,h,cls='done')=>out.insertAdjacentHTML('beforeend','<div class="step '+cls+'"><b>'+t+'</b>'+h+'</div>');
const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:$('amount').value,asset:$('asset').value,requireBuyerBadge:$('reqBuyer').checked,description:'Live demo x402 payment'})});if(c.status!==201){step('Create invoice → HTTP '+c.status,pre(c.body),'fail');return}
const inv=c.body.invoice;step('1. Invoice '+esc(inv.id),' payTo '+acct(inv.payTo)+' · '+esc(inv.amountDisplay)+' · guard passed ('+c.body.guard.checks.length+' checks)');
const r1=await fetch(inv.x402Url.replace(location.origin,''));const pr=r1.headers.get('PAYMENT-REQUIRED');step('2. GET '+esc(new URL(inv.x402Url).pathname)+' → HTTP '+r1.status,' PAYMENT-REQUIRED (decoded):'+pre(pr?b64(pr).accepts[0]:await r1.text()),r1.status===402?'done':'fail');if(r1.status!==402)return;
const s=await api('/api/demo/payer/sign',{method:'POST',body:JSON.stringify({invoiceId:inv.id})});if(s.status!==200){step('3. Payer signature → HTTP '+s.status,pre(s.body),'fail');return}
LASTSIG=s.body.paymentSignature;$('replayBtn').disabled=false;const t=s.body.payload.payload.signedTransaction;step('3. Payer agent signed V1 transaction',' sender '+acct(t.header.sender)+' · sponsor '+acct(t.header.sponsor.account)+' · nonce '+t.header.nonce+' · signatures: sender ✔, sponsor slot empty'+pre(t));
step('4. GET with PAYMENT-SIGNATURE',' facilitator verifies 9 rules, adds sponsor signature, submits, waits for finality… <span class=muted id=wait>⏳</span>','');
const t0=Date.now();const r2=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':LASTSIG}});const body=await r2.json();const resp=r2.headers.get('PAYMENT-RESPONSE');
step('5. HTTP '+r2.status+' in '+((Date.now()-t0)/1000).toFixed(1)+'s',r2.status===200?' <b class=ok>PAID</b> · tx '+tx(body.receipt.txHash)+' · buyer badge '+(body.receipt.buyerAgent?.verified?'<b class=ok>✔ #'+body.receipt.buyerAgent.tokenId+'</b>':'<span class=muted>none ('+esc(body.receipt.buyerAgent?.reason||'')+')</span>')+' · <a target=_blank href="/api/receipts/'+esc(inv.id)+'">post-quantum signed receipt</a> · payer fee <b>0 CCD</b> · sponsor fee '+(body.receipt.sponsorFeeMicroCcd/1e6)+' CCD · PAYMENT-RESPONSE:'+pre(resp?b64(resp):null)+'Independent wallet-proxy cross-check:'+pre(body.settlement?.crossCheck):pre(body),r2.status===200?'done':'fail');
loadStatus();loadAudit()})}
async function replay(){busy($('replayBtn'),async()=>{const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:$('amount').value,asset:$('asset').value,description:'replay attempt'})});const inv=c.body.invoice;const r=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':LASTSIG}});
$('payOut').insertAdjacentHTML('beforeend','<div class="step done"><b>Replay of the previous PAYMENT-SIGNATURE on '+esc(inv.id)+' → HTTP '+r.status+'</b>'+pre(await r.json())+'</div>')})}
async function loadAudit(){const {body:a}=await api('/api/audit?limit=500');const e=a.entries.slice(-14).reverse();
$('auditOut').innerHTML='<p>'+(a.verification.valid?'<b class=ok>Hash chain valid</b>':'<b class=bad>Chain broken at '+a.verification.brokenAt+'</b>')+' · '+a.head.count+' entries<br><span class=muted>head</span> <code>'+short(a.head.head)+'</code> <span class=muted>merkle</span> <code>'+short(a.head.merkle)+'</code></p><table><tr><th>#</th><th>event</th><th>hash</th></tr>'+e.map(x=>'<tr><td>'+x.seq+'</td><td>'+esc(x.type)+'</td><td><code>'+short(x.hash)+'</code></td></tr>').join('')+'</table>';
$('anchorOut').innerHTML='<table><tr><th>anchored #</th><th>RegisterData tx</th><th>status</th><th></th></tr>'+a.anchors.map(x=>'<tr><td>'+x.auditSeq+'</td><td>'+tx(x.txHash)+'</td><td>'+esc(x.status)+'</td><td>'+(x.txHash?'<button class=ghost onclick="verifyAnchor(\\''+x.txHash+'\\')">verify</button>':'')+'</td></tr>').join('')+'</table><div id=anchorVerify></div>'}
async function anchorNow(){busy(event?.target,async()=>{const r=await api('/api/audit/anchor',{method:'POST'});if(r.status!==200)alert(JSON.stringify(r.body));loadAudit();loadStatus()})}
async function verifyAnchor(h){const {body:v}=await api('/api/audit/anchors/'+h);$('anchorVerify').innerHTML='<p>'+(v.matches?'<b class=ok>On-chain anchor matches the recomputed log</b>':'<b class=bad>Mismatch</b>')+'</p><table><tr><th></th><th>on chain ('+tx(v.txHash)+')</th><th>recomputed</th></tr><tr><td>entries</td><td>'+v.anchored?.seq+'</td><td>'+v.recomputed?.entries+'</td></tr><tr><td>head</td><td><code>'+short(v.anchored?.head)+'</code></td><td><code>'+short(v.recomputed?.head)+'</code></td></tr><tr><td>merkle</td><td><code>'+short(v.anchored?.merkle)+'</code></td><td><code>'+short(v.recomputed?.merkle)+'</code></td></tr></table>'+pqLine(v.postQuantum,v.attestation)}
let ZK=null;

function pqLine(pq,att){if(!pq)return '';return '<p><span class=pq>Post-quantum signed</span> ML-DSA-65 (FIPS 204) '+mark(pq.mldsa65)+' · Ed25519 '+mark(pq.ed25519)+(pq.registerDataMatches!==undefined?' · signs the exact RegisterData bytes '+mark(pq.registerDataMatches):'')+' · key <code>'+short(pq.keyId)+'</code>'+(att?.signedAt?' <span class=muted>signed '+esc(att.signedAt)+'</span>':'')+'</p>'}
const sol=s=>s?'<a target=_blank href="https://explorer.solana.com/tx/'+s+'?cluster=devnet">'+short(s)+' ↗</a>':'—';
const amt=l=>l.unit==='lamports'?esc(Number(l.amount)/1e9)+' SOL':l.asset==='tDUSD'?esc(Number(l.amount)/1e6)+' tDUSD':esc(l.amount)+' '+esc(l.unit||'');
const legTx=l=>!l.txHash?'<span class=muted>'+esc(l.reason||l.error||'')+'</span>':String(l.network||'').indexOf('solana')===0?sol(l.txHash)+(l.status==='settled'?'':' <span class=muted>(signed; on chain only once relayed)</span>'):'<a target=_blank href="'+esc(l.explorerUrl)+'">'+short(l.txHash)+' ↗</a>';
const legView=(l,c)=>'<tr><td>'+esc(l.chain)+'</td><td>'+(l.status==='settled'||(c&&c.statement.txHash===l.txHash)?'<b class=ok>settled</b>'+(l.status==='settled'?'':' <span class=muted>(relayed, confirmed)</span>'):'<b class=warn>'+esc(l.status)+'</b>')+'</td><td>'+legTx(l)+'</td><td>'+(l.address?'<a target=_blank href="'+esc(l.addressExplorer)+'">'+short(l.address)+'</a>':'—')+'</td><td>'+(l.amount?amt(l):'—')+(l.rentTopUp?' <span class=muted>(rent-exempt minimum for a new account)</span>':'')+(l.dallopayAssetId?' <span class=muted>stands for '+esc(l.dallopayAssetId)+'</span>':'')+'</td></tr>';
function settlementView(s,v){const r=s.receipt;return '<table><tr><th>Gate</th><th></th><th class=muted>detail</th></tr>'+r.gates.map(g=>'<tr><td>'+esc(g.id)+'</td><td>'+mark(g.pass)+'</td><td class=muted>'+esc(g.detail)+'</td></tr>').join('')+'</table>'+
'<p>Source payment '+tx(r.source.txHash)+' · buyer agent #'+esc(r.identity.buyerAgent.agentId)+' · ZK proof anchor '+tx(r.identity.zk.auditAnchorTx)+'</p>'+
'<table><tr><th>Destination</th><th>status</th><th>transaction</th><th>CIS-8-bound address</th><th>amount</th></tr>'+r.destinations.map(l=>legView(l,s.relayConfirmation)).join('')+'</table><p class=muted>Memo: <code>'+esc(r.destinations[0]?.memo)+'</code></p>'+quoteLine(r)+
(v?pqLine({mldsa65:v.attestation.mldsa65,ed25519:v.attestation.ed25519,keyId:s.attestation.signatures[0].keyId},s.attestation)+'<p>Read back from the chains: '+v.legs.map(l=>esc(l.chain)+' '+(l.onChain?mark(l.matches):'<span class=muted>'+esc(l.status||'')+'</span>')).join(' · ')+'</p>':'')+
'<p>Receipt <code>'+esc(s.id)+'</code> · <a target=_blank href="/api/settlements/'+esc(s.id)+'">JSON</a> · <a target=_blank href="/api/settlements/'+esc(s.id)+'/verify">verify</a> · check it yourself: <code>curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify.mjs | node --input-type=module - '+esc(s.id)+'</code></p>'}
function quoteLine(r){const q=r.quote;if(!q)return r.mirror?'<p class=muted>'+esc(r.mirror)+'</p>':'';const rates=Object.entries(q.rates||{}).map(([k,v])=>esc(k)+' '+esc(v.usd)+' <span class=muted>(median of '+v.medianOf+': '+v.sources.map(x=>esc(x.source)+' '+esc(x.usd)).join(', ')+')</span>').join(' · ');const d=r.dallopay||{};
return '<p><b>Quote</b> '+esc(q.at)+': invoice worth <b>$'+esc(q.usdValue)+'</b> · '+rates+'</p>'+(d.assets?'<p class=muted>DalloPay production catalog (<a target=_blank href="'+esc(d.catalog)+'">dallopay.com/api/v1</a>, read at settlement): '+Object.values(d.assets).filter(Boolean).map(a=>esc(a.assetId)+' · '+esc(a.decimals)+' decimals · '+(a.available?'available':'not available')).join(' | ')+'</p>':'')}
async function solRpc(method,params){const r=await fetch('https://api.devnet.solana.com',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const b=await r.json();if(b.error)throw Error(b.error.message);return b.result}
async function solRead(sig){const t=await solRpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}]);if(!t)return null;const ix=t.transaction.message.instructions;const tr=(ix.find(i=>i.program==='system'&&i.parsed&&i.parsed.type==='transfer')||{}).parsed;const m=ix.find(i=>i.programId==='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');return{ok:t.meta.err===null,to:tr&&tr.info.destination,lamports:tr&&String(tr.info.lamports),memo:m&&m.parsed,slot:t.slot}}
async function relaySolana(l){const seen=(await solRpc('getSignatureStatuses',[[l.txHash],{searchTransactionHistory:true}])).value[0];
if(!seen){const bal=(await solRpc('getBalance',[l.from])).value;if(bal<Number(l.amount)+10000)return ' <span class=warn>not relayed: the settlement treasury '+short(l.from)+' holds '+bal+' lamports on devnet</span>';
try{await solRpc('sendTransaction',[l.signedTransactionBase64,{encoding:'base64',preflightCommitment:'confirmed'}])}catch(e){if(!/already been processed/i.test(e.message))return ' <span class=bad>devnet refused: '+esc(e.message)+'</span>'}}
for(let i=0;i<30;i++){const st=(await solRpc('getSignatureStatuses',[[l.txHash],{searchTransactionHistory:true}])).value[0];if(st&&st.err)return ' <span class=bad>failed on chain</span> '+sol(l.txHash);if(st&&st.confirmationStatus==='finalized')break;await new Promise(r=>setTimeout(r,2000))}
const rd=await solRead(l.txHash);const ok=!!rd&&rd.ok&&rd.to===l.address&&rd.lamports===l.amount&&rd.memo===l.memo;return ' '+(ok?'<b class=ok>finalized on Solana devnet</b>':'<b class=warn>not finalized yet</b>')+' · tx '+sol(l.txHash)+' · read back from devnet in this browser: to '+mark(rd&&rd.to===l.address)+' amount '+mark(rd&&rd.lamports===l.amount)+' memo '+mark(rd&&rd.memo===l.memo)}
async function lastSettlement(){const {body:l}=await api('/api/settlements');if(!l||!l[0]){$('xOut').innerHTML='<p class=muted>No settlement yet: run the flow.</p>';return}const {body:v}=await api('/api/settlements/'+l[0].id+'/verify');$('xOut').innerHTML=settlementView(l[0],v);for(const g of l[0].receipt.destinations.filter(x=>x.status==='signed_for_relay')){let rd=null;try{rd=await solRead(g.txHash)}catch(e){}$('xOut').insertAdjacentHTML('beforeend','<p>Solana devnet, read in this browser: '+(rd?(rd.ok&&rd.to===g.address&&rd.lamports===g.amount&&rd.memo===g.memo?'<b class=ok>finalized</b>, recipient, amount and memo match':'<b class=bad>mismatch</b>'):'<span class=warn>not on chain (not relayed)</span>')+' · '+sol(g.txHash)+'</p>')}}
async function runSettlement(){busy($('xBtn'),async()=>{const out=$('xOut');out.innerHTML='';const step=(t,h,cls='done')=>out.insertAdjacentHTML('beforeend','<div class="step '+cls+'"><b>'+t+'</b>'+h+'</div>');
const b=await api('/api/badge/JyP9YR7FtcBfA9LCHLQHU');step('1. Seller badge #1776 '+(b.body?.verified?'verified':'NOT verified'),' Active · card hash '+mark(b.body?.checks?.card_hash_matches)+' · CIS-8 '+(b.body?.crossChain||[]).map(x=>esc(x.chain)+' '+mark(x.linked)).join(' · '),b.body?.verified?'done':'fail');if(!b.body?.verified)return;
step('2. Concordium ID (age ≥ 18)',' anchoring the request, proving with the testnet demo identity, verifying… <span class=muted>~25 s</span>','');
const zr=await api('/api/zk/request',{method:'POST',body:JSON.stringify({purpose:'cross-chain-settlement'})});if(zr.status!==201){step('ZK request → HTTP '+zr.status,pre(zr.body),'fail');return}
const zp=await api('/api/zk/demo-holder',{method:'POST',body:JSON.stringify({sessionId:zr.body.sessionId})});if(zp.status!==200){step('ZK proof → HTTP '+zp.status,pre(zp.body),'fail');return}
const zv=await api('/api/zk/verify',{method:'POST',body:JSON.stringify({sessionId:zr.body.sessionId,presentation:zp.body.presentation})});if(zv.status!==200){step('ZK verify → HTTP '+zv.status,pre(zv.body),'fail');return}
step('2. Zero-knowledge proof verified',' request '+tx(zr.body.requestAnchorTx)+' · result '+tx(zv.body.auditAnchorTx)+' · no personal data kept');
const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:'250000',asset:'EUDemo',zkSession:zr.body.sessionId,requireBuyerBadge:true,description:'Identity-gated cross-chain settlement'})});if(c.status!==201){step('Invoice → HTTP '+c.status,pre(c.body),'fail');return}const inv=c.body.invoice;
const sg=await api('/api/demo/payer/sign',{method:'POST',body:JSON.stringify({invoiceId:inv.id})});if(sg.status!==200){step('Buyer signature → HTTP '+sg.status,pre(sg.body),'fail');return}
step('3. x402 payment by buyer agent #2008',' invoice '+esc(inv.id)+' · 0.25 EUDemo (a Concordium PLT) · sponsored V1 transaction, buyer badge required… <span class=muted>~15 s</span>','');
const r2=await fetch(inv.x402Url.replace(location.origin,''),{headers:{'PAYMENT-SIGNATURE':sg.body.paymentSignature}});const pb=await r2.json();if(r2.status!==200){step('x402 → HTTP '+r2.status,pre(pb),'fail');return}
step('3. PAID',' tx '+tx(pb.receipt.txHash)+' · buyer badge '+(pb.receipt.buyerAgent?.verified?'<b class=ok>✔ #'+pb.receipt.buyerAgent.tokenId+'</b>':'✘')+' · payer fee 0 CCD');
step('4. Settling to the CIS-8-bound wallets',' all gates re-checked, market quote taken, Base Sepolia settlement to finality, Solana transfer signed… <span class=muted>~25 s</span>','');
let bh=null;try{bh=(await solRpc('getLatestBlockhash',[{commitment:'finalized'}])).value.blockhash}catch(e){}
const st=await api('/api/settlements',{method:'POST',body:JSON.stringify({invoiceId:inv.id,solanaBlockhash:bh})});if(st.status!==201){step('Settlement → HTTP '+st.status,pre(st.body),'fail');return}
const relay=(st.body.receipt.destinations||[]).find(l=>l.status==='signed_for_relay');if(relay){const rl=await relaySolana(relay);let cf=null;if(rl.indexOf('finalized on Solana devnet')>0){cf=await api('/api/settlements/'+st.body.id+'/confirm',{method:'POST',body:'{}'});if(cf.status===200)st.body.relayConfirmation=cf.body.relayConfirmation}step('4b. Solana devnet: the agent-signed transfer, submitted and read back from this browser',rl+(cf?(cf.status===200?' · <b class=ok>read back and confirmed by the agent</b> (signed)':' · <span class=muted>agent confirmation pending: '+esc(cf.body?.error||cf.status)+'</span>'):''))}
const {body:v}=await api('/api/settlements/'+st.body.id+'/verify');step('5. Settlement receipt '+esc(st.body.status),settlementView(st.body,v));loadStatus();loadAudit()})}
async function interopCheck(){busy(event?.target,async()=>{const body={url:$('iUrl').value.trim(),method:$('iMethod').value};if($('iMethod').value==='POST'&&$('iBody').value.trim())body.body=$('iBody').value.trim();$('iOut').innerHTML='<p class=muted>Checking '+esc(body.url)+'…</p>';const r=await api('/api/interop/check',{method:'POST',body:JSON.stringify(body)});if(r.status!==200){$('iOut').innerHTML=pre(r.body);return}const g=r.body;
$('iOut').innerHTML='<p><b class='+(g.verdict==='PASS'?'ok':'bad')+'>'+(g.verdict==='PASS'?'PASS: the buyer agent would sign':'BLOCK: refused before signing')+'</b> · identity '+esc(g.identity)+' · budget '+esc(g.budget)+(g.agent?' · seller agent #'+esc(g.agent.agentId):'')+(g.requirements?' · asks '+(g.requirements.asset==='CCD'?esc(Number(g.requirements.amount)/1e6)+' CCD':esc(g.requirements.amount)+' '+esc(g.requirements.asset)+' units')+' to '+acct(g.requirements.payTo):'')+'</p><table>'+g.checks.map(c=>'<tr><td>'+mark(c.pass)+'</td><td>'+esc(c.label)+'</td><td class=muted>'+esc(c.detail)+'</td></tr>').join('')+'</table>'})}
async function loadInterop(){const {body:r}=await api('/api/interop/runs');if(!r?.recorded){$('iRuns').textContent='No recorded run yet.';return}
$('iPresets').innerHTML='<span class=muted>Try:</span> '+r.rows.map(x=>'<button class=ghost data-u="'+esc(x.url)+'" data-m="'+esc(x.method)+'" onclick="pickSeller(this)">'+esc(x.seller)+'</button>').join(' ');
$('iRuns').innerHTML='<p>'+r.summary.checked+' sellers checked · <b class=ok>'+r.summary.paid+' paid</b> · <b class=bad>'+r.summary.refused+' refused before signing</b> · buyer '+acct(r.buyer.account)+' (#'+r.buyer.agentId+') · '+esc(r.started)+'</p><table><tr><th>Seller</th><th>agent</th><th>guard</th><th>why / payment</th></tr>'+r.rows.map(x=>'<tr><td>'+esc(x.seller)+'</td><td>'+(x.agent?'#'+esc(x.agent.agentId):'—')+'</td><td>'+(x.verdict==='PASS'?'<b class=ok>PASS</b>':'<b class=bad>BLOCK</b>')+'</td><td>'+(x.payment?.transaction?'paid '+(Number(x.payment.amountMicroCcd)/1e6)+' CCD · '+tx(x.payment.transaction)+' · seller delivered':(x.payment?'<span class=warn>not paid, the seller answered: '+esc(sellerErr(x.payment))+'</span>':'<span class=muted>'+esc(x.code)+': '+esc((x.failed[0]||{}).detail||'')+'</span>'))+'</td></tr>').join('')+'</table>'+prodRuns(r.production)}
function prodRuns(p){if(!p||!p.recorded)return '';return '<h3>Production service on Concordium mainnet (read-only, nothing paid)</h3><table><tr><th>Service</th><th>agent</th><th>x402-guard</th><th>what was checked</th></tr>'+p.services.map(x=>{const t=x.theirChecksOfDalloPay.results,sc=(t[0]||{}).result||{},q=(t[1]||{}).result||{},sb=sc.badge||{},sp=sc.proof||{};
return '<tr><td><a target=_blank href="'+esc(x.site)+'">'+esc(x.name)+'</a></td><td>#'+esc(x.agent.agentId)+' · '+esc(x.agent.network)+' '+esc(x.agent.registry)+'</td><td>'+(x.guard.verdict==='PASS'?'<b class=ok>PASS</b>':'<b class=bad>FAIL</b>')+'</td><td>card bytes <code>'+short(x.cardCheck.sha256)+'</code> = on-chain hash '+mark(x.cardCheck.sha256===x.cardCheck.onChain)+' · vouched payTo: '+x.guard.vouched.map(o=>esc(o.network)+' <code>'+short(o.payTo)+'</code>').join(', ')+' · '+x.guard.optionsRead+' options read<br><span class=muted>not paid: '+esc(x.whyNotPaid)+'</span><br>Its own Concordium seller check of DalloPay (<code>'+esc(x.theirChecksOfDalloPay.target)+'</code>): badge <b class='+(sb.verdict==='verified'?'ok':'warn')+'>'+esc(sb.verdict||'—')+'</b> · seller proof <b class='+(sp.status==='verified'?'ok':'warn')+'>'+esc(sp.status||'—')+'</b>'+(sp.facts&&sp.facts.length?' ('+esc(sp.facts.join(', '))+')':'')+' · quick check '+esc(q.failures)+' failures, '+esc(q.warnings)+' warning'+(q.warnings===1?'':'s')+(q.top_problems&&q.top_problems.length?' <span class=muted>('+esc(q.top_problems.map(p=>p.replace(/^warn: /,'').split(':')[0]).join('; '))+')</span>':'')+' · <a target=_blank href="https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/x402-doctor-interop.json">record</a></td></tr>'}).join('')+'</table><p class=muted>Recorded '+esc(p.at)+'. '+esc(p.readOnly)+'</p>'}
async function guardPreset(k){if(k==='doctor')$('gUrl').value='https://x402-doctor.fizzl.eu/api/v1/preflight?url=https%3A%2F%2Fexample.com';else{const c=await api('/api/invoices',{method:'POST',body:JSON.stringify({amount:'0.01',description:'x402-guard self check'})});if(c.status!==201){$('gOut').innerHTML=pre(c.body);return}$('gUrl').value=c.body.invoice.x402Url}guardRun()}
async function guardRun(){const btn=$('gBtn'),out=$('gOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='<p class=muted>Reading the 402 answer, the agent card and the registry… ⏳</p>';
try{const r=await api('/api/guard/check',{method:'POST',body:JSON.stringify({url:$('gUrl').value.trim()})});const g=r.body;if(r.status!==200){out.innerHTML=pre(g);return}
const opts=g.options.slice().sort((a,b)=>(a.state==='vouched'?0:a.state==='mismatch'?1:2)-(b.state==='vouched'?0:b.state==='mismatch'?1:2));
out.innerHTML='<div class="step '+(g.verdict==='PASS'?'done':'fail')+'">'+(g.verdict==='PASS'?'<b class=ok>PASS</b>':'<b class=bad>FAIL</b>')+' '+(g.agent?'agent <b>#'+g.agent.agentId+'</b> · Concordium <b>'+esc(g.agent.network)+'</b> registry '+esc(g.agent.registry)+' · badge <code>'+esc(g.agent.badge)+'</code>':esc(g.reason||''))+
'<table>'+g.checks.map(c=>'<tr><td>'+mark(c.pass)+'</td><td>'+esc(c.label)+'</td><td class=muted>'+esc(c.detail||'')+'</td></tr>').join('')+'</table>'+
(opts.length?'<table><tr><th></th><th>network</th><th>amount</th><th>payTo</th><th>registry</th></tr>'+opts.slice(0,5).map(o=>'<tr><td>'+(o.state==='vouched'?mark(true):o.state==='mismatch'?mark(false):'<span class=muted>·</span>')+'</td><td>'+esc(o.network)+'</td><td>'+esc(o.amount)+'</td><td><code>'+esc(o.payTo)+'</code></td><td class=muted>'+esc(o.state+(o.by?': '+o.by:''))+'</td></tr>').join('')+'</table>'+(opts.length>5?'<p class=muted>+ '+(opts.length-5)+' more options on networks the badge binds no address for</p>':''):'')+
'<p class=muted>audit #'+g.audit+' · read-only: nothing was signed or paid · from a terminal: <code>'+esc(g.cli)+'</code></p></div>'
}catch(e){out.innerHTML=pre(e.message)}finally{btn.disabled=false}}
const canon=v=>v===null||typeof v!=='object'?JSON.stringify(v===undefined?null:v):Array.isArray(v)?'['+v.map(canon).join(',')+']':'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}';
const hx=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),unhx=h=>Uint8Array.from(String(h).match(/../g)||[],x=>parseInt(x,16));
async function foldPath(leaf,path){let acc=unhx(leaf);for(const st of path){const b=new Uint8Array(65);b[0]=1;const sib=unhx(st.hash);if(st.position==='left'){b.set(sib,1);b.set(acc,33)}else{b.set(acc,1);b.set(sib,33)}acc=new Uint8Array(await crypto.subtle.digest('SHA-256',b))}return hx(acc)}
function cborAnchor(h){const b=unhx(h);let i=0;const len=n=>{if(n<24)return n;const c=n===24?1:n===25?2:4;let v=0;for(let k=0;k<c;k++)v=v*256+b[i++];return v};const item=()=>{const f=b[i++],m=f>>5,n=len(f&31);if(m===0)return n;if(m===2){const v=hx(b.slice(i,i+n));i+=n;return v}if(m===3){const v=new TextDecoder().decode(b.slice(i,i+n));i+=n;return v}if(m===5){const o={};for(let k=0;k<n;k++){const key=item();o[key]=item()}return o}throw Error('unsupported CBOR')};return item()}
async function proveInclusion(){const btn=$('mpBtn'),out=$('mpOut');if(btn.disabled)return;btn.disabled=true;out.innerHTML='<p class=muted>Fetching the proof and checking it in this browser… ⏳</p>';
try{let id=$('mpId').value.trim();if(!id){const l=await api('/api/invoices');const paid=(l.body||[]).find(x=>x.status==='PAID');if(!paid){out.innerHTML='<p class=muted>No paid invoice yet: run a payment first, or enter an audit entry number.</p>';return}id=paid.id;$('mpId').value=id}
const r=await api('/api/audit/merkle-proof?id='+encodeURIComponent(id));const p=r.body;if(r.status!==200){out.innerHTML=pre(p);return}
const rows=[],row=(ok,label,detail)=>rows.push('<tr><td>'+mark(ok)+'</td><td>'+label+'</td><td class=muted>'+detail+'</td></tr>');
const leaf=hx(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canon({seq:p.entry.seq,ts:p.entry.ts,type:p.entry.type,data:p.entry.data,prev:p.entry.prev}))));
row(leaf===p.leaf,'Leaf = SHA-256 of the audit entry, computed here','entry #'+p.entry.seq+' <code>'+esc(p.entry.type)+'</code> · <code>'+short(leaf)+'</code>');
const root=await foldPath(leaf,p.path);row(root===p.root,'Root = the leaf folded with '+p.path.length+' sibling hashes, computed here','<code>'+short(root)+'</code> · leaf '+p.leafIndex+' of '+p.treeSize);
let chainOk=false;if(p.anchor&&p.anchor.txHash){let st=null;try{st=await (await fetch(p.anchor.chainRead)).json()}catch(e){}
const data=st&&st.registeredData?String(st.registeredData).toLowerCase():null;let d=null;try{d=data?cborAnchor(data):null}catch(e){}
row(!!st&&st.status==='finalized'&&st.outcome==='success','Anchor transaction, read by this browser from the Concordium wallet-proxy',tx(p.anchor.txHash)+(st?' · '+esc(st.status):' · could not be read'));
chainOk=!!d&&d.t==='DPAUDIT'&&d.root===root&&d.seq===p.treeSize;row(chainOk,'The RegisterData bytes on chain carry this root and tree size',d?'root <code>'+short(d.root)+'</code> · seq '+d.seq:'no RegisterData read')}
else row(false,'An on-chain anchor covers this entry','not anchored yet: an anchor follows every settlement, or use Anchor head now');
const ok=leaf===p.leaf&&root===p.root&&chainOk;
out.innerHTML='<div class="step '+(ok?'done':'fail')+'">'+(ok?'<b class=ok>Included</b>':'<b class=bad>Not proven</b>')+' '+(p.receipt?'receipt of invoice <code>'+esc(p.receipt.invoice)+'</code> · payment '+tx(p.receipt.txHash):'audit entry #'+p.entry.seq+' <code>'+esc(p.entry.type)+'</code>')+
'<div class=mpath><span class=leaf>leaf '+short(leaf)+'</span>'+p.path.map(x=>'→ <span title="'+esc(x.hash)+'">'+(x.position==='left'?'⟵ ':'')+esc(x.hash.slice(0,8))+(x.position==='right'?' ⟶':'')+'</span>').join('')+'→ <span class=root>root '+short(root)+'</span></div>'+
'<table>'+rows.join('')+'</table><details><summary class=muted>The entry and the full sibling path</summary>'+pre(p.entry)+pre(p.path.map((x,i)=>(i+1)+'. '+x.position+'  '+x.hash).join(String.fromCharCode(10)))+'</details><p class=muted>Without this page: <code>node scripts/verify-proof.mjs '+esc(p.id)+'</code> · the proof as JSON: <a target=_blank href="/api/audit/merkle-proof?id='+encodeURIComponent(p.id)+'">/api/audit/merkle-proof</a></p></div>'
}catch(e){out.innerHTML=pre(e.message)}finally{btn.disabled=false}}
function sellerErr(pm){try{const j=JSON.parse(pm.delivered);return (j.error||'')+(j.message?': '+j.message:'')}catch(e){return String(pm.delivered||pm.error||'').slice(0,120)}}
function pickSeller(b){$('iUrl').value=b.dataset.u;$('iMethod').value=b.dataset.m;$('iBody').value=''}
async function loadPqKey(){const {body:k}=await api('/.well-known/attestation-keys.json');if(!k?.mldsa65){$('pqKey').textContent='';return}$('pqKey').innerHTML='<span class=pq>ML-DSA-65</span> key <code>'+short(k.mldsa65.sha256)+'</code> ('+k.mldsa65.bytes+' bytes) pinned on chain '+tx(k.onChainAnchor?.txHash)+' · Ed25519 <code>'+short(k.ed25519.publicKey)+'</code> · settlement treasury Solana <code>'+short(k.settlementTreasury.solanaDevnet)+'</code>, Base account owner <code>'+short(k.settlementTreasury.baseSepoliaOwner)+'</code>'}
loadInterop();loadPqKey();
async function zkRequest(){busy(event?.target,async()=>{$('zkOut').innerHTML='<p class=muted>Anchoring the request on chain (RegisterData, ~10 s)…</p>';const r=await api('/api/zk/request',{method:'POST',body:JSON.stringify({purpose:'high-value-invoice'})});if(r.status!==201){$('zkOut').innerHTML=pre(r.body);return}ZK=r.body;$('zkWalletBtn').disabled=false;$('zkDemoBtn').disabled=false;
$('zkOut').innerHTML='<p>Session <code>'+esc(ZK.sessionId)+'</code> · request anchor '+tx(ZK.requestAnchorTx)+'</p>'+pre(ZK.request)})}
async function zkDemo(){busy($('zkDemoBtn'),async()=>{$('zkOut').insertAdjacentHTML('beforeend','<p class=muted>The demo identity (issued by the testnet Test IDP) builds a zero-knowledge proof of age 18+ for this anchored request, as a wallet would. No attribute is revealed…</p>');const p=await api('/api/zk/demo-holder',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId})});if(p.status!==200){$('zkOut').insertAdjacentHTML('beforeend',pre(p.body));return}$('zkOut').insertAdjacentHTML('beforeend','<p>Presentation ('+JSON.stringify(p.body.presentation).length+' bytes) from '+esc(p.body.holder)+'. Verifying against chain and anchoring the audit record…</p>');const r=await api('/api/zk/verify',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId,presentation:p.body.presentation})});$('zkOut').insertAdjacentHTML('beforeend',r.status===200?'<p class=ok>Verified · audit record anchor '+tx(r.body.auditAnchorTx)+'</p>'+pre(r.body):pre(r.body))})}
async function zkProve(){busy($('zkWalletBtn'),async()=>{if(!window.concordium){$('zkOut').insertAdjacentHTML('beforeend','<p class=warn>Concordium Wallet for Web was not detected in this browser. Install it, create a testnet identity, then retry. The anchored request above stays valid for 30 minutes.</p>');return}
const mod=await import('/zk-wallet.js');const presentation=await mod.prove(ZK.request);const r=await api('/api/zk/verify',{method:'POST',body:JSON.stringify({sessionId:ZK.sessionId,presentation})});$('zkOut').insertAdjacentHTML('beforeend',pre(r.body))})}
async function loadPlt(){busy(event?.target,async()=>{const {body}=await api('/api/plt');$('pltOut').innerHTML='<table><tr><th>token</th><th>name</th><th>decimals</th><th>paused</th></tr>'+body.slice(0,12).map(t=>'<tr><td>'+esc(t.tokenId)+'</td><td>'+esc(t.name)+'</td><td>'+t.decimals+'</td><td>'+t.paused+'</td></tr>').join('')+'</table>'})}
async function mcpList(){busy(event?.target,async()=>{const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});const j=await r.json();$('mcpOut').innerHTML=pre(j.result?.tools?.map(t=>t.name)??j)})}
let KT=null;
const KGATE={payment_final:'Concordium payment finalized',seller_badge:'Seller badge Active, card hash matches',buyer_badge:'Buyer badge verified',zk_age_18:'ZK proof: buyer is 18 or older',cis8_solana:'CIS-8 binds the Solana payout key',cis8_base:'CIS-8 binds the Base payout key'};
const killTop=()=>{const p=$('kill');window.scrollTo({top:Math.max(0,p.getBoundingClientRect().top+window.scrollY-78),behavior:'auto'})};
const utc=t=>t?new Date(t).toISOString().slice(11,19)+' UTC':'—';
const krow=(cls,label,detail)=>'<li class="'+cls+'"><i>'+(cls==='pass'?'✓':cls==='stop'?'✕':'·')+'</i><div><b>'+label+'</b>'+(detail?'<span>'+detail+'</span>':'')+'</div></li>';
const ext=(u,h)=>u?'<a target=_blank href="'+esc(u)+'">'+short(h)+' ↗</a>':short(h);
function killRender(d){const c=d.canary,trip=d.state==='tripped',run=d.lastRun,b=d.before||{},dest=(b.settlement&&b.settlement.destinations)||[];
$('killCard').className='card killcard'+(trip?'':' armed');
const before='<div class="kcol"><span class="eyebrow">Before · badge Active</span><ul>'+
krow(b.invoice&&b.invoice.txHash?'pass':'wait','Paid on Concordium',b.invoice&&b.invoice.txHash?'x402, payer fee 0 CCD · '+tx(b.invoice.txHash):'no payment recorded')+
(dest.length?dest.map(l=>krow(l.status==='settled'?'pass':'wait','Settled on '+esc(l.chain),l.txHash?esc(l.status)+' · '+ext(l.explorerUrl,l.txHash):esc(l.status))).join(''):krow('wait','Cross-chain settlement','none recorded'))+'</ul></div>';
const sw='<div class="kcol switch'+(trip?' on':'')+'"><span class="eyebrow">The switch · on Concordium</span>'+(trip?
'<div class="kbig">Badge #'+esc(c.agentId)+' revoked</div><div class="kmeta">by its owner at <b>'+utc(c.revokedAt)+'</b>'+(c.revocationReason?' · “'+esc(c.revocationReason)+'”':'')+'<br>'+(c.revokeTx?'CIS-8004 <code>revoke</code> '+tx(c.revokeTx)+'<br>':'')+'Registry '+esc(c.registry)+' · <a target=_blank href="/api/badge/'+esc(c.badge)+'">live record ↗</a><br>No DalloPay server was told. This agent re-reads the registry before every invoice, payment and settlement.</div>':
'<div class="kbig">Badge #'+esc(c.agentId)+' is Active</div><div class="kmeta">Owner '+acct(c.owner)+' can revoke it with one CIS-8004 <code>revoke</code> transaction.<br><span id="killWatch">Watching the registry every 2 seconds…</span></div>')+'</div>';
const g=(d.pending&&d.pending.gates)||[],s=run&&run.settlement,sellerGate=g.find(x=>x.id==='seller_badge');
const now='<div class="kcol now'+(trip?' on':'')+'"><span class="eyebrow">Now · live, checked '+utc(run&&trip?run.at:d.checkedAt)+'</span><ul>'+(trip&&run?
krow(run.invoice.blocked?'stop':'pass','New invoice '+(run.invoice.blocked?'refused':'issued'),run.invoice.blocked?'HTTP '+run.invoice.status+' <code>'+esc(run.invoice.code)+'</code> · audit #'+esc(run.invoice.audit):'')+
(run.payment?krow(run.payment.blocked?'stop':'pass','x402 payment offer '+(run.payment.blocked?'refused':'issued'),'HTTP '+run.payment.status+' <code>'+esc(run.payment.code)+'</code> · no payment requirements, nothing to sign'+(run.paymentLive?'':' · recorded while that invoice was open')):'')+
(s?s.legs.map(l=>krow(s.blocked?'stop':'pass',esc(l.chain)+' settlement '+(s.blocked?'refused':'ran'),s.blocked?'HTTP '+s.status+' <code>'+esc(s.code)+'</code> · nothing signed · audit #'+esc(s.audit):'')).join(''):''):
(g.length?g.map(x=>krow(x.pass?'pass':'stop',KGATE[x.id]||esc(x.label),x.id==='seller_badge'?'#'+esc(c.agentId)+' · '+esc(x.detail):'')).join('')+krow('pass','Settlement would run','every gate holds for the pending payment'):krow('wait','Gates not read yet','')))+'</ul></div>';
const lag=trip&&run&&run.firstRefusalAt&&c.revokedAt?Math.round((new Date(run.firstRefusalAt)-new Date(c.revokedAt))/1000):null;
$('killOut').innerHTML='<div class="khead"><span class="kstate '+(trip?'tripped':'armed')+'">'+(trip?'Kill switch tripped':'Armed · badge Active')+'</span><h2>'+(trip?'Badge revoked: money stopped on three chains':'Revoke this badge and the money stops')+'</h2></div>'+
'<p class="lead">Test seller <b>#'+esc(c.agentId)+'</b> (<code>'+esc(c.badge)+'</code>) is a real CIS-8004 agent, separate from DalloPay’s own badge #1776. '+(trip?'It was paid and settled while Active. Then its owner revoked the badge on chain, and every call below was refused just now'+(lag!=null&&lag>=0&&lag<600?'; the first refusal came <b>'+lag+'&nbsp;s</b> after the revoke was finalized':'')+'.':'Every gate for its pending payment holds, so settlement would run. The moment the owner revokes the badge, this panel turns red.')+'</p>'+
'<div class="kgrid">'+before+sw+now+'</div>'+
'<div class="kfoot">'+(d.pending&&d.pending.invoice&&d.pending.invoice.txHash?'A second payment from the same buyer was finalized on Concordium before the revoke ('+tx(d.pending.invoice.txHash)+'). '+(trip?'It stays unsettled: the seller-badge gate fails'+(sellerGate?' (<code>'+esc(sellerGate.detail)+'</code>)':'')+', so no Base or Solana transaction is signed.':'It is the payment the gates above refer to.'):'')+
(trip&&g.length?'<details><summary>Settlement gates for that payment</summary><table><tr><th></th><th>Gate</th><th>Detail</th></tr>'+g.map(x=>'<tr><td>'+mark(x.pass)+'</td><td>'+esc(x.label)+'</td><td class=muted>'+esc(x.detail)+'</td></tr>').join('')+'</table>'+(d.tryIt?'<p>Try it yourself:</p><pre>'+esc(d.tryIt)+'</pre>':'')+'</details>':'')+'</div>'}
function killWatch(){clearTimeout(KT);KT=setTimeout(async()=>{let r=null;try{r=await api('/api/kill-switch?gates=0')}catch(e){}
if(r&&r.status===200&&r.body.state==='tripped'){killDemo(true);return}
const w=$('killWatch');if(w)w.textContent='Watching the registry every 2 seconds… last read '+utc(new Date())+', still Active';killWatch()},2000)}
function killTx(n){clearTimeout(KT);if(n>20)return;KT=setTimeout(async()=>{let r=null;try{r=await api('/api/kill-switch?gates=0')}catch(e){}
if(r&&r.status===200&&r.body.canary&&r.body.canary.revokeTx){const full=await api('/api/kill-switch');if(full.status===200)killRender(full.body);return}killTx(n+1)},2500)}
async function killDemo(keep){const p=$('kill'),btn=$('killBtn');p.hidden=false;clearTimeout(KT);if(!keep)killTop();btn.disabled=true;
if(!$('killOut').innerHTML)$('killOut').innerHTML='<p class="muted">Reading the badge from the CIS-8004 registry and trying the real calls…</p>';
try{const r=await api('/api/kill-switch/run',{method:'POST',body:'{}'});if(r.status!==200||!r.body.configured){$('killOut').innerHTML=pre(r.body);return}
killRender(r.body);if(!keep)killTop();loadStatus();if(r.body.state==='armed')killWatch();else if(!r.body.canary.revokeTx)killTx(0)}catch(e){$('killOut').innerHTML=pre(e.message)}finally{btn.disabled=false}}
const TABS=['flow','identity','x402','interop','audit'];
function goTab(t,scroll){if(TABS.indexOf(t)<0)t='flow';TABS.forEach(x=>{const on=x===t;$('tab-'+x).hidden=!on;const b=$('tabbtn-'+x);b.setAttribute('aria-selected',on?'true':'false');b.tabIndex=on?0:-1});try{history.replaceState(null,'','#'+t)}catch(e){}if(scroll)$('tabs').scrollIntoView({block:'start'})}
function runFromHero(){goTab('flow',true);if(!$('xBtn').disabled)runSettlement()}
document.querySelector('.tablist').addEventListener('keydown',e=>{const i=TABS.indexOf((document.activeElement.id||'').replace('tabbtn-',''));if(i<0)return;let j=-1;if(e.key==='ArrowRight')j=(i+1)%TABS.length;else if(e.key==='ArrowLeft')j=(i+TABS.length-1)%TABS.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=TABS.length-1;if(j<0)return;e.preventDefault();goTab(TABS[j]);$('tabbtn-'+TABS[j]).focus()});
async function loadKpis(){try{const {body:r}=await api('/api/interop/runs');if(r&&r.recorded){$('kpiTeams').textContent=r.summary.checked;$('kpiTeamsSub').textContent=r.summary.paid+' paid · '+r.summary.refused+' refused before signing'}}catch(e){}
try{const {body:l}=await api('/api/settlements');if(Array.isArray(l)){const n=l.filter(x=>x.status==='SETTLED').length;if(n)$('kpiSettle').textContent=n+' recent settlements read back from Base Sepolia and Solana devnet'}}catch(e){}}
if(location.hash==='#kill')killDemo();
goTab((location.hash||'').slice(1)||'flow');loadKpis();
const TOPBAR=document.querySelector('.top');function topH(){document.documentElement.style.setProperty('--top-h',TOPBAR.offsetHeight+'px')}topH();addEventListener('resize',topH);if(window.ResizeObserver)new ResizeObserver(topH).observe(TOPBAR);
loadStatus();verifyBadge();loadAudit();loadHealth();loadDoctor();if(location.hash==='#wallet')walletOpen();setInterval(()=>{if(!document.hidden)loadHealth()},30000);
</script></body></html>`
}
