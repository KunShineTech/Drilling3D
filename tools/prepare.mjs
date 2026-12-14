import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { unzipSync, strFromU8 } from 'fflate'
import { createHash } from 'node:crypto'
fs.mkdirSync('work', { recursive: true })
fs.mkdirSync('public', { recursive: true })
const root = 'https://gdr.openei.org/files/'
const manifest = {}
function get(name, path, range) {
  const file = 'work/' + name
  if (!fs.existsSync(file))
    execFileSync('curl.exe', [
      '-fsSL',
      '--retry',
      '3',
      ...(range ? ['-r', range] : []),
      root + path,
      '-o',
      file,
    ])
  const buf = fs.readFileSync(file)
  manifest[name] = { url: root + path, range, sha256: createHash('sha256').update(buf).digest('hex') }
  return buf
}
const a = '1283/16A(78)-32'
const xml = strFromU8(unzipSync(get('survey.xlsx', a + '%20Survey.xlsx'))['xl/worksheets/sheet1.xml'])
const round = (x) => +x.toFixed(3)
const ft = (x) => round(x * 0.3048)
const survey = []
for (const row of xml.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)) {
  if (+row[1] < 77) continue
  const v = Object.fromEntries(
    [...row[2].matchAll(/<c r="([A-Z]+)\d+"[^>]*><v>([^<]+)<\/v>/g)].map((m) => [m[1], +m[2]]),
  )
  if (v.B !== survey.length + 1) throw Error('survey row ' + row[1])
  survey.push([ft(v.C), round(v.D), round(v.E), ft(v.G), ft(v.I), ft(v.J), round((v.M * 30) / 30.48)])
}
const b = unzipSync(get('b.zip', '1516/16B(78)-32%20Well%20Survey.zip'))
const lines = (s) =>
  s
    .toString()
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).map(Number))
const neighbor = lines(strFromU8(b[Object.keys(b).find((k) => k.endsWith('.txt'))]))
  .filter((r) => r.length === 11 && r.every(Number.isFinite))
  .map(([md, i, z, t, , n, , e, , , d]) => [
    ft(md),
    i,
    z,
    ft(t + 5444 - 5447.65),
    ft(n + 13987765.96 - 13987645.2),
    ft(e + 1097907.09 - 1097896.92),
    round((d * 30) / 30.48),
  ])
const val = (s, k = 1) =>
  s == null || s === '' || +s === -999.25 || !Number.isFinite(+s) ? null : round(+s * k)
const logs = lines(get('mud.las', a + '%20Final%20mud%20log.las'))
  .filter((r) => r.length === 16 && r.every(Number.isFinite) && r[0] <= 10955)
  .map((r) => [
    ft(r[0]),
    val(r[1], 0.3048),
    val(r[2], 4.44822),
    val(r[13]),
    val(r[10], 0.0630902),
    val(r[6], 0.00689476),
    val(r[14], 0.001355818),
  ])
const part = get('interval.csv', a + '_time_data_10s_intervals.csv', '71400000-72599999')
if (part.length !== 1200000) throw Error('Incomplete time window')
const frames = part
  .toString()
  .split(/\r?\n/)
  .slice(1, -1)
  .map((l) => {
    const r = l.split(',')
    if (r.length !== 36) throw Error(l)
    return [
      r[0],
      val(r[29], 0.3048),
      val(r[5], 0.3048),
      val(r[2], 4.44822),
      val(r[8]),
      val(r[10], 0.0630902),
      val(r[11], 0.00689476),
      val(r[9], 0.001355818),
      val(r[7]),
    ]
  })
for (const [k, arr] of Object.entries({ survey, neighbor, logs, frames })) {
  console.log(k, arr.length, JSON.stringify(arr[0]), JSON.stringify(arr.at(-1)))
  if (
    !arr.length ||
    arr.some((r) => r.some(Number.isNaN)) ||
    (k !== 'frames' && arr.some((r, i) => i && r[0] <= arr[i - 1][0]))
  )
    throw Error(k)
}
console.log(
  'missing',
  frames[0].map((_, i) => frames.filter((f) => f[i] === null).length),
  frames.findIndex((f) => f[0].endsWith('22:40')),
)
fs.writeFileSync('public/forge.json', JSON.stringify({ survey, neighbor, logs, frames }))
fs.writeFileSync('public/sources.json', JSON.stringify(manifest, null, 2))
