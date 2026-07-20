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
