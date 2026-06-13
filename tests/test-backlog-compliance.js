// Backlog記法準拠テスト
const assert = require('assert');
const MarkdownToBacklogConverter = require('../src/converter.js');

function convert(markdown) {
    const converter = new MarkdownToBacklogConverter();
    return converter.convert(markdown);
}

function test(description, markdown, expected) {
    assert.strictEqual(convert(markdown), expected);
    console.log(`PASS: ${description}`);
}

const fence = '`'.repeat(3);
const tildeFence = '~'.repeat(3);

test(
    '見出しをBacklog記法に変換する',
    '# 見出し1\n## 見出し2\n### 見出し3',
    '* 見出し1\n** 見出し2\n*** 見出し3'
);

test(
    '太字・斜体・太字斜体をBacklog記法に変換する',
    '**太字**\n*斜体*\n***太字斜体***',
    "''太字''\n'''斜体'''\n'''''太字斜体'''''"
);

test(
    'アンダースコアの太字・斜体・太字斜体をBacklog記法に変換する',
    '__太字__\n_斜体_\n___太字斜体___',
    "''太字''\n'''斜体'''\n'''''太字斜体'''''"
);

test(
    '打ち消し線・下線・色付きテキストを変換する',
    '~~削除~~\n<u>下線</u>\n<span style="color:red">赤字</span>',
    '%%削除%%\n&下線&\n&color(red){赤字}'
);

test(
    'エスケープされた強調記号は変換せずリテラルとして保持する',
    '\\*not italic\\* and \\_not italic\\_ and \\~~not strike\\~~',
    '*not italic* and _not italic_ and ~~not strike~~'
);

test(
    'リンク・自動リンク・画像を変換する',
    '[リンク](https://example.com)\n<https://example.com>\n![代替](https://example.com/image.png)',
    '[[リンク:https://example.com]]\n[[https://example.com]]\n#image(https://example.com/image.png)'
);

test(
    'ネストした箇条書きと番号付きリストを変換する',
    '- 親\n  - 子\n    - 孫\n1. 親\n   1. 子',
    '- 親\n-- 子\n--- 孫\n+ 親\n++ 子'
);

test(
    '既存Backlogのレベル1見出しを箇条書きに変換しない',
    '* Backlog見出し\n  * Markdownのネストリスト',
    '* Backlog見出し\n-- Markdownのネストリスト'
);

test(
    '空行後のリストを誤ってネストしない',
    '# 見出し\n\n- リスト1\n\n- リスト2\n\n1. 番号1',
    '* 見出し\n- リスト1\n- リスト2\n+ 番号1'
);

test(
    'ネストしたチェックリストを変換する',
    '- [ ] 親\n  - [x] 子\n    - [X] 孫',
    '- [ ] 親\n-- [x] 子\n--- [X] 孫'
);

test(
    '引用と水平線を変換する',
    '> 引用\n> > ネスト\n---\n***',
    '> 引用\n>> ネスト\n----\n----'
);

test(
    'MarkdownテーブルをBacklogテーブルに変換する',
    '| A | B |\n|---|---|\n| 1 | 2 |',
    '|A|B|h\n|1|2|'
);

test(
    'テーブル内のエスケープされたパイプをセル分割しない',
    '| A | B |\n|---|---|\n| 1 | left \\| right |',
    '|A|B|h\n|1|left | right|'
);

test(
    'Markdownの区切り行がないパイプ行はテーブル変換しない',
    '| already | backlog |\n| row | row |',
    '| already | backlog |\n| row | row |'
);

test(
    'コードブロック内の空行を保持する',
    `${fence}\nconst a = 1;\n\nconst b = 2;\n${fence}`,
    '{code}\nconst a = 1;\n\nconst b = 2;\n{/code}'
);

test(
    '保護トークン風の文字列が入力に含まれても衝突しない',
    'literal __INLINE_CODE_0__ then `real`',
    'literal __INLINE_CODE_0__ then {code}real{/code}'
);

test(
    '既存Backlogのコードマクロ内を変換しない',
    '{code}\n**should not bold**\n{/code}',
    '{code}\n**should not bold**\n{/code}'
);

test(
    'インデントコードブロックを保護して変換する',
    '    const value = **not bold**;',
    '{code}\nconst value = **not bold**;\n{/code}'
);

test(
    'チルダのコードフェンスを保護して変換する',
    `${tildeFence}js\nconst value = '~~keep~~';\n${tildeFence}`,
    "{code}\nconst value = '~~keep~~';\n{/code}"
);

test(
    'Setext見出しをBacklog見出しに変換する',
    '見出し1\n===\n見出し2\n---',
    '* 見出し1\n** 見出し2'
);

test(
    'title付きリンクと括弧を含むURLを変換する',
    '[リンク](https://example.com/a_(b) "title")',
    '[[リンク:https://example.com/a_(b)]]'
);

test(
    '参照リンクは未変換のまま保持する',
    '[リンク][id]\n\n[id]: https://example.com',
    '[リンク][id]\n[id]: https://example.com'
);

console.log('All Backlog compliance tests passed.');
