# Chrome Web Store listing: Penmark

Paste these into the Chrome Web Store developer dashboard.

## Basics

| Field | Value |
| --- | --- |
| Name | Comes from `_locales` (English: **Penmark: Writing Replay & Revision History for Google Docs**) |
| Summary | Comes from `_locales` (8 languages) |
| Category | Education |
| Language | English, plus listings for es, pt_BR, fr, de, da, nl, it |
| Homepage | https://dyrt.io/penmark/ |
| Support URL | https://github.com/Simon-commit/penmark/issues |
| Privacy policy | https://dyrt.io/penmark/privacy/ |

## Images (in `store/images/`)

| Slot | File |
| --- | --- |
| Screenshots, 1280×800 | `1-replay.png`, `2-pastes.png`, `3-class.png`, `4-proof.png`, `5-private.png` (dark mode) |
| Small promo tile, 440×280 | `promo-small-440x280.png` |
| Marquee, 1400×560 | `marquee-1400x560.png` |
| Store icon, 128×128 | `icons/icon128.png` |

## Description (8 languages)

The full store description for each language is in `store/descriptions/` (`en.txt`, `es.txt`, `pt_BR.txt`, `fr.txt`, `de.txt`, `da.txt`, `nl.txt`, `it.txt`). Paste each one into the matching language in the dashboard.

## Keywords

The store search ranks the **name** highest, then the summary, then the description. Search volume in this niche is led by "google docs revision history", "version history", "writing replay" and "copy paste" (teachers checking for pasted or AI text), plus the competitor brand names.

| Where | What it targets |
| --- | --- |
| Name | writing replay, revision history, google docs |
| Summary | writing replay, copy-pasted text, check a class, prove authorship, free, no account |
| Description | version history, replay, pasted / reworded text, AI-written text, auto-typer, Google Classroom, proof of authorship, typing speed, CSV |
| One comparison sentence | Draftback, Revision History (see the risk note below) |
| dyrt.io guides | every competitor by name, long-tail teacher and student questions |

No keyword appears more than 5 times except "Google" and "Penmark", which are names, not stuffing.

### The comparison sentence: a judgement call

The description says Penmark is "a free alternative to paid tools such as Draftback and Revision History". This is how users who search for those names can find Penmark in the store. The leading free rival (Process Feedback, 5.0 stars) and GPTZero do the same in their live listings.

The Chrome Web Store's spam policy forbids "listing other products' names to catch their searches", and enforcement is uneven. One factual, true sentence is far from a list of brands, but a reviewer can still reject it. If the first review is rejected for "keyword spam", delete that one sentence and resubmit; everything else stays. The dyrt.io comparison pages carry the competitor names fully either way.

## Privacy practices tab

**Single purpose:** Show how a Google Doc was written by replaying and analysing its edit history.

**Permission justifications**

| Permission | Why |
| --- | --- |
| Host access to `docs.google.com` | To read the open document's version history from Google Docs' own endpoints, with the user's existing sign-in, and to show the replay panel on the page. |
| Content script on `classroom.google.com` | To find links to Google Docs on a Classroom page and offer to check them all. It reads link addresses only. |
| `storage` | To remember, on this device only, how many times the replay was opened, so Penmark can ask once for a review after a few uses and never again after "Leave a review". Nothing else is stored. |
| Background service worker | Only to open the welcome page once, right after installation. |

**Remote code:** No. All code ships in the package.

**Data usage:** Penmark does not collect or transmit any user data. Tick none of the data categories. Certify all three statements: no selling of data, no use unrelated to the single purpose, no creditworthiness or lending use.

## Before you submit

1. Check that https://dyrt.io/penmark/ and https://dyrt.io/penmark/privacy/ are live.
2. Upload `store/penmark-1.0.0.zip` (built by `store/make_zip.sh`; it holds only `manifest.json`, `_locales`, `icons` and `src`).
3. Add the 7 translated listings: in the dashboard, add each language and paste the store description. The name and summary come from `_locales` automatically.
4. Category **Education**. Mature content: no. Distribution: public, all regions.
5. After approval: change the Download buttons on dyrt.io/penmark and the README to the store link, and ask the first few teachers you know to leave an honest review. The first 10 reviews matter most for ranking.

## After launch: what moves the ranking

- **Installs and weekly users.** The dyrt.io guides are the main source. Each answers a question teachers search on Google.
- **Ratings.** Penmark asks once, after the 3rd replay, and stops forever after "Leave a review". "Not now" waits 10 more uses.
- **Updates.** The store favours maintained extensions. Ship a small update every month or two.
- **Featured badge.** Apply in the dashboard once there are some reviews: it needs a good design, clear privacy and a working support link, all of which Penmark has.
- **Microsoft Edge Add-ons.** The same zip works. It is a second store with far less competition.
