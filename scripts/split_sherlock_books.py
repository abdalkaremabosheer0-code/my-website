#!/usr/bin/env python3
"""Split The Adventures of Sherlock Holmes (95 JSONs) into 12 standalone books in src/data/reading/."""
import json
import os
import re
from pathlib import Path

READING_DIR = Path(__file__).resolve().parent.parent / "src" / "data" / "reading"

STORIES = {
    "scandal": {
        "id": "sherlock-scandal-in-bohemia",
        "title": "A Scandal in Bohemia",
        "arTitle": "فضيحة في بوهيميا",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_scandal.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "ملك بوهيميا يلجأ متخفياً إلى شيرلوك هولمز لاستعادة صورة حساسة بحوزة المغنية الذكية آيرين أدلر؛ المواجهة الوحيدة التي هزمت دهاء هولمز.",
    },
    "red-headed": {
        "id": "sherlock-red-headed-league",
        "title": "The Red-Headed League",
        "arTitle": "رابطة ذوي الشعر الأحمر",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_red_headed.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "تاجر رهنٍ ذو شعر أحمر يُعيَّن براتب مغرٍ لنسخ الموسوعة البريطانية، ثم تختفي الرابطة فجأة؛ فيكتشف هولمز مخططاً جريئاً للسطو تحت الأرض.",
    },
    "identity": {
        "id": "sherlock-case-of-identity",
        "title": "A Case of Identity",
        "arTitle": "قضية هوية",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_identity.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "تختفي آثار خطيب شابة في صباح يوم زفافها داخل عربة أجرة في لندن؛ فيفكّ هولمز لغز الرسائل المطبوعة على الآلة الكاتبة ويكشف خدعة قريبة جداً.",
    },
    "boscombe": {
        "id": "sherlock-boscombe-valley",
        "title": "The Boscombe Valley Mystery",
        "arTitle": "لغز وادي بوسكومب",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_boscombe.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "جريمة قتل غامضة عند بركة وادي بوسكومب الريفية توجّه أصابع الاتهام نحو الابن الوحيد، بينما تقود آثار الأقدام في الوحل هولمز إلى سر قديم من أستراليا.",
    },
    "orange": {
        "id": "sherlock-five-orange-pips",
        "title": "The Five Orange Pips",
        "arTitle": "بذور البرتقال الخمس",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_orange.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "في ليلة عاصفة، يصل شاب مرعوب إلى شارع بيكر حاملاً مظروفاً يحتوي على خمس بذور برتقال جافة، نذير موتٍ لاحق عائلته عبر المحيط.",
    },
    "twisted": {
        "id": "sherlock-twisted-lip",
        "title": "The Man with the Twisted Lip",
        "arTitle": "الرجل ذو الشفة الملتوية",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_twisted.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "يختفي رجل أعمال محترم في وكرٍ مشبوه على ضفاف التايمز ولا يبقى منه سوى ملابسه ومتسول غريب مشوّه الوجه؛ فيكشف هولمز أغرب سر تنكر في لندن.",
    },
    "blue": {
        "id": "sherlock-blue-carbuncle",
        "title": "The Adventure of the Blue Carbuncle",
        "arTitle": "مغامرة الجوهرة الزرقاء",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_blue.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "في أجواء عيد الميلاد المثلجة بلندن، تقود قبعة قديمة وإوزة مفقودة شيرلوك هولمز في مطاردة شيّقة خلف جوهرة الكونتيسة الزرقاء المسروقة.",
    },
    "speckled": {
        "id": "sherlock-speckled-band",
        "title": "The Adventure of the Speckled Band",
        "arTitle": "مغامرة العصابة المرقطة",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_speckled.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "تستنجد هيلين ستونر بهولمز بعدما سمعت في غرفتها المغلقة الصفير الغامض نفسه الذي سبق وفاة توأمها بصرخة «العصابة المرقطة!» في قصر ستوك موران.",
    },
    "engineer": {
        "id": "sherlock-engineers-thumb",
        "title": "The Adventure of the Engineer's Thumb",
        "arTitle": "مغامرة إبهام المهندس",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_engineer.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "مهندس هيدروليك شاب ينجو بأعجوبة من فخ مكبس حديدي قاتل في منزل ريفي معزول، ويحمل لهولمز لغزاً مثيراً يقود إلى عصابة تزوير عملات.",
    },
    "noble": {
        "id": "sherlock-noble-bachelor",
        "title": "The Adventure of the Noble Bachelor",
        "arTitle": "مغامرة العازب النبيل",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_noble.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "تختفي عروس أمريكية ثرية فور خروجها من حفل زفافها الأرستقراطي في لندن ويُعثر على فستانها قرب بحيرة السيربنتين، فيكشف هولمز الحقيقة خلف الهروب.",
    },
    "beryl": {
        "id": "sherlock-beryl-coronet",
        "title": "The Adventure of the Beryl Coronet",
        "arTitle": "مغامرة التاج المرصع بالبيريل",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_beryl.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "تُسرق ثلاث جواهر ثمينة من تاج ملكي أودِع أمانةً لدى مصرفي مرموق في ليلة مثلجة، ويُتَّهم ابنه بالسرقة؛ فيقرأ هولمز الحقيقة من آثار الأقدام في الثلج.",
    },
    "beeches": {
        "id": "sherlock-copper-beeches",
        "title": "The Adventure of the Copper Beeches",
        "arTitle": "مغامرة شجر الزان النحاسي",
        "author": "Arthur Conan Doyle",
        "cover": "/images/reading/sherlock_cover_beeches.webp",
        "type": "novel",
        "level": "C1",
        "summaryAr": "مربية ذكية تقبل وظيفة براتب استثنائي في قصر ريفي معزول بشروط غريبة ومريبة، فتستعين بشيرلوك هولمز لكشف السر المظلم خلف الجناح المغلق.",
    },
}

PATTERN = re.compile(r"^sherlock-(.+)-p(\d+)\.json$")


def main():
    updated = 0
    counts = {}
    for path in sorted(READING_DIR.glob("sherlock-*.json")):
        m = PATTERN.match(path.name)
        if not m:
            print(f"SKIP unmatched file: {path.name}")
            continue
        slug, part_str = m.group(1), m.group(2)
        if slug not in STORIES:
            raise KeyError(f"Unknown Sherlock story slug '{slug}' in {path.name}")
        part_num = int(part_str)
        book_meta = STORIES[slug]

        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)

        data["cover"] = book_meta["cover"]
        data["book"] = dict(book_meta)
        data["chapterNumber"] = part_num
        data["chapterLabel"] = f"Part {part_num}"

        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")

        updated += 1
        counts[slug] = counts.get(slug, 0) + 1

    print(f"Successfully updated {updated} Sherlock JSON files across {len(counts)} standalone books:")
    for slug in STORIES:
        print(f"  - {STORIES[slug]['title']} ({STORIES[slug]['arTitle']}): {counts.get(slug, 0)} parts")


if __name__ == "__main__":
    main()
