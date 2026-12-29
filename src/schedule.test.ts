import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import Schedule from './schedule.ts'

describe('Schedule', () => {
  const cases: [string, Parameters<typeof Schedule.stringify>[0]][] = [
    ['0', 0],
    ['60', 60],
    ['31536000', 31536000],
    ['w80', ['Sun']],
    ['w02', ['Sat']],
    ['w7c', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']],
    ['wfe', ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']],
    ['w00', []]
  ]
  for (const [code, schedule] of cases) {
    test(code, () => {
      assert.equal(Schedule.stringify(schedule), code)
      assert.deepEqual(Schedule.parse(code), schedule)
    })
  }

  test('曜日の順序は問わない', () => {
    assert.equal(Schedule.stringify(['Fri', 'Mon']), Schedule.stringify(['Mon', 'Fri']))
  })
})
