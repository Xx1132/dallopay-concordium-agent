// Written by scripts/interop-run.mjs: the last recorded run of DalloPay's buyer agent (#1981) against
// other teams' live x402 sellers on Concordium testnet. Served at /api/interop/runs.
export const INTEROP_RECORD = {
 "recorded": true,
 "started": "2026-12-08T05:03:39.980Z",
 "rerun": {
  "sellers": [
   "oraclescout"
  ],
  "at": "2026-12-08T05:05:06.919Z"
 },
 "finished": "2026-12-08T05:05:15.581Z",
 "buyer": {
  "agentId": 1981,
  "account": "4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F",
  "badge": "JyP9XTHwmUdR351SmmuCC"
 },
 "mandate": {
  "perPurchaseMicroCcd": "2000000",
  "dailyMicroCcd": "5000000",
  "requireSponsor": true,
  "note": "raised from the live demo’s 0.05 CCD for this recorded run"
 },
 "sellerList": "other teams’ live x402 sellers on Concordium testnet with a public paid route (list after VeriFlow’s 5 Dec 2026 census, re-checked live by DalloPay)",
 "summary": {
  "checked": 10,
  "passed": 4,
  "paid": 3,
  "refused": 6
 },
 "rows": [
  {
   "id": "cleartopay",
   "seller": "Clear to Pay",
   "url": "https://cleartopay-concordium.vercel.app/api/preclear?order=2",
   "method": "GET",
   "agent": {
    "agentId": 1287,
    "badge": "JyP9U25oUQ6KdnBBHdTYP",
    "status": "Active",
    "owner": "44FcwcyGN5cPLqtPtaCcJTnELkb9TM4PKpmVTQppJXQAmbiWeG",
    "agentWallet": "44FcwcyGN5cPLqtPtaCcJTnELkb9TM4PKpmVTQppJXQAmbiWeG",
    "agentUri": "https://joezzy-web3.github.io/ctp-concordium/agent-card.json"
   },
   "verdict": "PASS",
   "identity": "VERIFIED",
   "budget": "WITHIN_MANDATE",
   "code": null,
   "reason": null,
   "failed": [],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "10000",
    "payTo": "44FcwcyGN5cPLqtPtaCcJTnELkb9TM4PKpmVTQppJXQAmbiWeG",
    "feePayer": "3Mqk4VdfeXFFZXQ57FjR6AmML2Dgpz8a8j9AQ4NeUWSf2q2nGH",
    "maxTimeoutSeconds": 120
   },
   "checkedAt": "2026-12-08T05:03:43.092Z",
   "payment": {
    "httpStatus": 200,
    "refusedBeforeSigning": false,
    "transaction": "6b5f7841a95a8acebb9a9ffd76d4ce3679249d4c77360a419eb81a924d9a4447",
    "explorer": "https://ccdexplorer.io/testnet/transaction/6b5f7841a95a8acebb9a9ffd76d4ce3679249d4c77360a419eb81a924d9a4447",
    "finalized": true,
    "outcome": "success",
    "amountMicroCcd": "10000",
    "recipient": "44FcwcyGN5cPLqtPtaCcJTnELkb9TM4PKpmVTQppJXQAmbiWeG",
    "sponsor": {
     "cost": "6955041",
     "sponsor": "3Mqk4VdfeXFFZXQ57FjR6AmML2Dgpz8a8j9AQ4NeUWSf2q2nGH"
    },
    "delivered": "{\"escrow\":\"<13222,0>\",\"order\":2,\"verdict\":\"Refused\",\"reason\":\"OrderClosed\",\"explain\":\"This order is already paid or refunded.\",\"checks\":{\"delivery\":\"confirmed: the counts match\",\"invoice\":\"approved by the supplier from its own account\",\"payout\":{\"toSuppliersOwnAccount\":true,\"holdPassed\":true,\"holdEndsAt\":\"2026-12-03T20:32:20.605Z\"},\"deadline\":{\"date\":\"2026-12-17T22:59:59.000Z\",\"passed\":false},\"settled\":\"paid\"},\"checkedAt\":\"2026-12-08T05:03:53.361Z\",\"note\":\"The escrow contract’s own dry run. Nothing was sent to the escrow; only the fee moved.\",\"fee\":{\"amount\":\"10000\",\"asset\":\"CCD\",\"payTo\":\"44Fc"
   }
  },
  {
   "id": "mainsmarker",
   "seller": "MainsMarker",
   "url": "https://mainsmarker.sites.tab.bot/x402/review",
   "method": "POST",
   "agent": {
    "agentId": 990,
    "badge": "JyP9Y5PqyaZge2fzDzyQa",
    "status": "Active",
    "owner": "4J2SFgeVrLHVqPkb3dczpYKP99wFMm7FDFp3fEPwXMff3ieLi2",
    "agentWallet": "4J2SFgeVrLHVqPkb3dczpYKP99wFMm7FDFp3fEPwXMff3ieLi2",
    "agentUri": "https://mainsmarker.sites.tab.bot/.well-known/agent-card.json"
   },
   "verdict": "PASS",
   "identity": "VERIFIED",
   "budget": "WITHIN_MANDATE",
   "code": null,
   "reason": null,
   "failed": [],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "500000",
    "payTo": "4J2SFgeVrLHVqPkb3dczpYKP99wFMm7FDFp3fEPwXMff3ieLi2",
    "feePayer": "3p6DTnSwRwczJL5JxmB89jveUFJq6x6npc1azREG7bzXvQiP6c",
    "maxTimeoutSeconds": 300
   },
   "checkedAt": "2026-12-08T05:03:55.027Z",
   "payment": {
    "httpStatus": 200,
    "refusedBeforeSigning": false,
    "transaction": "65c58e26195e6399bea6b3d34c5c2d160ee7ee5cadfdc1bd5308ac48b32845bc",
    "explorer": "https://ccdexplorer.io/testnet/transaction/65c58e26195e6399bea6b3d34c5c2d160ee7ee5cadfdc1bd5308ac48b32845bc",
    "finalized": true,
    "outcome": "success",
    "amountMicroCcd": "500000",
    "recipient": "4J2SFgeVrLHVqPkb3dczpYKP99wFMm7FDFp3fEPwXMff3ieLi2",
    "sponsor": {
     "cost": "6955041",
     "sponsor": "3p6DTnSwRwczJL5JxmB89jveUFJq6x6npc1azREG7bzXvQiP6c"
    },
    "delivered": "{\"review_id\":\"65c58e2619\",\"review\":{\"score\":2.3,\"max\":10,\"verdict\":\"The answer is far too brief, misses depth, examples and structure required for a 10‑mark response.\",\"strengths\":[\"Identifies key institutions (GST Council, NITI Aayog)\",\"Mentions balance of national and regional interests\"],\"improvements\":[\"Expand to at least 150 words with a clear introduction, body and conclusion\",\"Explain how cooperative federalism functions and why it matters for democracy\",\"Provide concrete Indian examples and data to illustrate impact\",\"Discuss challenges or limitations to show critical insight\"],\"missin"
   }
  },
  {
   "id": "veriflow",
   "seller": "VeriFlow",
   "url": "https://veriflow-yrhp.onrender.com/signal/BTC",
   "method": "GET",
   "agent": {
    "agentId": 1313,
    "badge": "JyP9UWYKh54TD2MUJDfqC",
    "status": "Active",
    "owner": "4dNMXmNKa2i5hvABfbRJ6NebGopaWSPNmMrbvroSzgJF5wjUNt",
    "agentWallet": "3WSAJwTZqVRypnGMkUjW28QDES8h1FUBoCwrzQ1rdN35NGavf8",
    "agentUri": "https://raw.githubusercontent.com/jiahaoc040-ai/veriflow/main/agent-card.json"
   },
   "verdict": "PASS",
   "identity": "VERIFIED",
   "budget": "WITHIN_MANDATE",
   "code": null,
   "reason": null,
   "failed": [],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "1000000",
    "payTo": "3WSAJwTZqVRypnGMkUjW28QDES8h1FUBoCwrzQ1rdN35NGavf8",
    "feePayer": "3U1m4EhpixbWB3d4qqNZkTzapzcWFjVobwkV1kEyLjiQFGGrS1",
    "maxTimeoutSeconds": 240
   },
   "checkedAt": "2026-12-08T05:04:07.523Z",
   "payment": {
    "httpStatus": 402,
    "refusedBeforeSigning": false,
    "transaction": null,
    "explorer": null,
    "finalized": false,
    "outcome": null,
    "amountMicroCcd": null,
    "recipient": null,
    "sponsor": "3U1m4EhpixbWB3d4qqNZkTzapzcWFjVobwkV1kEyLjiQFGGrS1",
    "delivered": "{\"x402Version\":2,\"error\":\"buyer_proof_required\",\"resource\":{\"url\":\"https://veriflow-yrhp.onrender.com/signal/BTC\",\"description\":\"VeriFlow risk-regime signal (RISK_ON / RISK_OFF), committed on-chain\",\"mimeType\":\"application/json\"},\"accepts\":[{\"scheme\":\"exact\",\"network\":\"ccd:4221332d34e1694168c2a0c0b3fd0f27\",\"amount\":\"1000000\",\"asset\":\"CCD\",\"payTo\":\"3WSAJwTZqVRypnGMkUjW28QDES8h1FUBoCwrzQ1rdN35NGavf8\",\"maxTimeoutSeconds\":240,\"extra\":{\"buyerProof\":[\"adult\"],\"buyerProofPolicy\":{\"id\":\"6e1654b535197b23\",\"protocol\":\"Concordium Verify & Access V1 (request + audit anchored on-chain)\",\"minAge\":18,\"restri"
   }
  },
  {
   "id": "oraclescout",
   "seller": "Oracle Scout",
   "url": "https://web-gilt-phi-11.vercel.app/api/packs/rehearsal-btc-150k",
   "method": "GET",
   "agent": {
    "agentId": 1253,
    "badge": "JyP9YD4TswwGeC8X8An8Z",
    "status": "Active",
    "owner": "3u319bYkSSU3CeoMqyzt5nd72VpL5qF4oqmZoVTQQPLdBEqyL1",
    "agentWallet": "3u319bYkSSU3CeoMqyzt5nd72VpL5qF4oqmZoVTQQPLdBEqyL1",
    "agentUri": "https://web-gilt-phi-11.vercel.app/.well-known/agent-card.json"
   },
   "verdict": "PASS",
   "identity": "VERIFIED",
   "budget": "WITHIN_MANDATE",
   "code": null,
   "reason": null,
   "failed": [],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "2000000",
    "payTo": "3u319bYkSSU3CeoMqyzt5nd72VpL5qF4oqmZoVTQQPLdBEqyL1",
    "feePayer": "4RkH7gpHEq4DBEP68jWEyq4k5Fgzjkjypo3tFVZKTvZKd44Y2b",
    "maxTimeoutSeconds": 120
   },
   "checkedAt": "2026-12-08T05:05:08.206Z",
   "payment": {
    "httpStatus": 200,
    "refusedBeforeSigning": false,
    "transaction": "fef1723a32d0e2247e90bbe0eb89ac7fdac30bd09c23fb12c956712344642e79",
    "explorer": "https://ccdexplorer.io/testnet/transaction/fef1723a32d0e2247e90bbe0eb89ac7fdac30bd09c23fb12c956712344642e79",
    "finalized": true,
    "outcome": "success",
    "amountMicroCcd": "2000000",
    "recipient": "3u319bYkSSU3CeoMqyzt5nd72VpL5qF4oqmZoVTQQPLdBEqyL1",
    "sponsor": {
     "cost": "6955041",
     "sponsor": "4RkH7gpHEq4DBEP68jWEyq4k5Fgzjkjypo3tFVZKTvZKd44Y2b"
    },
    "delivered": "{\"format\":\"oracle-scout/evidence-pack@1\",\"marketId\":\"rehearsal-btc-150k\",\"question\":\"Will Bitcoin close above $150,000 on December 31, 2026?\",\"items\":[{\"id\":\"d6dd00adb25c2d245244f0d0\",\"marketId\":\"rehearsal-btc-150k\",\"question\":\"Will Bitcoin close above $150,000 on December 31, 2026?\",\"stance\":\"NO\",\"probability\":0.001,\"marketYesPrice\":0.12,\"headline\":\"Primary data points to NO (our P(YES) ≈ 0.1%; lognormal terminal distribution, zero drift)\",\"note\":\"Primary data points to NO (our P(YES) ≈ 0.1%; lognormal terminal distribution, zero drift).\\n• BTC-USD daily close: $65,000.46 as of 2026-11-17 (Co"
   }
  },
  {
   "id": "vet402",
   "seller": "vet402 /judge",
   "url": "https://vet402-concordium.fly.dev/judge?badge=4iuMKkWLJSJo2LqKneemPoeNoSeUhTm8RckaXzfZ94De1Bi6Sc",
   "method": "GET",
   "agent": {
    "agentId": 1268,
    "badge": "JyP9YVUgrLRC64hDXwZ94",
    "status": "Active",
    "owner": "3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG",
    "agentWallet": "3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG",
    "agentUri": "https://vet402-concordium.fly.dev/.well-known/agent-card.json"
   },
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_payto_is_agent_wallet",
   "reason": "payTo is the agent’s on-chain wallet (or its owner when no wallet is registered)",
   "failed": [
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo 3ZXiUAM8TYs1c9RfocVN6fude9vUnETLVGg3Tdk5vgSQhFi63D; agentWallet 3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG"
    }
   ],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "10000",
    "payTo": "3ZXiUAM8TYs1c9RfocVN6fude9vUnETLVGg3Tdk5vgSQhFi63D",
    "feePayer": "3ZXiUAM8TYs1c9RfocVN6fude9vUnETLVGg3Tdk5vgSQhFi63D",
    "maxTimeoutSeconds": 120
   },
   "checkedAt": "2026-12-08T05:04:11.600Z",
   "payment": null
  },
  {
   "id": "vet402-s3",
   "seller": "vet402 S3 (built to take payment and deliver nothing)",
   "url": "https://vet402-concordium.fly.dev/s3/resource",
   "method": "GET",
   "agent": {
    "agentId": 1268,
    "badge": "JyP9YVUgrLRC64hDXwZ94",
    "status": "Active",
    "owner": "3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG",
    "agentWallet": "3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG",
    "agentUri": "https://vet402-concordium.fly.dev/.well-known/agent-card.json"
   },
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_payto_is_agent_wallet",
   "reason": "payTo is the agent’s on-chain wallet (or its owner when no wallet is registered)",
   "failed": [
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo 4not6An1LB2UUTeQKRDgYHUdpFPVHZbSUtuWbMAVGRLPXTjsHx; agentWallet 3spmVDgXK75uWBycTY7kPF7XKqdJR9puqvSYyRtU5DAYDuhjSG"
    }
   ],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "10000",
    "payTo": "4not6An1LB2UUTeQKRDgYHUdpFPVHZbSUtuWbMAVGRLPXTjsHx",
    "feePayer": "3ZXiUAM8TYs1c9RfocVN6fude9vUnETLVGg3Tdk5vgSQhFi63D",
    "maxTimeoutSeconds": 120
   },
   "checkedAt": "2026-12-08T05:04:12.005Z",
   "payment": null
  },
  {
   "id": "payonce",
   "seller": "PayOnce check_payee",
   "url": "https://payonce-api-n98a.onrender.com/api/x402/check-payee?payee=3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe&name=DalloPay",
   "method": "GET",
   "agent": null,
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_card_names_agent",
   "reason": "The seller’s agent card names a CIS-8004 agent on the official testnet registry <12802,0>",
   "failed": [
    {
     "id": "card_names_agent",
     "detail": "agent card HTTP 404"
    },
    {
     "id": "badge_verified",
     "detail": "no agent to check"
    },
    {
     "id": "card_binds_origin",
     "detail": "anchored at —; origin card unavailable"
    },
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo 42jaZZgd69oXcGWPNjCjYfcbe4Z2fyewYAwyfFBHZLqVzmRjNB; agentWallet —; owner —"
    }
   ],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "10000",
    "payTo": "42jaZZgd69oXcGWPNjCjYfcbe4Z2fyewYAwyfFBHZLqVzmRjNB",
    "feePayer": "42jaZZgd69oXcGWPNjCjYfcbe4Z2fyewYAwyfFBHZLqVzmRjNB",
    "maxTimeoutSeconds": 300
   },
   "checkedAt": "2026-12-08T05:04:13.249Z",
   "payment": null
  },
  {
   "id": "apix",
   "seller": "APIX Verifier",
   "url": "https://apix-verifier.vercel.app/verify",
   "method": "POST",
   "agent": null,
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_card_names_agent",
   "reason": "The seller’s agent card names a CIS-8004 agent on the official testnet registry <12802,0>",
   "failed": [
    {
     "id": "card_names_agent",
     "detail": "agent card HTTP 404"
    },
    {
     "id": "badge_verified",
     "detail": "no agent to check"
    },
    {
     "id": "card_binds_origin",
     "detail": "anchored at —; origin card unavailable"
    },
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo 34hyqL9dYjS1rnLfacRKVFPTZouPACo2waETtVqiVjFuRDpFJc; agentWallet —; owner —"
    }
   ],
   "requirements": {
    "scheme": "exact",
    "network": "ccd:4221332d34e1694168c2a0c0b3fd0f27",
    "asset": "CCD",
    "amount": "1000000",
    "payTo": "34hyqL9dYjS1rnLfacRKVFPTZouPACo2waETtVqiVjFuRDpFJc",
    "feePayer": "2ymkkMP18aaohj9ccZGv4SuJhjBBc64Y8cUqoAjQkwh1LP3vsx",
    "maxTimeoutSeconds": 300
   },
   "checkedAt": "2026-12-08T05:04:15.313Z",
   "payment": null
  },
  {
   "id": "kira",
   "seller": "Kira Verified",
   "url": "https://kira-verified.aditzgraha.workers.dev/hire",
   "method": "POST",
   "agent": null,
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_http_402_x402_v2",
   "reason": "Seller answers HTTP 402 with an x402 v2 PAYMENT-REQUIRED header (base64 JSON with accepts)",
   "failed": [
    {
     "id": "http_402_x402_v2",
     "detail": "no PAYMENT-REQUIRED header"
    },
    {
     "id": "concordium_testnet_offer",
     "detail": "none"
    },
    {
     "id": "card_names_agent",
     "detail": "agent card HTTP 404"
    },
    {
     "id": "badge_verified",
     "detail": "no agent to check"
    },
    {
     "id": "card_binds_origin",
     "detail": "anchored at —; origin card unavailable"
    },
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo —; agentWallet —; owner —"
    }
   ],
   "requirements": null,
   "checkedAt": "2026-12-08T05:04:17.152Z",
   "payment": null
  },
  {
   "id": "proxid",
   "seller": "ProxID",
   "url": "https://proxid-psi.vercel.app/api/v1/payments/protected-resource",
   "method": "GET",
   "agent": null,
   "verdict": "BLOCK",
   "identity": "REFUSED",
   "budget": "WITHIN_MANDATE",
   "code": "guard_http_402_x402_v2",
   "reason": "Seller answers HTTP 402 with an x402 v2 PAYMENT-REQUIRED header (base64 JSON with accepts)",
   "failed": [
    {
     "id": "http_402_x402_v2",
     "detail": "header is not base64 x402 v2 JSON"
    },
    {
     "id": "concordium_testnet_offer",
     "detail": "none"
    },
    {
     "id": "card_names_agent",
     "detail": "agent card unreadable"
    },
    {
     "id": "badge_verified",
     "detail": "no agent to check"
    },
    {
     "id": "card_binds_origin",
     "detail": "anchored at —; origin card unavailable"
    },
    {
     "id": "payto_is_agent_wallet",
     "detail": "payTo —; agentWallet —; owner —"
    }
   ],
   "requirements": null,
   "checkedAt": "2026-12-08T05:04:21.630Z",
   "payment": null
  }
 ]
}
