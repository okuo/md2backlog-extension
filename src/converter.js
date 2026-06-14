class MarkdownToBacklogConverter {
    constructor() {
        this.originalText = '';
        this.checkLists = [];
        this.tokenPrefix = '';
    }

    convert(markdownText) {
        this.originalText = markdownText;
        
        if (!markdownText || markdownText.trim() === '') {
            throw new Error('テキストが空です');
        }

        let converted = markdownText;
        this.tokenPrefix = this.createTokenPrefix(markdownText);
        this.codeBlocks = [];
        this.backlogCodeBlocks = [];
        this.indentedCodeBlocks = [];
        this.inlineCodes = [];
        this.escapedMarkdownChars = [];
        this.checkLists = [];

        // 1. コードブロック（``` / ~~~）を一時的に置換して保護
        converted = this.protectCodeBlocks(converted);

        // 2. Backlogコードマクロ（{code}）を一時的に置換して保護
        converted = this.protectBacklogCodeBlocks(converted);

        // 3. インデントコードを一時的に置換して保護
        converted = this.protectIndentedCodeBlocks(converted);

        // 4. インラインコード（`code`）を一時的に置換して保護
        converted = this.protectInlineCodes(converted);

        // 5. エスケープされたMarkdown記号を一時的に置換して保護
        converted = this.protectEscapedMarkdownChars(converted);

        // 6. 太字+斜体（***text*** → '''''text'''''）を最初に処理
        converted = this.convertBoldItalic(converted);

        // 7. 太字（**text** → ''text''）
        converted = this.convertBold(converted);

        // 8. 斜体（*text* → '''text'''）
        converted = this.convertItalic(converted);

        // 9. 打ち消し（~~text~~ → %%text%%）
        converted = this.convertStrikethrough(converted);

        // 10. 下線（<u>text</u> → &text&）
        converted = this.convertUnderline(converted);

        // 11. 色付きテキスト（<span style="color:red">text</span> → &color(red){text}）
        converted = this.convertColoredText(converted);

        // 12. 画像（![alt](url) → #image(url)）※リンクより先に処理
        converted = this.convertImages(converted);

        // 13. リンク（[text](url) → [[text:url]]）
        converted = this.convertLinks(converted);

        // 14. 自動リンク（<https://url> → [[url]]）
        converted = this.convertAutoLinks(converted);

        // 15. チェックリストを保護（リスト変換で壊れないように）
        converted = this.protectCheckLists(converted);

        // 16. リスト（-, * → -）
        converted = this.convertUnorderedLists(converted);

        // 17. 番号リスト（1. → +）
        converted = this.convertOrderedLists(converted);

        // 18. チェックリストを復元
        converted = this.restoreCheckLists(converted);

        // 19. 見出し（# → *）をリスト変換の後に処理
        converted = this.convertHeadings(converted);

        // 20. 引用ブロック（> > text → >> text）ネスト対応
        converted = this.convertQuotes(converted);

        // 21. Setext見出し（text + ===/--- → */**）を変換
        converted = this.convertSetextHeadings(converted);

        // 22. 水平線（--- → ----）
        converted = this.convertHorizontalRules(converted);

        // 23. テーブル（Markdown → Backlog）
        converted = this.convertTables(converted);

        // 24. 不要な空改行を削除
        converted = this.removeExcessiveBlankLines(converted);

        // 25. 保護したコードを復元
        converted = this.restoreEscapedMarkdownChars(converted);
        converted = this.restoreInlineCodes(converted);
        converted = this.restoreIndentedCodeBlocks(converted);
        converted = this.restoreBacklogCodeBlocks(converted);
        converted = this.restoreCodeBlocks(converted);

        return converted;
    }

    createTokenPrefix(text) {
        let index = 0;
        let prefix = '';

        do {
            prefix = `@@MD2BACKLOGPROTECTED${index}:`;
            index++;
        } while (text.includes(prefix));

        return prefix;
    }

    createToken(type, index) {
        return `${this.tokenPrefix}${type}:${index}@@`;
    }

    restoreProtectedTokens(text, type, values) {
        const pattern = new RegExp(`${this.escapeRegExp(this.tokenPrefix)}${this.escapeRegExp(type)}:(\\d+)@@`, 'g');
        return text.replace(pattern, (match, index) => {
            return values[parseInt(index)] ?? match;
        });
    }

    escapeRegExp(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    protectCodeBlocks(text) {
        // Backlogがサポートする言語のマッピング
        const supportedLangs = {
            'java': 'java',
            'cs': 'cs',
            'csharp': 'cs',
            'c#': 'cs'
        };

        return text.replace(/^(`{3,}|~{3,})([^\r\n]*)\r?\n([\s\S]*?)^\1[ \t]*$/gm, (match, fence, infoString, code) => {
            const index = this.codeBlocks.length;
            const lang = infoString.trim().split(/\s+/)[0];
            const mappedLang = lang ? supportedLangs[lang.toLowerCase()] : null;
            const langAttr = mappedLang ? `:${mappedLang}` : '';
            const normalizedCode = code.replace(/\r\n/g, '\n').replace(/\n$/, '');
            this.codeBlocks.push(`{code${langAttr}}\n${normalizedCode}\n{/code}`);
            return this.createToken('CODE_BLOCK', index);
        });
    }

    protectBacklogCodeBlocks(text) {
        return text.replace(/\{code(?::[^}\r\n]+)?\}[\s\S]*?\{\/code\}/gi, (match) => {
            const index = this.backlogCodeBlocks.length;
            this.backlogCodeBlocks.push(match);
            return this.createToken('BACKLOG_CODE_BLOCK', index);
        });
    }

    protectIndentedCodeBlocks(text) {
        const lines = text.split('\n');
        const result = [];
        let i = 0;

        while (i < lines.length) {
            if (!this.isIndentedCodeLine(lines[i])) {
                result.push(lines[i]);
                i++;
                continue;
            }

            const block = [];

            while (i < lines.length) {
                if (this.isIndentedCodeLine(lines[i])) {
                    block.push(this.stripCodeIndent(lines[i]));
                    i++;
                    continue;
                }

                if (lines[i].trim() === '' && i + 1 < lines.length && this.isIndentedCodeLine(lines[i + 1])) {
                    block.push('');
                    i++;
                    continue;
                }

                break;
            }

            const index = this.indentedCodeBlocks.length;
            this.indentedCodeBlocks.push(`{code}\n${block.join('\n')}\n{/code}`);
            result.push(this.createToken('INDENTED_CODE_BLOCK', index));
        }

        return result.join('\n');
    }

    isIndentedCodeLine(line) {
        if (!/^(?: {4}|\t)/.test(line)) {
            return false;
        }

        const content = this.stripCodeIndent(line);
        return !/^(?:[\*\-+]\s+|\d+\.\s+)/.test(content);
    }

    stripCodeIndent(line) {
        return line.startsWith('\t') ? line.slice(1) : line.slice(4);
    }

    protectInlineCodes(text) {
        return text.replace(/`([^`]+)`/g, (match, code) => {
            const index = this.inlineCodes.length;
            this.inlineCodes.push(`{code}${code}{/code}`);
            return this.createToken('INLINE_CODE', index);
        });
    }

    protectEscapedMarkdownChars(text) {
        return text.replace(/\\([*_~[\]()])/g, (match, char) => {
            const index = this.escapedMarkdownChars.length;
            this.escapedMarkdownChars.push(char);
            return this.createToken('ESCAPED_MARKDOWN_CHAR', index);
        });
    }

    restoreCodeBlocks(text) {
        return this.restoreProtectedTokens(text, 'CODE_BLOCK', this.codeBlocks);
    }

    restoreBacklogCodeBlocks(text) {
        return this.restoreProtectedTokens(text, 'BACKLOG_CODE_BLOCK', this.backlogCodeBlocks);
    }

    restoreIndentedCodeBlocks(text) {
        return this.restoreProtectedTokens(text, 'INDENTED_CODE_BLOCK', this.indentedCodeBlocks);
    }

    restoreInlineCodes(text) {
        return this.restoreProtectedTokens(text, 'INLINE_CODE', this.inlineCodes);
    }

    restoreEscapedMarkdownChars(text) {
        return this.restoreProtectedTokens(text, 'ESCAPED_MARKDOWN_CHAR', this.escapedMarkdownChars);
    }

    removeExcessiveBlankLines(text) {
        // 全ての空行を削除（1行以上の連続する空行を0行に）
        return text.replace(/\n\s*\n(\s*\n)*/g, '\n');
    }

    convertHeadings(text) {
        // # → *
        return text.replace(/^(#{1,6})\s+(.+)$/gm, (match, hashes, content) => {
            const level = hashes.length;
            return '*'.repeat(level) + ' ' + content;
        });
    }

    convertSetextHeadings(text) {
        return text.replace(/^([^\r\n|>][^\r\n]*)\r?\n([=-]{2,})[ \t]*$/gm, (match, content, underline) => {
            const level = underline[0] === '=' ? 1 : 2;
            return '*'.repeat(level) + ' ' + content.trim();
        });
    }

    convertBoldItalic(text) {
        // ***text*** / ___text___ → '''''text'''''（太字+斜体）
        return text
            .replace(/\*\*\*([^*\r\n]+)\*\*\*/g, "'''''$1'''''")
            .replace(/___([^_\r\n]+)___/g, "'''''$1'''''");
    }

    convertBold(text) {
        // **text** / __text__ → ''text''（Backlog記法では太字は''）
        return text
            .replace(/\*\*([^*\r\n]+)\*\*/g, "''$1''")
            .replace(/__([^_\r\n]+)__/g, "''$1''");
    }

    convertItalic(text) {
        // *text* / _text_ → '''text'''（Backlog記法では斜体は'''）
        return text
            .replace(/(?<!\*)\*([^*\r\n]+)\*(?!\*)/g, "'''$1'''")
            .replace(/(^|[^\w_])_([^_\r\n]+)_($|[^\w_])/g, "$1'''$2'''$3");
    }

    convertUnderline(text) {
        // <u>text</u> → &text&（Backlog記法の下線）
        return text.replace(/<u>([^<]+)<\/u>/gi, '&$1&');
    }

    convertColoredText(text) {
        // <span style="color:red">text</span> → &color(red){text}
        // <span style="color: #ff0000">text</span> → &color(#ff0000){text}
        return text.replace(/<span\s+style=["']color:\s*([^"';\s]+)[^"']*["']>([^<]+)<\/span>/gi,
            '&color($1){$2}');
    }

    convertAutoLinks(text) {
        // <https://url> → [[url]]
        // <http://url> → [[url]]
        return text.replace(/<(https?:\/\/[^>]+)>/g, '[[$1]]');
    }

    convertStrikethrough(text) {
        // ~~text~~ → %%text%%
        return text.replace(/~~([^~]+)~~/g, '%%$1%%');
    }

    convertLinks(text) {
        // [text](url) → [[text:url]]
        return this.convertBracketLinks(text, false);
    }

    convertUnorderedLists(text) {
        // ネストを考慮した箇条書き変換
        // - item → -
        //   - nested → --
        //     - deep → ---
        return text.replace(/^([ \t]*)([\*\-])\s+(.+)$/gm, (match, indent, bullet, content) => {
            if (bullet === '*' && indent.length === 0) {
                return match;
            }

            // インデントの深さを計算（2スペースまたは1タブ = 1レベル）
            const spaces = indent.replace(/\t/g, '  ').length;
            const level = Math.floor(spaces / 2) + 1;
            return '-'.repeat(level) + ' ' + content;
        });
    }

    convertOrderedLists(text) {
        // ネストを考慮した番号リスト変換
        // 1. item → +
        //    1. nested → ++
        return text.replace(/^([ \t]*)\d+\.\s+(.+)$/gm, (match, indent, content) => {
            // インデントの深さを計算（3スペースまたは1タブ = 1レベル）
            const spaces = indent.replace(/\t/g, '   ').length;
            const level = Math.floor(spaces / 3) + 1;
            return '+'.repeat(level) + ' ' + content;
        });
    }

    protectCheckLists(text) {
        // チェックリストを一時的に保護（リスト変換で壊れないように）
        // - [ ] item, - [x] item, - [X] item
        return text.replace(/^([ \t]*)[\*\-]\s+\[([ xX])\]\s+(.+)$/gm, (match, indent, check, content) => {
            const index = this.checkLists.length;
            const spaces = indent.replace(/\t/g, '  ').length;
            const level = Math.floor(spaces / 2) + 1;
            this.checkLists.push({ level, check, content });
            return `__CHECKLIST_${index}__`;
        });
    }

    restoreCheckLists(text) {
        return text.replace(/__CHECKLIST_(\d+)__/g, (match, index) => {
            const item = this.checkLists[parseInt(index)];
            return `${'-'.repeat(item.level)} [${item.check}] ${item.content}`;
        });
    }

    convertQuotes(text) {
        // 引用のネストを正規化
        // > > text → >> text
        // > > > text → >>> text
        return text.replace(/^(>[ \t>]*)[ \t]*/gm, (match) => {
            // > の数をカウントして連続した > に変換
            const count = (match.match(/>/g) || []).length;
            return '>'.repeat(count) + ' ';
        });
    }

    convertHorizontalRules(text) {
        // --- または *** → ----
        return text.replace(/^(?:---+|\*\*\*+)$/gm, '----');
    }

    convertTables(text) {
        // Markdownテーブルを検出して変換
        const lines = text.split('\n');
        const result = [];
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];

            // テーブル行かどうかをチェック（|で始まり|で終わる）
            if (this.isTableRow(line)) {
                const tableLines = [];

                // 連続するテーブル行を収集
                while (i < lines.length && this.isTableRow(lines[i])) {
                    tableLines.push(lines[i]);
                    i++;
                }

                // テーブルを変換
                const convertedTable = this.convertTableBlock(tableLines);
                result.push(...convertedTable);
            } else {
                result.push(line);
                i++;
            }
        }

        return result.join('\n');
    }

    isTableRow(line) {
        if (!line) return false;
        const trimmed = line.trim();
        return trimmed.startsWith('|') && trimmed.endsWith('|');
    }

    isSeparatorRow(line) {
        // |---|---| のような区切り行を検出
        return /^\|[\s\-:|]+\|$/.test(line.trim());
    }

    convertTableBlock(tableLines) {
        if (tableLines.length === 0) return [];
        if (tableLines.length < 2 || !this.isSeparatorRow(tableLines[1])) {
            return tableLines;
        }

        const result = [];
        let isFirstDataRow = true;

        for (let i = 0; i < tableLines.length; i++) {
            const line = tableLines[i];

            // 区切り行（|---|---|）はスキップ
            if (this.isSeparatorRow(line)) {
                continue;
            }

            // セルを抽出してBacklog形式に変換
            const cells = this.extractTableCells(line);
            let backlogRow = '|' + cells.join('|') + '|';

            // 最初のデータ行（ヘッダー）には h を付ける
            if (isFirstDataRow) {
                backlogRow += 'h';
                isFirstDataRow = false;
            }

            result.push(backlogRow);
        }

        return result;
    }

    extractTableCells(line) {
        // |cell1|cell2| → ['cell1', 'cell2']
        const trimmed = line.trim();
        // 先頭と末尾の | を除去して分割
        const inner = trimmed.slice(1, -1);
        return this.splitUnescapedPipes(inner).map(cell => cell.trim().replace(/\\\|/g, '|'));
    }

    convertImages(text) {
        // ![alt](url) → #image(url)
        return this.convertBracketLinks(text, true);
    }

    convertBracketLinks(text, imageOnly) {
        let result = '';
        let i = 0;

        while (i < text.length) {
            const imageStart = text[i] === '!' && text[i + 1] === '[';
            const linkStart = text[i] === '[' && text[i - 1] !== '!';

            if ((imageOnly && !imageStart) || (!imageOnly && !linkStart)) {
                result += text[i];
                i++;
                continue;
            }

            const labelStart = imageStart ? i + 1 : i;
            const labelEnd = this.findClosingBracket(text, labelStart);

            if (labelEnd === -1 || text[labelEnd + 1] !== '(') {
                result += text[i];
                i++;
                continue;
            }

            const destinationEnd = this.findClosingParenthesis(text, labelEnd + 1);

            if (destinationEnd === -1) {
                result += text[i];
                i++;
                continue;
            }

            const label = text.slice(labelStart + 1, labelEnd);
            const destination = text.slice(labelEnd + 2, destinationEnd);
            const url = this.extractLinkUrl(destination);

            result += imageOnly ? `#image(${url})` : `[[${label}:${url}]]`;
            i = destinationEnd + 1;
        }

        return result;
    }

    findClosingBracket(text, openIndex) {
        for (let i = openIndex + 1; i < text.length; i++) {
            if (text[i] === '\\') {
                i++;
                continue;
            }

            if (text[i] === ']') {
                return i;
            }
        }

        return -1;
    }

    findClosingParenthesis(text, openIndex) {
        let depth = 0;

        for (let i = openIndex + 1; i < text.length; i++) {
            if (text[i] === '\\') {
                i++;
                continue;
            }

            if (text[i] === '(') {
                depth++;
                continue;
            }

            if (text[i] === ')') {
                if (depth === 0) {
                    return i;
                }

                depth--;
            }
        }

        return -1;
    }

    extractLinkUrl(destination) {
        const trimmed = destination.trim();

        if (trimmed.startsWith('<')) {
            const closeIndex = trimmed.indexOf('>');
            if (closeIndex !== -1) {
                return trimmed.slice(1, closeIndex);
            }
        }

        for (let i = 0; i < trimmed.length; i++) {
            if (/\s/.test(trimmed[i])) {
                return trimmed.slice(0, i);
            }
        }

        return trimmed;
    }

    splitUnescapedPipes(text) {
        const cells = [];
        let current = '';

        for (let i = 0; i < text.length; i++) {
            if (text[i] === '\\') {
                current += text[i];
                if (i + 1 < text.length) {
                    current += text[i + 1];
                    i++;
                }
                continue;
            }

            if (text[i] === '|') {
                cells.push(current);
                current = '';
                continue;
            }

            current += text[i];
        }

        cells.push(current);
        return cells;
    }

    getOriginalText() {
        return this.originalText;
    }
}

// グローバルに公開（popup.jsから使用するため）
if (typeof window !== 'undefined') {
    window.MarkdownToBacklogConverter = MarkdownToBacklogConverter;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = MarkdownToBacklogConverter;
}
