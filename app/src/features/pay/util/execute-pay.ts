// Builds the Solana Pay transfer from a scanned request and sends it through
// the phone's wallet (Mobile Wallet Adapter). Derived from the template's
// execute-wallet-sign-and-send-transaction, with real transfer instructions.
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { assertCanPayTransactionFee } from '@/features/wallet/util/assert-can-pay-transaction-fee'
import {
  AccountRole,
  address,
  type Address,
  appendTransactionMessageInstructions,
  assertIsTransactionMessageWithSingleSendingSigner,
  compileTransactionMessage,
  createTransactionMessage,
  getBase58Decoder,
  getBase64Decoder,
  getBase64Encoder,
  getCompiledTransactionMessageEncoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signAndSendTransactionMessageWithSigners,
  type TransactionMessageBytesBase64,
  type TransactionSendingSigner,
} from '@solana/kit'
import { getAddMemoInstruction } from '@solana-program/memo'
import { getTransferSolInstruction } from '@solana-program/system'
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  getTransferCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token'
import { decimalToBaseUnits, type TransferRequest } from './parse-solana-pay-url'

export interface PayResult {
  signature: string
  createdRecipientTokenAccount: boolean
}

export async function executePay({
  client,
  owner,
  request,
  getTransactionSigner,
}: {
  client: SolanaClient
  owner: Address
  request: TransferRequest
  getTransactionSigner: (address: Address, minContextSlot: bigint) => TransactionSendingSigner
}): Promise<PayResult> {
  if (!request.amount) throw new Error('This QR has no amount. Ask the seller for a QR with the amount in it.')

  const {
    context: { slot: minContextSlot },
    value: latestBlockhash,
  } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const signer = getTransactionSigner(owner, minContextSlot)
  const recipient = address(request.recipient)
  const references = request.references.map((r) => ({ address: address(r), role: AccountRole.READONLY }))

  const instructions: Instruction[] = []
  // Spec: the memo instruction goes right before the transfer.
  let createdRecipientTokenAccount = false
  let transfer: Instruction

  let amount: bigint
  if (!request.splToken) {
    amount = decimalToBaseUnits(request.amount, 9)
    if (amount <= 0n) throw new Error('The amount must be greater than zero.')
    transfer = getTransferSolInstruction({ source: signer, destination: recipient, amount })
  } else {
    const mint = address(request.splToken)
    const mintInfo = await client.rpc.getAccountInfo(mint, { encoding: 'base64' }).send()
    if (!mintInfo.value) throw new Error('This token does not exist on the selected network.')
    if (mintInfo.value.owner !== TOKEN_PROGRAM_ADDRESS) {
      throw new Error('Token-2022 mints are not supported yet.')
    }
    // Decimals come from the mint account itself (SPL mint layout, byte 44), not from any price feed.
    const decimals = mintDecimals(mintInfo.value.data[0])
    amount = decimalToBaseUnits(request.amount, decimals)
    if (amount <= 0n) throw new Error('The amount must be greater than zero.')
    const [source] = await findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    const [destination] = await findAssociatedTokenPda({ owner: recipient, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    const destinationInfo = await client.rpc.getAccountInfo(destination, { encoding: 'base64' }).send()
    if (!destinationInfo.value) {
      instructions.push(
        getCreateAssociatedTokenIdempotentInstruction({ payer: signer, ata: destination, owner: recipient, mint }),
      )
      createdRecipientTokenAccount = true
    }
    transfer = getTransferCheckedInstruction({ source, mint, destination, authority: signer, amount, decimals })
  }

  if (request.memo) instructions.push(getAddMemoInstruction({ memo: request.memo }))
  // Spec: references are read-only, non-signer keys on the transfer instruction.
  instructions.push({ ...transfer, accounts: [...(transfer.accounts ?? []), ...references] })

  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  )
  assertIsTransactionMessageWithSingleSendingSigner(message)

  const encoded = getCompiledTransactionMessageEncoder().encode(compileTransactionMessage(message))
  const [{ value: balance }, { value: fee }] = await Promise.all([
    client.rpc.getBalance(owner, { commitment: 'confirmed' }).send(),
    client.rpc
      .getFeeForMessage(getBase64Decoder().decode(encoded) as TransactionMessageBytesBase64, { commitment: 'confirmed' })
      .send(),
  ])
  assertCanPayTransactionFee({ balance, fee })
  if (!request.splToken && balance < amount + (fee ?? 0n)) {
    throw new Error('Not enough SOL in the wallet for this payment and the network fee.')
  }

  const signatureBytes = await signAndSendTransactionMessageWithSigners(message)
  const signature = getBase58Decoder().decode(signatureBytes)
  if (!signature) throw new Error('The wallet did not return a transaction signature.')
  return { signature, createdRecipientTokenAccount }
}

function mintDecimals(base64Data: string): number {
  const bytes = getBase64Encoder().encode(base64Data)
  if (bytes.length < 45) throw new Error('This address is not a token mint.')
  return bytes[44]
}
