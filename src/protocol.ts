import type { Result } from './result.ts'

export type Command =
  'au' | 'vr' | 'li' | 'hu' | 'te' | 'se' | 'is' | 'ic' | 'cc' | 'tg' | 'ts' | 'tm' | 'tl' | 'td'

const common = { '010': 'フォーマットエラー', '020': 'タイムアウトエラー' }
const system = {
  ...common,
  '051': '内部システムタイムアウトエラー',
  '052': '内部システム応答データなしエラー',
  '053': '内部システム応答データ不正エラー'
}
const sensor = { ...system, '001': 'センサーの値が不正' }

/** コマンド仕様書の「エラーコード一覧」 */
const errors: Record<Command, Record<string, string>> = {
  au: common,
  is: {
    ...system,
    '002': 'リモコンデータ未登録エラー',
    '003': '送信エラー',
    '020': '通信タイムアウトエラー'
  },
  ic: {
    ...system,
    '002': 'キャンセル',
    '003': '受信エラー',
    '004': 'リモコンデータ件数エラー',
    '005': '二重操作エラー'
  },
  cc: { ...system, '001': '実行エラー' },
  tm: {
    ...system,
    '002': '実行時間範囲外エラー',
    '003': '繰り返し時間範囲外エラー',
    '004': '2重登録エラー(同一時間あり)',
    '005': '登録数オーバーエラー',
    '006': 'リモコンデータエラー',
    '007': '曜日指定エラー'
  },
  tl: { ...common, '001': 'タイマー登録なし' },
  td: { ...common, '001': 'タイマー番号範囲外エラー', '002': 'タイマー登録なし' },
  ts: { ...common, '001': '設定時間範囲外' },
  tg: common,
  vr: common,
  li: sensor,
  hu: sensor,
  te: sensor,
  se: sensor
}

/** 応答にコマンド名が付かないコマンド */
const isUntagged = (command: Command) => command === 'au' || command === 'vr'

export function isResponseTo(command: Command, response: string): boolean {
  return isUntagged(command) || response.startsWith(`${command};`)
}

export function parseResponse(command: Command, response: string): Result<string[]> {
  const code = /(?:^|;)err;(\d{3})$/.exec(response)?.[1]
  if (code !== undefined) {
    return { result: 'error', code, description: errors[command][code] ?? '不明なエラー' }
  }
  if (isUntagged(command)) {
    return { result: 'ok', value: [response] }
  }
  const [tag, result, ...value] = response.split(';')
  if (tag !== command || result !== 'ok') {
    throw new Error(`Unexpected response: ${response}`)
  }
  return { result: 'ok', value }
}
