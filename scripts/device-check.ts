// 実機での動作確認。機器の状態を変えない、読み取り系のコマンドだけを送る
// 使い方: node scripts/device-check.ts <host> [port]
import YellowEyed from '../src/index.ts'

const [host, port] = process.argv.slice(2)
if (!host) {
  console.error('使い方: node scripts/device-check.ts <host> [port]')
  process.exit(1)
}

const client = new YellowEyed(host, { port: port ? Number(port) : undefined })
const methods = [
  'healthCheck',
  'version',
  'illuminance',
  'humidity',
  'temperature',
  'allSensors',
  'clock',
  'listTimers'
] as const

async function check(method: (typeof methods)[number]) {
  try {
    console.log(method, await client[method]())
  } catch (error) {
    console.log(method, 'REJECTED', error)
    process.exitCode = 1
  }
}

console.log('--- 順番に')
for (const method of methods) await check(method)
console.log('--- 同時に')
await Promise.all(methods.map(check))
