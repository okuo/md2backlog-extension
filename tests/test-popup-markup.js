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
