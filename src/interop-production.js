// Written by scripts/interop-production.mjs: x402-guard run against a production x402 service whose agent
// badge is on Concordium mainnet, and that service's own free checks of DalloPay's seller. Read-only in
// both directions; nothing was paid. Served inside /api/interop/runs as `production`.
export const PRODUCTION_INTEROP = {
 "recorded": true,
 "at": "2026-12-08T11:04:57.859Z",
 "readOnly": "Checks only, in both directions. Nothing was signed or paid, and no mainnet transaction was sent.",
 "services": [
  {
   "id": "x402-doctor",
   "name": "x402 Doctor",
   "operator": "Fizzl",
   "site": "https://x402-doctor.fizzl.eu",
   "checkedUrl": "https://x402-doctor.fizzl.eu/api/v1/preflight?url=https%3A%2F%2Fexample.com",
   "agent": {
    "agentId": 5120,
    "network": "mainnet",
    "registry": "<10082,0>",
    "badge": "Mf22oVsbu3vf4Jb1cga49",
    "status": "Active",
    "owner": "45R4vB9JnXDUkYVNBrQE8yyg6o2qH32g7fX5N7i9yWxHxnFP7J"
   },
   "guard": {
    "tool": "x402-guard 0.2.0",
    "verdict": "PASS",
    "code": null,
    "checkedAt": "2026-12-08T11:04:51.460Z",
    "checks": [
     {
      "id": "http_402",
      "pass": true,
      "detail": "HTTP 402"
     },
     {
      "id": "x402_v2",
      "pass": true,
      "detail": "x402Version 2, 13 option(s)"
     },
     {
      "id": "agent_card",
      "pass": true,
      "detail": "/.well-known/agent-card.json, 5094 bytes, sha256 5c5ea65f1b0a7162…"
     },
     {
      "id": "card_names_agent",
      "pass": true,
      "detail": "#5120 on mainnet <10082,0>, #993 on testnet <12802,0>"
     },
     {
      "id": "badge_official",
      "pass": true,
      "detail": "Mf22oVsbu3vf4Jb1cga49 on mainnet"
     },
     {
      "id": "badge_active",
      "pass": true,
      "detail": "#5120 Active"
     },
     {
      "id": "card_hash_on_chain",
      "pass": true,
      "detail": "5c5ea65f1b0a7162… (agent #5120, mainnet)"
     },
     {
      "id": "payto_vouched",
      "pass": true,
      "detail": "eip155:8453 → 0x6B0F4651eD42893ab58139938175E4a69f175F25 (CIS-8 key <10081.0> for eip155:8453)"
     },
     {
      "id": "payto_no_mismatch",
      "pass": true,
      "detail": "13 option(s) read"
     }
    ],
    "card": {
     "url": "https://x402-doctor.fizzl.eu/.well-known/agent-card.json",
     "sha256": "5c5ea65f1b0a7162eb6b065111b8cabaf896ee513c3c8eedad2f50aca1d60dab",
     "bytes": 5094,
     "matchesOnChain": true
    },
    "vouched": [
     {
      "network": "eip155:8453",
      "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "amount": "1000",
      "payTo": "0x6B0F4651eD42893ab58139938175E4a69f175F25",
      "by": "CIS-8 key <10081.0> for eip155:8453"
     }
    ],
    "optionsRead": 13,
    "warnings": [
     "12 option(s) on networks the badge binds no address for (solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp, xrpl:0, algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73k, stellar:pubnet, eip155:196, eip155:143, eip155:137, eip155:42161, eip155:43114, near:mainnet): not vouched, pay only a vouched option"
    ]
   },
   "cardCheck": {
    "verdict": "PASS",
    "sha256": "5c5ea65f1b0a7162eb6b065111b8cabaf896ee513c3c8eedad2f50aca1d60dab",
    "onChain": "5c5ea65f1b0a7162eb6b065111b8cabaf896ee513c3c8eedad2f50aca1d60dab",
    "bytes": 5094,
    "url": "https://x402-doctor.fizzl.eu/.well-known/agent-card.json"
   },
   "paid": false,
   "whyNotPaid": "x402 Doctor sells on mainnet networks (USDC on Base and others) and offers no Concordium testnet option; DalloPay’s buyer agent holds test funds only. The identity checks are what this record is about.",
   "theirChecksOfDalloPay": {
    "target": "https://dallopay-concordium-agent.nanna5934.workers.dev/x402/invoices/DP-46223ee2-29c9-4e1e-ac73-5b9b9ecea7c3",
    "badge": "JyP9YR7FtcBfA9LCHLQHU",
    "via": "https://x402-doctor.fizzl.eu/mcp (free tools)",
    "results": [
     {
      "tool": "x402_quick_check",
      "arguments": {
       "url": "https://dallopay-concordium-agent.nanna5934.workers.dev/x402/invoices/DP-46223ee2-29c9-4e1e-ac73-5b9b9ecea7c3"
      },
      "isError": false,
      "result": {
       "url": "https://dallopay-concordium-agent.nanna5934.workers.dev/x402/invoices/DP-46223ee2-29c9-4e1e-ac73-5b9b9ecea7c3",
       "overall": "warn",
       "failures": 0,
       "warnings": 3,
       "top_problems": [
        "warn: Only test networks are offered (Concordium Testnet): agents paying with real USDC have no option here.",
        "warn: No Bazaar discovery extension; agents cannot find this resource through the x402 Bazaar.",
        "warn: Missing info.x-guidance, the field agents read to judge whether your service fits their task."
       ],
       "next": "x402_diagnose ($0.01) returns every check with a hint; x402_fix ($0.05) returns the code changes for your stack."
      }
     },
     {
      "tool": "x402_payee_check",
      "arguments": {
       "url": "https://dallopay-concordium-agent.nanna5934.workers.dev/x402/invoices/DP-46223ee2-29c9-4e1e-ac73-5b9b9ecea7c3"
      },
      "isError": false,
      "result": {
       "url": "https://dallopay-concordium-agent.nanna5934.workers.dev/x402/invoices/DP-46223ee2-29c9-4e1e-ac73-5b9b9ecea7c3",
       "status": "pass",
       "summary": "Verified by Concordium: every payTo is the wallet of this active, identity-backed agent: badge JyP9YR7FtcBfA9LCHLQHU (agent #1776 in the Concordium Agent Registry on testnet, owner 3adrt6…xxPe, agent wallet 3adrt6…xxPe). Concordium Testnet 3adrt6…xxPe: verified-wallet.",
       "payees": [
        {
         "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
         "payTo": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
         "outcome": "verified-wallet"
        }
       ],
       "concordium": {
        "status": "pass",
        "summary": "Verified by Concordium: every payTo is the wallet of this active, identity-backed agent: badge JyP9YR7FtcBfA9LCHLQHU (agent #1776 in the Concordium Agent Registry on testnet, owner 3adrt6…xxPe, agent wallet 3adrt6…xxPe). Concordium Testnet 3adrt6…xxPe: verified-wallet.",
        "agent": {
         "network": "testnet",
         "chain": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
         "registry": "12802,0",
         "tokenAddress": "JyP9YR7FtcBfA9LCHLQHU",
         "tokenId": "1776",
         "owner": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
         "agentWallet": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
         "status": "Active",
         "agentUri": "https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json",
         "card": "match",
         "externalKey": null,
         "ownerAgents": 2
        },
        "payees": [
         {
          "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
          "payTo": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
          "outcome": "verified-wallet"
         }
        ]
       }
      }
     },
     {
      "tool": "concordium_badge_check",
      "arguments": {
       "badge": "JyP9YR7FtcBfA9LCHLQHU"
      },
      "isError": false,
      "result": {
       "badge": "JyP9YR7FtcBfA9LCHLQHU",
       "valid": true,
       "issues": [],
       "network": "testnet",
       "chain": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
       "registry": "12802,0",
       "tokenAddress": "JyP9YR7FtcBfA9LCHLQHU",
       "tokenId": "1776",
       "owner": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
       "agentWallet": "3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe",
       "status": "Active",
       "agentUri": "https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json",
       "card": "match",
       "owner_agents": 2,
       "card_origins": [
        "https://dallopay-concordium-agent.nanna5934.workers.dev"
       ],
       "registry_module": {
        "status": "pinned",
        "cis8004_module_ref": "0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb",
        "cis8_module_ref": "3236c12fade1b559935906df2e0e43a372234eac5d40599d6e6cb12cdd6b9afd"
       },
       "exam": null,
       "spending_rules": null,
       "external_key": null
      }
     }
    ]
   }
  }
 ]
}
