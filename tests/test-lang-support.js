// コードブロック言語サポートテスト
const assert = require('assert');
const MarkdownToBacklogConverter = require('../src/converter.js');

function convert(markdown) {
    const converter = new MarkdownToBacklogConverter();
    return converter.convert(markdown);
}

function test(description, lang, expectedOpening) {
    const fence = '`'.repeat(3);
    const markdown = `${fence}${lang}\nconsole.log('Hello');\n${fence}`;
    const expected = `${expectedOpening}\nconsole.log('Hello');\n{/code}`;

    assert.strictEqual(convert(markdown), expected);
    console.log(`PASS: ${description}`);
}

test('java は {code:java} に変換する', 'java', '{code:java}');
test('cs は {code:cs} に変換する', 'cs', '{code:cs}');
test('csharp は {code:cs} に変換する', 'csharp', '{code:cs}');
test('c# は {code:cs} に変換する', 'c#', '{code:cs}');
test('javascript は汎用コードブロックに変換する', 'javascript', '{code}');
test('python は汎用コードブロックに変換する', 'python', '{code}');
test('bash は汎用コードブロックに変換する', 'bash', '{code}');
test('言語指定なしは汎用コードブロックに変換する', '', '{code}');

console.log('All code language support tests passed.');
