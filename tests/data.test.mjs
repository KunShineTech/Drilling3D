import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { at, delta, forecast, readFrame, score, tau } from '../src/data.ts'
const { survey, neighbor, logs, frames } = JSON.parse(readFileSync('public/forge.json'))
test('FORGE public data integrity and local axes', () => {
  assert.deepEqual(
    [survey.length, neighbor.length, logs.length, frames.length],
    [422, 428, 10826, 5785],
  )
  for (const rows of [survey, neighbor, logs])
    assert.ok(rows.every((r, i) => !i || r[0] > rows[i - 1][0]))
  assert.deepEqual(survey.at(-1).slice(0, 6), [3339.084, 68.6, 101.44, 2608.731, -316.94, 1189.077])
  assert.deepEqual(neighbor[0].slice(3, 6), [-1.113, 36.808, 3.1])
  assert.ok(frames.every((r) => r[1] == null || (r[1] >= 0 && r[1] <= survey.at(-1)[0])))
  assert.equal(frames.filter((f) => f[1] == null).length, 6)
})
test('north crossing / interpolation / missing channels', () => {
  assert.equal(delta(359, 1), 2)
  assert.equal(
    at(
      [
        [0, 10, 359],
        [20, 15, 1],
      ],
      10,
    )[2],
    0,
  )
  assert.deepEqual(
    readFrame(
      [
        ['a', 33, 5],
        ['b', null, null],
      ],
      1,
    ),
    [33, null],
  )
  assert.equal(at(survey, 1e6), survey.at(-1))
})
test('no future survey in KNN or feature interpolation', () => {
  for (const i of [120, 305, 410]) {
    const md = survey[i][0] + 0.1
    assert.deepEqual(forecast(survey, md), forecast(survey.slice(0, i + 1), md))
  }
  const [n, knn, base] = score(survey)
  assert.equal(n, 104)
  assert.equal(knn.toFixed(2), '2.71')
  assert.equal(base.toFixed(2), '1.88')
})
test('hollow shaft units and invalid section', () => {
  assert.ok(Math.abs(tau(1, 100, 0) - 5.092958) < 0.0001)
  assert.throws(() => tau(1, 50, 60))
})
