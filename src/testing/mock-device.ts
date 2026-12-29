import { once } from 'node:events'
import { type AddressInfo, createServer, type Server, type Socket } from 'node:net'

type Reply = string | ((socket: Socket) => void)

/** 仕様書どおりに応答する、テスト用の iRemocon Wi-Fi */
export default class MockDevice {
  /** 受信したコマンド (先頭の * と末尾の CRLF を除く) */
  readonly received: string[] = []
  connections = 0
  /** 前の応答を返す前に次のコマンドを受信した回数 (学習中の cc を除く) */
  overlaps = 0

  private readonly replies: Record<string, Reply>
  private readonly server: Server
  private readonly sockets = new Set<Socket>()
  private learning: Socket | undefined
  private busy = false

  private constructor(replies: Record<string, Reply>) {
    this.replies = replies
    this.server = createServer(socket => this.accept(socket))
  }

  /** @param replies コマンド名ごとの応答。関数を渡すと応答を自由に制御できる */
  static async start(replies: Record<string, Reply> = {}): Promise<MockDevice> {
    const device = new MockDevice(replies)
    device.server.listen(0, '127.0.0.1')
    await once(device.server, 'listening')
    return device
  }

  get port(): number {
    return (this.server.address() as AddressInfo).port
  }

  get openConnections(): number {
    return this.sockets.size
  }

  /** 学習中の機器に、リモコン信号を受信させる */
  learn(): void {
    this.learning?.write('ic;ok\r\n')
    this.learning = undefined
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy()
    this.server.close()
    await once(this.server, 'close')
  }

  private accept(socket: Socket): void {
    this.connections++
    this.sockets.add(socket)
    let buffer = ''
    socket.setEncoding('utf8')
    socket.on('error', () => {})
    socket.on('close', () => {
      this.sockets.delete(socket)
      this.busy = false
    })
    socket.on('data', (data: string) => {
      const lines = (buffer + data).split('\r\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) this.execute(socket, line)
    })
  }

  private execute(socket: Socket, line: string): void {
    if (!line.startsWith('*')) throw new Error(`Command must start with *: ${line}`)
    const command = line.slice(1)
    const name = command.slice(0, 2)
    this.received.push(command)

    const reply = this.replies[name]
    if (typeof reply === 'function') {
      reply(socket)
    } else if (name === 'ic' && reply === undefined) {
      this.learning = socket
    } else if (name === 'cc' && reply === undefined) {
      socket.write(this.learning ? 'cc;ok\r\nic;err;002\r\n' : 'cc;err;001\r\n')
      this.learning = undefined
    } else if (this.learning) {
      this.overlaps++
    } else {
      if (this.busy) this.overlaps++
      this.busy = true
      setTimeout(() => {
        this.busy = false
        socket.write(`${reply ?? `${name};ok`}\r\n`)
      }, 5)
    }
  }
}
