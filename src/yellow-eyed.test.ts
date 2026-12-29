import assert from 'node:assert/strict'
import type { Socket } from 'node:net'
import { describe, type TestContext, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

import YellowEyed from './index.ts'
import MockDevice from './testing/mock-device.ts'

type Replies = Parameters<typeof MockDevice.start>[0]

async function setup(t: TestContext, replies?: Replies, timeout = 2000) {
  const device = await MockDevice.start(replies)
  t.after(() => device.stop())
  const client = new YellowEyed('127.0.0.1', { port: device.port, timeout })
  return { device, client }
}

async function until(condition: () => boolean) {
  for (let i = 0; i < 200; i++) {
    if (condition()) return
    await sleep(5)
  }
  assert.fail('条件が満たされなかった')
}

const ok = <T>(value: T) => ({ result: 'ok', value })
const signalId = 'tvpower'
const time = new Date('2020-01-01T00:00:00+09:00') // 1577804400

describe('コマンド', () => {
  const cases: {
    name: string
    call: (client: YellowEyed) => Promise<unknown>
    sent: string
    reply: string
    value: unknown
  }[] = [
    {
      name: 'healthCheck',
      call: c => c.healthCheck(),
      sent: 'au',
      reply: 'ok',
      value: undefined
    },
    {
      name: 'version',
      call: c => c.version(),
      sent: 'vr',
      reply: '3.4.8',
      value: { version: '3.4.8' }
    },
    {
      name: 'illuminance',
      call: c => c.illuminance(),
      sent: 'li',
      reply: 'li;ok;63.00',
      value: { illuminance: 63 }
    },
    {
      name: 'humidity',
      call: c => c.humidity(),
      sent: 'hu',
      reply: 'hu;ok;62.41',
      value: { humidity: 62.41 }
    },
    {
      name: 'temperature',
      call: c => c.temperature(),
      sent: 'te',
      reply: 'te;ok;20.81',
      value: { temperature: 20.81 }
    },
    {
      name: 'temperature (氷点下)',
      call: c => c.temperature(),
      sent: 'te',
      reply: 'te;ok;-3.50',
      value: { temperature: -3.5 }
    },
    {
      name: 'allSensors',
      call: c => c.allSensors(),
      sent: 'se',
      reply: 'se;ok;64.00;62.41;20.78',
      value: { illuminance: 64, humidity: 62.41, temperature: 20.78 }
    },
    {
      name: 'emitSignal',
      call: c => c.emitSignal({ signalId }),
      sent: 'is;tvpower',
      reply: 'is;ok',
      value: undefined
    },
    {
      name: 'inputSignal',
      call: c => c.inputSignal({ signalId }),
      sent: 'ic;tvpower',
      reply: 'ic;ok',
      value: undefined
    },
    {
      name: 'cancelInputSignal',
      call: c => c.cancelInputSignal(),
      sent: 'cc',
      reply: 'cc;ok',
      value: undefined
    },
    {
      name: 'clock',
      call: c => c.clock(),
      sent: 'tg',
      reply: 'tg;ok;1577804400',
      value: { time }
    },
    {
      name: 'setClock',
      call: c => c.setClock({ time }),
      sent: 'ts;1577804400',
      reply: 'ts;ok',
      value: undefined
    },
    {
      name: 'inputTimer (間隔)',
      call: c => c.inputTimer({ signalId: '1', time, schedule: 360 }),
      sent: 'tm;1;1577804400;360',
      reply: 'tm;ok',
      value: undefined
    },
    {
      name: 'inputTimer (曜日)',
      call: c => c.inputTimer({ signalId, time, schedule: ['Sun'] }),
      sent: 'tm;tvpower;1577804400;w80',
      reply: 'tm;ok',
      value: undefined
    },
    {
      name: 'inputTimer (繰り返しなし)',
      call: c => c.inputTimer({ signalId, time }),
      sent: 'tm;tvpower;1577804400;0',
      reply: 'tm;ok',
      value: undefined
    },
    {
      name: 'listTimers',
      call: c => c.listTimers(),
      sent: 'tl',
      reply: 'tl;ok;3;1;100;1577804400;0;2;200;1577805500;360;3;tvpower;1577806600;w80',
      value: [
        { timerId: '1', signalId: '100', time, schedule: 0 },
        { timerId: '2', signalId: '200', time: new Date(1577805500_000), schedule: 360 },
        { timerId: '3', signalId: 'tvpower', time: new Date(1577806600_000), schedule: ['Sun'] }
      ]
    },
    {
      name: 'listTimers (0 件)',
      call: c => c.listTimers(),
      sent: 'tl',
      reply: 'tl;err;001',
      value: []
    },
    {
      name: 'deleteTimer',
      call: c => c.deleteTimer({ timerId: '1' }),
      sent: 'td;1',
      reply: 'td;ok',
      value: undefined
    }
  ]

  for (const { name, call, sent, reply, value } of cases) {
    test(name, async t => {
      const { device, client } = await setup(t, { [sent.slice(0, 2)]: reply })
      assert.deepEqual(await call(client), ok(value))
      assert.deepEqual(device.received, [sent])
    })
  }
})

describe('機器が返すエラー', () => {
  const cases: [string, (c: YellowEyed) => Promise<unknown>, string, string, string][] = [
    ['li', c => c.illuminance(), 'li;err;001', '001', 'センサーの値が不正'],
    ['is', c => c.emitSignal({ signalId }), 'is;err;002', '002', 'リモコンデータ未登録エラー'],
    ['td', c => c.deleteTimer({ timerId: '1' }), 'td;err;002', '002', 'タイマー登録なし'],
    ['tl', c => c.listTimers(), 'tl;err;010', '010', 'フォーマットエラー'],
    ['se', c => c.allSensors(), 'se;err;999', '999', '不明なエラー'],
    ['vr', c => c.version(), 'vr;err;020', '020', 'タイムアウトエラー'],
    ['au', c => c.healthCheck(), 'au;err;010', '010', 'フォーマットエラー']
  ]
  for (const [command, call, reply, code, description] of cases) {
    test(reply, async t => {
      const { client } = await setup(t, { [command]: reply })
      assert.deepEqual(await call(client), { result: 'error', code, description })
    })
  }
})

describe('解釈できない応答は reject する', () => {
  const cases: [string, (c: YellowEyed) => Promise<unknown>, string][] = [
    ['li', c => c.illuminance(), 'hu;ok;1.00'],
    ['li', c => c.illuminance(), 'li;yyy'],
    ['li', c => c.illuminance(), 'li;err'],
    ['li', c => c.illuminance(), 'li;ok'],
    ['li', c => c.illuminance(), 'li;ok;'],
    ['li', c => c.illuminance(), 'li;ok;abc'],
    ['se', c => c.allSensors(), 'se;ok;1.00;2.00'],
    ['tg', c => c.clock(), 'tg;ok;abc'],
    ['tl', c => c.listTimers(), 'tl;ok;2;1;100;1577804400;0'],
    ['tl', c => c.listTimers(), 'tl;ok;1;1;100;1577804400;x'],
    ['au', c => c.healthCheck(), 'ng']
  ]
  for (const [command, call, reply] of cases) {
    test(reply, async t => {
      const { client } = await setup(t, { [command]: reply })
      await assert.rejects(call(client), /Unexpected response/)
    })
  }
})

describe('不正な引数は送信せずに reject する', () => {
  const cases: [string, (c: YellowEyed) => Promise<unknown>][] = [
    ['signalId が空', c => c.emitSignal({ signalId: '' })],
    ['signalId が 0', c => c.emitSignal({ signalId: '0' })],
    ['signalId が 21 文字', c => c.inputSignal({ signalId: 'a'.repeat(21) })],
    ['signalId に別のコマンドを混ぜる', c => c.emitSignal({ signalId: '1\r\n*td;1' })],
    ['signalId の末尾に改行', c => c.emitSignal({ signalId: '1\n' })],
    ['timerId が 0', c => c.deleteTimer({ timerId: '0' })],
    ['timerId が 101', c => c.deleteTimer({ timerId: '101' })],
    ['時刻が Invalid Date', c => c.setClock({ time: new Date('x') })],
    ['時刻が下限より前', c => c.setClock({ time: new Date(1293775199_000) })],
    ['時刻が上限より後', c => c.setClock({ time: new Date(4102444801_000) })],
    ['間隔が 59 秒', c => c.inputTimer({ signalId, time, schedule: 59 })],
    ['間隔が長すぎる', c => c.inputTimer({ signalId, time, schedule: 31536001 })],
    ['間隔が整数でない', c => c.inputTimer({ signalId, time, schedule: 60.5 })],
    ['存在しない曜日', c => c.inputTimer({ signalId, time, schedule: ['Foo' as 'Sun'] })]
  ]
  for (const [name, call] of cases) {
    test(name, async t => {
      const { device, client } = await setup(t)
      await assert.rejects(call(client), RangeError)
      assert.equal(device.connections, 0)
    })
  }
})

describe('通信', () => {
  const sensors = { li: 'li;ok;63.00', hu: 'hu;ok;62.41', te: 'te;ok;20.81' }

  test('続けて await で呼び出すと、同じ接続で順に送る', async t => {
    const { device, client } = await setup(t, sensors)
    assert.deepEqual(await client.illuminance(), ok({ illuminance: 63 }))
    assert.deepEqual(await client.humidity(), ok({ humidity: 62.41 }))
    assert.deepEqual(await client.temperature(), ok({ temperature: 20.81 }))
    assert.equal(device.connections, 1)
  })

  test('同時に呼び出しても、1 件ずつ送り正しい応答を返す', async t => {
    const { device, client } = await setup(t, sensors)
    assert.deepEqual(
      await Promise.all([client.illuminance(), client.humidity(), client.temperature()]),
      [ok({ illuminance: 63 }), ok({ humidity: 62.41 }), ok({ temperature: 20.81 })]
    )
    assert.deepEqual(device.received, ['li', 'hu', 'te'])
    assert.equal(device.connections, 1)
    assert.equal(device.overlaps, 0)
  })

  test('送るものがなくなったら切断し、次の呼び出しで接続し直す', async t => {
    const { device, client } = await setup(t, sensors)
    await client.illuminance()
    await until(() => device.openConnections === 0)
    assert.deepEqual(await client.humidity(), ok({ humidity: 62.41 }))
    assert.equal(device.connections, 2)
  })

  test('切断のさなかに呼び出しても完了する', async t => {
    const { client } = await setup(t, sensors)
    for (let i = 0; i < 20; i++) {
      await client.illuminance()
      for (let j = 0; j < i % 4; j++) await new Promise(resolve => setImmediate(resolve))
    }
  })

  test('分割された応答をつなぎ合わせる', async t => {
    const { client } = await setup(t, {
      li: async (socket: Socket) => {
        for (const part of ['li;o', 'k;63', '.00\r', '\n']) {
          socket.write(part)
          await sleep(10)
        }
      }
    })
    assert.deepEqual(await client.illuminance(), ok({ illuminance: 63 }))
  })

  test('接続できなければ reject し、待っている他の呼び出しも完了する', async () => {
    const device = await MockDevice.start()
    const client = new YellowEyed('127.0.0.1', { port: device.port, timeout: 2000 })
    await device.stop()
    const results = await Promise.allSettled([client.illuminance(), client.humidity()])
    for (const result of results) {
      assert.equal(result.status, 'rejected')
      assert.equal(result.reason.code, 'ECONNREFUSED')
    }
  })

  test('応答の前に切断されたら reject し、次のコマンドは成功する', async t => {
    const { client } = await setup(t, { ...sensors, vr: (socket: Socket) => socket.destroy() })
    const [version, illuminance] = await Promise.allSettled([
      client.version(),
      client.illuminance()
    ])
    assert.equal(version.status, 'rejected')
    assert.deepEqual(illuminance, { status: 'fulfilled', value: ok({ illuminance: 63 }) })
  })

  test('応答がなければタイムアウトし、次のコマンドは新しい接続で成功する', async t => {
    const { device, client } = await setup(t, { ...sensors, tg: () => {} }, 100)
    const [clock, illuminance] = await Promise.allSettled([client.clock(), client.illuminance()])
    assert.equal(clock.status, 'rejected')
    assert.match(String(clock.reason), /Timed out/)
    assert.deepEqual(illuminance, { status: 'fulfilled', value: ok({ illuminance: 63 }) })
    assert.equal(device.connections, 2)
  })
})

describe('リモコン学習', () => {
  test('信号を受信するまで、タイムアウトせずに待つ', async t => {
    const { device, client } = await setup(t, {}, 50)
    const input = client.inputSignal({ signalId })
    await until(() => device.received.length === 1)
    await sleep(150)
    device.learn()
    assert.deepEqual(await input, ok(undefined))
  })

  test('学習中の中止は、待っている他のコマンドを追い越す', async t => {
    const { device, client } = await setup(t, { li: 'li;ok;63.00' })
    const input = client.inputSignal({ signalId })
    await until(() => device.received.length === 1)
    const illuminance = client.illuminance()
    const cancel = client.cancelInputSignal()
    assert.deepEqual(await cancel, ok(undefined))
    assert.deepEqual(await input, { result: 'error', code: '002', description: 'キャンセル' })
    assert.deepEqual(await illuminance, ok({ illuminance: 63 }))
    assert.deepEqual(device.received, ['ic;tvpower', 'cc', 'li'])
    assert.equal(device.connections, 1)
  })

  test('学習が始まる前に中止を呼び出しても、両方完了する', async t => {
    const { device, client } = await setup(t, { li: 'li;ok;63.00' })
    const [, input, cancel] = await Promise.all([
      client.illuminance(),
      client.inputSignal({ signalId }),
      client.cancelInputSignal()
    ])
    assert.equal(input.result, 'error')
    assert.deepEqual(cancel, ok(undefined))
    assert.deepEqual(device.received, ['li', 'ic;tvpower', 'cc'])
  })

  test('中止と入れ違いに学習が成功しても、応答を取り違えない', async t => {
    const { client } = await setup(t, {
      ic: () => {},
      cc: (socket: Socket) => socket.write('ic;ok\r\ncc;err;001\r\n'),
      li: 'li;ok;63.00'
    })
    const [input, cancel, illuminance] = await Promise.all([
      client.inputSignal({ signalId }),
      client.cancelInputSignal(),
      client.illuminance()
    ])
    assert.deepEqual(input, ok(undefined))
    assert.deepEqual(cancel, { result: 'error', code: '001', description: '実行エラー' })
    assert.deepEqual(illuminance, ok({ illuminance: 63 }))
  })

  test('学習中でなければ中止はエラーになる', async t => {
    const { client } = await setup(t)
    assert.deepEqual(await client.cancelInputSignal(), {
      result: 'error',
      code: '001',
      description: '実行エラー'
    })
  })

  test('中止に応答がなければ、学習も含めて reject する', async t => {
    const { client } = await setup(t, { cc: () => {} }, 100)
    const results = await Promise.allSettled([
      client.inputSignal({ signalId }),
      client.cancelInputSignal()
    ])
    assert.deepEqual(
      results.map(r => r.status),
      ['rejected', 'rejected']
    )
  })
})
