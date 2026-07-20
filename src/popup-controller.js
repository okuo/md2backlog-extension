const EMPTY_CLIPBOARD_MESSAGE = 'クリップボードが空です。テキストをコピーしてから再読み込みしてください。';
const READ_ERROR_MESSAGE = 'クリップボードの読み取りに失敗しました。ブラウザの権限を確認してください。';
const CONVERSION_ERROR_MESSAGE = '変換に失敗しました。もう一度お試しください。';
const WRITE_ERROR_MESSAGE = 'クリップボードへの書き込みに失敗しました。ブラウザの権限を確認してください。';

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
}

if (typeof window !== 'undefined') {
    window.PopupController = PopupController;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = PopupController;
}
