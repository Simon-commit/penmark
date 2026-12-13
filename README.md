# Penmark

**See how any Google Doc was written.** Penmark is a free, open-source Chrome extension that replays a Google Doc edit by edit, marks pasted and reworded text, checks a whole class at once, and lets students prove they wrote their work. The edit history is read in your browser and never sent anywhere else.

[Website](https://dyrt.io/penmark/) · [Download](https://github.com/Simon-commit/penmark/archive/refs/heads/main.zip) · [Privacy](https://dyrt.io/penmark/privacy/)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/replay-dark.png">
  <img src="docs/replay.png" alt="Penmark replaying an essay about the printing press, with statistics, findings, pastes and writing sessions in the sidebar">
</picture>

## Features

- **Replay at real pace.** Every edit plays back in order, with long pauses shortened. Scrub, step with the arrow keys, or click the activity timeline to jump.
- **Pasted text, marked.** Text pasted from outside the document is underlined in red, with when it arrived, who pasted it and how much of it is still in the final text. Undo, copying within the doc and fast typing are not counted as pastes.
- **Findings, not verdicts.** Large pastes, pastes reworded afterwards, long texts typed start to finish with almost no corrections, unusually even typing rhythm, very fast typing, more than one editor. Each finding links to its moment in the replay.
- **A whole class at once.** On a Google Classroom page, one button sends every linked Google Doc to the checker. You can also paste a list of links. Results are sorted with the most unusual first and export to CSV.
- **Proof of authorship.** Students can download a one-page summary of how they wrote a document, with every finding included and a SHA-256 fingerprint of the final text.
- **Reports.** A full writing-process report, ready to print or save as a PDF.
- **Light and dark.** Follows your system setting.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/batch-dark.png">
  <img src="docs/batch.png" alt="Six student documents checked at once, sorted with the two that have findings first">
</picture>

## Install

Penmark is not on the Chrome Web Store yet.

1. [Download the latest version](https://github.com/Simon-commit/penmark/archive/refs/heads/main.zip) (or a tagged version from [Releases](https://github.com/Simon-commit/penmark/releases)) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode** and choose **Load unpacked**. Select the unzipped `penmark-main` folder, the one that contains `manifest.json`.
3. Open a Google Doc you can edit and choose **Replay writing** in the bottom-right corner, or press `Alt+Shift+R`.

## How it works

Google Docs keeps the full edit history of every document. Penmark reads it from the same internal endpoints the Docs version history uses, with your existing sign-in, so it only works on documents you can edit.

| File | Job |
| --- | --- |
| `src/fetch.js` | Gets the document's token, asks `/revisions/tiles` for the latest revision and editor names, then loads the changelog from `/revisions/load` in chunks of 2,000. |
| `src/core.js` | Turns changelog commands (`is` insert, `ds` delete, `mlti` group, `rvrt` revert) into edits. It rebuilds the text with the origin of every character, in chunks so a 60,000-edit document loads in about a third of a second. It also works out the statistics and findings. It runs in Node too. |
| `src/ui.js` | The panel, replay, batch checker, report and proof of authorship. All HTML goes through one Trusted Types policy, because Google Docs blocks plain `innerHTML`. |
| `src/content.js` | The launch button, shortcut, popup messages and the Classroom hand-off on Google Docs pages. |
| `src/classroom.js` | The "Check N documents" button on Google Classroom. |

Thresholds such as paste size, typing speed and session gap are in `DEFAULTS` at the top of `src/core.js`.

## Tests

```sh
node --test test/core.test.js   # 26 unit tests
python3 test/e2e/run.py         # 33 browser checks (pip install playwright; needs Google Chrome)
```

- **Unit tests** rebuild a real Google Docs history exactly. They check the chunked text model against a plain string over 20,000 random edits, and cover pastes versus typing bursts, rewording, reverts, undo, sessions, reports and the proof of authorship.
- **Demo essays** in `test/demo/` are simulated with typos, rephrasing, a sentence added later and two sessions. The honest essay must raise no findings. The pasted-and-reworded one must raise both.
- **The browser test** runs the real extension scripts in Chrome against a mock Google Docs that enforces Trusted Types like the real one. It clicks through the replay, keyboard, timeline, report, proof of authorship, batch checker, CSV export, Classroom button and Docs home page.

GitHub Actions runs both suites on every push.

## Limits

- You need edit access to a document to read its history.
- Docs with several tabs, and Google Slides, are not supported yet.
- The typing-rhythm and auto-typer findings were tuned on simulated histories. Treat them as a reason to look closer, never as proof.
- These are internal Google endpoints. If Google changes them, `src/fetch.js` is the only file that needs updating.

## Chrome Web Store

`store/` holds the store listing, the 8-language names and summaries in `_locales/`, and the store images. Rebuild the images with `python3 store/make_assets.py`. The upload zip needs only `manifest.json`, `_locales`, `icons` and `src`.

## Licence

MIT. Penmark is not affiliated with or endorsed by Google. Google Docs and Google Classroom are trademarks of Google LLC.
