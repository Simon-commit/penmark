# Chrome Web Store listing: Penmark

Paste these into the Chrome Web Store developer dashboard.

## Basics

| Field | Value |
| --- | --- |
| Name | Comes from `_locales` (English: **Penmark: Writing Replay for Google Docs**) |
| Summary | Comes from `_locales` (8 languages) |
| Category | Education |
| Language | English, plus listings for es, pt_BR, fr, de, da, nl, it |
| Homepage | https://dyrt.io/penmark/ |
| Support URL | https://github.com/Simon-commit/penmark/issues |
| Privacy policy | https://dyrt.io/penmark/privacy/ |

## Images (in `store/images/`)

| Slot | File |
| --- | --- |
| Screenshots, 1280×800 | `1-replay.png`, `2-pastes.png`, `3-class.png`, `4-proof.png` |
| Small promo tile, 440×280 | `promo-small-440x280.png` |
| Marquee, 1400×560 | `marquee-1400x560.png` |
| Store icon, 128×128 | `icons/icon128.png` |

## Description (English)

Penmark replays how a Google Doc was written, edit by edit. Teachers use it to understand a student's writing process. Students use it to show that their work is their own.

Everything happens in your browser. Penmark reads the document's own version history from Google Docs and never sends it anywhere else. No account, no sign-up and no limits.

WATCH THE WRITING
• Replay any Google Doc you can edit, from the first keystroke to the final draft
• Long pauses are skipped, so a week of writing plays back in minutes
• Jump to any moment on the activity timeline, or step through one edit at a time

SEE WHAT WAS PASTED
• Text pasted from outside the document is marked in red
• See when each paste happened, who made it and how much of it is still in the final text
• Spot pastes that were reworded afterwards, a common way to disguise copied or AI-written text
• Undo, copying within the document and fast typing are not counted as pastes

UNDERSTAND THE PROCESS
• Active writing time, writing sessions, typing speed and how much was revised
• Findings such as large pastes, text typed start to finish without corrections, or an unusually even typing rhythm that can point to an auto-typer
• Every finding links to the exact moment in the replay

CHECK A WHOLE CLASS
• On a Google Classroom assignment, check every student's document in one click
• Or paste a list of Google Docs links from anywhere
• Results are sorted with the most unusual first and can be downloaded as CSV

PROVE YOU WROTE IT
• Students can download a one-page proof of authorship: writing timeline, sessions, findings and a fingerprint of the final text
• Teachers can check it by replaying the same document

REPORTS
• Download a full writing-process report to print or save as PDF

Penmark shows patterns in the edit history, not proof of cheating. Use it to start a conversation with the writer, not to end one.

Free and open source. Works with any Google Doc you have edit access to.

## Search phrases this copy covers

google docs revision history, version history replay, writing replay, watch a google doc being written, copy paste detector google docs, detect pasted text, check if a student used AI, ai writing detection teachers, academic integrity, writing process, google classroom, prove I didn't use AI, proof of authorship, Draftback alternative (on dyrt.io only, see below).

A note on competitor names: the Chrome Web Store's spam policy forbids using other products' names in a listing to catch their searches. Keep "Draftback" out of the store listing. The dyrt.io guide `/penmark/draftback-alternative/` compares openly, the way `/crowdfill/borang-alternative/` does.

## Privacy practices tab

**Single purpose:** Show how a Google Doc was written by replaying and analysing its edit history.

**Permission justifications**

| Permission | Why |
| --- | --- |
| Host access to `docs.google.com` | To read the open document's version history from Google Docs' own endpoints, with the user's existing sign-in, and to show the replay panel on the page. |
| Content script on `classroom.google.com` | To find links to Google Docs on a Classroom page and offer to check them all. It reads link addresses only. |

**Remote code:** No. All code ships in the package.

**Data usage:** Penmark does not collect or transmit any user data. Tick none of the data categories. Certify all three statements: no selling of data, no use unrelated to the single purpose, no creditworthiness or lending use.

## Before you submit

1. Check that https://dyrt.io/penmark/ and https://dyrt.io/penmark/privacy/ are live.
2. Zip the extension **without** `test/`, `store/` and `docs/`, or use the zip from the latest GitHub release. For example: `zip -r penmark-store.zip manifest.json _locales icons src`.
3. Add the 7 translated listings: in the dashboard, add each language and paste the store description. The name and summary come from `_locales` automatically.
