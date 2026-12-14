// Explicit loopback test stream from recorded data. Never posts automatically.
import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
const { frames } = JSON.parse(readFileSync('public/forge.json'))
const rate = Math.min(100, Math.max(1, Number(process.argv[2] || 10)))
for (let i = 0; i < Number(process.argv[3] || 600); i++) {
  const [, md, rop, wob, rpm, flow, pressure, torque, hit] = frames[(2925 + i) % frames.length]
  if (md == null) continue
  const r = await fetch('http://127.0.0.1:5188/api/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      well: '16A',
      ts: Date.now(),
      md,
      rop,
      wob,
      rpm,
      flow,
      pressure,
      torque,
      onBottom: !!hit,
    }),
  })
  if (!r.ok) throw Error(r.status + ' ' + (await r.text()))
  await wait(1000 / rate)
}
