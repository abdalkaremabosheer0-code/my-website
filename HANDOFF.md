# HANDOFF: "sayit." English-learning website

> **Read this first.** This file lets any Claude (any chat, any account) continue this project without the user repeating himself.
> Last updated: 2026-11-09. This file is the stable reference. The moving parts (status, open items, change log) live in **`WORKLOG.md`**.

---

## 0. How to use this file (for Claude)

1. The user will upload a zip of the project (code snapshot) plus, sometimes, `recent-changes.txt` (output of `git log -8 -p --stat`).
2. Unzip and read, in this order: this file, then **`PSYCHOLOGY.md`** (the product's learning design, binding), then **`WORKLOG.md`** (current status, open items, log), then `src/`.
3. Compare the code and commits with the last entry in `WORKLOG.md`. Anything different was changed by the user. Report it to him in 3 lines and record it under "User changes" in the worklog.
4. At the end of the session, **output the updated sections of `WORKLOG.md`** (Status, Open items, new Log entry) so the user can paste them in and push. Update this file only when something stable changes (decisions, code map, assets).
5. If something in the code contradicts these files, trust the code, tell the user, and fix the files.

---

## 1. The user and how to work with him

**Who:** Abdulkareem. Arabic speaker (Palestinian/Levantine dialect), writes short messages. Studies translation and business; the site teaches English to Arabic speakers. Beginner-to-intermediate with code: he can follow exact steps, copy and paste into VS Code, run npm and git, but needs paths, shortcuts and expected results spelled out.

**Other projects (completely separate, do not mix):** Lexora (vocabulary app), Fluentia (English platform), a Telegram movies bot, a dialect translation app. This website is **standalone**.

### Rules he set (follow them)
- **Reply in Arabic, concise and actionable, step by step.** Code, file names and UI terms stay in English.
- **Always send COMPLETE updated files.** Never "replace this part" or partial snippets. He repeated this after getting partial edits and was annoyed.
- **Be an expert programmer and be 100% honest.** Give a frank opinion and push back instead of just agreeing. He explicitly wants this.
- **Show a full draft for review before any action taken on his behalf.**
- **Ask at most one question per message.** Prefer numbered options with a recommended default. He often answers with a single number or word.

### How he works (observed)
- **Visual first.** He judges by screenshots and often cannot describe what he wants in words. Show options, interpret reference images, and give him the vocabulary ("that style is called scrollytelling / collage").
- **Short feedback loops:** screenshot, one-line reaction ("remove this", "good"), tweak, repeat.
- **Delegates creative decisions** ("you are the teacher") but notices and objects quickly when something is off. Do not ask the same question twice; decide, state the assumption, move on.
- **Ambitious about quality:** wants a clean, artistic, bold, "wow" site, not a generic template.
- **Hits message-limit caps** and continues in other chats or accounts. That is why this file and the GitHub repo exist. Keep answers compact where possible.
- **Tools he uses:** Windows, VS Code (auto save = afterDelay), PowerShell/Git Bash, Chromium-based browser, GitHub, Gemini for image generation.
- When he asks "what is X?" explain simply with an analogy, then continue.

### Do not
- Invent fake stats or testimonials on the site.
- Copy third-party design assets (the Dribbble "Fluency" shot by BL/S was **inspiration only**).
- Add real features to the landing page (see decisions).
- Introduce TypeScript, Tailwind or a new framework, or reorganize files, without asking.
- **Reuse global CSS class names in a new page.** `src/index.css` is global (it defines `.word`, `.label`, `.page`, `.title`, `.brush`, `.btn`, `.px`, `.fly`, `.reveal`, `.ch`, `.grid-bg`, ...). Reusing one of them for something else silently inherits its styles: on 2026-11-14 the highlight class `.word` inherited the hero's `display: block` and broke every highlighted word onto its own line. Prefix every page's classes (`vs-`, `sp-`, `sh-`) and name highlight classes `hl-word` / `hl-slang`.

---

## 2. Project in one paragraph

A bold, collage-style website that trains Arabic speakers to **speak American English clearly, confidently and without hesitating** (speaking-first; full design in `PSYCHOLOGY.md`). The **home page is a visual showcase only** (no logic) with a **Start** button that enters the real site. Inside the site, pages are calmer (same colors) and use **Arabic for meanings and translations**; the main interface language is English. Front end first; database, auth and cloud hosting come later.

---

## 3. Decisions made (and rejected)

**Chosen**
- Stack: React + Vite (JavaScript), `react-router-dom`, plain CSS in one file, Oxlint, npm. Node v24.
- Site type: a website for teaching English "in his own way and design", standalone.
- **Product focus (decided 2026-11-09):** the whole site revolves around speaking: correct pronunciation, General American accent, confidence, no hesitation, keep talking. The user has this problem himself and delegated the method to Claude. See `PSYCHOLOGY.md`. He accepts paid APIs and API keys later when needed.
- **PSYCHOLOGY v2 (2026-11-10):** merged the founder's philosophy document (seven speaking engines, confidence ladder, daily workout, five build phases, AI coach) with Claude's review. Key adjustments: depth before breadth; 10-minute default workout; **no live pause counter** (breaks are shown only after a session); recordings stay **local in the browser** (IndexedDB) until accounts and consent exist; native or teacher review of content before public launch; keys only in `.env`, never in git.
- **Entry point:** Start goes to `/app`, which now opens **Speaking Studio** (temporary until the dashboard exists).
- **Real-video shadowing (2026-11-10, redesigned 2026-11-14):** a **curated library** (the founder picks videos; no user-submitted videos, the automatic "add video" idea was dropped). Videos play in the official YouTube player (never downloaded or re-hosted), with a "Watch on YouTube" link and a credit line. Timing comes from an SRT file; Arabic translation, word meanings and the hard words come from Gemini (prompts in `docs/VIDEO_PIPELINE.md`). Display: all text white, large; hard words **yellow**, slang and idioms **pink**, and the matching Arabic words get the same color; no level labels are shown. Tapping a word opens a small card (meaning, hear it, "+ Add to my words", "I know this"); nothing is saved automatically. No transcript list: previous/next arrows, click or Space to play. Settings are a slim rail beside the video. Licensing: personal and trial use are fine; before a public launch check each video's license.
- **Content database and Studio (2026-11-17):** the "database" is one JSON file per lesson in `src/data/videos/` (auto-loaded). Videos are added only through the hidden **/studio** page (the founder pastes the link, the SRT, Gemini's lesson JSON and card JSON; Studio validates, cleans and builds the file; he downloads a ZIP and pushes it). The library has filters: search (title, tags, channel, category), category chips with icons, level (easy/medium/hard, computed from hard-word density and speech rate, shown for videos only, never for single words) and length (short/medium/long). Plan for scale: fine up to roughly 100 videos with eager loading; beyond that add lazy loading plus a small index, and later move the same records to a real database (Firebase or Supabase) with Studio publishing directly.
- Style: dark background, hot pink + yellow, collage / sticker / torn paper, brush-marker headlines. Reference mood: bold and colorful, modern.
- **Two-level identity:** home page is bold and artistic; inner learning pages are the same palette but calmer and more readable.
- Main interface in **English**; Arabic only inside pages (meanings, example translations, hints) and set with `dir="rtl"`.
- Home page stays **non-functional/showcase**; **Start** goes to `/app`, which currently shows the Speaking Studio page temporarily. A dashboard will replace it.
- Hero headline: **TALK OUT LOUD!** Site name **"sayit."** is a **placeholder**.
- Image assets are generated with Gemini on a **solid green sheet**, then cut into transparent PNGs by script (see section 6).
- Pieces "fly in and stick" (cut-and-assemble effect) when they enter the screen.
- Progress ("known words") is saved in `localStorage` for now.

**Rejected**
- First design: calm cream background with blue accent (he did not like it).
- Custom mouse cursor (removed at his request).
- Using the Gemini hero mockup as one flat image (text baked in, no interaction); we use its pieces instead.
- The "ENGLISH 92% / ARABIC NATIVE" level chip in the hero (removed).
- Outlined brush numbers 01/02/03 in "How it works" (replaced by illustrations).

---

## 4. Tech and how to run

```
npm install
npm run dev        # http://localhost:5173
```
Dependencies added beyond the Vite React template: `react-router-dom`. Fonts load from Google Fonts (needs internet): Permanent Marker, Caveat, Inter, Space Mono, IBM Plex Sans Arabic.

`index.html`: `lang="en" dir="ltr"`, title "sayit. | Learn English".

---

## 5. Code map (state at last update)

```
index.html
src/
  main.jsx                (Vite default)
  App.jsx                 BrowserRouter; ScrollToTop; routes: "/" Home, "/app" Speaking (temporary entry until the dashboard), "/speaking", "/shadowing" (video shadowing), "/drills" (sentence drills), "/vocabulary"
  components/Nav.jsx      floating glass pill nav; on "/" shows What you get / How it works / Start; elsewhere Home / Speaking / Shadowing / Drills / Vocabulary
  pages/Home.jsx          showcase landing page (details below)
  pages/Vocabulary.jsx    inner page: vocabulary cards
  pages/Speaking.jsx      inner page: Speaking Studio (free speaking, 4/3/2, recordings history) - the core
  pages/Speaking.css      styles for that page only
  pages/VideoShadowing.jsx inner page: Shadowing with a curated library of real YouTube videos, subtitles under the video, highlighted hard words, tap-a-word and My words (route `/shadowing`)
  pages/VideoShadowing.css styles for that page only
  pages/Shadowing.jsx     sentence drills with browser text-to-speech (route `/drills`)
  pages/Shadowing.css     styles for that page only (new pages may keep their own CSS next to them)
  lib/speechAnalysis.js   analyzeSpeech(): approximate speaking time and thinking breaks from audio samples
  lib/recordings.js       IndexedDB helpers (putBlob/getBlob/delBlob/clearBlobs); recordings never leave the browser
  lib/transcript.js       parseYouTubeId, parseTranscript (YouTube transcript text with timestamps alone, inline, in (parentheses) or [brackets]; SRT/VTT; falls back to splitting at every timestamp if the line breaks are lost), buildSegments (joins caption fragments into sentences)
  lib/highlight.js        englishSegments / arabicSegments: clickable words, yellow/pink highlights and the matching Arabic highlight
  data/videos.js          loader: every JSON in data/videos/ is added automatically (import.meta.glob) and gets computed stats (difficulty, speed, length)
  lib/lesson.js           Studio engine: parseSrt, stripCredits, parseJsonLoose, readCard, buildVideo (validate + clean + merge), enrichVideo (stats)
  lib/zip.js              tiny store-only ZIP writer (no dependency) used by the Studio batch download
  pages/Studio.jsx        hidden page /studio: turns SRT + Gemini lesson + Gemini card into the final video file (see below)
  pages/Studio.css        styles for that page only
  data/videos/*.json      one file per lesson video (see docs/VIDEO_PIPELINE.md)
  data/categories.js      video categories and their icons (images in public/images)
  docs/VIDEO_PIPELINE.md  how a video becomes a lesson, the Gemini prompts, the file format, validation rules
  index.css               ALL styles (tokens, hero, marquee, paper sections, cards, vocab page, animations, mobile, reduced-motion)
public/images/*.png       52 transparent sticker/collage PNGs (list in section 6)
```

### Design tokens (`:root` in `index.css`)
`--bg #0D0D0F`, `--ink #F4F1EA`, `--muted #9A9AA0`, `--pink #F0185F`, `--yellow #F2D024`, `--paper #3A3A3C`, `--tear` (clip-path polygon for torn-paper edges).

### Home.jsx
- **Scroll progress bar** (fixed, pink to yellow).
- **Hero:** grid background, mouse-following pink glow (`.spot`), `.stage` container (`container-type: inline-size`, aspect ratio 1.85, sized so it fits the viewport). Words TALK (yellow with pink offset shadow), OUT and LOUD! (pink with yellow shadow) use `cqw` font sizes and per-letter pop animation (`Letters`). 17 pieces defined in `heroPieces` (position in % of the stage, rotation, fly-in start vector, parallax depth). Buttons: "Start Talking! →" and "Play Word Game", both link to `/app`.
- **Yellow tilted marquee** of section names (pauses on hover).
- **Paper section** (torn top edge, noise texture, grid): title "Pick your move." with underline/arrow/burst pieces; 4 `TiltCard`s (3D tilt + shine) each with a character pose image sticking out of the corner.
- **Dark section:** "Simple. Fast. Yours." with 3 illustrated steps; pink reverse marquee of slogans; "READY?" CTA with `pose-wave` and `pose-thumbs`; footer.
- **Fly system:** `<Piece>` wraps an image in `.px` (absolute, parallax via CSS vars `--mx/--my/--d`). An `IntersectionObserver` observes the **parent** (not the image, because it starts off-screen) and adds `in` to child `.fly` elements; after the transition ends `done` is added so hover wiggle has no delay. `--spin: 0deg` is used for characters so they do not rotate while flying.

### Speaking.jsx (front end only, browser APIs)
Phases: setup, prep (optional 15 s thinking), rec, analyzing, review, summary. Setup: topic (11 topics, 5 categories, "Surprise me"), mode (Quick 60 s; Mini 4/3/2 = 60/45/30 s; Classic 4/3/2 = 240/180/120 s), support ("With help" shows 3 guide questions and 6 tap-to-hear chunk chips; "On my own"), think-first toggle. Recording uses `MediaRecorder` (auto-stops at the round limit; min 4 s), a mic ring that pulses with loudness (Web Audio `AnalyserNode`), and optional continuous `SpeechRecognition` (en-US, auto-restarts) to get a transcript. After each round: audio player, metrics (recorded time, speaking time, thinking breaks >= 1.5 s, longest break, words per minute when a transcript exists), one gentle tip in English and Arabic, the transcript, and a 1-5 confidence self-rating. 4/3/2 ends with a summary table. Blobs are saved in IndexedDB (`sayit` / `recordings`), metadata in `localStorage` key `sayit-studio-history` (max 30; oldest blobs are deleted); spoken seconds are added to the shared `sayit-speaking-stats` key. Users can play, delete one or delete all. Metrics are approximate and framed as "not scores". There is **no live pause counter** by design.

### Studio.jsx (hidden route `/studio`, front end only)
Five step cards (video link with thumbnail and an embed test link; SRT file or text; lesson JSON; card JSON; details: title, Arabic title, category, credit, license preset + note), then **Check and build**. `buildVideo` (in `lib/lesson.js`) **blocks** on: bad link, unreadable SRT/JSON, missing title/category/credit, bad or overlapping `from/to`, missing Arabic, SRT blocks not used by any line (sound-only or credit-only blocks are ignored). It **warns** on: duplicate video, English words not found in the text, hard words with no Arabic match, more than 4 hard words in a line, key phrases not found in the text. It **fixes automatically** (and lists each fix): removes TurboScribe-style credits and sound cues, drops function-word entries (pronouns, articles, prepositions, auxiliaries, modals) and meaningless Arabic fragments (suffixes, prepositions), removes English notes, recovers a missing Arabic match from the meaning, makes a repeated Arabic match unique (picking the occurrence nearest to the English word's position), drops connected-speech items that are not in the text. Times come only from the SRT. The report shows stats (sentences, hard words, duration, words/min, difficulty, length), a full preview with the same inline yellow/pink highlights (optionally with word meanings), then **Add to batch / Download this file / Copy JSON**. The **batch** (localStorage `sayit-studio-batch`) downloads as one ZIP with paths `src/data/videos/<id>.json` (extract inside the project root). The form draft is remembered (`sayit-studio-draft`, last credit `sayit-studio-credit`). A **database overview** lists all videos with counts per category. Studio cannot write files by itself: the ZIP and `git push` are the publishing step.

### VideoShadowing.jsx (front end only, YouTube IFrame API + browser APIs)
**Stage (fits one screen, no scrolling to read):** the video width is computed in CSS from the viewport height (`--vid-w`), so the video + the English rectangle + the Arabic rectangle + a status row all fit together (about 520 px wide on a 636 px tall window; bigger on tall screens). Under the video: **two separate rectangles**, English (with previous/next arrows on both sides and a small replay icon on its top edge) and Arabic. **Highlights are inline spans inside the line** (yellow = hard word, pink = slang or idiom; the Arabic match gets the same color); every English word is a clickable span. The **status row** (fixed height, so nothing jumps) shows the credit + "Watch on YouTube", or the recording indicator, or the Model / Mine / Model then mine / Again buttons. A slim **icon rail** sits beside the video: EN, AR, Speed, Repeat, Loop, Words (with a saved-words count). **Below the stage:** Library (search box, category chips with icons, level and length chips, a result count, video cards with thumbnail, duration and level, "Show more", the peeking mascot) and the About box (Arabic title and summary, what you will learn, key phrases that speak when tapped, connected speech, shortcuts, the leaning mascot). A **My words** drawer slides in from the right (notebook mascot). Notices appear as a small toast (tap to dismiss). **Behavior:** a 100 ms timer reads `getCurrentTime()` to find the active sentence, pause at the end (Repeat mode) and loop; sentences start 0.12 s early and end 0.12 s late. EN and AR toggles **blur** the text (tap the blurred text to peek). Keys: Space play/pause, left/right sentence, R replay, L loop, Esc close; clicking the video also toggles play. **Words:** the popover (anchored to the English rectangle) pauses the video and shows the Arabic meaning, Hear, "+ Add to my words" and "I know this" (removes that highlight). Saved words keep the sentence, its Arabic and its time, so "Play the moment" jumps back to the clip. **Repeat after:** plays a sentence, pauses, starts the microphone automatically (auto-stop about 1.8x the sentence length plus 1 s). Storage (localStorage): `sayit-my-words`, `sayit-known-hard-words`, `sayit-last-video`, spoken seconds added to `sayit-speaking-stats`. A message appears if the player does not load within 9 s, or if embedding is blocked. Tested with syntax and type checks, a server render and a 25-point behavior test in a simulated browser with a fake player; **layout fit was calculated, not measured in a real browser**.

### Shadowing.jsx = sentence drills (route `/drills`; front end only, browser APIs)
12 sentences (tags: everyday / connected speech / keep talking) each with stress pattern, Arabic meaning and an Arabic pronunciation note. Per sentence, 4 steps: **Listen** (browser text-to-speech, slow and normal, voice picker that prefers en-US "Natural" voices), **Say it** (record with `MediaRecorder`, max 20 s), **Compare** (play mine, or model then mine), **Check** (Web Speech `SpeechRecognition`, en-US; words are matched in order with aliases gonna/wanna/gotta/kinda/lemme; shows a percentage and highlights matched/missed words; it checks understandability, not accent). Stats in `localStorage` key `sayit-speaking-stats` (`sec` spoken, `tries` per sentence id); selected voice in `sayit-voice`. Needs Chrome or Edge, internet for recognition, and microphone permission (works on localhost).

### Vocabulary.jsx
10 sample words (levels A2 to C1) with: English word, part of speech and pronunciation hint, Arabic meaning, example sentence with the word highlighted, Arabic translation of the example, speaker buttons (Web Speech API, `en-US`, rate 0.85). Level filters, status filters (All / Learning / Known), search (English or Arabic), "عرفتها" toggle, progress bar. Known words stored in `localStorage` key `sayit-known-words`. Cards have a small tape strip and tilt/pink shadow on hover.

---

## 6. Image assets

Folder `public/images/` (all transparent PNG with a white sticker border):

- **Hero stickers:** `hero-guy`, `bubble-ohyeah`, `bubble-sayit-yellow`, `label-sayit`, `label-gowild`, `megaphone-a`, `megaphone-b`, `chat-heart`, `badge-fun`
- **Decor:** `star-yellow-1`, `star-pink-1`, `star-pink-2`, `spark-yellow-1/2/3`, `spark-pink-1/2`, `zigzag-1` to `zigzag-4`
- **Character poses:** `pose-reading`, `pose-listening`, `pose-writing`, `pose-cards`, `pose-wave`, `pose-thumbs`
- **Collage:** `paper-white/grey/kraft/pink`, `tape-yellow/pink/white/black`, `polaroid-1/2` (transparent window), `arrow-pink/yellow/loop/double`, `circle-black/yellow/pink`, `underline-black/yellow/pink`, `burst-yellow/pink`
- **Step icons:** `step-learn`, `step-use`, `step-own`

Not yet used on the site: papers, tapes, polaroids, most arrows/circles/underlines, `badge`-type extras.

**How they were made:** Gemini generated sheets on flat `#00FF00`. `tools/chroma_cut.py` keys out the green (alpha from `G - max(R,B)`, despill) and splits pieces by connected components. Known limits: `hero-guy` is only about 626 px wide (soft on high-DPI screens); small decor pieces are 30 to 90 px.

**Gemini style block (reuse for new sheets):**
```
Flat vector cartoon sticker style, thick black outlines, bold shapes. Color palette ONLY: hot pink #F0185F, yellow #F2D024, black and white. Every element fully separate with generous empty space between elements (nothing touching or overlapping). Background: one flat solid pure chroma-key green (#00FF00), no gradient, no shadow, no grid, no texture. Do not use green anywhere inside the elements.
```
For the same character in new poses, give Gemini the reference image and say "same character".

---

## 7. Status and open items (snapshot; the live version is in `WORKLOG.md`)

**Unverified:** the latest hero (flying pieces, TALK OUT LOUD!) had been delivered but the user had **not yet sent a screenshot**. Positions and sizes in `heroPieces` and the `.word` font sizes are estimates and probably need tuning.

**Next, in suggested order**
1. Review hero screenshot and tune layout.
2. Mobile layout for the hero (currently only shrinks).
3. **Dashboard** at `/app`: sidebar navigation, progress ring, stats (known words, level, streak), "continue where you left off", section cards. Replaces the temporary Shadowing entry route; should present the speaking ladder as the user's path.
4. Reading page (text with highlighted words, tap a word for Arabic and audio).
5. Listening, then Writing (connectors, sentence ordering).
6. Expand vocabulary to about 40+ words; give inner pages a touch of the collage style (tape, tilt) without hurting readability.
7. **Later:** database + accounts + deploy to the cloud (he already knows Firebase from another project; discuss options before choosing).
8. Final site name, real page title, favicon.

**Known caveats**
- Progress is per browser/device until a database exists.
- `container query units (cqw)` need a modern Chromium/Safari/Firefox.
- Web Speech voice quality depends on the user's device.
- Hero logic is desktop-first (parallax uses the mouse).

---

## 8. Working with GitHub (user workflow)

Before ending a session or switching accounts:
```
git add -A
git commit -m "short clear message about what changed"
git push
git archive --format=zip -o project.zip HEAD
git log -8 -p --stat | Out-File -Encoding utf8 recent-changes.txt
```
Upload `project.zip` and `recent-changes.txt` to the new chat. (On Windows PowerShell use `Out-File -Encoding utf8` as above; a plain `>` writes UTF-16 and the file becomes unreadable. Add `project.zip` and `recent-changes.txt` to `.gitignore`.) In the Claude account used for the next session, "Code execution and file creation" must be enabled so it can open the zip. `git archive` leaves out `node_modules` and `.git`, so the zip stays small. Meaningful commit messages help Claude see what changed.

---

## 9. Session log

Moved to **`WORKLOG.md`** (status, open items, and the dated log of changes by the user and by Claude).
