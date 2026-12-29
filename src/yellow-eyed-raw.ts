import { EventEmitter } from 'node:events'
import { Socket } from 'node:net'

const PORT = 51013

type Options = { port?: number }
type Events = {
  /** 1 行分の応答 (CRLF を除く) を受信したとき */
  line: [response: string]
  /** 確立した接続が、こちらから閉じる前に失われたとき */
  lost: [error: Error]
}

/** iRemocon Wi-Fi との接続を管理し、行単位で送受信する */
export default class YellowEyedRaw extends EventEmitter<Events> {
  private readonly host: string
  private readonly port: number
  private socket: Socket | undefined

  constructor(host: string, { port = PORT }: Options = {}) {
    super()
    this.host = host
    this.port = port
  }

  get connected(): boolean {
    return this.socket !== undefined
  }

  /** @param timeout 接続を諦めるまでの時間 (ミリ秒) */
  connect(timeout: number): Promise<void> {
    if (this.socket) return Promise.reject(new Error('Already connected'))

    return new Promise((resolve, reject) => {
      const socket = new Socket()
      let error: Error | undefined
      let buffer = ''
      const timer = setTimeout(() => {
        socket.destroy(new Error(`Timed out connecting to ${this.host}:${this.port}`))
      }, timeout)

      socket
        .setEncoding('utf8')
        .on('connect', () => {
          clearTimeout(timer)
          this.socket = socket
          resolve()
        })
        .on('data', (data: string) => {
          // CRLF を受信するまでバッファリング
          const lines = (buffer + data).split('\r\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (this.socket === socket) this.emit('line', line)
          }
        })
        .on('error', e => {
          error = e
        })
        .on('close', () => {
          clearTimeout(timer)
          const reason = error ?? new Error('Connection closed by iRemocon')
          reject(reason) // 接続の確立後は何も起きない
          if (this.socket === socket) {
            this.socket = undefined
            this.emit('lost', reason)
          }
        })
        .connect(this.port, this.host)
    })
  }

  send(command: string): void {
    if (!this.socket) throw new Error('Not connected')
    this.socket.write(`*${command}\r\n`)
  }

  /** 接続を閉じる。以降はこの接続についてのイベントを発生させない */
  close(): Promise<void> {
    const socket = this.socket
    if (!socket) return Promise.resolve()

    this.socket = undefined
    return new Promise(resolve => {
      socket.once('close', () => resolve())
      socket.destroySoon()
    })
  }
}
