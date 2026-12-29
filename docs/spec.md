# YellowEyed の仕様

iRemocon Wi-Fi (IRM-03WLA) の[コマンド仕様書](https://i-remocon.com/hp/documents/IRM03WLA_command_ref_v1.pdf) (第 1.0 版、2014-12-22) をもとに決めた、このライブラリの振る舞いです。

以下「機器仕様」は上記の仕様書を指します。「独自」と書いた項目は機器仕様に規定がなく、このライブラリで決めたものです。

## 使い方の形

```ts
new YellowEyed(host, { port = 51013, timeout = 10_000 })
```

`timeout` はミリ秒で、接続と応答待ちのそれぞれに適用します (独自)。

## 結果の返し方

| 状況                                           | 結果                                                |
| ---------------------------------------------- | --------------------------------------------------- |
| 成功                                           | `{ result: 'ok', value }` で resolve                |
| 機器がエラーを返した                           | `{ result: 'error', code, description }` で resolve |
| 引数が不正                                     | 何も送信せずに reject (`RangeError`)                |
| 接続失敗・切断・タイムアウト・解釈できない応答 | reject (`Error`)                                    |

- `code` は機器が返した 3 桁の文字列です。
- `description` は機器仕様のエラーコード一覧の「エラー内容」です。同じコードでもコマンドによって意味が変わります。一覧にないコードは `不明なエラー` です。

## コマンド

| メソッド            | コマンド | 引数                            | `value`                                   |
| ------------------- | -------- | ------------------------------- | ----------------------------------------- |
| `healthCheck`       | `au`     |                                 | なし                                      |
| `version`           | `vr`     |                                 | `{ version }`                             |
| `illuminance`       | `li`     |                                 | `{ illuminance }` (ルクス)                |
| `humidity`          | `hu`     |                                 | `{ humidity }` (%)                        |
| `temperature`       | `te`     |                                 | `{ temperature }` (℃)                     |
| `allSensors`        | `se`     |                                 | `{ illuminance, humidity, temperature }`  |
| `emitSignal`        | `is`     | `{ signalId }`                  | なし                                      |
| `inputSignal`       | `ic`     | `{ signalId }`                  | なし                                      |
| `cancelInputSignal` | `cc`     |                                 | なし                                      |
| `clock`             | `tg`     |                                 | `{ time }`                                |
| `setClock`          | `ts`     | `{ time }`                      | なし                                      |
| `inputTimer`        | `tm`     | `{ signalId, time, schedule? }` | なし                                      |
| `listTimers`        | `tl`     |                                 | `{ timerId, signalId, time, schedule }[]` |
| `deleteTimer`       | `td`     | `{ timerId }`                   | なし                                      |

### 値

- `signalId`: 半角英数字 1〜20 文字の文字列。大文字と小文字を区別します。`'0'` は使えません。
- `timerId`: `'1'`〜`'100'` の文字列。
- `time`: `Date`。機器とは秒単位でやりとりし、1 秒未満は切り捨てます。上限は 2100-01-01T00:00:00Z です。下限は `setClock` では 2010-12-31T06:00:00Z、`inputTimer` では設けません。`inputTimer` の時刻が未来かどうかは、機器の時計に依存するので機器の判定に任せます。
- `schedule`: 次のどちらか。省略すると `0` です。
  - 数値: 繰り返しの間隔 (秒)。`0` (繰り返さない) または 60〜31536000 の整数。
  - 配列: 繰り返す曜日。`'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'`。

### 機器仕様と違う点

- `listTimers`: タイマーが 1 件もないと機器は `tl;err;001` を返します。これはエラーとせず、空配列で成功とします。
- `healthCheck` / `version`: 機器仕様にエラーコードはありますが、応答の形式は書かれていません。末尾が `err;xxx` の応答をエラーとみなします。

## 通信

- 必要になったときに接続し、送るコマンドがなくなったら切断します。続けて呼び出したコマンドは同じ接続で送ります。
- コマンドは呼び出した順に 1 件ずつ、前の応答を待ってから送ります。機器仕様 4.2.2.4 が、応答を待って次のコマンドを送るよう求めているためです。
- 応答の対応がずれないように、タイムアウトしたり、別のコマンドの応答が返ったりしたときは接続を切り、次のコマンドは新しい接続で送ります。
- 失敗したコマンドは再送しません。赤外線を二重に発信しないためです。1 件の失敗は、待っている他のコマンドに影響しません。

### リモコン学習

- `inputSignal` は、機器がリモコン信号を受信するか、`cancelInputSignal` で中止するまで完了しません。応答待ちのタイムアウトはありません。
- 学習中に送れるのは `cancelInputSignal` だけです。待っている他のコマンドを追い越して送ります。他のコマンドは学習が終わってから送ります。
- 中止すると `cancelInputSignal` は成功し、`inputSignal` は `code: '002'` (キャンセル) のエラーになります。
- 学習中でないときの `cancelInputSignal` は `code: '001'` (実行エラー) のエラーになります。
