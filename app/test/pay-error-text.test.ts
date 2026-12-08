import test from 'node:test'
import assert from 'node:assert/strict'
import { explainPayError } from '../src/features/pay/util/pay-error-text.ts'

test('raw MWA timeout from 08.12 becomes a plain sentence', () => {
  const t = explainPayError('java.util.concurrent.TimeoutException: Timed out waiting for response with id=2')
  assert.match(t, /did not answer in time/)
  assert.match(t, /check your wallet history before paying again/)
  assert.doesNotMatch(t, /Nothing was paid|nothing was paid/)
  assert.doesNotMatch(t, /java/)
})

test('simulation failure keeps its own explanation', () => {
  assert.match(explainPayError('-4/transactions not submitted'), /test run/)
  assert.match(explainPayError('Blockhash not found'), /test run/)
})

test('declined request', () => {
  assert.match(explainPayError('Authorization request declined'), /did not approve/)
  assert.match(explainPayError('-1/authorization request failed'), /did not approve/)
})

test('unknown errors pass through unchanged', () => {
  assert.equal(explainPayError('Insufficient funds for rent'), 'Insufficient funds for rent')
})

test('a cancelled session is not reported as a declined payment', () => {
  const raw = 'java.util.concurrent.CancellationException: Session closed'
  assert.equal(explainPayError(raw), raw)
})

test('no network before signing', () => {
  const t = explainPayError('fetch failed: java.net.UnknownHostException: Unable to resolve host "api.devnet.solana.com": No address associated with hostname')
  assert.match(t, /Could not reach the Solana network/)
})
