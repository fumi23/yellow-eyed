import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { chop } from './array.ts'

describe('chop', () => {
  test('指定した長さごとに分割する', () => {
    assert.deepEqual(chop([1, 2, 3, 4], 2), [
      [1, 2],
      [3, 4]
    ])
  })

  test('余りは短いまま最後に残る', () => {
    assert.deepEqual(chop([1, 2, 3], 2), [[1, 2], [3]])
  })

  test('空配列は空配列になる', () => {
    assert.deepEqual(chop([], 2), [])
  })
})
