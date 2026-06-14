# リリース手順と記録

## v1.0.3 Chrome Web Store 審査提出

- バージョン: `1.0.3`
- 審査提出日: `2026-06-14`
- ストア: Chrome Web Store
- ステータス: 審査提出済み
- Pull Request: https://github.com/okuo/md2backlog-extension/pull/1
- アップロード済みパッケージ: `dist/md2backlog-extension-v1.0.3.zip`

## リリース内容

- Markdown から Backlog 記法への変換で、コードフェンス、既存 Backlog `{code}` マクロ、エスケープ文字、インデントコード、リンク、Setext 見出し、テーブル、Backlog 記法混在時の挙動を修正しました。
- Backlog 記法混在、コードフェンス保護、言語指定、リンク解析、テーブル内のエスケープ `\|`、保護トークン衝突の回帰テストを追加しました。
- `manifest.json` で参照する `src/icon.svg` と各 PNG アイコンを更新しました。
- `src/manifest.json` とストア掲載情報を `1.0.3` に更新しました。
- 不要になった Claude 関連ファイル、未使用の生成画像、空のサンプルファイルをリリースブランチから削除しました。

## 検証コマンド

新しいパッケージをアップロードする前に以下を実行します。

```bash
node tests/test-backlog-compliance.js
node tests/test-lang-support.js
node tests/test-manifest-validation.js
git diff --check
unzip -l dist/md2backlog-extension-v1.0.3.zip
```

今回の `v1.0.3` パッケージでは以下を確認済みです。

- zip のルートに `manifest.json` が含まれていること
- 更新後のアイコンファイルが zip に含まれていること
- 権限が `clipboardRead` と `clipboardWrite` のみに留まっていること
- 変換処理がブラウザ拡張内で完結し、外部送信がないこと

## パッケージ作成手順

リポジトリルートから実行します。

```bash
rm -f dist/md2backlog-extension-v1.0.3.zip
cd src
zip -r ../dist/md2backlog-extension-v1.0.3.zip .
cd ..
unzip -l dist/md2backlog-extension-v1.0.3.zip
```

## 審査後の作業

Chrome Web Store の審査が承認されたら、以下の順番で進めます。

1. PR #1 を `main` にマージします。
2. リリースタグを作成して push します。

   ```bash
   git switch main
   git pull origin main
   git tag -a v1.0.3 -m "Release v1.0.3"
   git push origin v1.0.3
   ```

3. GitHub Release を作成します。

   ```bash
   gh release create v1.0.3 \
     dist/md2backlog-extension-v1.0.3.zip \
     --title "v1.0.3 - Markdown to Backlog Conversion Fixes" \
     --notes-file RELEASE.md
   ```

4. 承認日や公開 URL に変更があれば、このファイルへ追記します。

審査で差し戻しがあった場合は、PR #1 を開いたまま同じブランチで修正し、`dist/md2backlog-extension-v1.0.3.zip` を再作成して再提出します。
