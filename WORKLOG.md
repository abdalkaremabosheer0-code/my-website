# WORKLOG: what changed, what is left

> Living file. `HANDOFF.md` explains the project and how to work with the user (stable).
> This file tracks **what is happening now** (changes by the user and by Claude, and what is still open).

## How we use it

**Start of every session (Claude):**
1. Read `HANDOFF.md`, then this file, then the code.
2. If the user uploaded `recent-changes.txt` or a zip, compare it with the last entry below. Anything that differs was changed by the user. Write it under **User changes** in the new entry (one line each, plain words).
3. Tell the user in 3 lines max: what you found changed, what is open, what you suggest next.

**After every meaningful step, and at the end of every session (Claude):**
1. Output the updated parts of this file so the user can paste them in, commit and push.
2. **The Log is append-only.** Add a new dated entry at the top for each step that was done or confirmed. **Never delete or rewrite old entries.**
3. **Open items:** when something is done, change `[ ]` to `[x]` and leave the line. Add new items at the right priority. Do not delete lines.
4. **Status** is only a snapshot of "right now"; this is the one part you may rewrite.
5. Keep each entry short (2 to 4 lines).

**User:** you do not have to write anything here. After each step that works, run `git add -A`, `git commit -m "short message"`, `git push` (for example `hero: smaller TALK text`). If you skip `push`, a new Claude only sees the old version. Claude reads the commits and fills this file.

---

## Status (updated 2026-12-28)

- **Working:** Full `sayit.` app (Dashboard, Speaking, Video Shadowing with **592** verified videos, Music, Reading, Expressions, Vocabulary, My Words). `npm run build` verified passing (`45.73s`, 0 errors).
- **Latest (2026-12-28):** Added & brought Video Shadowing `#592` (`src/data/videos/the-taiwan-war-explained-before-it-happens.json`, 631 lines, 4,809 words) to 100% gold-standard parity (`4,809/4,809` Arabic `phonetic`, `241` concise Arabic `line.note` entries, 0 errors), and completed a full 592-video quality audit & cleanup (0 tatweel, 0 CEFR, 0 raw `ipa`, 0 `hard > 4`, 0 `badArMatch`, 0 untranslated no-note terms).
- **Pending (intentional):** `audit_full_sync.py --all` remains paused awaiting Claude's review.
- **Repo:** GitHub, branch `main`. Latest pushed commit: run `git log -1`.

## Open items

Priority order. Mark `[x]` when done and leave the line in place; add a matching entry to the Log.

**Next**
- [ ] User adds 5 to 10 videos through Studio (different categories) and reports friction: the paste flow, confusing messages, anything the checks missed or got wrong.
- [ ] Check the new library filters, sorting, status badges, and Surprise me with several videos across categories.
- [ ] When the library reaches about 100 videos: lazy loading + a small index; later move the records to a real database and let Studio publish directly.
- [ ] Protect `/studio` before a public launch (it only builds files in the browser, but should not be public).
- [x] User checks Shadowing v2.1: highlights stay inside the line, the video and both rectangles fit on his screen, tap a word, Add to my words, Repeat after with the microphone. (Confirmed working on 2026-11-30.)
- [ ] Shorter lines for future lessons (2 to 6 s, at most about 12 words) so each fits on one or two screen lines; prompt 1 in `docs/VIDEO_PIPELINE.md` was updated. Optionally re-split the first lesson.
- [x] User tests Shadowing v2 in the browser. Found two problems (highlights breaking lines; having to scroll away from the video to read). Fixed on 2026-11-14 (see the Log).
- [x] Merge helper: built as the hidden `/studio` page (2026-11-17).
- [ ] Add the 3rd+ lessons in other categories (ideally a street interview and a science clip) and check the category filter with more than one category. (2nd lesson added in `humor`.)
- [ ] Describe the Scene section (the six large scene images) in Speaking.
- [ ] Mascots on the other pages (Speaking, Drills, Vocabulary, Home) and install the rest of `optimized-images.zip`.
- [ ] Pick a friendlier, licensed trial video; "Killing the Commander" is copyrighted, dark comedy with exaggerated accents (not a General American model).
- [x] User adds a real video (link + transcript) in the page. Superseded on 2026-11-14 by the curated pipeline (`docs/VIDEO_PIPELINE.md`).
- [x] Translate the English lines to Arabic. Superseded: Gemini does it (prompt 1), Claude validates.
- [ ] Decide the video sources for a public launch (license check per video) and move chosen ones into `src/data/videos.js`.
- [x] Look at `optimized-images.zip`: 65 sticker images in the same style (topics, levels, scenes, states, wins, badges, sounds). Reviewed on 2026-11-14; not installed in the project yet (only the pieces needed by Shadowing were added).
- [ ] User tests Speaking Studio (mic, a Quick round, a Mini 4/3/2, playback, delete) and reports what felt wrong.
- [ ] Guided 10-minute daily workout that chains the pieces (warm-up, sound, retrieval, shadowing, fluency, reflection).
- [ ] Higher-resolution character art (2000 px or more) and mobile layout of the hero.
- [ ] Reference audio: choose a TTS provider/key, pre-render the shadowing sentences in one American voice (key in `.env`, never in git).
- [ ] Add `CURRICULUM.md` (lessons and content) and `PRODUCT_SPEC.md` (technical spec) when the content plan starts.
- [ ] User tests Shadowing (mic permission, voice quality, did the check work?) and reports what felt wrong.
- [x] Level 6 page: free speaking with a timer and the 4/3/2 routine. Built as Speaking Studio (no live pause counter; breaks are shown after the session).
- [ ] Level 1 page: sounds for Arabic speakers (minimal pairs with audio).
- [ ] Privacy note about speech recognition (audio goes to the browser vendor).
- [x] User sends hero screenshot; Claude tunes `heroPieces` positions and `.word` sizes. (Hero approved by the user; no tuning requested.)
- [x] Optional: separate OUT a little from TALK and show more of the L in LOUD! (the character's hand covers it). Done in `Home.jsx` (new word sizes/positions, LOUD! above the character).
- [ ] Mobile layout for the hero (it only shrinks now).
- [ ] Dashboard at `/app` (update existing unwired draft, unify `sayit-days` in `Speaking.jsx`, wire route).

**Soon**
- [ ] Reading page (highlighted words, tap for Arabic + audio).
- [ ] Listening page, then Writing page.
- [ ] Expand vocabulary to about 40+ words.
- [ ] Give inner pages a touch of the collage style (tape, tilt) without hurting readability.
- [ ] Use unused assets (paper, tape, polaroids, arrows, circles) where they help.

**Later**
- [ ] Database + accounts + deploy to the cloud (discuss options first).
- [ ] Final site name (currently the placeholder "sayit."), page title, favicon.
- [ ] Better-resolution `hero-guy` (currently about 626 px wide).

**User to-do (small)**
- [ ] Confirm the GitHub repo is **Private**.
- [ ] Optional: remove `project_code.txt` and `project_code.txt~` from the repo and add them to `.gitignore`.

---

## User changes since the last Claude session

- Added 2nd video lesson: `src/data/videos/the-most-gullible-prison-guard-ever.json` (Key & Peele, 40 sentences, 20 hard words).
- Placed 65 `.webp` sticker images in root `images/` folder (outside `public/images/`).
- Kept an older unwired `src/pages/Dashboard.jsx` and `src/pages/Dashboard.css` draft in the repo.

---

## Log (newest first)

### 2026-12-28 (Video Shadowing #592 & full 592-video quality audit)
- **User:** asked to add and audit Video Shadowing `#592` (`the-taiwan-war-explained-before-it-happens.json`), save strict no-blind-glossary rules, run a full quality scan/fix across all 592 videos, and verify `npm run build`.
- **Assistant:** audited and cleaned all 592 Video Shadowing JSON files (`47,713` lines, `366,506` words) across Phase 1 (166 files), Phase 2 (86 files / 572 entries across 268 untranslated no-note terms), 15 em-dash fixes in `how-to-make-smart-decisions-more-easily.json`, and tanween/defective-noun polishes — achieving `0` errors across all schema and Arabic quality checks. Brought `#592` (`631` lines, `4,809` words) to 100% gold-standard parity with `4,809/4,809` Arabic `phonetic` entries and `241` Arabic `line.note` entries (`38.2%`), removed temporary staging scripts from `srt_outputs/`, and confirmed `npm run build` passes cleanly (`45.73s`). Suggested commit: `shadowing: add #592 taiwan war and full 592-video quality cleanup`.

### 2026-11-30 (Studio v2 and Library v2)
- **User:** uploaded the project snapshot, confirmed Video Shadowing and Studio work well, and asked to upgrade Studio and the Library first.
- **Assistant:** upgraded `/studio` (`Studio.jsx`, `Studio.css`) with one-click Gemini Prompt 1/2/3 copy buttons (auto-attaching pasted SRT/JSON), inline YouTube embed tester, live inline editing for lines/words/`arMatch` in the preview, and an Edit loader in the Database overview. Upgraded the Library in `VideoShadowing.jsx` and `VideoShadowing.css` with per-video progress tracking (`sayit-video-progress`), thumbnail progress bars, status badges, Status filter, Sort selector, Surprise me button, Reset filters, and unified `sayit-days` logging. Suggested commit: `studio v2 and library progress/sort upgrades`.

### 2026-11-17 (Studio and library filters)
- **User:** said the layout result was excellent; asked for a large and varied database with filters, and for Claude to explain how adding works and how Studio works, then build the Studio.
- **Claude:** built `/studio` (`Studio.jsx`, `Studio.css`, `lib/lesson.js`, `lib/zip.js`): paste the link, SRT, lesson JSON and card JSON; it validates, cleans and builds the final file with times from the SRT; batch + ZIP download; database overview. Added library filters (search that ignores punctuation, category, level, length, Show more) and computed per-video stats (`enrichVideo`: sentences, hard words, duration, words per minute, speed, difficulty, length) in the loader. Tested on dirty input built from his real SRT. **Process note:** the build sandbox was reset mid-session and the unpublished work was rebuilt from the delivered zips and re-tested. Suggested commit: `studio and library filters`.
- **Fixes found while testing:** two-letter Arabic words (for example ظن) were wrongly dropped as fragments (now only known suffixes and prepositions are dropped); modal verbs (can, could, should...) added to the function-word list; a repeated Arabic match picked the wrong occurrence (now picks the one nearest to the English word's position); the library search failed on punctuation ("key peele" vs "Key & Peele").

### 2026-11-14 (layout fix after the first real test)
- **User:** sent two screenshots and said the result was a pleasant surprise, but: (1) the highlighted words broke the line (each yellow word on its own line, with a full-width underline in the Arabic); he wants the highlight to stay inside the line, for yellow and pink, with one rectangle for English and one for Arabic; (2) to read the text he had to scroll down and lose the video; he wants to watch, listen and read at the same time, so the video should shrink to fit with the text.
- **Claude:** found the cause of (1): the highlight classes were named `.word` and `.slang`, and `.word` already exists in the global `index.css` (the hero words: `display: block`, nowrap, rotation), so every highlight inherited block display. Renamed to `hl-word` / `hl-slang` and made words plain inline spans. For (2): rebuilt the page as a stage that fits one screen: the video width is derived from the viewport height, two separate rectangles under the video (English with the arrows, Arabic), a fixed-height status row (credit, recording, compare), a slim icon rail (EN, AR, Speed, Repeat, Loop, Words), no header; the library and the About box moved below the stage; the notice became a small toast; the last watched video is remembered. Mascots moved to places that do not cover the stage (above the library, on the About box, in the word card, the drawer and the empty state). Re-ran the 25-point behavior test. Suggested commit: `shadowing: inline highlights and one-screen layout`.
- **Note for future pages:** see the new "Do not" rule about global class names in `HANDOFF.md`.

### 2026-11-14 (Shadowing v2 and the first lesson)
- **User:** approved the plan (curated library, SRT timing, Gemini for translation and words, yellow/pink highlights, no level labels, tap-a-word with an Add button, previous/next arrows instead of the list, icons beside the video). Chose a Key & Peele sketch as the trial video, produced the SRT, Gemini's lesson and review JSON, the card JSON and a sheet of mascot art (prompt 4). Confirmed the player works on his machine.
- **Claude:** checked his files (62 SRT blocks covered exactly once in 22 lines; all Arabic matches found); cleaned junk word meanings (pronoun suffixes, wrong glosses), turned two English notes into Arabic, disambiguated one Arabic match, corrected the connected-speech list (Gemini listed "gonna" and "can't" which are not in the video), and computed the times from the SRT. Cut the 10 mascot and prop pieces from his sheet (it had a dark background and labels instead of green; one piece had a black pocket that was removed). Rebuilt the page and wrote `docs/VIDEO_PIPELINE.md` (prompts v2, file format, validation rules). Suggested commit: `shadowing v2 with first lesson`.
- **Note:** the images from Gemini are about 180 px wide: fine for small stickers, soft on sharp screens. Ask for the highest resolution next time.

### 2026-11-12 (parser fix)
- **User:** tried to add his first video; Preview/Save did nothing useful. His pasted transcript used timestamps in parentheses on the same line as the text, like `(0:09) Hey, as far as...`.
- **Claude:** found the cause (the parser only knew `0:09` alone on a line or inline without brackets, so it found no cues and showed the "no timestamps" notice). Fixed `lib/transcript.js` to accept `(0:09)`, `[0:09]`, plain, and a fallback that splits at every timestamp when line breaks are lost; tested with his text (4 cues found). Suggested commit: `transcript parser: accept timestamps in parentheses`.

### 2026-11-10 (real videos)
- **User:** asked for Shadowing with real videos like YouGlish: the video with subtitles under it. Uploaded `optimized-images.zip` and said to leave it for later.
- **Claude:** built Video Shadowing (`VideoShadowing.jsx` and `.css`, `lib/transcript.js`, `data/videos.js`); the old sentence page moved to `/drills`; Nav and routes updated. Parser tested on YouTube-style text, inline timestamps and SRT. Suggested commit: `video shadowing with youtube player and timed subtitles`.

### 2026-11-10 (PSYCHOLOGY v2 and Speaking Studio)
- **User:** shared a long philosophy document for "TALK OUT LOUD" (written with another AI) and asked to adopt it as the foundation, keeping the same visual identity, aiming for the best quality; images, videos, links and API keys are available when needed. Approved Claude's adjustments.
- **Claude:** rewrote `PSYCHOLOGY.md` as v2 (seven engines, confidence ladder, 10-minute workout, selective feedback, measurement limits, privacy, phases, decisions). Built Speaking Studio (`Speaking.jsx`, `Speaking.css`, `lib/speechAnalysis.js`, `lib/recordings.js`); `/app` now opens it; Nav got a Speaking link. Updated `HANDOFF.md` and this file. Suggested commit: `speaking studio and psychology v2`.
- **Note:** a pause counter during recording was dropped on purpose (it would make people obsess over silence).

### 2026-11-10 (handoff to another Claude account)
- **User:** extracted the update zip, ran the Shadowing page and tried at least one recording (the sentence "I'm gonna grab a coffee." shows the practiced check mark). Is now continuing in a different Claude account using `project.zip` from GitHub and this file set.
- **Claude:** fixed the snapshot command in `HANDOFF.md` section 8 (PowerShell `>` writes UTF-16; use `Out-File -Encoding utf8`). Gave the user the steps and a starter prompt for the new chat.

### 2026-11-10
- **User:** pushed `0beab96` ("update worklog"). Decided the whole site must revolve around speaking: correct pronunciation, American accent, confident speech without hesitating or stopping. Said he struggles with this himself, left the method to Claude, and is open to paid APIs and keys later. Approved the speaking-first vision.
- **Claude:** wrote `PSYCHOLOGY.md` (promise, why people hesitate, principles, 6-level speaking ladder, anti-hesitation toolkit, pronunciation focus, technology limits, motivation rules). Built the Shadowing page (`Shadowing.jsx` + `Shadowing.css`), made `/app` open it, added it to the Nav. Updated `HANDOFF.md` (read order, product focus, code map). Delivered as one zip that extracts over the project. Suggested commit: `speaking-first: add PSYCHOLOGY.md and Shadowing page`.

### 2026-11-09 (late night, 3)
- **User:** approved the hero after the second fix. Committed and pushed it: commit `cc85fdd` "hero: fix TALK overlap and top bubble" (included `Home.jsx`, `HANDOFF.md` and the new `WORKLOG.md`; previous pushed commit `56c0e1c`). Git showed only harmless LF/CRLF line-ending warnings.
- **Claude:** removed the commit hash from the Status section (it goes stale after every push). Open for the user: confirm the repo is Private.

### 2026-11-09 (late night, 2)
- **User:** approved the new word/character positions but pointed out that the character's head still covers the K of TALK and the yellow "SAY IT!" bubble is under the nav bar. Asked to fix everything.
- **Claude:** in `Home.jsx` only: TALK shifted left and smaller (16cqw), character moved right and a little lower so the K is fully visible; OUT and LOUD! nudged right; yellow bubble and a spark moved down inside the stage; `.stage` got a small top margin so top pieces stay clear of the nav while the mouse parallax moves them. Suggested commit: `hero: fix TALK overlap and top bubble`.

### 2026-11-09 (late night)
- **User:** asked to fix the positions of the character and the words in the hero.
- **Claude:** in `Home.jsx` only: TALK smaller (16.5cqw) and OUT moved right so they no longer touch; LOUD! moved right/smaller and drawn above the character so the L is readable; character moved left; megaphone, yellow bubble and a star nudged to avoid overlaps. `Word` now accepts a `z` prop. Suggested commit: `hero: fix word and character positions`.

### 2026-11-09 (night)
- **User:** sent a screenshot of the new hero and approved it ("everything works, looks great"). Asked for the log to be append-only (add per step, never remove).
- **Claude:** made the Log append-only and the Open items tick-only (see "How we use it"). Noted two small optional hero tweaks.

### 2026-11-09 (evening)
- **User:** created the GitHub repo and pushed the project. Added `HANDOFF.md` to the project root and pushed it (`56c0e1c`). The push also included `project_code.txt` and `project_code.txt~` (leftover files, not part of the app).
- **Claude:** wrote `HANDOFF.md` and `chroma_cut.py` (image cutting tool, goes in `tools/`). Created this file.

### 2026-11-09 (earlier)
- **Claude:** created the Vite React project and the Vocabulary page; built the Home page (marquee, torn-paper sections, tilt cards, parallax, scroll bar, per-letter animation); added routing and a route-aware Nav; removed the custom cursor, the hero level chip and the outlined step numbers.
- **User:** rejected the first cream/blue design; picked a dark collage reference; generated four Gemini sticker sheets; placed the cut images in `public/images/`.
- **Claude:** cut the sheets into 52 transparent PNGs; rebuilt the hero as TALK OUT LOUD! with pieces that fly in and stick; added poses to the cards, step illustrations and CTA characters.
