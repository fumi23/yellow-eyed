import { setImmediate } from 'node:timers/promises'

import { type Command, isResponseTo } from './protocol.ts'
import type YellowEyedRaw from './yellow-eyed-raw.ts'

type Job = {
  command: Command
  params: string[]
  resolve: (response: string) => void
  reject: (error: Error) => void
}

/** 送信済みで応答を待っているコマンド */
type Pending = {
  job: Job
  timer: NodeJS.Timeout | undefined
  finish: () => void
  finished: Promise<void>
}

/** コマンドを 1 件ずつ、前の応答を待ってから送る。学習の中止だけは学習中に割り込ませる */
export default class CommandQueue {
  private readonly raw: YellowEyedRaw
  private readonly timeout: number
  private readonly jobs: Job[] = []
  private running = false
  private active: Pending | undefined
  private canceling: Pending | undefined

  constructor(raw: YellowEyedRaw, timeout: number) {
    this.raw = raw
    this.timeout = timeout
    raw.on('line', line => this.receive(line))
    raw.on('lost', error => this.abort(error))
  }

  submit(command: Command, params: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      this.jobs.push({ command, params, resolve, reject })
      if (this.running) {
        this.interruptLearning()
      } else {
        this.run()
      }
    })
  }

  private async run(): Promise<void> {
    this.running = true
    while (this.jobs.length > 0) {
      for (let job = this.jobs.shift(); job; job = this.jobs.shift()) {
        await this.execute(job)
        // 応答を受け取った側が続けて呼び出すのを待ち、同じ接続で送る
        await setImmediate()
      }
      await this.raw.close()
    }
    this.running = false
  }

  private async execute(job: Job): Promise<void> {
    try {
      if (!this.raw.connected) await this.raw.connect(this.timeout)
    } catch (error) {
      job.reject(error as Error)
      return
    }
    this.active = this.transmit(job)
    this.interruptLearning()
    for (let p: Pending | undefined = this.active; p; p = this.active ?? this.canceling) {
      await p.finished
    }
  }

  private interruptLearning(): void {
    if (this.active?.job.command !== 'ic' || this.canceling) return
    const index = this.jobs.findIndex(({ command }) => command === 'cc')
    if (index === -1) return
    const [job] = this.jobs.splice(index, 1)
    this.canceling = this.transmit(job)
  }

  private transmit(job: Job): Pending {
    this.raw.send([job.command, ...job.params].join(';'))
    const { promise: finished, resolve: finish } = Promise.withResolvers<void>()
    // 学習はリモコン信号を受信するまで応答がない
    const timer =
      job.command === 'ic'
        ? undefined
        : setTimeout(
            () => this.abort(new Error(`Timed out waiting for response to: ${job.command}`)),
            this.timeout
          )
    return { job, timer, finish, finished }
  }

  private receive(line: string): void {
    if (this.canceling && isResponseTo('cc', line)) {
      const pending = this.canceling
      this.canceling = undefined
      this.settle(pending, () => pending.job.resolve(line))
      this.interruptLearning()
    } else if (this.active && isResponseTo(this.active.job.command, line)) {
      const pending = this.active
      this.active = undefined
      this.settle(pending, () => pending.job.resolve(line))
    } else if (this.active || this.canceling) {
      this.abort(new Error(`Unexpected response: ${line}`))
    }
  }

  /** 応答との対応がわからなくなったので、接続を捨てて応答待ちをすべて失敗させる */
  private abort(error: Error): void {
    const pendings = [this.active, this.canceling]
    this.active = undefined
    this.canceling = undefined
    this.raw.close()
    for (const pending of pendings) {
      if (pending) this.settle(pending, () => pending.job.reject(error))
    }
  }

  private settle({ timer, finish }: Pending, notify: () => void): void {
    clearTimeout(timer)
    notify()
    finish()
  }
}
