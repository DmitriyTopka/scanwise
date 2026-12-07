// Local stand-in for Vercel: serves api/*.mjs GET handlers on :8787.
import http from 'node:http'
import { readFileSync } from 'node:fs'
for (const line of readFileSync(new URL('./.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/)
  if (m) process.env[m[1]] = m[2]
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:8787')
  const name = url.pathname.replace(/^\/api\//, '')
  if (!/^[a-z-]+$/.test(name)) { res.writeHead(404).end(); return }
  try {
    const mod = await import(`./api/${name}.mjs`)
    const r = await mod.GET(new Request(url))
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
  } catch { res.writeHead(404).end() }
}).listen(8787, () => console.log('proxy on :8787'))
