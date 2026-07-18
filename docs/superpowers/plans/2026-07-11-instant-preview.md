# 即時プレビュー機能 実装計画

> **エージェント作業者向け:** 必須サブスキルとして `superpowers:subagent-driven-development`（推奨）または `superpowers:executing-plans` を使用し、この計画をタスク単位で実行してください。進捗管理にはチェックボックス（`- [ ]`）を使用します。

**目標:** 拡張機能を開いた直後に Markdown と Backlog 記法を読み取り専用で左右比較し、ユーザーが明示的にコピーするまでクリップボードを変更しないポップアップを実装する。

**アーキテクチャ:** クリップボード・変換・セッション状態を扱う `PopupController` を DOM から分離し、`PopupView` が `popup.html` の4状態を描画します。`popup.js` はビュー定義とブラウザ起動処理だけを担当し、既存の `MarkdownToBacklogConverter` は変更しません。

**技術スタック:** Manifest V3、Vanilla JavaScript、HTML/CSS、Node.js 組み込みの `assert`。新しい依存関係やビルド工程は追加しません。

## 全体制約

- インデントは4スペース、JavaScriptの文字列はシングルクォート、行末はセミコロンとする。
- `src/converter.js` の変換ロジックと出力は変更しない。
- マニフェスト権限は `clipboardRead` と `clipboardWrite` だけに維持する。
- 外部通信、ストレージ、履歴、設定、アクセス解析を追加しない。
- 原文と変換結果は読み取り専用とし、ポップアップを閉じると破棄する。
- クリップボードへの書き込みは **変換結果をコピー** または **コピーを再試行** の操作時だけ行う。
- ポップアップの基準幅は 680 px とし、狭い表示幅では2つのプレビュー欄を縦に並べる。
- コード変更は、失敗するテスト、最小実装、成功するテストの順で行う。

## ファイル構成

- 新規 `src/popup-controller.js`: DOM に依存せず、読み取り、変換、セッションスナップショット、コピーを制御する。
- 変更 `src/popup.js`: `PopupView` とブラウザ起動処理を持つ。変換やクリップボードの判断は持たない。
- 変更 `src/popup.html`: 読み込み中、プレビュー、入力エラー、コピー完了のマークアップとレスポンシブレイアウトを持つ。
- 新規 `tests/test-popup-controller.js`: スタブ化した変換器・クリップボード・ビューでコントローラーを検証する。
- 新規 `tests/test-popup-view.js`: 最小DOMスタブでビューの状態描画とイベント配線を検証する。
- 新規 `tests/test-popup-markup.js`: 読み取り専用属性、ラベル、ライブリージョン、スクリプト順を静的に検証する。
- 変更 `README.md`: 即時プレビューを前提に機能一覧と利用手順を更新する。
- 変更 `docs/STORE_LISTING.md`: 日本語・英語の掲載文とスクリーンショット説明を更新する。

---

### Task 1: 起動時の読み取りと変換を担当するコントローラー

**ファイル:**

- 新規: `src/popup-controller.js`
- 新規: `tests/test-popup-controller.js`

**インターフェース:**

- 入力: `new PopupController({ converter, clipboard, view })`
- `converter.convert(sourceText: string): string`
- `clipboard.readText(): Promise<string>`
- `view.showLoading(): void`
- `view.showPreview(sourceText: string, convertedText: string): void`
- `view.showLoadError(message: string, retryLabel: string): void`
- 出力: `start(): Promise<void>` と `loadPreview(): Promise<void>`
- 後続タスクが利用する状態: `sourceText: string`、`convertedText: string`

- [ ] **ステップ1: 起動・入力エラーの失敗テストを書く**

`tests/test-popup-controller.js` を次の内容で作成します。

```javascript
const assert = require('assert');
const PopupController = require('../src/popup-controller.js');

async function runTest(description, testFunction) {
    try {
        await testFunction();
        console.log(`PASS: ${description}`);
    } catch (error) {
        console.error(`FAIL: ${description}`);
        throw error;
    }
}

function createHarness(options = {}) {
    const calls = {
        loadErrors: [],
        loading: 0,
        previews: [],
        copyErrors: [],
        copying: [],
        successes: 0,
        writes: []
    };
    const readText = options.readText || (async () => '# 見出し');
    const writeText = options.writeText || (async () => {});
    const convert = options.convert || ((text) => text.replace('# ', '* '));
    const clipboard = {
        async readText() {
            return readText();
        },
        async writeText(text) {
            calls.writes.push(text);
            return writeText(text);
        }
    };
    const converter = {
        convert
    };
    const view = {
        showLoading() {
            calls.loading++;
        },
        showPreview(sourceText, convertedText) {
            calls.previews.push({ sourceText, convertedText });
        },
        showLoadError(message, retryLabel) {
            calls.loadErrors.push({ message, retryLabel });
        },
        setCopying(isCopying) {
            calls.copying.push(isCopying);
        },
        showCopyError(message) {
            calls.copyErrors.push(message);
        },
        showSuccess() {
            calls.successes++;
        }
    };

    return {
        calls,
        controller: new PopupController({ converter, clipboard, view })
    };
}

async function main() {
    await runTest('起動時に読み取りと変換を1回行い、クリップボードへ書き込まない', async () => {
        let readCount = 0;
        let convertCount = 0;
        const harness = createHarness({
            readText: async () => {
                readCount++;
                return '# 見出し';
            },
            convert: (text) => {
                convertCount++;
                return text.replace('# ', '* ');
            }
        });

        await harness.controller.start();

        assert.strictEqual(readCount, 1);
        assert.strictEqual(convertCount, 1);
        assert.strictEqual(harness.calls.loading, 1);
        assert.deepStrictEqual(harness.calls.previews, [
            { sourceText: '# 見出し', convertedText: '* 見出し' }
        ]);
        assert.deepStrictEqual(harness.calls.writes, []);
    });

    await runTest('空のクリップボードには再読み込み操作を表示する', async () => {
        const harness = createHarness({ readText: async () => '   ' });

        await harness.controller.start();

        assert.deepStrictEqual(harness.calls.loadErrors, [{
            message: 'クリップボードが空です。テキストをコピーしてから再読み込みしてください。',
            retryLabel: '再読み込み'
        }]);
        assert.deepStrictEqual(harness.calls.previews, []);
    });

    await runTest('読み取り失敗には権限確認と再試行を表示する', async () => {
        const harness = createHarness({
            readText: async () => {
                throw new Error('denied');
            }
        });

        await harness.controller.start();

        assert.deepStrictEqual(harness.calls.loadErrors, [{
            message: 'クリップボードの読み取りに失敗しました。ブラウザの権限を確認してください。',
            retryLabel: '再試行'
        }]);
    });

    await runTest('変換失敗には再試行を表示する', async () => {
        const harness = createHarness({
            convert: () => {
                throw new Error('convert failed');
            }
        });

        await harness.controller.start();

        assert.deepStrictEqual(harness.calls.loadErrors, [{
            message: '変換に失敗しました。もう一度お試しください。',
            retryLabel: '再試行'
        }]);
    });

    await runTest('変換失敗後の再試行ではクリップボードを読み直す', async () => {
        let readCount = 0;
        let convertCount = 0;
        const harness = createHarness({
            readText: async () => {
                readCount++;
                return readCount === 1 ? '# 最初' : '# 再試行';
            },
            convert: (text) => {
                convertCount++;
                if (convertCount === 1) {
                    throw new Error('convert failed');
                }
                return text.replace('# ', '* ');
            }
        });

        await harness.controller.start();
        await harness.controller.loadPreview();

        assert.strictEqual(readCount, 2);
        assert.strictEqual(convertCount, 2);
        assert.deepStrictEqual(harness.calls.previews, [
            { sourceText: '# 再試行', convertedText: '* 再試行' }
        ]);
    });

    await runTest('入力エラー後の再試行ではクリップボードを読み直す', async () => {
        const values = ['', '# 変更後'];
        let readCount = 0;
        const harness = createHarness({
            readText: async () => values[readCount++]
        });

        await harness.controller.start();
        await harness.controller.loadPreview();

        assert.strictEqual(readCount, 2);
        assert.deepStrictEqual(harness.calls.previews, [
            { sourceText: '# 変更後', convertedText: '* 変更後' }
        ]);
    });
}

main().catch(() => {
    process.exit(1);
});
```

- [ ] **ステップ2: テストが想定どおり失敗することを確認する**

実行:

```bash
node tests/test-popup-controller.js
```

期待結果: `Cannot find module '../src/popup-controller.js'` で終了コード1になる。

- [ ] **ステップ3: 起動・読み取り・変換の最小実装を書く**

`src/popup-controller.js` を次の内容で作成します。

```javascript
const EMPTY_CLIPBOARD_MESSAGE = 'クリップボードが空です。テキストをコピーしてから再読み込みしてください。';
const READ_ERROR_MESSAGE = 'クリップボードの読み取りに失敗しました。ブラウザの権限を確認してください。';
const CONVERSION_ERROR_MESSAGE = '変換に失敗しました。もう一度お試しください。';

class PopupController {
    constructor({ converter, clipboard, view }) {
        this.converter = converter;
        this.clipboard = clipboard;
        this.view = view;
        this.sourceText = '';
        this.convertedText = '';
    }

    async start() {
        await this.loadPreview();
    }

    async loadPreview() {
        this.view.showLoading();

        let sourceText;
        try {
            sourceText = await this.clipboard.readText();
        } catch (error) {
            this.view.showLoadError(READ_ERROR_MESSAGE, '再試行');
            return;
        }

        if (!sourceText || sourceText.trim() === '') {
            this.view.showLoadError(EMPTY_CLIPBOARD_MESSAGE, '再読み込み');
            return;
        }

        let convertedText;
        try {
            convertedText = this.converter.convert(sourceText);
        } catch (error) {
            this.view.showLoadError(CONVERSION_ERROR_MESSAGE, '再試行');
            return;
        }

        this.sourceText = sourceText;
        this.convertedText = convertedText;
        this.view.showPreview(this.sourceText, this.convertedText);
    }
}

if (typeof window !== 'undefined') {
    window.PopupController = PopupController;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = PopupController;
}
```

- [ ] **ステップ4: コントローラーテストが成功することを確認する**

実行:

```bash
node tests/test-popup-controller.js
```

期待結果: 6件の `PASS:` が表示され、終了コード0になる。

- [ ] **ステップ5: タスク1をコミットする**

```bash
git add src/popup-controller.js tests/test-popup-controller.js
git commit -m 'Add immediate preview controller'
```

---

### Task 2: 表示中スナップショットのコピーと再表示

**ファイル:**

- 変更: `src/popup-controller.js`
- 変更: `tests/test-popup-controller.js`

**インターフェース:**

- 入力: タスク1の `sourceText` と `convertedText`
- `clipboard.writeText(convertedText: string): Promise<void>`
- `view.setCopying(isCopying: boolean): void`
- `view.showCopyError(message: string): void`
- `view.showSuccess(): void`
- 出力: `copyConvertedText(): Promise<void>`、`returnToPreview(): void`
- 保証: コピーやプレビュー復帰では `clipboard.readText()` と `converter.convert()` を呼び直さない。

- [ ] **ステップ1: コピーと再表示の失敗テストを追加する**

`tests/test-popup-controller.js` の `main()` の末尾、閉じ波括弧の直前へ次のテストを追加します。

```javascript
    await runTest('コピー操作は表示中の変換結果だけを書き込む', async () => {
        let readCount = 0;
        let clipboardValue = '# 最初';
        const harness = createHarness({
            readText: async () => {
                readCount++;
                return clipboardValue;
            }
        });

        await harness.controller.start();
        clipboardValue = '# 外部で変更';
        await harness.controller.copyConvertedText();

        assert.strictEqual(readCount, 1);
        assert.deepStrictEqual(harness.calls.writes, ['* 最初']);
        assert.strictEqual(harness.calls.successes, 1);
    });

    await runTest('コピー完了から戻っても読み取りや変換をやり直さない', async () => {
        let readCount = 0;
        let convertCount = 0;
        const harness = createHarness({
            readText: async () => {
                readCount++;
                return '# 保持';
            },
            convert: (text) => {
                convertCount++;
                return text.replace('# ', '* ');
            }
        });

        await harness.controller.start();
        harness.controller.returnToPreview();

        assert.strictEqual(readCount, 1);
        assert.strictEqual(convertCount, 1);
        assert.deepStrictEqual(harness.calls.previews, [
            { sourceText: '# 保持', convertedText: '* 保持' },
            { sourceText: '# 保持', convertedText: '* 保持' }
        ]);
    });

    await runTest('書き込み失敗後は同じ変換結果のコピーを再試行する', async () => {
        let attempts = 0;
        let readCount = 0;
        const harness = createHarness({
            readText: async () => {
                readCount++;
                return '# 再試行';
            },
            writeText: async () => {
                attempts++;
                if (attempts === 1) {
                    throw new Error('write failed');
                }
            }
        });

        await harness.controller.start();
        await harness.controller.copyConvertedText();
        await harness.controller.copyConvertedText();

        assert.strictEqual(readCount, 1);
        assert.deepStrictEqual(harness.calls.writes, ['* 再試行', '* 再試行']);
        assert.deepStrictEqual(harness.calls.copyErrors, [
            'クリップボードへの書き込みに失敗しました。ブラウザの権限を確認してください。'
        ]);
        assert.strictEqual(harness.calls.successes, 1);
        assert.deepStrictEqual(harness.calls.copying, [true, false, true, false]);
    });
```

- [ ] **ステップ2: 追加テストが想定どおり失敗することを確認する**

実行:

```bash
node tests/test-popup-controller.js
```

期待結果: 既存6件は成功し、最初の追加テストが `copyConvertedText is not a function` で失敗する。

- [ ] **ステップ3: コピーとプレビュー復帰を実装する**

`src/popup-controller.js` の定数へ次を追加します。

```javascript
const WRITE_ERROR_MESSAGE = 'クリップボードへの書き込みに失敗しました。ブラウザの権限を確認してください。';
```

`PopupController` クラスの `loadPreview()` の後へ次のメソッドを追加します。

```javascript
    async copyConvertedText() {
        if (!this.convertedText) {
            return;
        }

        this.view.setCopying(true);
        try {
            await this.clipboard.writeText(this.convertedText);
            this.view.setCopying(false);
            this.view.showSuccess();
        } catch (error) {
            this.view.setCopying(false);
            this.view.showCopyError(WRITE_ERROR_MESSAGE);
        }
    }

    returnToPreview() {
        this.view.showPreview(this.sourceText, this.convertedText);
    }
```

- [ ] **ステップ4: コントローラー全テストが成功することを確認する**

実行:

```bash
node tests/test-popup-controller.js
```

期待結果: 9件の `PASS:` が表示され、終了コード0になる。

- [ ] **ステップ5: タスク2をコミットする**

```bash
git add src/popup-controller.js tests/test-popup-controller.js
git commit -m 'Add preview copy workflow'
```

---

### Task 3: 読み取り専用の左右比較ポップアップ

**ファイル:**

- 変更: `src/popup.html`
- 変更: `src/popup.js`
- 新規: `tests/test-popup-view.js`
- 新規: `tests/test-popup-markup.js`

**インターフェース:**

- 入力: タスク2の `PopupController`
- 出力: `new PopupView(documentRef)`
- `bindActions({ onCopy, onRetryLoad, onBack }): void`
- `showLoading(): void`
- `showPreview(sourceText: string, convertedText: string): void`
- `showLoadError(message: string, retryLabel: string): void`
- `setCopying(isCopying: boolean): void`
- `showCopyError(message: string): void`
- `showSuccess(): void`

- [ ] **ステップ1: ビューとマークアップの失敗テストを書く**

`tests/test-popup-view.js` を次の内容で作成します。

```javascript
const assert = require('assert');
const PopupView = require('../src/popup.js');

function createElement() {
    return {
        disabled: false,
        hidden: true,
        listeners: {},
        readOnly: false,
        textContent: '',
        value: '',
        addEventListener(type, listener) {
            this.listeners[type] = listener;
        },
        click() {
            this.listeners.click();
        }
    };
}

function createDocument() {
    const ids = [
        'loading-state',
        'preview-state',
        'error-state',
        'success-state',
        'source-preview',
        'converted-preview',
        'copy-button',
        'copy-error',
        'error-message',
        'retry-button',
        'back-button'
    ];
    const elements = Object.fromEntries(ids.map((id) => [id, createElement()]));

    return {
        elements,
        getElementById(id) {
            return elements[id];
        }
    };
}

function test(description, testFunction) {
    testFunction();
    console.log(`PASS: ${description}`);
}

test('プレビューに原文と変換結果を読み取り専用で表示する', () => {
    const documentRef = createDocument();
    const view = new PopupView(documentRef);

    view.showPreview('# 見出し', '* 見出し');

    assert.strictEqual(documentRef.elements['preview-state'].hidden, false);
    assert.strictEqual(documentRef.elements['loading-state'].hidden, true);
    assert.strictEqual(documentRef.elements['source-preview'].value, '# 見出し');
    assert.strictEqual(documentRef.elements['converted-preview'].value, '* 見出し');
    assert.strictEqual(documentRef.elements['source-preview'].readOnly, true);
    assert.strictEqual(documentRef.elements['converted-preview'].readOnly, true);
});

test('入力エラーにメッセージと再試行ラベルを表示する', () => {
    const documentRef = createDocument();
    const view = new PopupView(documentRef);

    view.showLoadError('読み取り失敗', '再試行');

    assert.strictEqual(documentRef.elements['error-state'].hidden, false);
    assert.strictEqual(documentRef.elements['error-message'].textContent, '読み取り失敗');
    assert.strictEqual(documentRef.elements['retry-button'].textContent, '再試行');
});

test('コピー失敗時はプレビューを維持して再試行ラベルを表示する', () => {
    const documentRef = createDocument();
    const view = new PopupView(documentRef);

    view.showPreview('# 見出し', '* 見出し');
    view.showCopyError('書き込み失敗');

    assert.strictEqual(documentRef.elements['preview-state'].hidden, false);
    assert.strictEqual(documentRef.elements['copy-error'].hidden, false);
    assert.strictEqual(documentRef.elements['copy-error'].textContent, '書き込み失敗');
    assert.strictEqual(documentRef.elements['copy-button'].textContent, 'コピーを再試行');
});

test('コピー完了とプレビュー復帰のイベントを配線する', () => {
    const documentRef = createDocument();
    const view = new PopupView(documentRef);
    const calls = { back: 0, copy: 0, retry: 0 };

    view.bindActions({
        onBack: () => calls.back++,
        onCopy: () => calls.copy++,
        onRetryLoad: () => calls.retry++
    });
    documentRef.elements['copy-button'].click();
    documentRef.elements['retry-button'].click();
    documentRef.elements['back-button'].click();
    view.showSuccess();

    assert.deepStrictEqual(calls, { back: 1, copy: 1, retry: 1 });
    assert.strictEqual(documentRef.elements['success-state'].hidden, false);
});
```

`tests/test-popup-markup.js` を次の内容で作成します。

```javascript
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const popupPath = path.join(__dirname, '../src/popup.html');
const popup = fs.readFileSync(popupPath, 'utf8');

assert.ok(!popup.includes('id="initial-state"'), '開始画面を残さない');
assert.ok(!popup.includes('id="convert-btn"'), '変換開始ボタンを残さない');
assert.match(popup, /<label for="source-preview">変換前<\/label>/);
assert.match(popup, /<label for="converted-preview">変換後<\/label>/);
assert.match(popup, /<textarea id="source-preview"[^>]*readonly/);
assert.match(popup, /<textarea id="converted-preview"[^>]*readonly/);
assert.match(popup, /id="loading-state"[^>]*role="status"[^>]*aria-live="polite"/);
assert.match(popup, /id="error-state"[^>]*role="alert"[^>]*aria-live="assertive"/);
assert.match(popup, /id="success-state"[^>]*role="status"[^>]*aria-live="polite"/);

function assertPreviewLayout(markup) {
    const mediaStart = markup.indexOf('@media');
    assert.ok(mediaStart >= 0, '狭幅向けのレスポンシブ規則を含める');

    const baseStyles = markup.slice(0, mediaStart);
    const responsiveStyles = markup.slice(mediaStart);
    const bodyRule = baseStyles.match(/body\s*\{([^}]*)\}/);
    assert.ok(bodyRule, 'body のスタイル定義を含める');
    assert.match(bodyRule[1], /\bwidth:\s*680px\s*;/, 'ポップアップの基準幅を 680px に保つ');
    assert.match(
        baseStyles,
        /\.preview-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)\s*;[^}]*\}/,
        '基準幅ではプレビューを左右2列にする'
    );

    const responsiveRule = responsiveStyles.match(/@media\s*\(\s*max-width:\s*(\d+)px\s*\)/);
    assert.ok(responsiveRule, 'レスポンシブ閾値を定義する');
    assert.strictEqual(Number(responsiveRule[1]), 600, 'レスポンシブ閾値を基準幅より狭い 600px にする');
    assert.match(
        responsiveStyles,
        /\.preview-grid\s*\{[^}]*grid-template-columns:\s*1fr\s*;[^}]*\}/,
        '600px 以下ではプレビューを縦1列にする'
    );
}

assertPreviewLayout(popup);

const baseLayoutMutation = popup.replace(
    'grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);',
    'grid-template-columns: 1fr;'
);
assert.notStrictEqual(baseLayoutMutation, popup, '通常時の2列宣言を仮想的に変更する');
assert.throws(
    () => assertPreviewLayout(baseLayoutMutation),
    /基準幅ではプレビューを左右2列にする/
);

const mediaStart = popup.indexOf('@media');
const responsiveLayoutMutation = popup.slice(0, mediaStart) + popup.slice(mediaStart).replace(
    /\s*grid-template-columns:\s*1fr\s*;/,
    ''
);
assert.notStrictEqual(responsiveLayoutMutation, popup, '狭幅時の1列宣言を仮想的に削除する');
assert.throws(
    () => assertPreviewLayout(responsiveLayoutMutation),
    /600px 以下ではプレビューを縦1列にする/
);

const converterIndex = popup.indexOf('<script src="converter.js"></script>');
const controllerIndex = popup.indexOf('<script src="popup-controller.js"></script>');
const popupIndex = popup.indexOf('<script src="popup.js"></script>');
assert.ok(converterIndex >= 0, '変換器のスクリプトを読み込む');
assert.ok(controllerIndex >= 0, 'コントローラーのスクリプトを読み込む');
assert.ok(popupIndex >= 0, '起動処理のスクリプトを読み込む');
assert.ok(converterIndex < controllerIndex, '変換器をコントローラーより先に読み込む');
assert.ok(controllerIndex < popupIndex, 'コントローラーを起動処理より先に読み込む');

console.log('All popup markup tests passed.');
```

- [ ] **ステップ2: ビューとマークアップのテストが想定どおり失敗することを確認する**

実行:

```bash
node tests/test-popup-view.js
node tests/test-popup-markup.js
```

期待結果: `test-popup-view.js` は現在の `popup.js` がブラウザの `document` を直接参照するため `ReferenceError: document is not defined`、`test-popup-markup.js` は開始画面が残っているというアサーションで、それぞれ終了コード1になる。

- [ ] **ステップ3: 新しいポップアップマークアップを実装する**

`src/popup.html` を次の内容へ置き換えます。

```html
<!DOCTYPE html>
<html lang="ja">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Markdown to Backlog</title>
    <style>
        * {
            box-sizing: border-box;
        }

        [hidden] {
            display: none !important;
        }

        body {
            width: 680px;
            max-width: 100vw;
            margin: 0;
            padding: 20px;
            color: #333;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }

        .header {
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid #e0e0e0;
            text-align: center;
        }

        .header h1 {
            margin: 0;
            font-size: 16px;
        }

        .state-message {
            padding: 32px 16px;
            text-align: center;
        }

        .preview-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 12px;
        }

        .preview-column {
            min-width: 0;
        }

        .preview-column label {
            display: block;
            margin-bottom: 6px;
            font-size: 12px;
            font-weight: 600;
        }

        .preview-text {
            width: 100%;
            min-height: 260px;
            max-height: 360px;
            padding: 10px;
            overflow: auto;
            resize: none;
            border: 1px solid #cfd8dc;
            border-radius: 6px;
            background: #f7f8fa;
            color: #263238;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 12px;
            line-height: 1.5;
            white-space: pre;
        }

        .primary-button,
        .secondary-button {
            width: 100%;
            margin-top: 12px;
            padding: 10px 16px;
            border: none;
            border-radius: 7px;
            cursor: pointer;
            font-size: 13px;
        }

        .primary-button {
            background: #007cba;
            color: #fff;
        }

        .primary-button:hover {
            background: #005a8a;
        }

        .primary-button:disabled {
            cursor: wait;
            background: #9eabb2;
        }

        .secondary-button {
            background: #e9edf0;
            color: #333;
        }

        .error-message {
            margin: 12px 0 0;
            color: #b00020;
            font-size: 12px;
            white-space: pre-line;
        }

        .copy-note {
            margin: 8px 0 0;
            color: #666;
            font-size: 11px;
            text-align: center;
        }

        .success-mark {
            margin: 0 0 8px;
            color: #1b7f3a;
            font-weight: 600;
        }

        @media (max-width: 600px) {
            body {
                width: auto;
            }

            .preview-grid {
                grid-template-columns: 1fr;
            }

            .preview-text {
                min-height: 180px;
            }
        }
    </style>
</head>
<body>
    <header class="header">
        <h1>📝 Markdown → Backlog</h1>
    </header>

    <main>
        <section id="loading-state" class="state-message" role="status" aria-live="polite">
            読み込み・変換中...
        </section>

        <section id="preview-state" hidden>
            <div class="preview-grid">
                <div class="preview-column">
                    <label for="source-preview">変換前</label>
                    <textarea id="source-preview" class="preview-text" readonly></textarea>
                </div>
                <div class="preview-column">
                    <label for="converted-preview">変換後</label>
                    <textarea id="converted-preview" class="preview-text" readonly></textarea>
                </div>
            </div>
            <p id="copy-error" class="error-message" role="alert" hidden></p>
            <button id="copy-button" class="primary-button" type="button">変換結果をコピー</button>
            <p class="copy-note">コピーするまでクリップボードは変更されません</p>
        </section>

        <section id="error-state" class="state-message" role="alert" aria-live="assertive" hidden>
            <p id="error-message" class="error-message"></p>
            <button id="retry-button" class="primary-button" type="button">再試行</button>
        </section>

        <section id="success-state" class="state-message" role="status" aria-live="polite" hidden>
            <p class="success-mark">✓ コピーしました</p>
            <p>Backlogへそのまま貼り付けできます</p>
            <button id="back-button" class="secondary-button" type="button">プレビューに戻る</button>
        </section>
    </main>

    <script src="converter.js"></script>
    <script src="popup-controller.js"></script>
    <script src="popup.js"></script>
</body>
</html>
```

- [ ] **ステップ4: DOMビューとブラウザ起動処理を実装する**

`src/popup.js` を次の内容へ置き換えます。

```javascript
class PopupView {
    constructor(documentRef) {
        this.states = {
            loading: documentRef.getElementById('loading-state'),
            preview: documentRef.getElementById('preview-state'),
            error: documentRef.getElementById('error-state'),
            success: documentRef.getElementById('success-state')
        };
        this.sourcePreview = documentRef.getElementById('source-preview');
        this.convertedPreview = documentRef.getElementById('converted-preview');
        this.copyButton = documentRef.getElementById('copy-button');
        this.copyError = documentRef.getElementById('copy-error');
        this.errorMessage = documentRef.getElementById('error-message');
        this.retryButton = documentRef.getElementById('retry-button');
        this.backButton = documentRef.getElementById('back-button');
        this.sourcePreview.readOnly = true;
        this.convertedPreview.readOnly = true;
    }

    bindActions({ onCopy, onRetryLoad, onBack }) {
        this.copyButton.addEventListener('click', onCopy);
        this.retryButton.addEventListener('click', onRetryLoad);
        this.backButton.addEventListener('click', onBack);
    }

    showState(stateName) {
        Object.values(this.states).forEach((state) => {
            state.hidden = true;
        });
        this.states[stateName].hidden = false;
    }

    showLoading() {
        this.showState('loading');
    }

    showPreview(sourceText, convertedText) {
        this.sourcePreview.value = sourceText;
        this.convertedPreview.value = convertedText;
        this.copyError.textContent = '';
        this.copyError.hidden = true;
        this.copyButton.disabled = false;
        this.copyButton.textContent = '変換結果をコピー';
        this.showState('preview');
    }

    showLoadError(message, retryLabel) {
        this.errorMessage.textContent = message;
        this.retryButton.textContent = retryLabel;
        this.showState('error');
    }

    setCopying(isCopying) {
        this.copyButton.disabled = isCopying;
        if (isCopying) {
            this.copyButton.textContent = 'コピー中...';
        } else if (this.copyButton.textContent === 'コピー中...') {
            this.copyButton.textContent = '変換結果をコピー';
        }
    }

    showCopyError(message) {
        this.copyError.textContent = message;
        this.copyError.hidden = false;
        this.copyButton.textContent = 'コピーを再試行';
        this.showState('preview');
    }

    showSuccess() {
        this.showState('success');
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = PopupView;
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        const view = new PopupView(document);
        const controller = new PopupController({
            converter: new MarkdownToBacklogConverter(),
            clipboard: navigator.clipboard,
            view
        });

        view.bindActions({
            onBack: () => controller.returnToPreview(),
            onCopy: () => controller.copyConvertedText(),
            onRetryLoad: () => controller.loadPreview()
        });
        controller.start();
    });
}
```

- [ ] **ステップ5: ビュー、マークアップ、コントローラーのテストが成功することを確認する**

実行:

```bash
node tests/test-popup-view.js
node tests/test-popup-markup.js
node tests/test-popup-controller.js
```

期待結果: ビュー4件、マークアップ1スイート、コントローラー9件がすべて成功し、各コマンドが終了コード0になる。

- [ ] **ステップ6: タスク3をコミットする**

```bash
git add src/popup.html src/popup.js tests/test-popup-view.js tests/test-popup-markup.js
git commit -m 'Build read-only preview popup'
```

---

### Task 4: 利用者向けドキュメントと全体検証

**ファイル:**

- 変更: `README.md`
- 変更: `docs/STORE_LISTING.md`
- 参照: `docs/superpowers/specs/2026-07-11-instant-preview-design.md`
- 参照: `sample_data/sample.md`

**インターフェース:**

- 入力: タスク3で確定したUI文言と操作順。
- 出力: README、ストア掲載文、スクリーンショット説明が同じ操作を案内する。
- リリース用 zip と `manifest.json` はこのタスクでは変更しない。zip はリリース準備時に現行の `src/` から再作成する。

- [ ] **ステップ1: README の機能一覧と利用手順を更新する**

`README.md` の機能一覧を次の内容へ置き換えます。

```markdown
## 機能

- ポップアップを開くと、クリップボードのMarkdownを即時変換
- 変換前のMarkdownと変換後のBacklog記法を左右で比較
- 内容を確認してから、変換結果だけをクリップボードへコピー
- 外部通信や履歴保存を行わないローカル処理
```

`README.md` の使い方と「元に戻す場合」を、次の内容へ置き換えます。

```markdown
## 使い方

1. ChatGPT等でMarkdownテキストをコピー（Ctrl+C）
2. ブラウザ拡張のアイコンをクリック
3. 左側の変換前と右側の変換後を確認
4. 「変換結果をコピー」をクリック
5. Backlogで貼り付け（Ctrl+V）

### クリップボードの扱い

プレビューを表示した時点では、クリップボードの内容を変更しません。「変換結果をコピー」をクリックしたときだけ、画面に表示しているBacklog記法をクリップボードへ書き込みます。
```

- [ ] **ステップ2: Chrome Web Store の日本語掲載文を更新する**

`docs/STORE_LISTING.md` の日本語版「主な機能」と「使い方」を次の内容へ置き換えます。

```markdown
**主な機能**
✅ ポップアップを開くと即時変換
✅ MarkdownとBacklog記法を左右で比較
✅ 確認後に変換結果だけをコピー
✅ プライバシー重視（外部通信なし）

**使い方**
1. Markdownテキストをコピー
2. 拡張機能アイコンをクリック
3. 変換前と変換後を確認
4. 「変換結果をコピー」をクリック
5. Backlogに貼り付け
```

- [ ] **ステップ3: Chrome Web Store の英語掲載文とスクリーンショット説明を更新する**

英語版「Key Features」と「How to Use」を次の内容へ置き換えます。

```markdown
**Key Features**
✅ Instant preview when the popup opens
✅ Side-by-side Markdown and Backlog comparison
✅ Explicit copy after reviewing the result
✅ Privacy-focused (no external connections)

**How to Use**
1. Copy Markdown text
2. Click the extension icon
3. Review the source and converted result
4. Click "Copy Converted Text"
5. Paste into Backlog
```

「スクリーンショット用の説明」を次の内容へ置き換えます。

```markdown
## スクリーンショット用の説明

1. **左右比較プレビュー**: Markdownの原文とBacklog記法の変換結果を同時に確認
2. **コピー完了画面**: 変換結果をクリップボードへコピーした状態
3. **使用例**: ChatGPTの出力を確認してBacklogへ貼り付ける例
4. **対応記法一覧**: 変換に対応するMarkdown記法の一覧
```

- [ ] **ステップ4: 古い操作説明が残っていないことを確認する**

実行:

```bash
rg -n '変換実行|元に戻す|ワンクリックで変換|One-click conversion' README.md docs/STORE_LISTING.md
```

期待結果: 該当なしで、`rg` の終了コードは1になる。

- [ ] **ステップ5: 自動テストと差分検査をすべて実行する**

実行:

```bash
node tests/test-popup-controller.js
node tests/test-popup-view.js
node tests/test-popup-markup.js
node tests/test-backlog-compliance.js
node tests/test-lang-support.js
node tests/test-manifest-validation.js
node -e "const assert=require('assert');const manifest=require('./src/manifest.json');assert.deepStrictEqual(manifest.permissions,['clipboardRead','clipboardWrite']);console.log('PASS: clipboard permissions unchanged');"
git diff e95929d -- src/converter.js src/manifest.json
git diff --check
```

期待結果:

- コントローラー9件とビュー4件がすべて `PASS:` になる。
- マークアップ、Backlog記法準拠、言語対応、マニフェスト検証が終了コード0になる。
- 権限検証に `PASS: clipboard permissions unchanged` と表示される。
- `git diff e95929d -- src/converter.js src/manifest.json` が出力なし、終了コード0になる。
- `git diff --check` が出力なし、終了コード0になる。

- [ ] **ステップ6: Chromeで手動検証する**

1. `chrome://extensions/` でデベロッパーモードを有効にし、`src/` を読み込み直す。
2. `sample_data/sample.md` の内容をクリップボードへコピーする。
3. 拡張機能を開き、開始ボタンなしで左右プレビューが表示されることを確認する。
4. コピー前に別のテキストエディターへ貼り付け、元のMarkdownが残っていることを確認する。
5. **変換結果をコピー** を選択し、変換後のBacklog記法を貼り付けられることを確認する。
6. **プレビューに戻る** で同じ原文と変換結果が表示されることを確認する。
7. 空のクリップボードで **再読み込み** が表示されることを確認する。
8. 長文で左右の欄が個別にスクロールでき、コンソールに警告やエラーがないことを確認する。

期待結果: 8項目すべてを確認できる。結果はプルリクエストの説明へ記載し、リポジトリへ一時ファイルを追加しない。

- [ ] **ステップ7: タスク4をコミットする**

```bash
git add README.md docs/STORE_LISTING.md
git commit -m 'Document instant preview workflow'
```

---

## 完了条件

- タスク1〜4の各テストが、失敗から成功へ変わることを確認している。
- `src/converter.js` と `src/manifest.json` に差分がない。
- ポップアップを開くだけで左右プレビューが表示される。
- コピー前のクリップボード内容が維持される。
- コピー、コピー再試行、プレビュー復帰が同じ `convertedText` を使用する。
- README とストア掲載文が、新しい操作順と一致する。
- 全自動テスト、`git diff --check`、Chrome手動検証が成功する。
