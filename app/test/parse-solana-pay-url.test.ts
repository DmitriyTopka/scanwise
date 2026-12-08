import test from 'node:test'
import assert from 'node:assert/strict'
import { decimalToBaseUnits, parseSolanaPayUrl } from '../src/features/pay/util/parse-solana-pay-url.ts'

const R = 'mvines9iiHiQTysrwkJjGf2gb9Ex9jXJX8ns3qwf2kN'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const REF = '82ZJ7nbGpixjeDCmEhUcmwXYfvurzAgGdtSMuHnUgyny'

test('spec example: SPL transfer with reference, label, message, memo', () => {
  const r = parseSolanaPayUrl(`solana:${R}?amount=0.01&spl-token=${USDC}&reference=${REF}&label=Michael&message=Thanks%20for%20all%20the%20fish&memo=OrderId12345`)
  assert.ok(r.ok)
  assert.equal(r.value.kind, 'transfer')
  if (r.value.kind !== 'transfer') return
  assert.equal(r.value.amount, '0.01')
  assert.equal(r.value.splToken, USDC)
  assert.deepEqual(r.value.references, [REF])
  assert.equal(r.value.message, 'Thanks for all the fish')
  assert.equal(r.value.memo, 'OrderId12345')
})

test('native SOL without amount', () => {
  const r = parseSolanaPayUrl(`solana:${R}`)
  assert.ok(r.ok && r.value.kind === 'transfer' && r.value.amount === null && r.value.splToken === null)
})

test('transaction request link', () => {
  const r = parseSolanaPayUrl('solana:https%3A%2F%2Fexample.com%2Fpay%3Fid%3D1')
  assert.ok(r.ok && r.value.kind === 'transaction-request' && r.value.link === 'https://example.com/pay?id=1')
})

test('rejects garbage', () => {
  assert.equal(parseSolanaPayUrl('https://evil.example').ok, false)
  assert.equal(parseSolanaPayUrl('solana:notakey').ok, false)
  assert.equal(parseSolanaPayUrl(`solana:${R}?amount=1e3`).ok, false)
  assert.equal(parseSolanaPayUrl(`solana:${R}?amount=-1`).ok, false)
  assert.equal(parseSolanaPayUrl(`solana:${R}?amount=1&amount=2`).ok, false)
  assert.equal(parseSolanaPayUrl(`solana:${R}?reference=bad`).ok, false)
})

test('decimal to base units without floats', () => {
  assert.equal(decimalToBaseUnits('1.5', 9), 1_500_000_000n)
  assert.equal(decimalToBaseUnits('0.000001', 6), 1n)
  assert.equal(decimalToBaseUnits('0.1', 6) + decimalToBaseUnits('0.2', 6), 300_000n)
  assert.throws(() => decimalToBaseUnits('0.0000001', 6))
})

test('a malformed %-escape is an error, not a crash', () => {
  assert.equal(parseSolanaPayUrl('solana:%E0%A4%A').ok, false)
  assert.equal(parseSolanaPayUrl('solana:https%3A%2F%2Fx.example%2F%E0%A4%A').ok, false)
})
