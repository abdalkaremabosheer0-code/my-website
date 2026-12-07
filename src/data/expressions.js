// بنك التعابير الاصطلاحية (Idioms) والأمثال (Proverbs) والاقتباسات (Quotes) لموقع sayit.
// يدعم التحميل التلقائي لأي ملفات JSON إضافية داخل src/data/expressions/*.json

export const EXP_TYPES = [
  { id: 'all', label: 'All' },
  { id: 'idiom', label: 'Idioms' },
  { id: 'proverb', label: 'Proverbs' },
  { id: 'quote', label: 'Quotes' },
]

export const EXP_VIBES = [
  { id: 'all', label: 'All Vibes' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'work', label: 'Work & Study' },
  { id: 'motivation', label: 'Motivation' },
  { id: 'wisdom', label: 'Wisdom' },
]

const BASE_EXPRESSIONS = [
  // ==================== IDIOMS ====================
  {
    slug: 'break-a-leg',
    type: 'idiom',
    vibe: 'everyday',
    en: 'Break a leg!',
    ar: 'بالتوفيق! حظاً سعيداً!',
    literalAr: 'اكسر ساقاً!',
    whenAr: 'تُقال لشخص قبل عرض أو مقابلة عمل أو امتحان أو أداء على المسرح لتمنّي التوفيق له بطريقة ودودة (أصلها من المسرح حيث كانوا يتشاءمون من قول Good luck).',
    example: {
      en: 'You’ve practiced all week for this interview—go in there and break a leg!',
      ar: 'لقد تدرّبت طوال الأسبوع لهذه المقابلة—ادخل وبالتوفيق!',
    },
  },
  {
    slug: 'bite-the-bullet',
    type: 'idiom',
    vibe: 'motivation',
    en: 'Bite the bullet',
    ar: 'يتشجّع ويواجه أمراً صعباً لا مفر منه',
    literalAr: 'يعضّ الرصاصة',
    whenAr: 'عندما تؤجّل مهمة صعبة أو مزعجة ثم تقرر أخيراً أن تواجهها وتنتهي منها (مثل مكالمة محرجة أو دراسة مادة صعبة).',
    example: {
      en: 'I hated recording my own voice at first, but I bit the bullet and did it anyway.',
      ar: 'كرهت تسجيل صوتي في البداية، لكنني تشجّعت وفعلتها على أي حال.',
    },
  },
  {
    slug: 'burn-the-midnight-oil',
    type: 'idiom',
    vibe: 'work',
    en: 'Burn the midnight oil',
    ar: 'يسهر حتى وقت متأخر للدراسة أو العمل',
    literalAr: 'يحرق زيت منتصف الليل',
    whenAr: 'شائعة جداً بين طلاب الجامعات والمبرمجين عند السهر لإنهاء مشروع أو مذاكرة قبل الامتحان.',
    example: {
      en: 'She’s been burning the midnight oil all week to finish her graduation project.',
      ar: 'إنها تسهر حتى وقت متأخر طوال الأسبوع لإنهاء مشروع تخرجها.',
    },
  },
  {
    slug: 'piece-of-cake',
    type: 'idiom',
    vibe: 'everyday',
    en: 'A piece of cake',
    ar: 'سهل جداً (مثل شربة ماء)',
    literalAr: 'قطعة كعك',
    whenAr: 'تُستخدم في الحديث اليومي لوصف اختبار أو مهمة أسهل بكثير مما توقعت.',
    arabicEq: 'زي شربة المي',
    example: {
      en: 'Once you get used to the rhythm, shadowing short clips is a piece of cake.',
      ar: 'بمجرد أن تعتاد على الإيقاع، يصبح تكرار المقاطع القصيرة سهلاً جداً.',
    },
  },
  {
    slug: 'under-the-weather',
    type: 'idiom',
    vibe: 'everyday',
    en: 'Under the weather',
    ar: 'متوعّك قليلاً، لا يشعر أنه بخير',
    literalAr: 'تحت الطقس',
    whenAr: 'طريقة مهذبة ويومية للقول إنك مريض قليلاً أو متعب (نزلة برد خفيفة أو إرهاق) دون مبالغة.',
    example: {
      en: 'I’m feeling a bit under the weather today, so I’ll study from home.',
      ar: 'أشعر بتوعّك بسيط اليوم، لذا سأدرس من البيت.',
    },
  },
  {
    slug: 'hit-the-nail-on-the-head',
    type: 'idiom',
    vibe: 'work',
    en: 'Hit the nail on the head',
    ar: 'أصاب كبد الحقيقة / وصَفَ المشكلة بدقة تامة',
    literalAr: 'ضرب المسمار على رأسه',
    whenAr: 'تقولها عندما يلخّص شخص ما السبب الحقيقي لمشكلة أو يعطي إجابة دقيقة 100%.',
    arabicEq: 'جابها عالجرح / أصاب الهدف',
    example: {
      en: 'You hit the nail on the head—we don’t need more buttons, we need clearer design.',
      ar: 'أصبت كبد الحقيقة—لا نحتاج أزراراً أكثر، بل تصميماً أوضح.',
    },
  },
  {
    slug: 'cut-corners',
    type: 'idiom',
    vibe: 'work',
    en: 'Cut corners',
    ar: 'يختصر الطريق على حساب الجودة (يُهمِل التفاصيل)',
    literalAr: 'يقطع الزوايا',
    whenAr: 'تُستخدم بمعنى سلبي عندما يستعجل شخص لإنجاز عمل بسرعة أو بتكلفة أقل لكن بجودة رديئة.',
    example: {
      en: 'Never cut corners on audio timing—even half a second off ruins the experience.',
      ar: 'لا تتساهل أبداً في توقيت الصوت—حتى نصف ثانية خطأ يفسد التجربة.',
    },
  },
  {
    slug: 'once-in-a-blue-moon',
    type: 'idiom',
    vibe: 'everyday',
    en: 'Once in a blue moon',
    ar: 'نادراً جداً، مرة كل فترة طويلة',
    literalAr: 'مرة في القمر الأزرق',
    whenAr: 'تُستخدم لوصف شيء يحدث على فترات متباعدة جداً.',
    arabicEq: 'في السنة حسنة',
    example: {
      en: 'He only checks his old social media accounts once in a blue moon.',
      ar: 'هو لا يتفقد حساباته القديمة على التواصل الاجتماعي إلا نادراً جداً.',
    },
  },
  {
    slug: 'get-out-of-hand',
    type: 'idiom',
    vibe: 'everyday',
    en: 'Get out of hand',
    ar: 'يخرج عن السيطرة',
    literalAr: 'يخرج من اليد',
    whenAr: 'عندما يتضخّم موقف أو نقاش أو مشروع ويصبح من الصعب التحكم فيه.',
    example: {
      en: 'What started as a small debate quickly got out of hand.',
      ar: 'ما بدأ كنقاش بسيط خرج سريعاً عن السيطرة.',
    },
  },
  {
    slug: 'on-the-same-page',
    type: 'idiom',
    vibe: 'work',
    en: 'On the same page',
    ar: 'متفقان ويفهمان الأمر بنفس الطريقة',
    literalAr: 'على نفس الصفحة',
    whenAr: 'شائعة جداً في العمل الجماعي والاجتماعات للتأكد من أن الجميع متفق على الخطة.',
    example: {
      en: 'Let’s do a quick recap so we’re all on the same page before we start.',
      ar: 'دعنا نراجع سريعاً حتى نكون جميعاً على اتفاق وفهم واحد قبل أن نبدأ.',
    },
  },

  // ==================== PROVERBS ====================
  {
    slug: 'actions-speak-louder',
    type: 'proverb',
    vibe: 'wisdom',
    en: 'Actions speak louder than words.',
    ar: 'الأفعال أبلغ من الأقوال.',
    literalAr: 'الأفعال تتحدث بصوت أعلى من الكلمات.',
    whenAr: 'تُقال للتأكيد على أن ما يفعله الشخص فعلياً أهم بكثير مما يعد به أو يقوله.',
    arabicEq: 'العبرة بالأفعال لا بالأقوال',
    example: {
      en: 'Don’t just say you want to be fluent—practice ten minutes daily. Actions speak louder than words.',
      ar: 'لا تقل فقط إنك تريد أن تصبح طليقاً—تدرّب عشر دقائق يومياً، فالأفعال أبلغ من الأقوال.',
    },
  },
  {
    slug: 'blessing-in-disguise',
    type: 'proverb',
    vibe: 'wisdom',
    en: 'A blessing in disguise.',
    ar: 'رُبّ ضارّةٍ نافعة (نعمة في ثوب محنة).',
    literalAr: 'نعمة متخفّية.',
    whenAr: 'عندما يبدو أمر ما سيئاً في البداية، ثم تكتشف لاحقاً أنه فتح لك باباً أفضل بكثير.',
    arabicEq: 'وعسى أن تكرهوا شيئاً وهو خير لكم',
    example: {
      en: 'Missing that job offer turned out to be a blessing in disguise because I built my own project.',
      ar: 'ضياع عرض العمل ذاك كان نعمة متخفّية لأنني بنيت مشروعي الخاص.',
    },
  },
  {
    slug: 'dont-count-your-chickens',
    type: 'proverb',
    vibe: 'wisdom',
    en: "Don't count your chickens before they hatch.",
    ar: 'لا تستبق الأحداث وتحتفل بنتيجة لم تتحقق بعد.',
    literalAr: 'لا تعدّ كتاكيتك قبل أن تفقس.',
    whenAr: 'تحذير لطيف لشخص يبني خططاً كبيرة على نجاح لم يتم حسمه بعد.',
    arabicEq: 'لا تبع السمك في البحر',
    example: {
      en: 'The interview went well, but don’t count your chickens before they hatch—wait for the email.',
      ar: 'سارت المقابلة بشكل جيد، لكن لا تستبق الأحداث—انتظر الإيميل الرسمي.',
    },
  },
  {
    slug: 'better-late-than-never',
    type: 'proverb',
    vibe: 'everyday',
    en: 'Better late than never.',
    ar: 'أن تأتي متأخراً خير من ألا تأتي أبداً.',
    literalAr: 'متأخراً أفضل من أبداً.',
    whenAr: 'تُستخدم للتشجيع على البدء بأمر مفيد حتى لو تأخرت، أو بمزاح لطيف عندما يصل صديقك متأخراً.',
    example: {
      en: 'I finally started learning English seriously at 22—better late than never!',
      ar: 'بدأت أخيراً بتعلم الإنجليزية بجدية في سن 22—أن تبدأ متأخراً خير من ألا تبدأ أبداً!',
    },
  },
  {
    slug: 'practice-makes-perfect',
    type: 'proverb',
    vibe: 'motivation',
    en: 'Practice makes perfect.',
    ar: 'التكرار والتمرين يصنعان الإتقان.',
    literalAr: 'الممارسة تصنع الكمال.',
    whenAr: 'تُقال لتشجيع شخص يتعلم مهارة جديدة (لغة، برمجة، نطق) بأن الإتقان يأتي بالتكرار.',
    example: {
      en: 'Your pronunciation might feel awkward today, but practice makes perfect.',
      ar: 'قد يبدو نطقك غريباً اليوم، لكن التمرين المستمر يصنع الإتقان.',
    },
  },
  {
    slug: 'when-in-rome',
    type: 'proverb',
    vibe: 'wisdom',
    en: 'When in Rome, do as the Romans do.',
    ar: 'احترم عادات المكان الذي أنت فيه وتأقلم مع أهله.',
    literalAr: 'عندما تكون في روما، افعل كما يفعل الرومان.',
    whenAr: 'تُقال عند السفر أو الانتقال لبيئة جديدة وتبنّي أسلوب الناس المحليين في الطعام أو الكلام أو العادات.',
    arabicEq: 'إن دخلت بلداً فاحترم عادات أهله',
    example: {
      en: 'I’d never tried spicy street food before, but when in Rome, do as the Romans do.',
      ar: 'لم أجرّب طعام الشارع الحار من قبل، لكن عندما تكون في بلد جديد جرّب ما يفعله أهله.',
    },
  },
  {
    slug: 'rome-wasnt-built-in-a-day',
    type: 'proverb',
    vibe: 'motivation',
    en: "Rome wasn't built in a day.",
    ar: 'الإنجازات العظيمة تحتاج وقتاً وصبراً ولا تُبنى في يوم واحد.',
    literalAr: 'روما لم تُبنَ في يوم واحد.',
    whenAr: 'لتهدئة شخص مستعجل على النتائج في تعلم اللغة أو بناء مشروع كبير.',
    example: {
      en: 'Don’t get frustrated after one week—Rome wasn’t built in a day.',
      ar: 'لا تُحبط بعد أسبوع واحد—الإنجازات الكبيرة لا تُبنى في يوم وليلة.',
    },
  },
  {
    slug: 'where-theres-a-will',
    type: 'proverb',
    vibe: 'motivation',
    en: "Where there's a will, there's a way.",
    ar: 'حيث توجد الإرادة، يوجد الطريق.',
    literalAr: 'حيث توجد إرادة، يوجد سبيل.',
    whenAr: 'تُستخدم لتحفيز شخص يواجه عقبات صعبة بأن الإصرار يفتح له حلاً دائماً.',
    example: {
      en: 'Even without expensive courses, you can master English—where there’s a will, there’s a way.',
      ar: 'حتى بدون دورات مكلفة يمكنك إتقان الإنجليزية—حيث توجد الإرادة يوجد الطريق.',
    },
  },

  // ==================== QUOTES ====================
  {
    slug: 'slowly-as-long-as-not-stop',
    type: 'quote',
    vibe: 'motivation',
    author: 'Confucius',
    en: 'It does not matter how slowly you go as long as you do not stop.',
    ar: 'لا يهم مدى بطء تقدمك، طالما أنك لا تتوقف.',
    literalAr: 'لا يهم كم ببطء تسير طالما أنك لا تتوقف.',
    whenAr: 'اقتباس مثالي لأيام الفتور أو بطء التقدم في الدراسة وتعلم اللغات؛ يذكّرك أن الاستمرارية أهم من السرعة.',
    example: {
      en: 'Even five words a day adds up—it does not matter how slowly you go as long as you do not stop.',
      ar: 'حتى خمس كلمات يومياً تتراكم—لا يهم بطء السير طالما أنك لا تتوقف.',
    },
  },
  {
    slug: 'middle-of-difficulty',
    type: 'quote',
    vibe: 'wisdom',
    author: 'Albert Einstein',
    en: 'In the middle of difficulty lies opportunity.',
    ar: 'في قلب كل صعوبة تكمن فرصة.',
    literalAr: 'في منتصف الصعوبة تقع الفرصة.',
    whenAr: 'تُقال عند مواجهة أزمة أو تحدٍ كبير لتشجيع النظر إلى الجانب الإيجابي وما يمكن تعلمه منه.',
    example: {
      en: 'Every bug we fixed taught us how to build cleaner code—in the middle of difficulty lies opportunity.',
      ar: 'كل خطأ أصلحناه علّمنا كتابة كود أنظف—في قلب الصعوبة تكمن الفرصة.',
    },
  },
  {
    slug: 'only-way-great-work',
    type: 'quote',
    vibe: 'work',
    author: 'Steve Jobs',
    en: 'The only way to do great work is to love what you do.',
    ar: 'الطريقة الوحيدة لإنجاز عمل عظيم هي أن تحب ما تفعله.',
    literalAr: 'الطريقة الوحيدة لفعل عمل عظيم هي أن تحب ما تفعله.',
    whenAr: 'اقتباس شهير في عالم الإبداع والعمل والمشاريع المستقلة.',
    example: {
      en: 'Pick topics and songs you actually enjoy—the only way to do great work is to love what you do.',
      ar: 'اختر مواضيع وأغاني تستمتع بها فعلاً—فالطريقة الوحيدة لإنجاز عمل عظيم هي أن تحب ما تفعله.',
    },
  },
  {
    slug: 'limits-of-my-language',
    type: 'quote',
    vibe: 'wisdom',
    author: 'Ludwig Wittgenstein',
    en: 'The limits of my language mean the limits of my world.',
    ar: 'حدود لغتي تعني حدود عالمي.',
    literalAr: 'حدود لغتي تعني حدود عالمي.',
    whenAr: 'اقتباس فلسفي رائع يعبّر عن كيف توسّع اللغة الجديدة طريقة تفكيرك وأفقك في الحياة.',
    example: {
      en: 'Learning a new language isn’t just grammar—the limits of my language mean the limits of my world.',
      ar: 'تعلم لغة جديدة ليس مجرد قواعد—حدود لغتي تعني حدود عالمي.',
    },
  },
  {
    slug: 'secret-of-getting-ahead',
    type: 'quote',
    vibe: 'motivation',
    author: 'Mark Twain',
    en: 'The secret of getting ahead is getting started.',
    ar: 'سرّ التقدّم هو أن تبدأ.',
    literalAr: 'سرّ التقدّم للأمام هو البدء.',
    whenAr: 'ممتازة لكسر التسويف والتفكير الزائد قبل بدء مشروع أو جلسة مذاكرة.',
    example: {
      en: 'Stop waiting for the perfect schedule—the secret of getting ahead is getting started.',
      ar: 'توقّف عن انتظار الجدول المثالي—سرّ التقدّم هو أن تبدأ.',
    },
  },
  {
    slug: 'expert-was-once-beginner',
    type: 'quote',
    vibe: 'motivation',
    author: 'Helen Hayes',
    en: 'The expert in anything was once a beginner.',
    ar: 'كل خبير في أي مجال كان يوماً ما مبتدئاً.',
    literalAr: 'الخبير في أي شيء كان ذات مرة مبتدئاً.',
    whenAr: 'تُقال لتخفيف التوتر والخجل عند ارتكاب الأخطاء في بدايات التحدث بالإنجليزية.',
    example: {
      en: 'Don’t laugh at your first recording—the expert in anything was once a beginner.',
      ar: 'لا تسخر من تسجيلك الأول—كل خبير في أي مجال كان يوماً ما مبتدئاً.',
    },
  },
]

// تحميل تلقائي مباشر (بدون شروط) لأي ملفات JSON إضافية داخل src/data/expressions/*.json
const extraModules = import.meta.glob('./expressions/*.json', { eager: true })
const EXTRA_EXPRESSIONS = Object.values(extraModules).flatMap((m) => {
  const raw = m && m.default ? m.default : m
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.items)) return raw.items
  return raw && raw.en ? [raw] : []
})

const seen = new Set()
export const EXPRESSIONS = [...BASE_EXPRESSIONS, ...EXTRA_EXPRESSIONS].filter((x) => {
  if (!x || !x.en) return false
  const slug = String(x.slug || x.en).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!slug || seen.has(slug)) return false
  seen.add(slug)
  x.slug = slug
  return true
})

export function getExpressionOfTheDay(d = new Date()) {
  if (!EXPRESSIONS.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return EXPRESSIONS[seed % EXPRESSIONS.length]
}

export function typeLabel(id) {
  return (EXP_TYPES.find((t) => t.id === id) || { label: id }).label
}

export function vibeLabel(id) {
  return (EXP_VIBES.find((v) => v.id === id) || { label: id }).label
}
