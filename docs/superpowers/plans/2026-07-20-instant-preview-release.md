# Instant Preview 1.1.0 Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 即時プレビュー機能を `v1.1.0` として検証可能な配布zipへまとめ、Chrome Web Store審査へ提出し、承認後に `main`、タグ、GitHub Releaseへ反映する。

**Architecture:** リリースメタデータは `src/manifest.json`、`docs/STORE_LISTING.md`、`RELEASE.md` の3箇所で `1.1.0` に統一し、Nodeテストで不一致を検出する。配布物は `src/` の直下内容だけをzipルートへ格納し、チェックサムとアーカイブ構造を検証する。PR #2をリリースブランチへ統合した後、PR #1を `main` へのリリースPRとして更新し、Chrome Web Store承認後にタグとGitHub Releaseを作成する。

**Tech Stack:** Manifest V3、Node.js、zip/unzip、Git、GitHub Pull Requests/Releases、Chrome Web Store Developer Dashboard

## Global Constraints

- リリースバージョンは新機能追加に合わせて `1.1.0` とする。
- `src/manifest.json` の権限は `clipboardRead` と `clipboardWrite` だけを維持する。
- `src/converter.js` の変換仕様は変更しない。
- `src/` 以外のファイルを配布zipへ含めない。
- 配布zip内のルートに `manifest.json`、`popup.html`、`popup.js`、`popup-controller.js`、`converter.js` を配置する。
- リリース文書は日本語で更新する。
- `dist/` はgitignore対象のため、配布zipをコミットする際は対象パスだけを `git add -f` する。
- ChromeとEdgeの実拡張コンテキストでQAが成功するまで、PRのマージ、ストア提出、タグ作成、GitHub Release作成を行わない。
- Chrome Web Storeの審査承認前は `main` へマージせず、`v1.1.0` タグとGitHub Releaseも作成しない。

---

### Task 1: v1.1.0リリースメタデータを統一する

**Files:**

- Create: `tests/test-release-metadata.js`
- Modify: `src/manifest.json:5`
- Modify: `docs/STORE_LISTING.md:7`
- Modify: `RELEASE.md`

**Interfaces:**

- Consumes: 即時プレビュー実装済みの `codex/instant-preview` ブランチ
- Produces: `1.1.0` に統一されたmanifest、ストア掲載情報、リリース記録

- [ ] **Step 1: 失敗するリリースメタデータテストを追加する**

`tests/test-release-metadata.js` を次の内容で作成する。

```javascript
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const expectedVersion = '1.1.0';
const root = path.join(__dirname, '..');
const manifest = require(path.join(root, 'src/manifest.json'));
const storeListing = fs.readFileSync(path.join(root, 'docs/STORE_LISTING.md'), 'utf8');
const release = fs.readFileSync(path.join(root, 'RELEASE.md'), 'utf8');

assert.strictEqual(manifest.version, expectedVersion, 'manifestのバージョンを1.1.0にする');
assert.match(
    storeListing,
    /\*\*バージョン\*\*:\s*1\.1\.0/,
    'ストア掲載情報のバージョンを1.1.0にする'
);
assert.match(release, /^## v1\.1\.0 即時プレビュー$/m, 'v1.1.0のリリース見出しを記録する');
assert.match(
    release,
    /dist\/md2backlog-extension-v1\.1\.0\.zip/,
    'v1.1.0の配布zipパスを記録する'
);

console.log('All release metadata tests passed.');
```

- [ ] **Step 2: メタデータテストが想定どおり失敗することを確認する**

Run:

```bash
/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node tests/test-release-metadata.js
```

Expected: 終了コード1。最初の失敗は `manifestのバージョンを1.1.0にする` で、actualが `1.0.3`、expectedが `1.1.0`。

- [ ] **Step 3: manifestとストア掲載情報を1.1.0へ更新する**

`src/manifest.json` のバージョンを次へ変更する。

```json
"version": "1.1.0",
```

`docs/STORE_LISTING.md` の基本情報を次へ変更する。

```markdown
**バージョン**: 1.1.0
```

- [ ] **Step 4: RELEASE.mdをv1.1.0のリリース記録へ更新する**

`RELEASE.md` の先頭を次の構成へ更新し、既存のv1.0.3記録は `## 過去のリリース記録` 配下へ移す。

```markdown
# リリース手順と記録

## v1.1.0 即時プレビュー

- バージョン: `1.1.0`
- リリース候補作成日: `2026-07-20`
- ステータス: リリース候補
- 機能Pull Request: https://github.com/okuo/md2backlog-extension/pull/2
- main向けPull Request: https://github.com/okuo/md2backlog-extension/pull/1
- 配布パッケージ: `dist/md2backlog-extension-v1.1.0.zip`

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
```

- [ ] **Step 5: メタデータテストと既存テストを実行する**

Run:

```bash
/Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node tests/test-release-metadata.js
for test in tests/test-*.js; do
    /Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node "$test"
done
git diff --check
```

Expected: `test-release-metadata.js` が `All release metadata tests passed.` を表示し、全10テストファイルと `git diff --check` が終了コード0。

- [ ] **Step 6: メタデータ更新をコミットする**

```bash
git add src/manifest.json docs/STORE_LISTING.md RELEASE.md tests/test-release-metadata.js
git commit -m 'Prepare instant preview 1.1.0 release'
```

---

### Task 2: v1.1.0配布zipを生成して検証する

**Files:**

- Create: `dist/md2backlog-extension-v1.1.0.zip`
- Modify: `RELEASE.md`

**Interfaces:**

- Consumes: Task 1の `1.1.0` メタデータ
- Produces: Chrome Web StoreとGitHub Releaseへ同一内容で配布できるzipとSHA-256

- [ ] **Step 1: v1.1.0配布zipを生成する**

Run:

```bash
mkdir -p dist
```

`src/` を作業ディレクトリとして実行する。

```bash
zip -r -FS ../dist/md2backlog-extension-v1.1.0.zip .
```

Expected: `dist/md2backlog-extension-v1.1.0.zip` が作成され、zipのルート直下から `manifest.json` などが追加される。

- [ ] **Step 2: アーカイブ構造を検証する**

Run:

```bash
unzip -Z1 dist/md2backlog-extension-v1.1.0.zip
```

Expected: 少なくとも次を完全一致で含む。

```text
manifest.json
popup.html
popup.js
popup-controller.js
converter.js
icon16.png
icon32.png
icon48.png
icon128.png
```

Run:

```bash
unzip -Z1 dist/md2backlog-extension-v1.1.0.zip | rg '(^|/)\.DS_Store$|^dist/|^tests/|^docs/'
```

Expected: 終了コード1、出力なし。

- [ ] **Step 3: zip内manifestとソースを検証する**

Run:

```bash
unzip -p dist/md2backlog-extension-v1.1.0.zip manifest.json | /Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node -e "let data='';process.stdin.on('data',chunk=>data+=chunk);process.stdin.on('end',()=>{const assert=require('assert');const manifest=JSON.parse(data);assert.strictEqual(manifest.version,'1.1.0');assert.deepStrictEqual(manifest.permissions,['clipboardRead','clipboardWrite']);console.log('PASS: packaged manifest');});"
unzip -p dist/md2backlog-extension-v1.1.0.zip popup.html | rg 'popup-controller\.js'
unzip -p dist/md2backlog-extension-v1.1.0.zip popup-controller.js | rg 'class PopupController'
```

Expected: 3コマンドすべて終了コード0。最初のコマンドは `PASS: packaged manifest` を表示する。

- [ ] **Step 4: SHA-256をRELEASE.mdへ記録する**

Run:

```bash
shasum -a 256 dist/md2backlog-extension-v1.1.0.zip
```

Expected: 64桁のSHA-256とファイルパスを表示する。表示された64桁を変更せず、`RELEASE.md` のv1.1.0基本情報へ `- SHA-256:` の値として転記する。転記後、`shasum -a 256` の出力と `RELEASE.md` の値を `rg -F` で照合し、終了コード0を確認する。

- [ ] **Step 5: 全テストと差分を再検証する**

Run:

```bash
for test in tests/test-*.js; do
    /Applications/ChatGPT.app/Contents/Resources/cua_node/bin/node "$test"
done
git diff --check
git status --short
```

Expected: 全10テストファイルと `git diff --check` が終了コード0。追跡対象の未コミット変更は `RELEASE.md`、ignoredの配布zipだけ。

- [ ] **Step 6: 配布zipとチェックサムをコミットする**

```bash
git add RELEASE.md
git add -f dist/md2backlog-extension-v1.1.0.zip
git commit -m 'Package instant preview 1.1.0 release'
```

---

### Task 3: ChromeとEdgeでリリース候補を実機QAする

**Files:**

- Test: `src/`
- Test: `sample_data/sample.md`
- Test: `dist/md2backlog-extension-v1.1.0.zip`

**Interfaces:**

- Consumes: Task 2のコミット済みzip
- Produces: PRマージとストア提出を許可する実機QA記録

- [ ] **Step 1: Chromeへアンパック読込する**

Chromeで `chrome://extensions/` を開き、デベロッパーモードを有効化して、次のディレクトリを「パッケージ化されていない拡張機能を読み込む」で選択する。

```text
/Users/kazumasa/code/008_md2backlog-extension/.worktrees/instant-preview/src
```

Expected: `Markdown to Backlog Converter` がバージョン `1.1.0` として表示され、エラーが表示されない。

- [ ] **Step 2: Chromeで即時プレビューとクリップボードを確認する**

1. `sample_data/sample.md` の内容をクリップボードへコピーする。
2. 拡張機能を開き、開始ボタンなしで変換前後が左右表示されることを確認する。
3. 「変換結果をコピー」前はクリップボードが原文のままであることを確認する。
4. 「変換結果をコピー」後はBacklog記法が貼り付けられることを確認する。
5. 「プレビューに戻る」で同じ原文と変換結果が復元されることを確認する。
6. 空のクリップボードで「再読み込み」が表示されることを確認する。
7. 長文で2つの欄を別々にスクロールできることを確認する。
8. ポップアップのDeveloper Toolsでwarning/errorが0件であることを確認する。

- [ ] **Step 3: Edgeへアンパック読込して同じフローを確認する**

Edgeで `edge://extensions/` を開き、開発者モードを有効化して、Chromeと同じ `src/` ディレクトリを読み込む。Task 3 Step 2の8項目を繰り返す。

Expected: ChromeとEdgeの両方で8項目すべて合格する。

- [ ] **Step 4: zipを展開した内容でも起動確認する**

`/tmp/md2backlog-extension-v1.1.0-qa` を空にしてからzipを展開し、そのディレクトリをChromeでアンパック読込する。

```bash
rm -rf /tmp/md2backlog-extension-v1.1.0-qa
mkdir -p /tmp/md2backlog-extension-v1.1.0-qa
unzip dist/md2backlog-extension-v1.1.0.zip -d /tmp/md2backlog-extension-v1.1.0-qa
```

Expected: 展開したzipでもバージョン `1.1.0` として読み込め、Task 3 Step 2の基本フローが成功する。

- [ ] **Step 5: 実機QA結果をPR #2へ記録する**

Chrome、Edge、zip展開版について、実施日 `2026-07-20`、合格項目、使用したパッケージのSHA-256をPR #2の本文へ追記する。1項目でも失敗した場合は後続タスクへ進まず、PR #2上で修正する。

---

### Task 4: 機能PRを統合してChrome Web Store審査へ提出する

**Files:**

- Modify: `RELEASE.md`
- External: GitHub PR #2
- External: GitHub PR #1
- External: Chrome Web Store Developer Dashboard

**Interfaces:**

- Consumes: Task 3で合格したcommitとzip
- Produces: `codex/backlog-converter-release` へ統合済みのv1.1.0とChrome Web Store審査提出記録

- [ ] **Step 1: PR #2の最終状態を確認する**

PR #2が `codex/backlog-converter-release` 向け、headが `codex/instant-preview`、head SHAがTask 3で検証したcommit、mergeable、未解決レビュー0、必須チェック成功であることを確認する。

- [ ] **Step 2: Chrome Web Storeへzipをアップロードする**

Chrome Web Store Developer Dashboardで既存の `Markdown to Backlog Converter` を開き、Task 2で作成した次のファイルを新しいパッケージとしてアップロードする。

```text
/Users/kazumasa/code/008_md2backlog-extension/.worktrees/instant-preview/dist/md2backlog-extension-v1.1.0.zip
```

Expected: Dashboardがバージョン `1.1.0` を認識し、権限差分に `clipboardRead` と `clipboardWrite` 以外が表示されない。

- [ ] **Step 3: ストア掲載文を同期して審査へ提出する**

`docs/STORE_LISTING.md` の日本語・英語説明をDashboardへ反映し、公開範囲と審査項目を確認して審査へ提出する。

Expected: Dashboardのステータスが審査中または提出済みになり、提出日時が表示される。

- [ ] **Step 4: 提出記録をPR #2へ反映してpushする**

`RELEASE.md` のv1.1.0基本情報を次へ更新する。

```markdown
- 審査提出日: `2026-07-20`
- ステータス: Chrome Web Store審査提出済み
```

Run:

```bash
git add RELEASE.md
git commit -m 'Record 1.1.0 store submission'
git push origin codex/instant-preview
```

Expected: PR #2へ提出記録commitが追加され、PR #2のhead SHAがChrome/Edge/zip実機QA済みのソースと同一で、追加差分は `RELEASE.md` の提出記録だけ。

- [ ] **Step 5: PR #2をReady for reviewにしてマージする**

PR #2をDraftからReady for reviewへ変更し、`codex/backlog-converter-release` へ通常のmerge commitでマージする。マージ後もPR #1は閉じず、headブランチ `codex/backlog-converter-release` を維持する。

Expected: PR #2がmerged、`codex/backlog-converter-release` の先端がv1.1.0メタデータ、配布zip、Chrome Web Store提出記録を含む。

- [ ] **Step 6: PR #1をv1.1.0向けに更新する**

PR #1のタイトルを次へ変更する。

```text
[codex] Release Markdown to Backlog 1.1.0
```

本文をv1.1.0即時プレビュー、全10テスト、Chrome/Edge/zip実機QA、権限不変、SHA-256、Chrome Web Store提出状況が分かる日本語Markdownへ更新する。baseは `main`、headは `codex/backlog-converter-release` のまま維持する。

---

### Task 5: 審査承認後にmain、タグ、GitHub Releaseへ反映する

**Files:**

- Modify: `RELEASE.md`
- External: GitHub PR #1
- External: Git tag `v1.1.0`
- External: GitHub Release `v1.1.0`

**Interfaces:**

- Consumes: Chrome Web Storeのv1.1.0審査承認
- Produces: `main`、タグ、GitHub Release、ストア記録が一致した正式リリース

- [ ] **Step 1: Chrome Web Store承認を確認する**

Developer Dashboardでバージョン `1.1.0` のステータスが承認済みまたは公開済みであること、公開ページがv1.1.0を指すことを確認する。未承認の場合はこのTaskを実行しない。

- [ ] **Step 2: 承認記録をreleaseブランチへ追加する**

既存のdirtyなメイン作業ツリーと、そこにcheckout済みの `codex/backlog-converter-release` を変更しないため、最新のremote releaseブランチからdetached worktreeを作成する。

```bash
git fetch origin codex/backlog-converter-release
git worktree add --detach /tmp/md2backlog-release-approval-1.1.0 origin/codex/backlog-converter-release
```

`/tmp/md2backlog-release-approval-1.1.0/RELEASE.md` のv1.1.0基本情報へ、Dashboardに表示された承認日を `YYYY-MM-DD` 形式の `Chrome Web Store承認日` として、表示されている状態文字列を `公開状態` として変更せず追記する。実測値を記入後、次を実行する。

```bash
git -C /tmp/md2backlog-release-approval-1.1.0 add RELEASE.md
git -C /tmp/md2backlog-release-approval-1.1.0 commit -m 'Record 1.1.0 store approval'
git -C /tmp/md2backlog-release-approval-1.1.0 push origin HEAD:codex/backlog-converter-release
git worktree remove /tmp/md2backlog-release-approval-1.1.0
git worktree prune
```

Expected: remote `codex/backlog-converter-release` に承認記録commitが追加され、元のメイン作業ツリーのbranch、`AGENTS.md`、`docs/icon-concepts/` は変更されない。

- [ ] **Step 3: PR #1をmainへマージする**

PR #1の必須チェック、未解決レビュー、base/head、v1.1.0のcommitとzipを確認し、通常のmerge commitで `main` へマージする。

Expected: PR #1がmerged、`main` が `src/manifest.json` の `1.1.0` と配布zipを含む。

- [ ] **Step 4: mainのマージcommitへv1.1.0タグを作成する**

最新の `main` を取得し、既存タグがないことを確認して注釈付きタグを作成する。

```bash
git fetch origin main --tags
git tag --list v1.1.0
git tag -a v1.1.0 origin/main -m 'Release v1.1.0'
git push origin v1.1.0
```

Expected: `git tag --list v1.1.0` は作成前に出力なし。push後、GitHub上の `v1.1.0` がPR #1のmainマージcommitを指す。

- [ ] **Step 5: GitHub Releaseを作成する**

`RELEASE.md` のv1.1.0部分を日本語リリースノートとして使用し、検証済みzipを添付してGitHub Releaseを作成する。

```bash
gh release create v1.1.0 \
    dist/md2backlog-extension-v1.1.0.zip \
    --repo okuo/md2backlog-extension \
    --title 'v1.1.0 - Instant Preview' \
    --notes-file RELEASE.md
```

Expected: GitHub Release `v1.1.0 - Instant Preview` が公開され、添付asset名とSHA-256がTask 2の値に一致する。

- [ ] **Step 6: 正式リリースを最終確認する**

次を確認する。

```text
Chrome Web Store: v1.1.0が承認済みまたは公開済み
GitHub main: manifest.versionが1.1.0
Git tag: v1.1.0がmainのマージcommitを指す
GitHub Release: v1.1.0が公開済み
Release asset: md2backlog-extension-v1.1.0.zip
SHA-256: RELEASE.md記載値と一致
```

Expected: 6項目すべて一致し、PR #1とPR #2がmerged、ローカルに未push commitがない。
