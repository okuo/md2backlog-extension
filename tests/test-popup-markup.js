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

const converterIndex = popup.indexOf('<script src="converter.js"></script>');
const controllerIndex = popup.indexOf('<script src="popup-controller.js"></script>');
const popupIndex = popup.indexOf('<script src="popup.js"></script>');
assert.ok(converterIndex < controllerIndex, '変換器をコントローラーより先に読み込む');
assert.ok(controllerIndex < popupIndex, 'コントローラーを起動処理より先に読み込む');

console.log('All popup markup tests passed.');
