# VIDEO PIPELINE: how a video becomes a lesson

A lesson = **timing from an SRT file** (exact) + **Arabic translation, word meanings and hard words from Gemini** + **a card (title, category, summary)**. The site only reads the final file in `src/data/videos/<slug>.json`.

## Who does what
| Step | Who | Tool |
|---|---|---|
| 1 Pick a video (1 to 3 min, clear American speech, embedding allowed) | the founder | YouTube |
| 2 Get the SRT | the founder | his subtitle site |
| 3 Lesson JSON (prompt 1) | the founder | Gemini (a Gem named "Sayit Lesson" holds the prompt) |
| 4 Review (prompt 2) | the founder | Gemini, new chat |
| 5 Card JSON (prompt 3) | the founder | Gemini |
| 6 Merge and validate: times from the SRT, clean the words, check Arabic highlights | the founder | the Studio page `/studio` |
| 7 Put the file in `src/data/videos/`, commit, push | the founder | |

Test that embedding is allowed: open `https://www.youtube.com/embed/VIDEO_ID` in a tab (or use "Test embed here" in `/studio`).

## Using the Studio (`http://localhost:5173/studio`)
1. Paste the YouTube link (a thumbnail appears; test embedding inline right there).
2. Choose the SRT file (or paste it). A transcription credit in block 1 is detected and removed.
3. Use the **Gemini prompts** one-click copy bar to copy Prompt 1, 2, or 3 with your SRT/JSON already attached.
4. Paste Gemini's lesson JSON and card JSON. The title, Arabic title and category are filled in; check them.
5. Type the channel name (remembered next time), choose the license, add a note if needed.
6. Press **Check and build**. Red = must fix; yellow = check; blue = fixed automatically. Use **Edit** on any line to tweak text, timing, speaker, or `arMatch` directly.
7. If green: **Add to batch** (repeat for more videos), then **Download ZIP**, extract it inside the project folder, then `git add -A`, `git commit`, `git push`.

## Prompt 1: lesson (put it in the Gem)
```
You are an expert English teacher for Arabic speakers learning American English. I will send you an SRT subtitle file. Turn it into a bilingual lesson.

Reply with ONLY valid JSON (no markdown, no comments, no text before or after) in exactly this shape:
{"lines":[{"from":1,"to":2,"speaker":"","en":"...","ar":"...","note":"","words":[{"en":"...","ar":"...","hard":true,"kind":"word","ar_match":"..."}]}]}

Rules:
1. ONE SPEAKER PER LINE (CRITICAL): NEVER combine two different speakers in the same line. Every time the speaker changes, ALWAYS start a new line — even if a turn is just 1 or 2 words (like "Okay." or "Sorry."). If the video has 2+ speakers, put a short label in "speaker" (e.g. "Guard", "Prisoner", or "Speaker 1", "Speaker 2"); for a single-speaker video leave "speaker": "".
2. Group consecutive SRT blocks of the SAME speaker into natural sentences or short chunks: about 2 to 6 seconds and at most about 12 words (about 70 characters), so each line fits on one or two lines of the screen. Split longer sentences at natural pauses. "from" and "to" are SRT block numbers, inclusive. Skip blocks that contain ONLY [Music] or transcription credits (never include them in from/to). Every spoken block belongs to exactly one line, in order. NEVER write or change any times.
3. "en": the spoken text of those blocks, cleaned (fix obvious caption errors, remove [Music], transcription credits and similar). Keep the speaker's real words, including slang.
4. "ar": a natural, simple Modern Standard Arabic translation of the whole line (meaning, not word by word).
5. "words": include ONLY words and expressions with their own meaning (nouns, verbs, adjectives, adverbs, idioms, slang, fixed phrases). SKIP pronouns, articles, prepositions, auxiliaries, conjunctions, contractions like I'm/we're, and people's names. Use the exact surface form written in "en", without punctuation. For idioms, slang or fixed phrases use ONE entry with the full phrase.
   - "ar": a standalone Arabic word or phrase (never a prefix or suffix such as ي, ه, بـ).
   - "hard": true only if the word is B2 level or above, or uncommon or unfamiliar for a learner. Otherwise false. At most 4 true per line, the most useful ones.
   - "kind": "slang" for slang, informal speech and idioms; otherwise "word".
   - "ar_match": REQUIRED when hard is true: the exact Arabic substring inside this line's "ar" that matches the word. It must appear in "ar" character for character AND only once; if the same Arabic word appears twice, include a neighbouring word so it is unique.
6. "note": optional short note IN ARABIC (never English) about connected speech or pronunciation in this line. Otherwise "".
7. Never output CEFR levels.
8. Before replying, check: valid JSON, never two speakers in one line, every spoken block covered exactly once, every ar_match found verbatim and only once in its line's "ar".

Long videos: split the SRT into pieces of about 40 blocks and send them one by one.
```
Then send the SRT.

## Prompt 2: review (new chat; use the deepest thinking mode available)
```
Act as a senior English-Arabic translator and a careful JSON validator. I will send an SRT file and a lesson JSON made from it. Check and FIX the JSON, then reply with ONLY valid JSON in this shape:
{"lines":[ ...same line objects, corrected... ]}

Check:
1. ONE SPEAKER PER LINE: Split any line that merges two different speakers into separate lines with matching SRT block numbers. Keep "speaker" consistent for dialogues (or "" for single-speaker videos).
2. Every spoken SRT block appears in exactly one line, in order (from/to correct), no overlaps; credit-only or [Music]-only blocks are excluded.
3. "en" matches what is said; no sound cues like [Music]; no transcription credits.
4. "ar" is accurate and natural and keeps the tone (casual stays casual). Fix mistranslations.
5. "words": only content words; no pronouns, articles, prepositions, auxiliaries, names; every "en" appears in the line's "en" exactly; every "ar" is a standalone Arabic word or phrase that fits the context (never a prefix or suffix); hard words are truly B2+ or uncommon; at most 4 hard per line; slang and idioms have kind "slang".
6. Every hard entry has "ar_match" that appears character for character AND only once inside that line's "ar".
7. "note" is in Arabic or empty.
8. Never change or invent times.

SRT:
[paste]

JSON:
[paste]
```

## Prompt 3: card
```
I will send a lesson JSON (English lines). Reply with ONLY valid JSON:
{"title_en":"...","title_ar":"...","summary_ar":"one or two simple Arabic sentences about what happens","you_will_learn_ar":["...","...","..."],"category":"one of: street, interviews, entertainment, humor, podcasts, biology, chemistry, physics, technology, health, sports, news, food, animals, daily-life, education, work, travel, opinions, social-life, storytelling","tags":["..."],"key_phrases":[{"en":"...","ar":"..."}],"connected_speech":[{"en":"...","ar":"..."}]}

Rules: key_phrases = the 5 most useful natural phrases in the video (3 to 6 words each). connected_speech = ONLY reductions, contractions or linking that actually appear in the text (for example I'm, there's, gonna if it is really said); max 5. Keep the Arabic simple.

Lesson JSON:
[paste]
```

## Prompt 4: mascot and sticker art (Gemini image generation)
Always attach the character reference image and start with this style block:
```
Flat vector cartoon sticker style, thick black outlines, bold shapes. Color palette ONLY: hot pink #F0185F, yellow #F2D024, black and white. Every element fully separate with generous empty space between elements (nothing touching or overlapping). Background: one flat solid pure chroma-key green (#00FF00), no gradient, no shadow, no grid, no texture, no labels, no captions, no numbers. Do not use green anywhere inside the elements. Generate at the highest resolution available.
```

## Final file format: `src/data/videos/<slug>.json`
```
{ "id", "order", "ytId", "title", "titleAr", "category", "credit", "license",
  "summaryAr", "learnAr": [], "keyPhrases": [{en, ar}], "connected": [{en, ar}], "tags": [],
  "lines": [ { "start", "end", "speaker", "en", "ar", "note",
               "words": [ { "en", "ar", "hard", "kind": "word|slang", "arMatch" } ] } ] }
```
- `start` and `end` (seconds) are computed from the SRT blocks `from` and `to`, never from Gemini.
- `speaker` is optional (short label for dialogues, omitted for single-speaker videos).
- Yellow = hard word (`kind: word`), pink = slang or idiom (`kind: slang`). The same color marks the Arabic match.
- Categories and their icons: `src/data/categories.js`.

## Merge and validation rules
1. Every spoken SRT block 1..N is covered exactly once, in order.
2. One speaker per line; never merge two speakers into one box.
3. Every `words[].en` appears in the line's `en` (case-insensitive).
4. Every hard word has `arMatch` that appears exactly once in the line's `ar`.
5. At most 4 hard words per line.
6. Drop entries for function words and any gloss that is only a prefix or suffix.
7. Remove transcription credits from the first block (for example "Transcribed by TurboScribe") and ignore credit-only blocks when computing line start/end.
8. `note` must be Arabic.

## Content and rights
Every video needs `credit` (shown under the player) and `license`. The site plays videos with the official YouTube player and links back to YouTube; it never hosts them. Before a public launch, check each video's license; transcripts and translations of copyrighted videos are a risk.
