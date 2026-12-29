# yellow-eyed

iRemocon Wi-Fi (IRM-03WLA) コマンド送信ライブラリ

[公開されているコマンド仕様](https://i-remocon.com/hp/documents/IRM03WLA_command_ref_v1.pdf)に従い
TCP/IP データ通信を行う Promise ベースのライブラリです

- 公式パッケージではありません
- [net.Socket](https://nodejs.org/api/net.html#net_class_net_socket) を扱うためブラウザでは動作しません
- Electron で利用する場合は `nodeIntegration: true` の設定が必要です

## Requirements

- Node.js 24 以上
- ES Modules 専用です (CommonJS 版は 0.10 系まで)

## Installation

```
npm install yellow-eyed
```

## Usage

```js
import YellowEyed from 'yellow-eyed'

const client = new YellowEyed('192.168.230.13')
const response = await client.allSensors()
console.log(response)
/*
  {
    result: 'ok',
    value: { illuminance: 74, humidity: 41.08, temperature: 17.17 }
  }
  or
  {
    result: 'error',
    code: '001',
    description: 'センサーの値が不正'
  }
*/
```

| メソッド                                         | 内容                                            |
| ------------------------------------------------ | ----------------------------------------------- |
| `healthCheck()`                                  | 接続確認                                        |
| `version()`                                      | ファームウェアのバージョン                      |
| `illuminance()` / `humidity()` / `temperature()` | 照度 (ルクス) / 湿度 (%) / 温度 (℃)             |
| `allSensors()`                                   | 照度・湿度・温度をまとめて取得                  |
| `emitSignal({ signalId })`                       | リモコン信号を発信                              |
| `inputSignal({ signalId })`                      | リモコン信号を学習 (受信するか中止するまで待つ) |
| `cancelInputSignal()`                            | 学習を中止                                      |
| `clock()` / `setClock({ time })`                 | 機器の時計を取得 / 設定                         |
| `inputTimer({ signalId, time, schedule })`       | タイマーを登録                                  |
| `listTimers()` / `deleteTimer({ timerId })`      | タイマーの一覧 / 削除                           |

```js
// 平日の同じ時刻に繰り返す
await client.inputTimer({
  signalId: 'tvpower',
  time: new Date('2030-01-01T07:00:00+09:00'),
  schedule: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
})
```

- 機器が返したエラーは `result: 'error'` になります。接続の失敗、タイムアウト (既定で 10 秒)、不正な引数などは reject します。
- 接続と切断は自動です。同時に呼び出しても、1 件ずつ順に送ります。
- 接続先のポートとタイムアウトは `new YellowEyed(host, { port, timeout })` で変更できます。

詳しくは [YellowEyed の仕様](docs/spec.md) を見てください。

### CLI

T.B.D.

## Development

```
npm ci
npm run lint       # Biome (npm run fix で自動修正)
npm run typecheck
npm test
npm run build
```

## License

MIT
