// Turns raw wallet and network errors into a sentence a payer can act on.
// The raw text is kept for anything we do not recognise.

// MWA error -4 means the wallet signed but its test run of the transaction
// failed, so nothing was sent. On 07.12 the cause was an expired blockhash
// (about a minute between "Sign and pay" and the wallet's confirm); it can also
// be a missing token or too little SOL for fees. We cannot tell which here.
const SIMULATION_FAILED =
  'The wallet signed, but the network rejected the payment in a test run. Nothing was paid. Usual causes: the wallet confirm took over a minute (tap Sign and pay again and confirm right away), or the wallet lacks this token or SOL for the fee.'

// On 08.12 the wallet session expired while its approve screen was still open:
// "java.util.concurrent.TimeoutException: Timed out waiting for response with id=2".
// The wallet sends the transaction itself, so a late answer does not prove that
// nothing was sent. Never say "nothing was paid" here, and warn against paying twice.
const WALLET_TIMEOUT =
  'The wallet did not answer in time. If you already approved the payment, it may still have gone through: check your wallet history before paying again. If you did not approve it, tap the pay button again and approve within a few seconds.'

// Fake Wallet DECLINE on the connect step answers "-1/authorization request failed" (08.12).
// That is before anything is signed, so nothing can have been paid.
const WALLET_DECLINED = 'The wallet did not approve the request. Nothing was paid.'

// All RPC calls in execute-pay.ts run before the wallet signs (getLatestBlockhash,
// getAccountInfo, balance and fee), and the wallet itself sends the transaction.
// So a failed fetch here means nothing was signed. Seen on 08.12:
// "fetch failed: java.net.UnknownHostException: Unable to resolve host api.devnet.solana.com".
const NO_NETWORK = 'Could not reach the Solana network. Check your internet connection and try again. Nothing was paid.'

const NO_WALLET =
  'No Solana wallet with Mobile Wallet Adapter was found on this phone. Install one (for devnet testing: Fake Wallet), then try again.'

export function explainPayError(text: string): string {
  if (/not submitted|blockhash/i.test(text)) return SIMULATION_FAILED
  if (/timeout|timed out/i.test(text)) return WALLET_TIMEOUT
  if (/declined|rejected by user|user rejected|authorization request failed/i.test(text)) return WALLET_DECLINED
  if (/no installed wallet|ActivityNotFound|no wallet/i.test(text)) return NO_WALLET
  if (/^fetch failed|UnknownHostException|Network request failed|ENOTFOUND/i.test(text)) return NO_NETWORK
  return text
}
