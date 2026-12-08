# Scanwise

**On 07.12.2026 the biggest SOL pool claimed $1.85B and had 180 trades that day. Scanwise ignores pools like that and tells you why.**

**Demo video (1:22, filmed on a real Android phone with v0.1.1):** https://youtu.be/pckBVbSiZLE

Scanwise is an Android app for the moment before you pay with a Solana Pay QR. You point the camera at the code. Before your wallet opens, you see what the payment is worth in hryvnia and dollars, and whether the token has a real market behind it. Then you sign with your wallet (Mobile Wallet Adapter) and get a receipt with the on-chain status.

Why a payer cares: the dollar figure is what you believe you are giving up. If it comes from a pool where nobody trades, it is not a price. Nobody can say what the payment really costs you, or whether the person you pay could ever sell those tokens for that much. Scanwise says so before you sign. Amounts are shown in hryvnia because we built it in Ukraine, and in dollars for everyone else.

Built for the Superteam x CoinGecko Long Tail hackathon, Seeker Mobile Apps track, and entered in that track only. It started from `npx solana-mobile@latest create` with the official **Expo Kit Wallet** template (`expo-kit-wallet`, listed on [templates.solanamobile.com](https://templates.solanamobile.com)). The pay, check and receipt features, the deep-link handler and the CoinGecko proxy were added on top of it.

| Coffee, 0.02 SOL | Token with a painted pool | Token born minutes ago | Receipt |
|---|---|---|---|
| ![](docs/screens/1-coffee-deep-market.png) | ![](docs/screens/2-inflated-pool-no-market.png) | ![](docs/screens/3-fresh-token-thin.png) | ![](docs/screens/5-receipt-finalized.png) |

## The problem: the biggest pool is often fake

Most "check before you pay" scanners judge a token by its largest pool by reported reserve. On Solana that number is easy to paint.

On 07.12.2026 we pulled the top SOL pools from CoinGecko:

| Pool | Reserve | Volume 24h | Trades 24h |
|---|---|---|---|
| MONERO / SOL (raydium-clmm) | $1.85B | $3.68M (0.2% of reserve) | 180 |
| SOL / USDC (orca) | $14.3M | $88.6M (618% of reserve) | 90 217 |

These numbers are live and move every day: in the demo video, recorded on 08.12, the same MONERO / SOL pool showed 0 trades in 24h. A scanner that trusts the biggest pool calls MONERO a deep market. CoinGecko reported $16.0B of total reserve for SOL pools that day. In the 20 largest pools, Scanwise counted $41.9M as real depth.

CoinGecko already returns both reserve and trading activity for every pool. Scanwise combines them.

## What Scanwise checks

For every pool of the token (CoinGecko onchain API), a pool counts as real depth only if:

1. its 24h volume is at least 1% of its reserve, and
2. if its reserve is over $1M, it had at least 500 trades in 24h. This catches pools that fake volume with a few large self-trades. On 07.12, QRL / SOL showed $14.6M reserve and 8% turnover from only 105 trades.

Then the app shows:

- **What a simple scanner shows:** the biggest pool, struck through, with its real trade count.
- **The verdict:** Deep, Thin, Risky or No real market. It depends on what share of the deepest real pool your payment is.
- **How much was thrown out:** for example "Ignored 13 pools with $10.86B reserve and too little real trading".
- **The amount** in UAH and USD, at the CoinGecko rate, with the time of the quote.

Known limit: wash trading spread across many small trades will still pass. The thresholds come from real pools we measured, not from a model.

## For judges

### 2 minutes, no wallet and no SOL

1. Install the Scanwise APK from [Releases](../../releases) on an Android phone or emulator.
2. On a laptop, open the demo page: **https://scanwise-proxy.vercel.app/api/demo**.
3. Open the **Pay** tab and scan a QR. The check screen needs no wallet: you see the amount in UAH and USD, the verdict and the pools that were thrown out. A wallet is asked for only when you tap the pay button.
   - **Kyiv Coffee Cart, 0.02 SOL:** a deep market.
   - **Night Market Stall (MONERO):** a pool that claims over a billion dollars and a "No real market" verdict. The price is struck through and the button reads **Pay anyway**.
   - **Pop-up Kiosk:** the newest pool CoinGecko has seen, minutes old. Usually a thin market.

You can also open the demo page on the phone and tap a link: `solana:` links open Scanwise.

### 5 more minutes: a real payment on devnet

1. Install a wallet with Mobile Wallet Adapter. We used [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) v2.2.1.
2. Open the **Wallet** tab, tap **Connect Wallet** and approve.
3. Get devnet SOL. Solana closed the RPC faucet on devnet (`requestAirdrop` now answers 410), so **Get devnet SOL for testing** copies your address and opens faucet.solana.com. Paste the address there, choose devnet and request 1 SOL.
4. Scan the coffee QR, tap **Sign and pay**, approve in the wallet within a few seconds and choose **Send transaction to cluster**. The receipt shows "Finalized on devnet".

Token payments (MONERO, the fresh token) stop with a clear error on devnet, because those tokens exist only on mainnet.

The market check always uses live CoinGecko data from Solana mainnet. Payments go to devnet, so nobody spends real money while testing. The app says this on the payment screen.

## Tested end to end

On 07.12.2026, on an Android 15 emulator with Fake Wallet: connect, scan, check, sign, send, receipt.

- Payment 0.02 SOL on devnet, transaction `e4TGe1GFUm2DfsfGSUtC4WjvMByXryh1iQPazQEJEJbijUhSdMop3oN6CNkraqVwSxSyQqAMUGvZhs2WR1taBbQ`. It contains the memo `order-42`, the transfer, and the Solana Pay `reference` key. The transaction can be found by that reference with `getSignaturesForAddress`.
- A second payment after the last code changes: `67Bf...zFwh`, finalized.
- The release APK (v0.1.0) on a fresh install, no dev server, quotes from the deployed proxy: payment `2qZGuWa62MzZbxisX62Aj38DeoT9oHgSLA7n8SZVbQhcgFb32dkM4rX2PCpQgbVN8PctVcpfcuiU4XZY1Q1svTn4`, finalized.

- On 08.12.2026, the same release APK on a real Android phone with Fake Wallet: scan from a laptop screen, check, sign, send. Payment `3v4uB3ZAznWZCAQyEnAqZhd2jHvzRhpUAHsPtLUdC6ifSzh27299im28o6crFVvikRCLay2YpcCcFuqYZ2vYXh7F`, finalized. This run is in the first demo video, https://youtu.be/sSe1ILChydU.
- Release v0.1.1 (08.12.2026), installed over v0.1.0 on the emulator: payment `4WAhq5x8YHbLSQ5BiK4LnnpZX25GuhmGLgcWHryacALAvDbsGfNkPNbjhYm4e7QTP15N4oMvE1DY3hrYrYyAuMZ7`, finalized.
- Release v0.1.1 on the same real phone, 08.12.2026: payment `23UyG3N7sz4sXf7jNSYUXDy6UMxVNjK4xJgKKC4krpkzu5oJ294s8A6Tqw4tKyxZRDkhQFwzfkNNfwwEtraQ4aEh`, finalized (slot 530865152). This run is in the current demo video.

- Release v0.1.2 (08.12.2026), on the emulator with app data cleared: the check screen with verdict and price opened with no wallet connected. Wallet decline and a 2 minute wallet timeout showed the new messages. Then payment `6xeo5uSJdq25u2Y3Fzw3YtoCXWLnimq4JAqXfrzzYYU95UVAShmiPXG1zJBzbpB6ZeGMGV63SdpDughQfTfhGh3`, finalized (slot 530879053).

What changed in v0.1.2: wallet and network errors are plain sentences instead of raw Java exceptions. A declined request says nothing was paid. A wallet timeout says the payment may still have gone through and asks you to check the wallet history before paying again, because the wallet sends the transaction itself.

What changed in v0.1.1: the verdict is the first thing on the payment screen. With no real market the price in hryvnia and dollars is struck through and the button reads **Pay anyway**. A receipt the network never saw says **Not found** after two minutes instead of waiting forever. The payer's `.skr` domain is now read even when the wallet connects on the payment screen. A malformed QR shows an error instead of closing the app.

## Known limits

- **Fake Wallet send screen:** tap **Send transaction to cluster**. **Simulate submitted** returns a fake signature that never reaches the network.
- **Devnet SOL needs a login:** Solana closed the RPC faucet, so test SOL comes from faucet.solana.com (GitHub sign-in).
- **Fake Wallet can change your address** after a reinstall or a new connect. If the app says there is not enough SOL, check the address on the Wallet tab and use the faucet again.
- **Payments in tokens** (the MONERO and fresh token QRs) stop with a clear error on devnet, because those tokens exist only on mainnet. The market check for them is fully live.
- **Wash trading spread across many small trades** still passes the depth check.
- **Pools:** the check reads the first page of a token's pools from CoinGecko (the largest ones).
- **Live numbers:** reserves, trades and verdicts come from CoinGecko at the moment you scan, so they will differ from the screenshots and the video. On 08.12 the total SOL reserve was again $16.0B, with $42.3M counted as real depth.
- **Signing and store:** the APK is signed with a development key and is not in the Solana dApp Store yet. Publishing there needs a release key, which we will add after the hackathon.

## How Solana Mobile is used

- **Mobile Wallet Adapter** through `@wallet-ui/react-native-kit`: connect, then sign and send. The app never holds a key.
- **Solana Pay transfer requests:** `recipient`, `amount`, `spl-token`, `reference` (added as read-only keys), `label`, `message`, `memo` (memo instruction before the transfer). SOL and classic SPL tokens. For SPL tokens, the recipient's token account is created if it is missing. Transaction-request links are not supported yet.
- **Deep links:** any `solana:` link from another app opens the check screen.
- **Seeker:** the receipt shows the payer's `.skr` domain and marks Seeker Genesis Token holders. Both are read from mainnet. We could not show this with Fake Wallet, whose address has neither.

## How the CoinGecko API is used

All calls go through our own proxy (`proxy/`, Vercel). The API key never ships in the app.

| Endpoint | What for |
|---|---|
| `/simple/price?ids=solana&vs_currencies=usd,uah` | SOL price, and the UAH/USD cross rate |
| `/simple/token_price/solana` | aggregated price for listed tokens |
| `/onchain/networks/solana/tokens/{mint}` | price and reported reserve for any token, including the long tail |
| `/onchain/networks/solana/tokens/{mint}/pools` | reserve, 24h volume and 24h trades per pool: the depth check |
| `/onchain/networks/solana/new_pools` | the demo token born minutes ago |

The proxy caches each response for 30 seconds, so a burst of scans does not burn the quota.

## Run it yourself

```bash
# proxy
cd proxy && npm install && cp .env.example .env.local   # put COINGECKO_API_KEY there
npm test && npm run dev                                  # http://localhost:8787/api/demo

# app (Android, needs JDK 17 and the Android SDK)
cd app && npm install
EXPO_PUBLIC_QUOTE_API_URL=http://localhost:8787 npx expo run:android
npm test   # Solana Pay URL parser tests
```

Without `EXPO_PUBLIC_QUOTE_API_URL`, the app uses the deployed proxy at scanwise-proxy.vercel.app.

## Layout

- `app/src/features/pay/`: scan, check, pay and receipt screens. `util/parse-solana-pay-url.ts` is the parser, `util/execute-pay.ts` builds the transaction.
- `proxy/lib/quote.mjs`: price, value and the depth check (`isCrediblePool`). `proxy/api/demo.mjs` is the demo QR page.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
