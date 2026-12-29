# yellow-eyed

iRemocon Wi-Fi (IRM-03WLA) のコマンド送信ライブラリ。

- 振る舞いの基準は `docs/spec.md`。変えるときは仕様、テスト、実装をそろえる
- 変更後は `npm run lint` / `npm run typecheck` / `npm test` を通す
- Node.js が `.ts` を直接実行する。import には `.ts` を付け、enum など型の除去だけでは動かない構文は使わない
- テストは `src/testing/mock-device.ts` を使い、実機には接続しない
- 実機に送るのはユーザーの了承を得てから。発信、学習、時計、タイマーは機器や家電の状態を変える
- 実機の確認には `node scripts/device-check.ts <host>` を使う。読み取り系のコマンドだけを送る
- `main` へは PR 必須。マージ後の head ブランチは自動削除されるので、`develop` を head にした PR はマージしない
- ブランチ運用は見直し中 (#26 はクローズ済み)。古いルールに従わない
- 予定と進捗は GitHub Issues を見る。v0.11.0 の公開手順は #47
