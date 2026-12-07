// Android hands us any `solana:` link the user taps (a QR from another app, a link in a chat).
// We turn it into the confirm screen with the raw request as a parameter.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.toLowerCase().startsWith('solana:')) {
      return `/confirm?url=${encodeURIComponent(path)}`
    }
    return path
  } catch {
    return '/'
  }
}
