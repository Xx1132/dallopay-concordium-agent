# DalloPay Trusted Invoice Agent · Encode 제출 자료

한국 마감은 2026년 12월 10일 오전 8시 59분입니다. 공식 제출물은 프로젝트 설명, 공개 저장소, 최대 3분 데모 영상, CCDExplorer 링크, 짧은 메인넷 출시 계획입니다. [공식 공고](https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club)

2026년 12월 5일 테스트넷 증빙을 마쳤습니다. 에이전트 #1776 등록, 최종 카드와 Set Agent URI, 계정 B의 1.25 test CCD 결제, `PAID` 영수증이 있습니다. 값은 4절의 **Submission evidence**와 README의 "Recorded checks and submission status"에 있습니다. 모두 테스트넷 거래이고 메인넷 결제가 아닙니다. 같은 날 2분 24초 데모 영상을 공개 Drive 링크로 올리고 Encode Club 최종 제출(Checkpoint 2)까지 마쳤습니다.

## 1. 테스트넷 지갑에서 직접 할 일

1. 가맹점 역할의 Concordium **testnet** 신원과 계정 A를 준비합니다. 수수료용 테스트 CCD를 받습니다. 지갑 승인 화면에서 선택한 네트워크와 계정을 확인합니다. [테스트 CCD 안내](https://docs.concordium.com/en/mainnet/tutorials/plt/request-ccd.html)
2. 공식 테스트넷 레지스트리에 계정 A로 DalloPay 가맹점 에이전트를 등록합니다. 처음 제출하는 공개 카드 주소는 아래와 같습니다. 등록 후 **DalloPay 배지의 짧은 Base58 문자열**을 저장합니다. 이 값만 공유하면 담당자가 다음 단계를 준비할 수 있습니다. [테스트넷 등록](https://testnet-agent-registry.concordium.com/dashboard)
3. 레지스트리에서 제공하는 배지 정보를 반영한 최종 카드를 공개한 후 **Set Agent URI**를 계정 A에서 승인합니다. 최종 카드 URL에는 같은 바이트를 다시 가져올 수 있는 Git 커밋 주소를 사용합니다. 카드 최종화는 배지 문자열을 받은 뒤 대행할 수 있고, 지갑 서명은 소유자가 합니다. [배지 필드와 검증](https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html)
4. 인보이스가 발급되면 다른 테스트넷 **계정 B**에서 지정된 수취 주소로 **정확히 1.25 native test CCD**를 보냅니다. 계정 A의 별칭은 별도 계정으로 인정되지 않습니다. 지갑의 **텍스트 메모**에 인보이스의 `memoText` 전체를 붙여넣습니다. 승인한 뒤 공개 거래 해시를 복사합니다. 배지와 공개 해시만으로 진행할 수 있습니다.

초기 카드 URL

```text
https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/ab1719e7896253ba70cbc9391e0aa9ad52561035/public/agent-card.json
```

### 공개 배지로 최종 카드 만들기

아래 단계는 배지의 공개 정보만 사용합니다. 담당자에게 배지 문자열을 주면 카드 생성과 게시를 대신 진행할 수 있습니다. 저장소 루트에서 자신의 배지를 입력합니다.

```powershell
$badge = (Read-Host 'DalloPay testnet badge (short form)').Trim()
node scripts/prepare-testnet-card.js $badge public/merchant-card.json
```

출력의 `registeredOwner`를 가맹점 계정 A와 대조합니다. 생성한 `public/merchant-card.json`을 저장소에 커밋해 게시한 뒤, 그 커밋의 40자리 SHA가 포함된 raw URL을 아래 명령에 입력합니다. 로컬 바이트와 공개 HTTPS 응답이 정확히 일치해야 `verifiedAgentURI`와 `verifiedPublishedSha256`이 출력됩니다. 이 **두 값**을 레지스트리의 Set Agent URI에 사용하여 계정 A로 서명합니다.

```powershell
$published = (Read-Host 'Commit-pinned raw GitHub card URL').Trim()
node scripts/prepare-testnet-card.js $badge public/merchant-card.json $published
```

## 2. Windows에서 검증할 때

PowerShell에서 Git for Windows와 Node.js 22.13 이상을 사용합니다. 첫 블록은 새 폴더에 프로젝트를 받습니다. 이미 받은 경우 기존 저장소 폴더를 열고 `npm.cmd ci`부터 실행합니다. 같은 폴더의 같은 `invoices.sqlite`를 발급부터 영수증 조회까지 유지합니다. 담당자가 다른 컴퓨터에서 인보이스를 발급했다면 **그 컴퓨터에서** 검증해야 합니다.

```powershell
git clone https://github.com/Xx1132/dallopay-concordium-agent.git
Set-Location dallopay-concordium-agent
node --version
npm.cmd ci
npm.cmd test
node src/cli.js network
```

자신의 배지가 등록되고 최종 카드가 연결된 뒤 두 번째 블록을 실행합니다. 연결 실패 시 공식 HTTPS 배지 서비스와 테스트넷 노드의 TLS gRPC 포트 20000에 PC에서 접근할 수 있는지 확인합니다.

```powershell
$badge = (Read-Host 'DalloPay testnet badge (short form)').Trim()
node src/cli.js badge $badge
if ($LASTEXITCODE -ne 0) { throw 'Badge verification failed' }
$invoiceJson = node src/cli.js issue $badge 1.25
if ($LASTEXITCODE -ne 0) { throw 'Invoice creation failed' }
$invoice = $invoiceJson | ConvertFrom-Json
$invoice | Select-Object ref, recipient, microCCD, memoText, status
$invoice.memoText | Set-Clipboard
```

이 출력에서 `OPEN`, `microCCD = 1250000`, 수취주소가 계정 A와 일치하는지 확인합니다. **여기에서 지갑으로 전송**하고 최종 확정을 기다립니다. PowerShell 창을 닫았다면 같은 저장소에서 아래 두 줄로 다시 시작합니다.

```powershell
$ref = (Read-Host 'Existing DP- invoice reference').Trim()
$invoice = node src/cli.js show $ref | ConvertFrom-Json
```

```powershell
$tx = (Read-Host 'Finalized testnet transaction hash').Trim()
$verified = node src/cli.js verify $invoice.ref $tx
if ($LASTEXITCODE -ne 0) { throw 'Payment verification failed. Keep the original invoice.' }
$receipt = $verified | ConvertFrom-Json
$receipt | Select-Object status, ref, hash, block, explorer
node src/cli.js show $invoice.ref
Start-Process $receipt.explorer
```

성공 화면에는 `PAID`, 인보이스 참조, 거래 해시, 블록 해시와 CCDExplorer URL이 함께 나옵니다. 금액이나 메모가 틀렸다면 인보이스는 열려 있습니다. 아직 최종 확정 전이면 같은 인보이스와 같은 거래 해시로 재시도합니다.

## 3. English video script · 2 minutes 40 seconds

Record the payment sequence below once the merchant has its own valid badge and the transfer is finalized. Use a separate window for the explorer. Keep the explorer's **Testnet** label, hash and amount readable. An existing test run can supply the short negative-control shot, visibly labeled **Local fixture**.

| Time | Screen | English voice-over / captions |
| --- | --- | --- |
| 0:00–0:17 | DalloPay title, then CLI | “A merchant receives two orders for exactly the same amount. A customer sends a transaction hash. How does the merchant know which order to release? DalloPay links each invoice to a verified receiving account and a unique payment memo.” |
| 0:17–0:40 | Run the network and badge commands. Show the DalloPay badge and its registered owner. | “We’re on Concordium testnet. The verifier checks the network genesis, resolves our merchant’s CIS-8004 badge, and checks the active registration and the hash of its published agent card. This is the registered account that will receive the payment.” |
| 0:40–1:06 | Issue an invoice for 1.25. Highlight the open status, recipient and memo. | “I’m issuing an invoice for one point two five test CCD. The recipient comes from the badge. This new reference is also the text memo that distinguishes this order from any other order for the same amount.” |
| 1:06–1:28 | Show the payment fields or prior wallet confirmation for account B. Keep recovery material off camera. | “From a second testnet account, I use the invoice recipient, the exact amount and this memo. The payer signs in their own wallet. The invoice agent only reads the finalized transaction.” |
| 1:28–1:59 | Run verify with this reference and the real transaction hash. Leave PAID visible. | “Once the transfer is final, I ask the agent to reconcile it. It rechecks merchant ownership, the receiver, the amount and the encoded memo. They match, so this invoice now has a paid receipt tied to this transaction and this block.” |
| 1:59–2:20 | Open the transaction in CCDExplorer. Show the same amount and hash. Retrieve the receipt again. | “Here’s the same transaction on CCDExplorer. A merchant can open the evidence independently. Asking for the invoice again returns the stored receipt, so a retry won’t turn one transfer into two payments.” |
| 2:20–2:40 | Show the explicitly labeled offline amount-mismatch test, then the public repo. | “In this separate local test, an incorrect amount leaves the invoice open. Our next milestone is a merchant pilot: issue two same-value invoices, reconcile one payment and independently check the receipt. That tests the actual decision a merchant needs to make before releasing an order.” |

## 4. Copy for the English submission

**Project name**  
DalloPay Trusted Invoice Agent

**One-line description**  
Match a finalized Concordium testnet payment to the right merchant and invoice, even when several orders have the same price.

**Project description**  
Merchants who accept wallet payments often receive a transaction hash with little order context. DalloPay resolves an active CIS-8004 merchant badge, checks its published agent card, and creates a native test CCD invoice for the registered receiving account. Each invoice carries a unique public memo. When a payer supplies a transaction hash, the agent verifies finality, amount, recipient and memo before recording a paid receipt in SQLite. Four MCP tools expose merchant verification, invoice creation, payment verification and receipt retrieval. A merchant can inspect the transaction in CCDExplorer.

**Path to mainnet**  
Start with one testnet merchant and two same-value orders. Ask that merchant to independently match the paid receipt while the other invoice remains open. Use the pilot to set acceptable finality latency and operating limits. Before handling mainnet payments, pin mainnet network and registry settings, onboard a mainnet merchant badge, and introduce authenticated merchant access and durable ledger backups. Stablecoin support would require separate token-event validation.

**Submission evidence**  
Public repository: https://github.com/Xx1132/dallopay-concordium-agent  
Demo video: https://drive.google.com/file/d/1m5_cws9QxuI2zYIjibV5nuZNFdMJUYyj/view (2 min 24 s, 1080p, public Google Drive link)  
CCDExplorer (testnet payment): https://ccdexplorer.io/testnet/transaction/5e3d894fba21abbf46d7916f8555a6faa87a2c521d0dc08f318d533d3408ab53  
Merchant agent: #1776 in the testnet CIS-8004 registry `12802,0`, owned by account A `3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe`  
Final agent card: https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/33d4b5961f6de4f515d229b35c429224def6b2ad/public/merchant-card.json (SHA-256 `97752b272ea749fcb83ef8b53e579b57caf504a0c3bc603edcca44d525421801`, anchored by Set Agent URI https://ccdexplorer.io/testnet/transaction/cc6090f1a6b0e70702f0baf50138692bd1ee7cd803aae4c7f83503d5ed5de779)  
Invoice and payment: `DP-47a4b169-69d6-4a92-9854-aa0fdd4d216b`, 1.25 test CCD (`1250000` microCCD), sent with that memo from account B `4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F` and finalized in block `4fa2f927845661981dc4f74b05572527f25659ef13a9022e7d1b54fb369d46c5` on December 5, 2026. `verify` and a later `show` both return `PAID` with the same fields.  
This is a testnet transaction in test CCD, not a mainnet payment. The December 1 reference badge lookup, node query and offline fixture are rehearsal records and do not represent a payment to DalloPay.
