import CommandQueue from './command-queue.ts'
import { type Command, parseResponse } from './protocol.ts'
import type { Result } from './result.ts'
import Schedule from './schedule.ts'
import Time from './time.ts'
import { chop } from './util/array.ts'
import YellowEyedRaw from './yellow-eyed-raw.ts'

/** setClock で設定できる最小の UNIX 時刻 (秒) */
const MIN_CLOCK = 1293775200

export type Options = {
  /** 接続先のポート番号 (既定値 51013) */
  port?: number
  /** 接続と応答待ちそれぞれのタイムアウト (ミリ秒、既定値 10000) */
  timeout?: number
}
export type Version = { version: string }
export type Illuminance = { illuminance: number }
export type Humidity = { humidity: number }
export type Temperature = { temperature: number }
export type AllSensors = Illuminance & Humidity & Temperature
export type Signal = { signalId: string }
export type Clock = { time: Date }
export type Timer = Signal & Clock & { schedule?: Schedule }
export type TimerId = { timerId: string }
export type TimerEntry = TimerId & Required<Timer>

type Response<T> = Promise<Result<T>>

export default class YellowEyed {
  private readonly queue: CommandQueue

  constructor(host: string, { port, timeout = 10_000 }: Options = {}) {
    this.queue = new CommandQueue(new YellowEyedRaw(host, { port }), timeout)
  }

  healthCheck(): Response<void> {
    return this.request('au', [], ([response]) => {
      if (response !== 'ok') throw new Error('Not ok')
    })
  }

  version(): Response<Version> {
    return this.request('vr', [], ([version]) => ({ version }))
  }

  /** 照度 (ルクス) */
  illuminance(): Response<Illuminance> {
    return this.request('li', [], values => {
      const [illuminance] = parseNumbers(values, 1)
      return { illuminance }
    })
  }

  /** 湿度 (%) */
  humidity(): Response<Humidity> {
    return this.request('hu', [], values => {
      const [humidity] = parseNumbers(values, 1)
      return { humidity }
    })
  }

  /** 温度 (℃) */
  temperature(): Response<Temperature> {
    return this.request('te', [], values => {
      const [temperature] = parseNumbers(values, 1)
      return { temperature }
    })
  }

  allSensors(): Response<AllSensors> {
    return this.request('se', [], values => {
      const [illuminance, humidity, temperature] = parseNumbers(values, 3)
      return { illuminance, humidity, temperature }
    })
  }

  /** 学習済みのリモコン信号を発信する */
  async emitSignal({ signalId }: Signal): Response<void> {
    return this.request('is', [validSignalId(signalId)], () => {})
  }

  /** リモコン信号を学習する。信号を受信するか cancelInputSignal で中止するまで完了しない */
  async inputSignal({ signalId }: Signal): Response<void> {
    return this.request('ic', [validSignalId(signalId)], () => {})
  }

  cancelInputSignal(): Response<void> {
    return this.request('cc', [], () => {})
  }

  clock(): Response<Clock> {
    return this.request('tg', [], ([timestamp]) => ({ time: Time.parse(timestamp) }))
  }

  async setClock({ time }: Clock): Response<void> {
    return this.request('ts', [Time.stringify(time, MIN_CLOCK)], () => {})
  }

  async inputTimer({ signalId, time, schedule = 0 }: Timer): Response<void> {
    const params = [validSignalId(signalId), Time.stringify(time), Schedule.stringify(schedule)]
    return this.request('tm', params, () => {})
  }

  /** タイマーが 1 件もなければ空配列になる */
  async listTimers(): Response<TimerEntry[]> {
    const result = await this.request('tl', [], ([length, ...values]) => {
      if (values.length !== Number(length) * 4) throw new Error('Length mismatched')
      return chop(values, 4).map(([timerId, signalId, time, schedule]) => ({
        timerId,
        signalId,
        time: Time.parse(time),
        schedule: Schedule.parse(schedule)
      }))
    })
    // 機器はタイマーが 1 件もないことをエラーとして返す
    if (result.result === 'error' && result.code === '001') {
      return { result: 'ok', value: [] }
    }
    return result
  }

  async deleteTimer({ timerId }: TimerId): Response<void> {
    return this.request('td', [validTimerId(timerId)], () => {})
  }

  private async request<T>(
    command: Command,
    params: string[],
    parse: (values: string[]) => T
  ): Response<T> {
    const response = await this.queue.submit(command, params)
    const result = parseResponse(command, response)
    if (result.result === 'error') return result
    try {
      return { result: 'ok', value: parse(result.value) }
    } catch (cause) {
      throw new Error(`Unexpected response: ${response}`, { cause })
    }
  }
}

function parseNumbers(values: string[], length: number): number[] {
  if (values.length !== length) throw new Error('Length mismatched')
  return values.map(value => {
    if (!/^-?\d+(\.\d+)?$/.test(value)) throw new Error(`Not a number: ${value}`)
    return Number(value)
  })
}

function validSignalId(signalId: string): string {
  if (!/^[A-Za-z0-9]{1,20}$/.test(signalId) || signalId === '0') {
    throw new RangeError(`Invalid signalId: ${JSON.stringify(signalId)}`)
  }
  return signalId
}

function validTimerId(timerId: string): string {
  if (!/^([1-9]\d?|100)$/.test(timerId)) {
    throw new RangeError(`Invalid timerId: ${JSON.stringify(timerId)}`)
  }
  return timerId
}
