# Instant Preview Design

## Summary

Replace the current explicit conversion step with an immediate, read-only preview. When the user opens the extension popup, it reads the current clipboard text, converts it in memory, and displays the Markdown source and Backlog result side by side. The clipboard remains unchanged until the user selects **変換結果をコピー**.

## Goals

- Let users inspect the conversion result before overwriting the clipboard.
- Show the Markdown source and Backlog result at the same time.
- Preserve the existing local-only processing and clipboard permissions.
- Keep the conversion engine independent from popup rendering and clipboard operations.
- Provide clear recovery paths for empty input and clipboard failures.

## Non-goals

- Editing either preview pane.
- Persisting conversion history or popup state after the popup closes.
- Custom conversion rules or user preferences.
- Diff highlighting or a change summary.
- Adding external communication, analytics, or permissions.
- Changing Markdown-to-Backlog conversion rules.

## User Experience

### Popup startup

1. The popup opens and immediately shows **読み込み・変換中...**.
2. The controller reads the clipboard once.
3. It converts that clipboard snapshot in memory.
4. It displays the source on the left and the converted result on the right.

There is no separate start screen or conversion button. Reading and converting do not modify the clipboard.

### Preview

- The popup uses a wide, two-column layout sized for side-by-side comparison.
- Both panes are read-only and are labeled **変換前** and **変換後**.
- Each pane scrolls independently when the text exceeds the available height.
- The primary action is **変換結果をコピー**.
- The popup uses a target width of 680 px. At narrow widths, the panes stack vertically instead of causing horizontal overflow.

### Copy completion

1. The user selects **変換結果をコピー**.
2. The controller writes the converted snapshot currently shown in the preview.
3. The popup displays **コピーしました** and **Backlogへそのまま貼り付けできます**.
4. **プレビューに戻る** returns to the same source and converted snapshots without reading the clipboard again.

If the system clipboard changes after the preview appears, the copy action still writes the converted snapshot displayed in the popup. A new clipboard read occurs only when the popup is reopened or the user selects an explicit retry action after an input error.

## Components and Responsibilities

### `MarkdownToBacklogConverter`

- Continues to own Markdown-to-Backlog conversion.
- Receives source text and returns converted text.
- Does not access the DOM or clipboard.
- Requires no behavior change for this feature.

### `PopupController`

- Starts clipboard reading after `DOMContentLoaded`.
- Owns the in-memory source and converted snapshots for the popup session.
- Calls the converter exactly once for each successful clipboard read.
- Writes the converted snapshot only after the copy action.
- Maps clipboard and conversion failures to explicit UI states.

Clipboard access remains behind `readClipboard()` and `writeClipboard(text)` methods so controller behavior can be tested with substitutes.

### Popup view

- Renders one of four states: loading, preview, error, or copy success.
- Displays snapshots using read-only text controls that preserve whitespace.
- Keeps errors visible until the user retries or closes the popup.
- Does not contain conversion logic.

The view may remain in `popup.html` and `popup.js`; a new framework or build system is not required. UI rendering helpers should be small functions with one responsibility rather than a second application layer.

## State and Data Flow

```text
popup opens
    -> loading
    -> read clipboard
        -> empty/read failure -> input error -> retry -> loading
        -> source snapshot
            -> convert
                -> conversion failure -> conversion error -> retry -> loading
                -> converted snapshot -> preview
                    -> copy
                        -> write failure -> preview with copy error -> retry copy
                        -> success -> copy success -> return to preview
```

The popup stores only two session values:

- `sourceText`: the successful clipboard read.
- `convertedText`: the converter result derived from `sourceText`.

Both values are discarded when the popup closes. No browser storage API is used.

## Error Handling

### Empty clipboard

- Message: **クリップボードが空です。テキストをコピーしてから再読み込みしてください。**
- Action: **再読み込み**.
- The action performs a fresh clipboard read and conversion attempt.

### Clipboard read failure

- Message: **クリップボードの読み取りに失敗しました。ブラウザの権限を確認してください。**
- Action: **再試行**.
- The clipboard remains unchanged.

### Conversion failure

- Message: **変換に失敗しました。もう一度お試しください。**
- Action: **再試行**.
- The retry performs a fresh clipboard read before conversion so the UI cannot use an outdated or incomplete snapshot.

### Clipboard write failure

- Message: **クリップボードへの書き込みに失敗しました。ブラウザの権限を確認してください。**
- Action: **コピーを再試行**.
- The preview remains visible and the retry writes the same displayed `convertedText` without reconverting or rereading.

Errors are not automatically dismissed. This prevents a recovery action from disappearing before the user can select it.

## Accessibility and Layout

- Use explicit labels associated with both read-only text controls.
- Preserve native keyboard navigation and visible focus indicators.
- Keep one primary action per state.
- Announce loading, error, and copy-success messages using an appropriate live region.
- Do not rely on color alone for loading, errors, or success.
- Permit vertical scrolling inside each preview pane while keeping the copy action visible.
- Stack preview panes vertically on narrow layouts.

## Testing

### Automated popup behavior tests

Add focused tests for the popup controller with stubbed clipboard and converter dependencies:

1. Startup reads the clipboard, converts once, and renders both snapshots.
2. Startup does not write to the clipboard.
3. Copy writes exactly the converted snapshot shown in the preview.
4. Returning from copy success preserves both snapshots and does not reread.
5. Empty clipboard renders the input error and retry performs a fresh read.
6. Clipboard read failure renders its error and leaves the clipboard unchanged.
7. Conversion failure renders its error and retry performs a fresh read.
8. Clipboard write failure keeps the preview and retry writes the same converted snapshot.

### Existing regression tests

Run all existing converter, Backlog compliance, language support, and manifest validation tests. The feature must not change converter output or add manifest permissions.

### Manual Chrome verification

1. Load `src/` as an unpacked Chrome extension.
2. Copy representative Markdown, then open the popup.
3. Confirm the two-column preview appears without a start action.
4. Confirm the clipboard still contains the original Markdown before copying.
5. Select **変換結果をコピー** and paste into Backlog or a text editor.
6. Confirm long source and result text scroll independently.
7. Exercise empty input, retry, and copy failure where practical.
8. Confirm the extension developer console contains no warnings or errors.

## Documentation and Release Impact

- Update the README feature list and usage steps to describe immediate preview and explicit copy.
- Update the Chrome Web Store listing text and screenshots because the primary interaction changes.
- Update `sample_data/sample.md` only if additional manual preview coverage is useful; converter sample content does not otherwise need to change.
- Rebuild the distribution zip from the current `src/` when preparing the release.
- Keep manifest permissions limited to `clipboardRead` and `clipboardWrite`.

## Acceptance Criteria

- Opening the popup with non-empty text displays source and converted text without another action.
- The two preview panes are read-only and visible side by side at the target popup width.
- The clipboard is unchanged until **変換結果をコピー** is selected.
- Copy writes the exact converted snapshot displayed to the user.
- Empty, read, conversion, and write failures provide visible recovery actions.
- No history, settings, external communication, storage permission, or converter behavior change is introduced.
- Automated tests and manual Chrome verification cover the approved behavior.
