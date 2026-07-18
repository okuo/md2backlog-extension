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

const bodyRule = popup.match(/body\s*\{([^}]*)\}/);
assert.ok(bodyRule, 'body のスタイル定義を含める');
assert.match(bodyRule[1], /\bwidth:\s*680px\s*;/, 'ポップアップの基準幅を 680px に保つ');

const responsiveRule = popup.match(/@media\s*\(\s*max-width:\s*(\d+)px\s*\)/);
assert.ok(responsiveRule, '狭幅向けのレスポンシブ規則を含める');
assert.strictEqual(Number(responsiveRule[1]), 600, 'レスポンシブ閾値を基準幅より狭い 600px にする');

const converterIndex = popup.indexOf('<script src="converter.js"></script>');
const controllerIndex = popup.indexOf('<script src="popup-controller.js"></script>');
const popupIndex = popup.indexOf('<script src="popup.js"></script>');
assert.ok(converterIndex >= 0, '変換器のスクリプトを読み込む');
assert.ok(controllerIndex >= 0, 'コントローラーのスクリプトを読み込む');
assert.ok(popupIndex >= 0, '起動処理のスクリプトを読み込む');
assert.ok(converterIndex < controllerIndex, '変換器をコントローラーより先に読み込む');
assert.ok(controllerIndex < popupIndex, 'コントローラーを起動処理より先に読み込む');

console.log('All popup markup tests passed.');
