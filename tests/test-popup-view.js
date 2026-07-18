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
