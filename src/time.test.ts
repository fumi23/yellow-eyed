import assert from 'node:assert/strict'
import { test } from 'node:test'

import Time from './time.ts'

test('秒単位の UNIX 時刻と相互に変換する', () => {
  const time = new Date('2020-01-01T00:00:00+09:00')
  assert.equal(Time.stringify(time), '1577804400')
  assert.deepEqual(Time.parse('1577804400'), time)
})

test('1 秒未満は切り捨てる', () => {
  assert.equal(Time.stringify(new Date(1577804400_999)), '1577804400')
})
