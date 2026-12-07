// بنك المفردات الأساسية لموقع sayit.
// كل كلمة لها صفحة تفصيلية مستقلة (/vocabulary/:slug) تضم: التعريف، عائلة الكلمة، المتلازمات، المرادفات والأضداد، وأمثلة واقعية.

export const VOCAB_LEVELS = ['All', 'A2', 'B1', 'B2', 'C1']

export const VOCAB_TOPICS = [
  { id: 'all', label: 'All Topics' },
  { id: 'daily', label: 'Daily Life' },
  { id: 'academic', label: 'Academic' },
  { id: 'work', label: 'Work & Career' },
  { id: 'mindset', label: 'Mindset' },
]

const BASE_WORDS = [
  {
    slug: 'curious',
    word: 'curious',
    level: 'A2',
    pos: 'adjective',
    topic: 'daily',
    say: 'KYOOR-ee-us',
    ipa: '/ˈkjʊr.i.əs/',
    ar: 'فضولي، شغوف بالمعرفة',
    definition: 'Eager to know, learn, or understand something new.',
    nuanceAr: 'تُستخدم غالباً بمعنى إيجابي (حب الاستطلاع والتعلم)، وتأتي عادةً مع حرف الجر about.',
    family: [
      { form: 'curiosity', pos: 'noun', ar: 'الفضول، حب الاستطلاع' },
      { form: 'curious', pos: 'adjective', ar: 'فضولي' },
      { form: 'curiously', pos: 'adverb', ar: 'بفضول، على نحو غريب' },
    ],
    collocations: [
      { en: 'curious about', ar: 'فضولي بشأن' },
      { en: 'naturally curious', ar: 'فضولي بطبعه' },
      { en: 'out of curiosity', ar: 'من باب الفضول' },
      { en: 'satisfy your curiosity', ar: 'يشبع فضوله' },
    ],
    synonyms: ['inquisitive', 'eager', 'interested', 'intrigued'],
    antonyms: ['indifferent', 'uninterested', 'apathetic'],
    examples: [
      { en: 'She is curious about how memory works during sleep.', ar: 'هي فضولية لمعرفة كيف تعمل الذاكرة أثناء النوم.' },
      { en: 'Just out of curiosity, why did you choose that university?', ar: 'من باب الفضول فقط، لماذا اخترت تلك الجامعة؟' },
      { en: 'Good learners stay curious even after they master the basics.', ar: 'المتعلمون الجيدون يبقون فضوليين حتى بعد إتقان الأساسيات.' },
    ],
  },
  {
    slug: 'grateful',
    word: 'grateful',
    level: 'B1',
    pos: 'adjective',
    topic: 'daily',
    say: 'GRAYT-ful',
    ipa: '/ˈɡreɪt.fəl/',
    ar: 'ممتن، شاكر',
    definition: 'Feeling or showing deep thanks for something someone has done or for what you have.',
    nuanceAr: 'تأتي مع to للشخص (grateful to you) ومع for للشيء (grateful for your help).',
    family: [
      { form: 'gratitude', pos: 'noun', ar: 'الامتنان، الشكر' },
      { form: 'grateful', pos: 'adjective', ar: 'ممتن' },
      { form: 'gratefully', pos: 'adverb', ar: 'بامتنان' },
      { form: 'ungrateful', pos: 'adjective', ar: 'جاحد، غير ممتن' },
    ],
    collocations: [
      { en: 'deeply grateful', ar: 'ممتن بشدة' },
      { en: 'grateful for the opportunity', ar: 'ممتن لهذه الفرصة' },
      { en: 'eternally grateful', ar: 'ممتن إلى الأبد' },
      { en: 'express gratitude', ar: 'يعبّر عن الامتنان' },
    ],
    synonyms: ['thankful', 'appreciative', 'indebted'],
    antonyms: ['ungrateful', 'thankless', 'unappreciative'],
    examples: [
      { en: "I'm deeply grateful for all the time you spent helping me.", ar: 'أنا ممتن بشدة لكل الوقت الذي قضيته في مساعدتي.' },
      { en: 'We are grateful to everyone who supported the project early on.', ar: 'نحن ممتنون لكل من دعم المشروع منذ بدايته.' },
      { en: 'Writing down three things you are grateful for can lift your mood.', ar: 'كتابة ثلاثة أشياء تشعر بالامتنان لها قد تحسّن مزاجك.' },
    ],
  },
  {
    slug: 'achieve',
    word: 'achieve',
    level: 'B1',
    pos: 'verb',
    topic: 'work',
    say: 'uh-CHEEV',
    ipa: '/əˈtʃiːv/',
    ar: 'يحقق، ينجز',
    definition: 'To successfully reach a goal or result, especially through steady effort and skill.',
    nuanceAr: 'تُستخدم مع الأهداف والنتائج (goal, success, balance) وليس مع المهام اليومية البسيطة.',
    family: [
      { form: 'achieve', pos: 'verb', ar: 'يحقق' },
      { form: 'achievement', pos: 'noun', ar: 'إنجاز' },
      { form: 'achievable', pos: 'adjective', ar: 'قابل للتحقيق' },
      { form: 'achiever', pos: 'noun', ar: 'شخص منجز' },
    ],
    collocations: [
      { en: 'achieve a goal', ar: 'يحقق هدفاً' },
      { en: 'achieve balance', ar: 'يحقق التوازن' },
      { en: 'achieve fluency', ar: 'يصل إلى الطلاقة' },
      { en: 'a major achievement', ar: 'إنجاز كبير' },
    ],
    synonyms: ['accomplish', 'attain', 'reach', 'fulfill'],
    antonyms: ['fail', 'abandon', 'miss'],
    examples: [
      { en: 'You can achieve fluency faster by speaking out loud every day.', ar: 'يمكنك تحقيق الطلاقة بشكل أسرع بالتحدث بصوت عالٍ كل يوم.' },
      { en: 'Small daily habits help you achieve big long-term goals.', ar: 'العادات اليومية الصغيرة تساعدك على تحقيق الأهداف الكبيرة بعيدة المدى.' },
      { en: 'Finishing her degree while working full-time was a huge achievement.', ar: 'إنهاء شهادتها أثناء العمل بدوام كامل كان إنجازاً ضخماً.' },
    ],
  },
  {
    slug: 'consistent',
    word: 'consistent',
    level: 'B1',
    pos: 'adjective',
    topic: 'mindset',
    say: 'kun-SIS-tunt',
    ipa: '/kənˈsɪs.tənt/',
    ar: 'مستمر، ثابت، متسق',
    definition: 'Always behaving, happening, or performing in the same steady way over time.',
    nuanceAr: 'من أهم كلمات تطوير الذات والدراسة؛ تصف الاستمرارية المنتظمة بدون انقطاع.',
    family: [
      { form: 'consistency', pos: 'noun', ar: 'الاستمرارية، الثبات' },
      { form: 'consistent', pos: 'adjective', ar: 'مستمر، متسق' },
      { form: 'consistently', pos: 'adverb', ar: 'باستمرار، بثبات' },
      { form: 'inconsistent', pos: 'adjective', ar: 'غير منتظم، متناقض' },
    ],
    collocations: [
      { en: 'stay consistent', ar: 'يحافظ على الاستمرارية' },
      { en: 'consistent effort', ar: 'جهد منتظم' },
      { en: 'consistent results', ar: 'نتائج ثابتة' },
      { en: 'consistent with', ar: 'متسق مع' },
    ],
    synonyms: ['steady', 'reliable', 'regular', 'uniform'],
    antonyms: ['inconsistent', 'erratic', 'unpredictable'],
    examples: [
      { en: 'Ten minutes of consistent practice beats two hours once a month.', ar: 'عشر دقائق من التدريب المستمر أفضل من ساعتين مرة في الشهر.' },
      { en: 'Her results have been remarkably consistent all semester.', ar: 'كانت نتائجها ثابتة بشكل لافت طوال الفصل الدراسي.' },
      { en: 'The data is consistent with what researchers predicted last year.', ar: 'البيانات متسقة مع ما توقعه الباحثون العام الماضي.' },
    ],
  },
  {
    slug: 'clarify',
    word: 'clarify',
    level: 'B1',
    pos: 'verb',
    topic: 'academic',
    say: 'KLAIR-uh-fy',
    ipa: '/ˈkler.ə.faɪ/',
    ar: 'يوضّح، يبيّن',
    definition: 'To make an idea, statement, or situation easier to understand by explaining it clearly.',
    nuanceAr: 'مثالية في الاجتماعات والمحاضرات عندما تطلب أو تعطي توضيحاً لنقطة غامضة.',
    family: [
      { form: 'clarify', pos: 'verb', ar: 'يوضّح' },
      { form: 'clarification', pos: 'noun', ar: 'توضيح' },
      { form: 'clarity', pos: 'noun', ar: 'وضوح' },
      { form: 'clear', pos: 'adjective', ar: 'واضح' },
    ],
    collocations: [
      { en: 'clarify a point', ar: 'يوضّح نقطة' },
      { en: 'clarify expectations', ar: 'يوضّح التوقعات' },
      { en: 'ask for clarification', ar: 'يطلب توضيحاً' },
      { en: 'just to clarify', ar: 'فقط للتوضيح' },
    ],
    synonyms: ['explain', 'elaborate', 'illuminate', 'spell out'],
    antonyms: ['confuse', 'obscure', 'complicate'],
    examples: [
      { en: 'Just to clarify, is the assignment due on Sunday or Monday?', ar: 'فقط للتوضيح، هل موعد تسليم الواجب يوم الأحد أم الإثنين؟' },
      { en: 'The professor used a real-world example to clarify the theory.', ar: 'استخدم الأستاذ مثالاً واقعياً لتوضيح النظرية.' },
      { en: 'Thank you for clarifying that—it makes total sense now.', ar: 'شكراً لتوضيح ذلك—أصبح الأمر منطقياً تماماً الآن.' },
    ],
  },
  {
    slug: 'resilient',
    word: 'resilient',
    level: 'B2',
    pos: 'adjective',
    topic: 'mindset',
    say: 'rih-ZIL-yunt',
    ipa: '/rɪˈzɪl.jənt/',
    ar: 'مرن نفسياً، قادر على التعافي والصمود',
    definition: 'Able to recover quickly from difficulties, setbacks, or tough conditions.',
    nuanceAr: 'لا تعني فقط "مرن" بل تعني القدرة على النهوض مجدداً بعد الصعوبات والضغوط.',
    family: [
      { form: 'resilience', pos: 'noun', ar: 'المرونة النفسية، القدرة على التعافي' },
      { form: 'resilient', pos: 'adjective', ar: 'صامد، قادر على التعافي' },
      { form: 'resiliently', pos: 'adverb', ar: 'بصمود ومرونة' },
    ],
    collocations: [
      { en: 'stay resilient', ar: 'يبقى صامداً' },
      { en: 'build resilience', ar: 'يبني المرونة النفسية' },
      { en: 'emotionally resilient', ar: 'قوي ومرن عاطفياً' },
      { en: 'a resilient community', ar: 'مجتمع صامد وقادر على التعافي' },
    ],
    synonyms: ['tough', 'adaptable', 'strong', 'hardy'],
    antonyms: ['fragile', 'vulnerable', 'weak'],
    examples: [
      { en: 'She stayed resilient even after facing two major setbacks in one year.', ar: 'بقيت صامدة حتى بعد أن واجهت انتكاستين كبيرتين في عام واحد.' },
      { en: 'Travel and new challenges help you build real resilience.', ar: 'السفر والتحديات الجديدة يساعدانك على بناء مرونة حقيقية.' },
      { en: 'Small businesses had to become remarkably resilient to survive.', ar: 'اضطرت المشاريع الصغيرة إلى أن تصبح شديدة الصمود لتستمر.' },
    ],
  },
  {
    slug: 'reluctant',
    word: 'reluctant',
    level: 'B2',
    pos: 'adjective',
    topic: 'daily',
    say: 'rih-LUK-tunt',
    ipa: '/rɪˈlʌk.tənt/',
    ar: 'متردد، غير راغب',
    definition: 'Unwilling or hesitant to do something because you are unsure or do not want to.',
    nuanceAr: 'تأتي غالباً متبوعة بـ to + الفعل (reluctant to speak / reluctant to admit).',
    family: [
      { form: 'reluctance', pos: 'noun', ar: 'تردد، عدم رغبة' },
      { form: 'reluctant', pos: 'adjective', ar: 'متردد، غير راغب' },
      { form: 'reluctantly', pos: 'adverb', ar: 'على مضض، بتردد' },
    ],
    collocations: [
      { en: 'reluctant to speak', ar: 'متردد في التحدث' },
      { en: 'reluctant to admit', ar: 'غير راغب في الاعتراف' },
      { en: 'reluctant to change', ar: 'متردد في التغيير' },
      { en: 'with great reluctance', ar: 'على مضض شديد' },
    ],
    synonyms: ['hesitant', 'unwilling', 'resistant', 'loath'],
    antonyms: ['eager', 'willing', 'enthusiastic'],
    examples: [
      { en: 'Many learners feel reluctant to speak in front of native speakers.', ar: 'يشعر كثير من المتعلمين بالتردد في التحدث أمام الناطقين الأصليين.' },
      { en: 'He was reluctant to admit that his first plan had failed.', ar: 'كان غير راغب في الاعتراف بأن خطته الأولى قد فشلت.' },
      { en: 'She reluctantly agreed to postpone the launch by one week.', ar: 'وافقت على مضض على تأجيل الإطلاق لمدة أسبوع واحد.' },
    ],
  },
  {
    slug: 'thrive',
    word: 'thrive',
    level: 'B2',
    pos: 'verb',
    topic: 'work',
    say: 'THRYV',
    ipa: '/θraɪv/',
    ar: 'يزدهر، ينمو بنجاح',
    definition: 'To grow, develop, or succeed strongly and energetically.',
    nuanceAr: 'تُستخدم مع الأشخاص والمشاريع والنباتات لتدل على النجاح والازدهار وليس مجرد البقاء.',
    family: [
      { form: 'thrive', pos: 'verb', ar: 'يزدهر' },
      { form: 'thriving', pos: 'adjective', ar: 'مزدهر، ناجح بقوة' },
    ],
    collocations: [
      { en: 'thrive under pressure', ar: 'يتألق ويزدهر تحت الضغط' },
      { en: 'thrive on challenges', ar: 'يزدهر في وجود التحديات' },
      { en: 'a thriving business', ar: 'مشروع مزدهر' },
      { en: 'thrive in a team', ar: 'يبدع ضمن فريق' },
    ],
    synonyms: ['flourish', 'prosper', 'bloom', 'succeed'],
    antonyms: ['struggle', 'decline', 'wither', 'fail'],
    examples: [
      { en: 'Small businesses thrive when customers genuinely trust them.', ar: 'تزدهر المشاريع الصغيرة عندما يثق العملاء بها حقاً.' },
      { en: 'Some people panic before a deadline, while others thrive under pressure.', ar: 'يرتبك بعض الناس قبل الموعد النهائي، بينما يتألق آخرون تحت الضغط.' },
      { en: 'This neighborhood has turned into a thriving hub for young designers.', ar: 'تحوّل هذا الحي إلى مركز مزدهر للمصممين الشباب.' },
    ],
  },
  {
    slug: 'elaborate',
    word: 'elaborate',
    level: 'B2',
    pos: 'verb',
    topic: 'academic',
    say: 'ih-LAB-uh-rayt',
    ipa: '/ɪˈlæb.ə.reɪt/',
    ar: 'يشرح بالتفصيل، يتوسّع في الكلام',
    definition: 'To add more details or explain an idea more fully.',
    nuanceAr: 'انتبه للنطق: كفعل تُنطق -rayt (يتوسع في الشرح) مع حرف الجر on، وكصفة تُنطق -rut (مُتقن ومفصّل).',
    family: [
      { form: 'elaborate', pos: 'verb', ar: 'يشرح بالتفصيل' },
      { form: 'elaborate', pos: 'adjective', ar: 'مفصّل، متقن ومعقّد' },
      { form: 'elaboration', pos: 'noun', ar: 'توسّع، تفصيل' },
    ],
    collocations: [
      { en: 'elaborate on a point', ar: 'يتوسع في شرح نقطة' },
      { en: 'care to elaborate?', ar: 'هل تود التوضيح أكثر؟' },
      { en: 'an elaborate plan', ar: 'خطة محكمة ومفصلة' },
      { en: 'need further elaboration', ar: 'يحتاج إلى مزيد من التفصيل' },
    ],
    synonyms: ['expand', 'clarify', 'explain', 'detail'],
    antonyms: ['summarize', 'simplify', 'condense'],
    examples: [
      { en: 'Could you elaborate on that point? I want to make sure I follow.', ar: 'هل يمكنك التوسّع في هذه النقطة؟ أريد التأكد من أنني أفهمك.' },
      { en: 'The speaker refused to elaborate on the leaked report.', ar: 'رفض المتحدث الخوض في تفاصيل التقرير المسرب.' },
      { en: 'In your essay, state your claim first and then elaborate with evidence.', ar: 'في مقالك، اذكر فكرتك أولاً ثم توسّع فيها بالأدلة.' },
    ],
  },
  {
    slug: 'perspective',
    word: 'perspective',
    level: 'B2',
    pos: 'noun',
    topic: 'mindset',
    say: 'per-SPEK-tiv',
    ipa: '/pərˈspek.tɪv/',
    ar: 'وجهة نظر، منظور',
    definition: 'A particular way of thinking about or looking at a situation, shaped by your experience.',
    nuanceAr: 'أعمق وأكثر أناقة من opinion؛ تُستخدم كثيراً في النقاشات الأكاديمية والمقابلات.',
    family: [
      { form: 'perspective', pos: 'noun', ar: 'منظور، وجهة نظر' },
    ],
    collocations: [
      { en: 'from my perspective', ar: 'من منظوري' },
      { en: 'gain a new perspective', ar: 'يكتسب منظوراً جديداً' },
      { en: 'put things into perspective', ar: 'يضع الأمور في نصابها الصحيح' },
      { en: 'a broader perspective', ar: 'نظرة أوسع' },
    ],
    synonyms: ['viewpoint', 'outlook', 'angle', 'standpoint'],
    antonyms: ['blind spot'],
    examples: [
      { en: 'Talking to people from different cultures gives you a broader perspective.', ar: 'التحدث مع أشخاص من ثقافات مختلفة يمنحك نظرة أوسع.' },
      { en: 'Taking a short walk helps put a stressful day into perspective.', ar: 'المشي لمسافة قصيرة يساعد على وضع يوم مرهق في حجمه الطبيعي.' },
      { en: 'From a learner’s perspective, short videos are far less intimidating.', ar: 'من منظور المتعلم، الفيديوهات القصيرة أقل رهبة بكثير.' },
    ],
  },
  {
    slug: 'persuasive',
    word: 'persuasive',
    level: 'B2',
    pos: 'adjective',
    topic: 'academic',
    say: 'per-SWAY-siv',
    ipa: '/pərˈsweɪ.sɪv/',
    ar: 'مُقنِع، مؤثّر',
    definition: 'Good at convincing someone to believe an idea or take a specific action.',
    nuanceAr: 'كلمة أساسية في الكتابة الأكاديمية والعروض التقديمية (persuasive essay / argument).',
    family: [
      { form: 'persuade', pos: 'verb', ar: 'يُقنع' },
      { form: 'persuasion', pos: 'noun', ar: 'الإقناع' },
      { form: 'persuasive', pos: 'adjective', ar: 'مُقنِع' },
      { form: 'persuasively', pos: 'adverb', ar: 'بشكل مُقنع' },
    ],
    collocations: [
      { en: 'a persuasive argument', ar: 'حجة مقنعة' },
      { en: 'persuasive evidence', ar: 'أدلة مقنعة' },
      { en: 'persuasive speaker', ar: 'متحدث مقنع' },
      { en: 'persuasive writing', ar: 'الكتابة الإقناعية' },
    ],
    synonyms: ['convincing', 'compelling', 'influential', 'credible'],
    antonyms: ['unconvincing', 'weak', 'implausible'],
    examples: [
      { en: 'Real numbers make your argument much more persuasive.', ar: 'الأرقام الحقيقية تجعل حجتك أكثر إقناعاً بكثير.' },
      { en: 'She gave a persuasive presentation that won over the entire team.', ar: 'قدمت عرضاً مقنعاً كسبت به تأييد الفريق بالكامل.' },
      { en: 'It was hard to argue with such persuasive evidence.', ar: 'كان من الصعب المجادلة أمام أدلة مقنعة بهذا الشكل.' },
    ],
  },
  {
    slug: 'overwhelmed',
    word: 'overwhelmed',
    level: 'B2',
    pos: 'adjective',
    topic: 'daily',
    say: 'oh-ver-WELMD',
    ipa: '/ˌoʊ.vərˈwelmd/',
    ar: 'مُرهَق تماماً، غارق في الضغط أو المشاعر',
    definition: 'Feeling completely buried by too much work, stress, or strong emotion.',
    nuanceAr: 'يستخدمها الأمريكيون يومياً للتعبير عن ضغط الدراسة أو العمل (I feel overwhelmed).',
    family: [
      { form: 'overwhelm', pos: 'verb', ar: 'يُثقل، يغمر' },
      { form: 'overwhelmed', pos: 'adjective', ar: 'مُرهق، غارق' },
      { form: 'overwhelming', pos: 'adjective', ar: 'ساحق، ضاغط جداً' },
      { form: 'overwhelmingly', pos: 'adverb', ar: 'بشكل ساحق' },
    ],
    collocations: [
      { en: 'feel overwhelmed', ar: 'يشعر بالإرهاق والضغط' },
      { en: 'overwhelmed by work', ar: 'غارق في العمل' },
      { en: 'an overwhelming response', ar: 'تفاعل هائل' },
      { en: 'overwhelmed with gratitude', ar: 'يغمره الامتنان' },
    ],
    synonyms: ['swamped', 'stressed', 'buried', 'exhausted'],
    antonyms: ['calm', 'composed', 'in control'],
    examples: [
      { en: 'When you feel overwhelmed, break the task into one tiny first step.', ar: 'عندما تشعر بالضغط الشديد، قسّم المهمة إلى خطوة أولى صغيرة جداً.' },
      { en: 'Most beginners get overwhelmed when they try to memorize 50 words a day.', ar: 'يشعر معظم المبتدئين بالإرهاق عندما يحاولون حفظ 50 كلمة يومياً.' },
      { en: 'We were overwhelmed by the warm feedback from our friends.', ar: 'غمرنا التفاعل الدافئ من أصدقائنا.' },
    ],
  },
  {
    slug: 'collaborate',
    word: 'collaborate',
    level: 'B2',
    pos: 'verb',
    topic: 'work',
    say: 'kuh-LAB-uh-rayt',
    ipa: '/kəˈlæb.ə.reɪt/',
    ar: 'يتعاون، يعمل معاً على مشروع',
    definition: 'To work jointly with other people or teams to create or achieve something.',
    nuanceAr: 'تأتي مع with للشخص (collaborate with designers) ومع on للمشروع (collaborate on a project).',
    family: [
      { form: 'collaborate', pos: 'verb', ar: 'يتعاون' },
      { form: 'collaboration', pos: 'noun', ar: 'تعاون، شراكة' },
      { form: 'collaborative', pos: 'adjective', ar: 'تعاوني' },
      { form: 'collaborator', pos: 'noun', ar: 'شريك في العمل' },
    ],
    collocations: [
      { en: 'collaborate closely', ar: 'يتعاون عن كثب' },
      { en: 'collaborate on a project', ar: 'يتعاون في مشروع' },
      { en: 'in collaboration with', ar: 'بالتعاون مع' },
      { en: 'collaborative effort', ar: 'جهد تعاوني' },
    ],
    synonyms: ['cooperate', 'partner', 'team up', 'work together'],
    antonyms: ['compete', 'work solo'],
    examples: [
      { en: 'Developers and designers need to collaborate closely from day one.', ar: 'يحتاج المطورون والمصممون إلى التعاون عن كثب منذ اليوم الأول.' },
      { en: 'Two universities collaborated on this study about memory retention.', ar: 'تعاونت جامعتان في هذه الدراسة حول الاحتفاظ بالذاكرة.' },
      { en: 'The app was built in collaboration with English teachers.', ar: 'تم بناء التطبيق بالتعاون مع معلمي لغة إنجليزية.' },
    ],
  },
  {
    slug: 'prioritize',
    word: 'prioritize',
    level: 'B2',
    pos: 'verb',
    topic: 'work',
    say: 'pry-OR-uh-tyz',
    ipa: '/praɪˈɔːr.ə.taɪz/',
    ar: 'يرتّب الأولويات، يعطي الأولوية',
    definition: 'To decide which tasks or goals are most important and deal with them first.',
    nuanceAr: 'كلمة عملية جداً في تنظيم الوقت والدراسة والعمل.',
    family: [
      { form: 'prioritize', pos: 'verb', ar: 'يعطي الأولوية' },
      { form: 'priority', pos: 'noun', ar: 'أولوية' },
      { form: 'prioritization', pos: 'noun', ar: 'ترتيب الأولويات' },
    ],
    collocations: [
      { en: 'prioritize your tasks', ar: 'ترتّب أولويات مهامك' },
      { en: 'top priority', ar: 'أولوية قصوى' },
      { en: 'prioritize quality over speed', ar: 'تفضيل الجودة على السرعة' },
      { en: 'set clear priorities', ar: 'يحدد أولويات واضحة' },
    ],
    synonyms: ['rank', 'focus on', 'put first'],
    antonyms: ['neglect', 'deprioritize', 'ignore'],
    examples: [
      { en: 'When exams are close, you have to prioritize the hardest subjects first.', ar: 'عندما تقترب الامتحانات، عليك إعطاء الأولوية للمواد الأصعب أولاً.' },
      { en: 'We prioritize clear design over cramming in extra buttons.', ar: 'نحن نعطي الأولوية للتصميم الواضح على حشر أزرار إضافية.' },
      { en: 'Getting enough sleep should always be a top priority.', ar: 'الحصول على نوم كافٍ يجب أن يكون دائماً أولوية قصوى.' },
    ],
  },
  {
    slug: 'ambiguous',
    word: 'ambiguous',
    level: 'C1',
    pos: 'adjective',
    topic: 'academic',
    say: 'am-BIG-yoo-us',
    ipa: '/æmˈbɪɡ.ju.əs/',
    ar: 'غامض، يحتمل أكثر من معنى',
    definition: 'Open to more than one interpretation; not clear or definite.',
    nuanceAr: 'أدق من vague؛ تُستخدم عندما يمكن فهم الجملة أو القرار بأكثر من طريقة.',
    family: [
      { form: 'ambiguity', pos: 'noun', ar: 'غموض، التباس' },
      { form: 'ambiguous', pos: 'adjective', ar: 'غامض، ملتبس' },
      { form: 'ambiguously', pos: 'adverb', ar: 'بشكل غامض' },
      { form: 'unambiguous', pos: 'adjective', ar: 'واضح لا لبس فيه' },
    ],
    collocations: [
      { en: 'deliberately ambiguous', ar: 'غامض عن قصد' },
      { en: 'ambiguous instructions', ar: 'تعليمات غامضة' },
      { en: 'an ambiguous ending', ar: 'نهاية مفتوحة وغامضة' },
      { en: 'remove ambiguity', ar: 'يزيل اللبس والغموض' },
    ],
    synonyms: ['unclear', 'vague', 'cryptic', 'equivocal'],
    antonyms: ['clear', 'explicit', 'unambiguous', 'definite'],
    examples: [
      { en: 'The instructions were so ambiguous that everyone built something different.', ar: 'كانت التعليمات غامضة جداً لدرجة أن كل شخص بنى شيئاً مختلفاً.' },
      { en: 'The movie ended on an ambiguous note, leaving viewers debating for days.', ar: 'انتهى الفيلم بنهاية غامضة تركت المشاهدين يتناقشون لأيام.' },
      { en: 'Good academic writing avoids ambiguous pronouns whenever possible.', ar: 'الكتابة الأكاديمية الجيدة تتجنب الضمائر الملتبسة قدر الإمكان.' },
    ],
  },
  {
    slug: 'meticulous',
    word: 'meticulous',
    level: 'C1',
    pos: 'adjective',
    topic: 'work',
    say: 'muh-TIK-yuh-lus',
    ipa: '/məˈtɪk.jə.ləs/',
    ar: 'دقيق جداً، شديد العناية بالتفاصيل',
    definition: 'Showing extreme care and precision about every small detail.',
    nuanceAr: 'تأتي غالباً مع about أو in (meticulous about details) وتُعد مدحاً قوياً في العمل والبحث.',
    family: [
      { form: 'meticulous', pos: 'adjective', ar: 'شديد الدقة' },
      { form: 'meticulously', pos: 'adverb', ar: 'بدقة متناهية' },
      { form: 'meticulousness', pos: 'noun', ar: 'الدقة المتناهية' },
    ],
    collocations: [
      { en: 'meticulous attention to detail', ar: 'اهتمام دقيق بالتفاصيل' },
      { en: 'meticulous planning', ar: 'تخطيط متقن ودقيق' },
      { en: 'meticulous research', ar: 'بحث شديد الدقة' },
      { en: 'meticulously crafted', ar: 'مصنوع بدقة متناهية' },
    ],
    synonyms: ['thorough', 'precise', 'scrupulous', 'careful'],
    antonyms: ['careless', 'sloppy', 'hasty'],
    examples: [
      { en: 'She is meticulous about timing every subtitle down to a fraction of a second.', ar: 'إنها دقيقة جداً في ضبط توقيت كل سطر ترجمة حتى أجزاء الثانية.' },
      { en: 'Months of meticulous planning made the event run effortlessly.', ar: 'أشهر من التخطيط المتقن جعلت الحدث يسير بسلاسة تامة.' },
      { en: 'The notes were meticulously organized by topic and date.', ar: 'كانت الملاحظات مرتبة بدقة متناهية حسب الموضوع والتاريخ.' },
    ],
  },
  {
    slug: 'inevitable',
    word: 'inevitable',
    level: 'C1',
    pos: 'adjective',
    topic: 'mindset',
    say: 'in-EV-ih-tuh-bul',
    ipa: '/ɪnˈev.ɪ.tə.bəl/',
    ar: 'حتمي، لا مفر منه',
    definition: 'Certain to happen and impossible to avoid or prevent.',
    nuanceAr: 'تُستخدم كثيراً للحديث عن التغيير أو الأخطاء الطبيعية أثناء التعلم.',
    family: [
      { form: 'inevitable', pos: 'adjective', ar: 'حتمي' },
      { form: 'inevitably', pos: 'adverb', ar: 'حتماً، لا محالة' },
      { form: 'inevitability', pos: 'noun', ar: 'الحتمية' },
    ],
    collocations: [
      { en: 'an inevitable outcome', ar: 'نتيجة حتمية' },
      { en: 'inevitable part of learning', ar: 'جزء حتمي من التعلم' },
      { en: 'delay the inevitable', ar: 'يؤجل ما لا مفر منه' },
      { en: 'almost inevitable', ar: 'شبه حتمي' },
    ],
    synonyms: ['unavoidable', 'certain', 'inescapable', 'bound to happen'],
    antonyms: ['avoidable', 'preventable', 'uncertain'],
    examples: [
      { en: 'Making mistakes is an inevitable part of learning to speak fluently.', ar: 'ارتكاب الأخطاء جزء حتمي من تعلم التحدث بطلاقة.' },
      { en: 'With technology evolving this fast, change is simply inevitable.', ar: 'مع تطور التكنولوجيا بهذه السرعة، التغيير ببساطة أمر حتمي.' },
      { en: 'Trying to ignore the problem only delays the inevitable.', ar: 'محاولة تجاهل المشكلة لا تفعل سوى تأجيل ما لا مفر منه.' },
    ],
  },
  {
    slug: 'nuance',
    word: 'nuance',
    level: 'C1',
    pos: 'noun',
    topic: 'academic',
    say: 'NOO-ahns',
    ipa: '/ˈnuː.ɑːns/',
    ar: 'فارق دقيق، لمسة معنوية خفية',
    definition: 'A subtle difference in meaning, tone, expression, or feeling.',
    nuanceAr: 'كلمة مفضلة لدى المترجمين والدارسين؛ تصف الفروق الدقيقة بين كلمتين متقاربتين في المعنى.',
    family: [
      { form: 'nuance', pos: 'noun', ar: 'فارق دقيق' },
      { form: 'nuanced', pos: 'adjective', ar: 'دقيق، متزن ومراعي للتفاصيل' },
    ],
    collocations: [
      { en: 'subtle nuance', ar: 'فارق دقيق خفي' },
      { en: 'capture the nuance', ar: 'يلتقط المعنى الدقيق' },
      { en: 'a nuanced view', ar: 'نظرة متزنة ودقيقة' },
      { en: 'lost in translation', ar: 'تضيع الفروق الدقيقة في الترجمة' },
    ],
    synonyms: ['subtlety', 'shade of meaning', 'distinction', 'refinement'],
    antonyms: ['oversimplification', 'bluntness'],
    examples: [
      { en: 'A great translator captures not just the words, but the nuance behind them.', ar: 'المترجم البارع لا ينقل الكلمات فقط، بل يلتقط الفروق الدقيقة خلفها.' },
      { en: 'Listening to native speakers helps you pick up nuances of tone and humor.', ar: 'الاستماع للناطقين الأصليين يساعدك على التقاط فروق النبرة والفكاهة.' },
      { en: 'The article offers a nuanced view instead of taking an extreme side.', ar: 'يقدّم المقال نظرة متزنة ودقيقة بدلاً من الانحياز لطرف متطرف.' },
    ],
  },
  {
    slug: 'compelling',
    word: 'compelling',
    level: 'C1',
    pos: 'adjective',
    topic: 'academic',
    say: 'kum-PEL-ing',
    ipa: '/kəmˈpel.ɪŋ/',
    ar: 'آسر، مقنع جداً، لا يُقاوَم',
    definition: 'So interesting, powerful, or convincing that it holds your attention completely.',
    nuanceAr: 'تُستخدم مع القصص والأسباب والأدلة (compelling story / compelling reason).',
    family: [
      { form: 'compel', pos: 'verb', ar: 'يُجبر، يدفع بقوة' },
      { form: 'compelling', pos: 'adjective', ar: 'مقنع جداً، آسر' },
      { form: 'compellingly', pos: 'adverb', ar: 'بشكل آسر ومقنع' },
    ],
    collocations: [
      { en: 'a compelling reason', ar: 'سبب مقنع للغاية' },
      { en: 'a compelling story', ar: 'قصة آسرة' },
      { en: 'compelling evidence', ar: 'أدلة دامغة ومقنعة' },
      { en: 'make a compelling case', ar: 'يقدم طرحاً مقنعاً جداً' },
    ],
    synonyms: ['persuasive', 'captivating', 'gripping', 'convincing'],
    antonyms: ['boring', 'weak', 'unconvincing'],
    examples: [
      { en: 'The documentary tells a compelling story about how languages evolve.', ar: 'يروي الفيلم الوثائقي قصة آسرة حول كيفية تطور اللغات.' },
      { en: 'She made a compelling case for redesigning the mobile navigation.', ar: 'قدّمت طرحاً مقنعاً جداً لإعادة تصميم قائمة الجوال.' },
      { en: 'There is no compelling reason to rush the release before testing.', ar: 'لا يوجد سبب مقنع للاستعجال في الإطلاق قبل الاختبار.' },
    ],
  },
  {
    slug: 'articulate',
    word: 'articulate',
    level: 'C1',
    pos: 'adjective',
    topic: 'mindset',
    say: 'ar-TIK-yuh-lit',
    ipa: '/ɑːrˈtɪk.jə.lət/',
    ar: 'فصيح، بليغ، واضح التعبير',
    definition: 'Able to express thoughts and ideas clearly, smoothly, and effectively.',
    nuanceAr: 'تُستخدم كصفة لوصف الشخص المتحدث بطلاقة (an articulate speaker) وكفعل بمعنى يعبّر بوضوح (articulate an idea).',
    family: [
      { form: 'articulate', pos: 'adjective', ar: 'فصيح، بليغ' },
      { form: 'articulate', pos: 'verb', ar: 'يعبّر بوضوح' },
      { form: 'articulation', pos: 'noun', ar: 'وضوح النطق، التعبير' },
      { form: 'articulately', pos: 'adverb', ar: 'بفصاحة ووضوح' },
    ],
    collocations: [
      { en: 'an articulate speaker', ar: 'متحدث فصيح' },
      { en: 'articulate your thoughts', ar: 'تعبّر عن أفكارك بوضوح' },
      { en: 'clearly articulated', ar: 'مُصاغ ومعبّر عنه بوضوح' },
      { en: 'struggle to articulate', ar: 'يجد صعوبة في التعبير عن' },
    ],
    synonyms: ['eloquent', 'expressive', 'fluent', 'clear'],
    antonyms: ['inarticulate', 'hesitant', 'unclear'],
    examples: [
      { en: 'Practicing out loud trains you to articulate complex thoughts effortlessly.', ar: 'التدرّب بصوت عالٍ يدرّبك على التعبير عن الأفكار المعقدة بسلاسة.' },
      { en: 'He was calm, confident, and remarkably articulate during the interview.', ar: 'كان هادئاً وواثقاً وفصيحاً بشكل لافت خلال المقابلة.' },
      { en: 'Sometimes we know what we feel, yet struggle to articulate it in another language.', ar: 'أحياناً نعرف ما نشعر به، لكننا نجد صعوبة في التعبير عنه بلغة أخرى.' },
    ],
  },
]

// تحميل تلقائي لأي حزم كلمات مضافة من /studio داخل src/data/vocab/*.json
const extraModules = import.meta.glob('./vocab/*.json', { eager: true })
const EXTRA_WORDS = Object.values(extraModules).flatMap((m) => {
  const raw = m && m.default ? m.default : m
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.words)) return raw.words
  return raw && raw.word ? [raw] : []
})

const seenSlugs = new Set()
export const VOCAB_WORDS = [...BASE_WORDS, ...EXTRA_WORDS].filter((w) => {
  if (!w || !w.word) return false
  const slug = String(w.slug || w.word).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!slug || seenSlugs.has(slug)) return false
  seenSlugs.add(slug)
  w.slug = slug
  w.family = Array.isArray(w.family) ? w.family : []
  w.collocations = Array.isArray(w.collocations) ? w.collocations : []
  w.synonyms = Array.isArray(w.synonyms) ? w.synonyms : []
  w.antonyms = Array.isArray(w.antonyms) ? w.antonyms : []
  w.examples = Array.isArray(w.examples) ? w.examples : []
  return true
})

export function getWordOfTheDay(d = new Date()) {
  if (!VOCAB_WORDS.length) return null
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return VOCAB_WORDS[seed % VOCAB_WORDS.length]
}

export function findWordBySlug(slug) {
  const s = String(slug || '').toLowerCase()
  return VOCAB_WORDS.find((w) => w.slug === s || w.word.toLowerCase() === s) || null
}

export function topicLabel(id) {
  return (VOCAB_TOPICS.find((t) => t.id === id) || { label: id }).label
}

function pickVoice() {
  if (!('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang))
  const prefs = ['Natural', 'Aria', 'Jenny', 'Guy', 'Google US English', 'Samantha', 'Zira', 'David']
  for (const p of prefs) {
    const v = voices.find((x) => x.name.includes(p))
    if (v) return v
  }
  return voices[0] || null
}

export function speakWord(text, rate) {
  if (!('speechSynthesis' in window) || !text) return
  let savedRate = 0.9
  try {
    const r = Number(localStorage.getItem('sayit-voice-rate'))
    if (r >= 0.5 && r <= 1.5) savedRate = r
  } catch { /* ignore */ }
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = rate ?? savedRate
  const v = pickVoice()
  if (v) u.voice = v
  window.speechSynthesis.speak(u)
}
