# リリース手順と記録

## v1.1.0 即時プレビュー

- バージョン: `1.1.0`
- リリース候補作成日: `2026-07-20`
- ステータス: リリース候補
- 機能Pull Request: https://github.com/okuo/md2backlog-extension/pull/2
- main向けPull Request: https://github.com/okuo/md2backlog-extension/pull/1
- 配布パッケージ: `dist/md2backlog-extension-v1.1.0.zip`
- SHA-256: `c8d540d03e32d0f448989cf0357b0a1537aba245b72c4bd1179ec324b9b9b93c`

## v1.1.0のリリース内容

- ポップアップを開くと、クリップボードのMarkdownとBacklog記法の変換結果を即時表示します。
- 基準幅680pxでは左右2列、600px以下では縦1列で比較できます。
- ユーザーが「変換結果をコピー」を選ぶまで、クリップボードを書き換えません。
- 読み取り、変換、書き込み失敗から再試行でき、コピー完了後も保持済みプレビューへ戻れます。
- 新しいコントローラー、ビュー、マークアップの回帰テストを追加しました。
- 権限追加、外部通信、ブラウザストレージ、変換ロジックの変更はありません。

## v1.1.0の検証コマンド

リポジトリルートから実行します。

```bash
for test in tests/test-*.js; do
    /Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node "$test"
done
/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node -e "const assert=require('assert');const manifest=require('./src/manifest.json');assert.deepStrictEqual(manifest.permissions,['clipboardRead','clipboardWrite']);console.log('PASS: clipboard permissions unchanged');"
git diff --check
unzip -Z1 dist/md2backlog-extension-v1.1.0.zip
shasum -a 256 dist/md2backlog-extension-v1.1.0.zip
```

## v1.1.0のパッケージ作成手順

```bash
mkdir -p dist
cd src
zip -r -FS ../dist/md2backlog-extension-v1.1.0.zip .
cd ..
unzip -Z1 dist/md2backlog-extension-v1.1.0.zip
```

## Chrome Web Store審査

実拡張QAに合格後、`dist/md2backlog-extension-v1.1.0.zip` をChrome Web Store Developer Dashboardへアップロードし、審査へ提出します。提出後に、提出日とステータスをこのファイルへ記録します。

## 審査承認後の作業

1. PR #1を `main` へマージします。
2. `main` のマージコミットへ注釈付きタグ `v1.1.0` を作成してpushします。
3. `dist/md2backlog-extension-v1.1.0.zip` を添付したGitHub Releaseを作成します。
4. Chrome Web Storeの承認日と公開状態をこのファイルへ記録します。

## 過去のリリース記録

### v1.0.3 Chrome Web Store審査提出

- バージョン: `1.0.3`
- 審査提出日: `2026-06-14`
- ステータス: 審査提出済み
- Pull Request: https://github.com/okuo/md2backlog-extension/pull/1
- アップロード済みパッケージ: `dist/md2backlog-extension-v1.0.3.zip`
