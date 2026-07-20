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
}

main().catch(() => {
    process.exit(1);
});
