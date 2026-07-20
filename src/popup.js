class PopupView {
    constructor(documentRef) {
        this.states = {
            loading: documentRef.getElementById('loading-state'),
            preview: documentRef.getElementById('preview-state'),
            error: documentRef.getElementById('error-state'),
            success: documentRef.getElementById('success-state')
        };
        this.sourcePreview = documentRef.getElementById('source-preview');
        this.convertedPreview = documentRef.getElementById('converted-preview');
        this.copyButton = documentRef.getElementById('copy-button');
        this.copyError = documentRef.getElementById('copy-error');
        this.errorMessage = documentRef.getElementById('error-message');
        this.retryButton = documentRef.getElementById('retry-button');
        this.backButton = documentRef.getElementById('back-button');
        this.sourcePreview.readOnly = true;
        this.convertedPreview.readOnly = true;
    }

    bindActions({ onCopy, onRetryLoad, onBack }) {
        this.copyButton.addEventListener('click', onCopy);
        this.retryButton.addEventListener('click', onRetryLoad);
        this.backButton.addEventListener('click', onBack);
    }

    showState(stateName) {
        Object.values(this.states).forEach((state) => {
            state.hidden = true;
        });
        this.states[stateName].hidden = false;
    }

    showLoading() {
        this.showState('loading');
    }

    showPreview(sourceText, convertedText) {
        this.sourcePreview.value = sourceText;
        this.convertedPreview.value = convertedText;
        this.copyError.textContent = '';
        this.copyError.hidden = true;
        this.copyButton.disabled = false;
        this.copyButton.textContent = '変換結果をコピー';
        this.showState('preview');
    }

    showLoadError(message, retryLabel) {
        this.errorMessage.textContent = message;
        this.retryButton.textContent = retryLabel;
        this.showState('error');
    }

    setCopying(isCopying) {
        this.copyButton.disabled = isCopying;
        if (isCopying) {
            this.copyButton.textContent = 'コピー中...';
        } else if (this.copyButton.textContent === 'コピー中...') {
            this.copyButton.textContent = '変換結果をコピー';
        }
    }

    showCopyError(message) {
        this.copyError.textContent = message;
        this.copyError.hidden = false;
        this.copyButton.textContent = 'コピーを再試行';
        this.showState('preview');
    }

    showSuccess() {
        this.showState('success');
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = PopupView;
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        const view = new PopupView(document);
        const controller = new PopupController({
            converter: new MarkdownToBacklogConverter(),
            clipboard: navigator.clipboard,
            view
        });

        view.bindActions({
            onBack: () => controller.returnToPreview(),
            onCopy: () => controller.copyConvertedText(),
            onRetryLoad: () => controller.loadPreview()
        });
        controller.start();
    });
}
