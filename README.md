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
    description: 'See https://i-remocon.com/hp/documents/IRM03WLA_command_ref_v1.pdf'
  }
*/
```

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
