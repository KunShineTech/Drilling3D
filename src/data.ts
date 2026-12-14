export type Station = [number, number, number, number, number, number, number] // MD inc azi TVD N E DLS
export type Row = [number, ...(number | null)[]] // MD ROP WOB RPM flow pressure torque onBottom
export type Frame = [string, number | null, ...(number | null)[]]
export interface Dataset {
  survey: Station[]
  neighbor: Station[]
  frames: Frame[]
  logs: Row[]
}
export const rad = Math.PI / 180
export const delta = (x: number, y: number) => ((y - x + 540) % 360) - 180
export function floorIndex(rows: ArrayLike<ArrayLike<number | null>>, md: number) {
  let l = 0,
    r = rows.length
  while (l + 1 < r) {
    const mid = (l + r) >> 1
    if (rows[mid][0]! <= md) l = mid
    else r = mid
  }
  return l
}
export function at(rows: Station[], md: number): Station {
  const i = floorIndex(rows, md),
    a = rows[i],
    b = rows[i + 1]
  if (!b || md <= a[0]) return a
  const t = (md - a[0]) / (b[0] - a[0])
  return a.map((v, j) =>
    j === 2 ? (v + delta(v, b[j]) * t + 360) % 360 : v + (b[j] - v) * t,
  ) as Station
}
export function readFrame(rows: Frame[], index: number): Row {
  let i = index
  while (i > 0 && rows[i][1] == null) i--
  return [rows[i][1]!, ...(rows[index].slice(2) as (number | null)[])]
}
export function tau(torque: number, od: number, id: number) {
  if (id < 0 || id >= od) throw RangeError('管径无效')
  return (Math.abs(torque) * 1e6 * 16 * od) / (Math.PI * (od ** 4 - id ** 4))
}
function vec(a: Station) {
  const i = a[1] * rad,
    z = a[2] * rad
  return [Math.cos(i), Math.sin(i) * Math.cos(z), Math.sin(i) * Math.sin(z)]
}
export function forecast(rows: Station[], md: number) {
  // Only use completed stations. Each training label must be available at the cut.
  const end = floorIndex(rows, md),
    anchor = rows[end],
    h = 30
  if (anchor[0] < 180) return null
  const feature = (s: Station) => {
    const prev = at(rows, s[0] - h),
      v = vec(s)
    return [...v, ...vec(prev).map((x, i) => (v[i] - x) * 5)]
  }
  const target = feature(anchor)
  const samples = []
  for (let j = 0; j < end; j++) {
    const s = rows[j]
    if (s[0] < h || s[0] + h > anchor[0]) continue
    const d = feature(s).reduce((t, x, i) => t + (x - target[i]) ** 2, 0)
    const label = at(rows, s[0] + h)
    samples.push({ d, di: label[1] - s[1], da: delta(s[2], label[2]) })
  }
  if (samples.length < 6) return null
  const near = samples.sort((x, y) => x.d - y.d).slice(0, 6)
  const avg = (k: 'di' | 'da') => near.reduce((t, a) => t + a[k], 0) / near.length
  const next = anchor.slice() as Station
  next[0] += h
  next[1] = Math.max(0, Math.min(180, anchor[1] + avg('di')))
  next[2] = (anchor[2] + avg('da') + 360) % 360
  const v = vec(anchor)
  vec(next).forEach((x, i) => (next[i + 3] += ((x + v[i]) * h) / 2))
  return { next, anchor, count: samples.length }
}
export function score(rows: Station[]) {
  const results: number[][] = []
  for (const s of rows.slice(Math.floor(rows.length * 0.75))) {
    const p = forecast(rows, s[0])
    if (!p || p.next[0] > rows.at(-1)![0]) continue
    const truth = at(rows, p.next[0])
    results.push([Math.abs(truth[1] - p.next[1]), Math.abs(truth[1] - s[1])])
  }
  return [results.length, ...[0, 1].map((i) => results.reduce((t, x) => t + x[i], 0) / results.length)]
}
