#!/usr/bin/env python3
"""Audit local src/data/music/*.json start-time shifts vs original LRCLIB baseline."""
import argparse, glob, json, os

BASELINE = {
  "adele-chasing-pavements": {
    "order": 183,
    "start0": 5.94
  },
  "adele-easy-on-me": {
    "order": 136,
    "start0": 12.58
  },
  "adele-hello": {
    "order": 96,
    "start0": 5.84
  },
  "adele-love-in-the-dark": {
    "order": 161,
    "start0": 19.7
  },
  "adele-rolling-in-the-deep": {
    "order": 158,
    "start0": 5.1
  },
  "adele-send-my-love": {
    "order": 198,
    "start0": 0.07
  },
  "adele-set-fire-to-the-rain": {
    "order": 110,
    "start0": 8.48
  },
  "adele-skyfall": {
    "order": 118,
    "start0": 32.24
  },
  "adele-someone-like-you": {
    "order": 25,
    "start0": 14.74
  },
  "alan-walker-faded": {
    "order": 52,
    "start0": 10.91
  },
  "alec-benjamin-let-me-down-slowly": {
    "order": 5,
    "start0": 6.38
  },
  "alicia-keys-if-i-aint-got-you": {
    "order": 82,
    "start0": 9.63
  },
  "alicia-keys-no-one": {
    "order": 205,
    "start0": 11.29
  },
  "arctic-monkeys-505": {
    "order": 59,
    "start0": 11.52
  },
  "arctic-monkeys-do-i-wanna-know": {
    "order": 70,
    "start0": 29.13
  },
  "arctic-monkeys-i-wanna-be-yours": {
    "order": 61,
    "start0": 17.83
  },
  "arctic-monkeys-no-1-party-anthem": {
    "order": 78,
    "start0": 3.37
  },
  "avicii-wake-me-up": {
    "order": 40,
    "start0": 9.1
  },
  "backstreet-boys-i-want-it-that-way": {
    "order": 51,
    "start0": 3.11
  },
  "bastille-pompeii": {
    "order": 42,
    "start0": 2.44
  },
  "beach-house-space-song": {
    "order": 64,
    "start0": 52.96
  },
  "ben-e-king-stand-by-me": {
    "order": 3,
    "start0": 16.19
  },
  "benson-boone-beautiful-things": {
    "order": 133,
    "start0": 6.37
  },
  "beyonce-halo": {
    "order": 123,
    "start0": 25.84
  },
  "bill-withers-aint-no-sunshine": {
    "order": 8,
    "start0": 0.44
  },
  "bill-withers-lovely-day": {
    "order": 201,
    "start0": 20.5
  },
  "billie-eilish-birds-of-a-feather": {
    "order": 22,
    "start0": 3.48
  },
  "billie-eilish-chihiro": {
    "order": 146,
    "start0": 2.17
  },
  "billie-eilish-everything-i-wanted": {
    "order": 186,
    "start0": 17.33
  },
  "billie-eilish-lovely": {
    "order": 125,
    "start0": 20.82
  },
  "billie-eilish-ocean-eyes": {
    "order": 89,
    "start0": 12.98
  },
  "billie-eilish-what-was-i-made-for": {
    "order": 90,
    "start0": 4.23
  },
  "billie-eilish-when-the-partys-over": {
    "order": 92,
    "start0": 17.68
  },
  "billie-eilish-wildflower": {
    "order": 91,
    "start0": 15.16
  },
  "bruno-mars-count-on-me": {
    "order": 6,
    "start0": 5.03
  },
  "bruno-mars-grenade": {
    "order": 124,
    "start0": 4.44
  },
  "bruno-mars-just-the-way-you-are": {
    "order": 155,
    "start0": 17.66
  },
  "bruno-mars-talking-to-the-moon": {
    "order": 112,
    "start0": 7.54
  },
  "bruno-mars-when-i-was-your-man": {
    "order": 98,
    "start0": 13.46
  },
  "calum-scott-you-are-the-reason": {
    "order": 31,
    "start0": 16.73
  },
  "celine-dion-my-heart-will-go-on": {
    "order": 100,
    "start0": 20.52
  },
  "chappell-roan-good-luck-babe": {
    "order": 147,
    "start0": 12.22
  },
  "charlie-puth-attention": {
    "order": 207,
    "start0": 5.51
  },
  "charlie-puth-we-dont-talk-anymore": {
    "order": 35,
    "start0": 0.12
  },
  "christina-perri-a-thousand-years": {
    "order": 20,
    "start0": 20.79
  },
  "cigarettes-after-sex-apocalypse": {
    "order": 57,
    "start0": 34.18
  },
  "cigarettes-after-sex-cry": {
    "order": 62,
    "start0": 54.7
  },
  "cigarettes-after-sex-heavenly": {
    "order": 73,
    "start0": 18.55
  },
  "cigarettes-after-sex-sweet": {
    "order": 76,
    "start0": 0.47
  },
  "colbie-caillat-bubbly": {
    "order": 204,
    "start0": 15.79
  },
  "coldplay-a-sky-full-of-stars": {
    "order": 144,
    "start0": 16.88
  },
  "coldplay-clocks": {
    "order": 182,
    "start0": 28.94
  },
  "coldplay-fix-you": {
    "order": 102,
    "start0": 13.18
  },
  "coldplay-sparks": {
    "order": 157,
    "start0": 32.64
  },
  "coldplay-the-scientist": {
    "order": 113,
    "start0": 27.68
  },
  "coldplay-viva-la-vida": {
    "order": 104,
    "start0": 13.06
  },
  "coldplay-yellow": {
    "order": 12,
    "start0": 33.18
  },
  "conan-gray-heather": {
    "order": 60,
    "start0": 24.54
  },
  "corinne-bailey-rae-put-your-records-on": {
    "order": 203,
    "start0": 8.21
  },
  "crowded-house-dont-dream-its-over": {
    "order": 202,
    "start0": 13.42
  },
  "cyndi-lauper-time-after-time": {
    "order": 196,
    "start0": 14.67
  },
  "d4vd-here-with-me": {
    "order": 80,
    "start0": 19.46
  },
  "d4vd-romantic-homicide": {
    "order": 148,
    "start0": 15.88
  },
  "david-kushner-daylight": {
    "order": 54,
    "start0": 17.39
  },
  "dua-lipa-dont-start-now": {
    "order": 185,
    "start0": 2.39
  },
  "dua-lipa-levitating": {
    "order": 172,
    "start0": 9.44
  },
  "eagles-hotel-california": {
    "order": 97,
    "start0": 52.75
  },
  "earth-wind-and-fire-september": {
    "order": 195,
    "start0": 18.79
  },
  "ed-sheeran-bad-habits": {
    "order": 179,
    "start0": 0.6
  },
  "ed-sheeran-castle-on-the-hill": {
    "order": 184,
    "start0": 7.6
  },
  "ed-sheeran-perfect": {
    "order": 10,
    "start0": 1.49
  },
  "ed-sheeran-photograph": {
    "order": 103,
    "start0": 18.11
  },
  "ed-sheeran-shivers": {
    "order": 164,
    "start0": 12.36
  },
  "ed-sheeran-thinking-out-loud": {
    "order": 111,
    "start0": 1.18
  },
  "ellie-goulding-love-me-like-you-do": {
    "order": 127,
    "start0": 18.9
  },
  "elton-john-im-still-standing": {
    "order": 188,
    "start0": 11.68
  },
  "elton-john-rocket-man": {
    "order": 130,
    "start0": 1.75
  },
  "elton-john-your-song": {
    "order": 117,
    "start0": 9.06
  },
  "elvis-presley-cant-help-falling-in-love": {
    "order": 13,
    "start0": 7.33
  },
  "fleetwood-mac-dreams": {
    "order": 165,
    "start0": 15.65
  },
  "fleetwood-mac-landslide": {
    "order": 187,
    "start0": 13.64
  },
  "frank-ocean-thinkin-bout-you": {
    "order": 87,
    "start0": 7.37
  },
  "frank-sinatra-fly-me-to-the-moon": {
    "order": 11,
    "start0": 8.2
  },
  "girl-in-red-we-fell-in-love-in-october": {
    "order": 75,
    "start0": 18.33
  },
  "gotye-somebody-that-i-used-to-know": {
    "order": 45,
    "start0": 18.96
  },
  "harry-styles-adore-you": {
    "order": 192,
    "start0": 10.23
  },
  "harry-styles-as-it-was": {
    "order": 30,
    "start0": 0.79
  },
  "harry-styles-falling": {
    "order": 150,
    "start0": 20.18
  },
  "harry-styles-sign-of-the-times": {
    "order": 143,
    "start0": 16.89
  },
  "hozier-take-me-to-church": {
    "order": 142,
    "start0": 0.68
  },
  "hozier-too-sweet": {
    "order": 153,
    "start0": 19.72
  },
  "imagine-dragons-believer": {
    "order": 108,
    "start0": 7.82
  },
  "imagine-dragons-demons": {
    "order": 27,
    "start0": 0.02
  },
  "james-arthur-say-you-wont-let-go": {
    "order": 16,
    "start0": 10.18
  },
  "james-bay-let-it-go": {
    "order": 41,
    "start0": 22.48
  },
  "jason-mraz-im-yours": {
    "order": 15,
    "start0": 12.75
  },
  "john-denver-take-me-home-country-roads": {
    "order": 24,
    "start0": 6.42
  },
  "john-legend-all-of-me": {
    "order": 19,
    "start0": 8.65
  },
  "john-lennon-imagine": {
    "order": 107,
    "start0": 14.58
  },
  "john-mayer-new-light": {
    "order": 199,
    "start0": 16.55
  },
  "joji-glimpse-of-us": {
    "order": 67,
    "start0": 17.09
  },
  "journey-dont-stop-believin": {
    "order": 166,
    "start0": 17.7
  },
  "justin-bieber-love-yourself": {
    "order": 34,
    "start0": 0.49
  },
  "jvke-golden-hour": {
    "order": 135,
    "start0": 15.39
  },
  "katy-perry-firework": {
    "order": 39,
    "start0": 8.46
  },
  "katy-perry-roar": {
    "order": 115,
    "start0": 5.89
  },
  "keane-somewhere-only-we-know": {
    "order": 50,
    "start0": 24.51
  },
  "kodaline-all-i-want": {
    "order": 37,
    "start0": 10.06
  },
  "lady-gaga-bruno-mars-die-with-a-smile": {
    "order": 131,
    "start0": 9.26
  },
  "lana-del-rey-born-to-die": {
    "order": 132,
    "start0": 14.36
  },
  "lana-del-rey-chemtrails-over-the-country-club": {
    "order": 95,
    "start0": 1.24
  },
  "lana-del-rey-cinnamon-girl": {
    "order": 77,
    "start0": 2.67
  },
  "lana-del-rey-dark-paradise": {
    "order": 139,
    "start0": 15.94
  },
  "lana-del-rey-love": {
    "order": 94,
    "start0": 19.97
  },
  "lana-del-rey-margaret": {
    "order": 152,
    "start0": 37.72
  },
  "lana-del-rey-mariners-apartment-complex": {
    "order": 160,
    "start0": 36.99
  },
  "lana-del-rey-old-money": {
    "order": 145,
    "start0": 0.18
  },
  "lana-del-rey-radio": {
    "order": 159,
    "start0": 8.44
  },
  "lana-del-rey-say-yes-to-heaven": {
    "order": 55,
    "start0": 19.82
  },
  "lana-del-rey-summertime-sadness": {
    "order": 48,
    "start0": 17.38
  },
  "lana-del-rey-video-games": {
    "order": 71,
    "start0": 23.56
  },
  "lana-del-rey-west-coast": {
    "order": 93,
    "start0": 17.51
  },
  "lana-del-rey-young-and-beautiful": {
    "order": 47,
    "start0": 15.39
  },
  "laufey-falling-behind": {
    "order": 200,
    "start0": 12.45
  },
  "laufey-from-the-start": {
    "order": 167,
    "start0": 4.85
  },
  "lauv-i-like-me-better": {
    "order": 32,
    "start0": 8.04
  },
  "lewis-capaldi-before-you-go": {
    "order": 162,
    "start0": 3.16
  },
  "lewis-capaldi-someone-you-loved": {
    "order": 14,
    "start0": 8.91
  },
  "linkin-park-numb": {
    "order": 84,
    "start0": 21.7
  },
  "lord-huron-the-night-we-met": {
    "order": 58,
    "start0": 30.72
  },
  "lorde-royals": {
    "order": 191,
    "start0": 0.05
  },
  "louis-armstrong-what-a-wonderful-world": {
    "order": 122,
    "start0": 8.12
  },
  "lukas-graham-7-years": {
    "order": 17,
    "start0": 19.73
  },
  "mac-demarco-chamber-of-reflection": {
    "order": 68,
    "start0": 38.76
  },
  "maroon-5-memories": {
    "order": 23,
    "start0": 10.25
  },
  "maroon-5-sunday-morning": {
    "order": 189,
    "start0": 8.35
  },
  "marvin-gaye-aint-no-mountain-high-enough": {
    "order": 180,
    "start0": 6.01
  },
  "mazzy-star-fade-into-you": {
    "order": 63,
    "start0": 20.26
  },
  "men-i-trust-show-me-how": {
    "order": 69,
    "start0": 25.8
  },
  "michael-buble-feeling-good": {
    "order": 128,
    "start0": 1.93
  },
  "michael-jackson-billie-jean": {
    "order": 86,
    "start0": 29.67
  },
  "michael-jackson-human-nature": {
    "order": 181,
    "start0": 10.88
  },
  "miley-cyrus-flowers": {
    "order": 43,
    "start0": 7.63
  },
  "miley-cyrus-wrecking-ball": {
    "order": 129,
    "start0": 7.55
  },
  "mitski-my-love-mine-all-mine": {
    "order": 65,
    "start0": 9.21
  },
  "noah-kahan-stick-season": {
    "order": 154,
    "start0": 3.78
  },
  "norah-jones-dont-know-why": {
    "order": 169,
    "start0": 10.54
  },
  "oasis-wonderwall": {
    "order": 44,
    "start0": 23.09
  },
  "olivia-rodrigo-traitor": {
    "order": 141,
    "start0": 19.18
  },
  "onerepublic-apologize": {
    "order": 121,
    "start0": 16.19
  },
  "onerepublic-counting-stars": {
    "order": 21,
    "start0": 0.41
  },
  "onerepublic-i-aint-worried": {
    "order": 193,
    "start0": 6.84
  },
  "owl-city-fireflies": {
    "order": 46,
    "start0": 21.77
  },
  "passenger-let-her-go": {
    "order": 2,
    "start0": 26.05
  },
  "pharrell-williams-happy": {
    "order": 206,
    "start0": 2.19
  },
  "radiohead-fake-plastic-trees": {
    "order": 79,
    "start0": 2.99
  },
  "radiohead-no-surprises": {
    "order": 72,
    "start0": 25.42
  },
  "rihanna-diamonds": {
    "order": 101,
    "start0": 1.7
  },
  "ruth-b-dandelions": {
    "order": 18,
    "start0": 12.14
  },
  "sade-smooth-operator": {
    "order": 175,
    "start0": 24.16
  },
  "sam-smith-im-not-the-only-one": {
    "order": 114,
    "start0": 24.89
  },
  "sam-smith-stay-with-me": {
    "order": 26,
    "start0": 10.95
  },
  "sam-smith-too-good-at-goodbyes": {
    "order": 163,
    "start0": 0.42
  },
  "shawn-mendes-mercy": {
    "order": 178,
    "start0": 13.5
  },
  "shawn-mendes-stitches": {
    "order": 119,
    "start0": 6.91
  },
  "shawn-mendes-treat-you-better": {
    "order": 28,
    "start0": 11.65
  },
  "sia-chandelier": {
    "order": 105,
    "start0": 1.29
  },
  "sia-snowman": {
    "order": 151,
    "start0": 6.34
  },
  "sia-unstoppable": {
    "order": 29,
    "start0": 11.39
  },
  "sixpence-none-the-richer-kiss-me": {
    "order": 197,
    "start0": 19.59
  },
  "snow-patrol-chasing-cars": {
    "order": 53,
    "start0": 6.85
  },
  "stephen-sanchez-until-i-found-you": {
    "order": 9,
    "start0": 13.0
  },
  "stevie-wonder-isnt-she-lovely": {
    "order": 194,
    "start0": 7.64
  },
  "stevie-wonder-superstition": {
    "order": 174,
    "start0": 29.25
  },
  "sting-shape-of-my-heart": {
    "order": 171,
    "start0": 24.18
  },
  "taylor-swift-august": {
    "order": 156,
    "start0": 6.31
  },
  "taylor-swift-blank-space": {
    "order": 109,
    "start0": 5.58
  },
  "taylor-swift-cardigan": {
    "order": 149,
    "start0": 6.79
  },
  "taylor-swift-cruel-summer": {
    "order": 137,
    "start0": 5.54
  },
  "taylor-swift-enchanted": {
    "order": 190,
    "start0": 13.21
  },
  "taylor-swift-love-story": {
    "order": 36,
    "start0": 17.44
  },
  "taylor-swift-you-belong-with-me": {
    "order": 120,
    "start0": 7.37
  },
  "tears-for-fears-everybody-wants-to-rule-the-world": {
    "order": 168,
    "start0": 28.78
  },
  "teddy-swims-lose-control": {
    "order": 138,
    "start0": 4.59
  },
  "the-beatles-here-comes-the-sun": {
    "order": 173,
    "start0": 14.52
  },
  "the-beatles-let-it-be": {
    "order": 49,
    "start0": 12.66
  },
  "the-beatles-yesterday": {
    "order": 126,
    "start0": 5.06
  },
  "the-chainsmokers-coldplay-something-just-like-this": {
    "order": 116,
    "start0": 7.71
  },
  "the-lumineers-ho-hey": {
    "order": 33,
    "start0": 15.46
  },
  "the-neighbourhood-reflections": {
    "order": 56,
    "start0": 9.38
  },
  "the-neighbourhood-softcore": {
    "order": 74,
    "start0": 21.14
  },
  "the-neighbourhood-sweater-weather": {
    "order": 4,
    "start0": 21.08
  },
  "the-police-every-breath-you-take": {
    "order": 99,
    "start0": 15.45
  },
  "the-script-hall-of-fame": {
    "order": 38,
    "start0": 21.21
  },
  "the-smiths-please-please-please-let-me-get-what-i-want": {
    "order": 81,
    "start0": 2.76
  },
  "the-smiths-there-is-a-light-that-never-goes-out": {
    "order": 66,
    "start0": 4.75
  },
  "the-weeknd-blinding-lights": {
    "order": 88,
    "start0": 27.39
  },
  "the-weeknd-die-for-you": {
    "order": 140,
    "start0": 29.12
  },
  "the-weeknd-out-of-time": {
    "order": 170,
    "start0": 18.12
  },
  "the-weeknd-save-your-tears": {
    "order": 134,
    "start0": 8.37
  },
  "toto-africa": {
    "order": 85,
    "start0": 31.34
  },
  "tracy-chapman-fast-car": {
    "order": 83,
    "start0": 20.73
  },
  "vance-joy-riptide": {
    "order": 7,
    "start0": 10.25
  },
  "whitney-houston-i-wanna-dance-with-somebody": {
    "order": 177,
    "start0": 5.82
  },
  "whitney-houston-i-will-always-love-you": {
    "order": 106,
    "start0": 0.56
  },
  "zak-azoury-circe": {
    "order": 1,
    "start0": 8.22
  }
}

def main():
    ap = argparse.ArgumentParser(description="Audit or revert Whisper sync shifts vs original LRCLIB timestamps.")
    ap.add_argument("--threshold", type=float, default=0.7, help="Minimum |shift| in seconds to report (default: 0.7)")
    ap.add_argument("--revert-slugs", nargs="*", help="Revert specific slugs back to original LRCLIB start offset")
    args = ap.parse_args()

    if args.revert_slugs:
        for slug in args.revert_slugs:
            path = os.path.join("src", "data", "music", f"{slug}.json")
            if slug not in BASELINE or not os.path.exists(path):
                print(f"SKIP (not found): {slug}")
                continue
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
            if not d.get("lines"):
                continue
            delta = round(BASELINE[slug]["start0"] - d["lines"][0]["start"], 2)
            for ln in d["lines"]:
                ln["start"] = round(max(0.0, ln["start"] + delta), 2)
                ln["end"] = round(max(ln["start"] + 0.1, ln["end"] + delta), 2)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False, indent=2)
                f.write("\n")
            print(f"REVERTED {slug}: applied {delta:+.2f}s -> start0={d['lines'][0]['start']}")
        return

    early, late, ok = [], [], 0
    for path in sorted(glob.glob("src/data/music/*.json")):
        slug = os.path.basename(path)[:-5]
        if slug not in BASELINE:
            continue
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        if not d.get("lines"):
            continue
        diff = round(d["lines"][0]["start"] - BASELINE[slug]["start0"], 2)
        if diff <= -args.threshold:
            early.append((BASELINE[slug]["order"], slug, diff))
        elif diff >= args.threshold:
            late.append((BASELINE[slug]["order"], slug, diff))
        else:
            ok += 1

    print(f"Checked {len(early) + len(late) + ok} songs (threshold >= {args.threshold}s):")
    print(f"  OK / small shift (< {args.threshold}s): {ok}")
    print(f"  Shifted EARLY (negative, Whisper-early suspects): {len(early)}")
    print(f"  Shifted LATE  (positive, usually YouTube intro):  {len(late)}")

    if early:
        print("\n--- SHIFTED EARLY (negative) ---")
        for order, slug, diff in sorted(early, key=lambda x: x[2]):
            print(f"#{order:>3} {slug:44} | {diff:+.2f}s")

    if late:
        print("\n--- SHIFTED LATE (positive) ---")
        for order, slug, diff in sorted(late, key=lambda x: -x[2]):
            print(f"#{order:>3} {slug:44} | {diff:+.2f}s")

if __name__ == "__main__":
    main()