/* منهج عربي متدرج: 8 مراحل، 1200 ساعة، ووحدات أسبوعية قابلة للتنفيذ. */
const ROADMAP = {
  phases: [
    {
      id: "foundations-cpp", title: "أساسيات البرمجة وC++", hours: 160,
      goal: "كتابة برامج صغيرة صحيحة وفهم أدوات التطوير وذاكرة البرنامج الأساسية.",
      weeks: [
        { title: "تهيئة بيئة العمل", study: "ثبّت مترجمًا وبيئة تحرير؛ تعرّف دورة الترجمة والربط ورسائل الأخطاء.", practice: "أنشئ مستودع Git، واكتب وشغّل برامجًا صغيرة من الطرفية.", deliverable: "مستودع مرتب يحوي برنامج ترحيب وتعليمات تشغيل.", resourceIds: ["learncpp", "git-book"] },
        { title: "القيم والأنواع والإدخال", study: "ادرس المتغيرات والأنواع الصحيحة والعشرية والتحويلات والإدخال والإخراج.", practice: "نفّذ محول وحدات وحاسبة درجات مع التحقق من الإدخال.", deliverable: "برنامج طرفي يقبل مدخلات متعددة ويطبع نتائج منسقة.", resourceIds: ["learncpp", "cppreference"] },
        { title: "التعبيرات واتخاذ القرار", study: "تدرّب على المعاملات المنطقية والمقارنة و if/switch وأولوية العمليات.", practice: "حل مسائل تصنيف الأعداد والفواتير والسنوات الكبيسة.", deliverable: "مجموعة برامج قصيرة مع حالات اختبار موثقة.", resourceIds: ["learncpp"] },
        { title: "التكرار وتصميم الحل", study: "افهم while وfor والحلقات المتداخلة، وحوّل الوصف إلى خطوات قبل الترميز.", practice: "أنشئ قائمة مهام بسيطة وألعاب تخمين وأنماطًا عددية.", deliverable: "لعبة طرفية ذات قائمة وخيارات وإعادة تشغيل.", resourceIds: ["learncpp"] },
        { title: "الدوال وتقسيم المسؤوليات", study: "ادرس التصريحات والتعريفات والنطاق والتمرير بالقيمة والمرجع.", practice: "قسّم برنامجًا سابقًا إلى دوال صغيرة ذات أسماء واضحة.", deliverable: "برنامج متعدد الملفات بدوال موثقة باختبارات يدوية.", resourceIds: ["learncpp"] },
        { title: "المصفوفات والنصوص", study: "استخدم مصفوفات C++ وstd::array وstd::vector وstd::string بأمان.", practice: "حلّل نصًا واحسب التكرارات والإحصاءات على مجموعة بيانات صغيرة.", deliverable: "أداة إحصاء نصي مع معالجة الحالات الفارغة.", resourceIds: ["learncpp", "cppreference"] },
        { title: "المؤشرات والذاكرة", study: "افهم العناوين والمراجع والمؤشرات والعمر والملكية، ثم فضّل الحاويات الذكية.", practice: "ارسم تخطيطات الذاكرة ونفّذ قائمة باستخدام حاويات المكتبة قبل مقارنة المؤشرات.", deliverable: "ملاحظات موضحة لدورة حياة كائن مع مثال RAII.", resourceIds: ["learncpp", "cppreference"] },
        { title: "المراجعة ومشروع تأسيسي", study: "راجع الأخطاء الشائعة، الثوابت، التصحيح، والتنسيق؛ أعد كتابة أضعف أجزاءك.", practice: "ابنِ تطبيق دفتر مصروفات طرفيًا يحفظ ويحمّل ملفًا نصيًا.", deliverable: "نسخة 1.0 مع README، أمثلة إدخال، وتاريخ تغييرات Git.", resourceIds: ["learncpp", "git-book"] }
      ],
      gates: ["تشرح الفرق بين التصريح والتعريف ودورة الترجمة.", "تكتب برنامجًا يستخدم الدوال والحاويات القياسية دون تسرب موارد.", "تقسم متطلبًا بسيطًا إلى حالات اختبار قبل التنفيذ.", "تستخدم Git لحفظ تغييرات صغيرة برسائل مفهومة."]
    },
    {
      id: "dsa-basics", title: "هياكل البيانات والخوارزميات الأساسية", hours: 180,
      goal: "اختيار تمثيل مناسب للبيانات وتحليل تكلفة العمليات الشائعة.",
      weeks: [
        { title: "تحليل التعقيد", study: "افهم Big O والحدود العليا والمتوسطية، وكلفة الزمن والذاكرة.", practice: "قارن البحث الخطي والثنائي وعدّ العمليات بدل التخمين.", deliverable: "ورقة تحليل لخمسة حلول مع حالات أفضل وأسوأ.", resourceIds: ["cses", "learncpp"] },
        { title: "المصفوفات والمتجهات", study: "راجع الوصول والإدراج والحذف والتوسعة والبادئات التراكمية.", practice: "نفذ تدوير مصفوفة ودمج نطاقات وحساب مجموع النطاق.", deliverable: "مكتبة تمارين مصفوفات مع تحليل التعقيد.", resourceIds: ["cses"] },
        { title: "التجزئة والمجموعات", study: "افهم hash map وset والتصادمات ومتى يناسب البحث بالتجزئة.", practice: "ابنِ عداد كلمات وكاشًا صغيرًا وأزل التكرار.", deliverable: "ملخص يوازن بين التجزئة والترتيب والبحث.", resourceIds: ["cses", "cppreference"] },
        { title: "المكدس والطابور", study: "ادرس LIFO وFIFO والطابور ذي الأولوية وتطبيقاتها.", practice: "حل الأقواس المتوازنة ومحاكاة طابور دعم.", deliverable: "محاكي عمليات يوضح بنية البيانات المختارة.", resourceIds: ["cses"] },
        { title: "القوائم المرتبطة", study: "افهم العقد والروابط ومقايضات الأداء مقارنة بالمصفوفة.", practice: "اعكس قائمة وأزل عقدة وابحث عن دورة.", deliverable: "تنفيذ تعليمي واختبارات للحالات الطرفية.", resourceIds: ["cses"] },
        { title: "الأشجار الثنائية", study: "ادرس الجذر والأبناء والارتفاع واجتيازات preorder/inorder/postorder.", practice: "ابنِ شجرة بحث ثنائية وطبّق البحث والإدراج والاجتياز.", deliverable: "عارض نصي لاجتيازات الشجرة مع أمثلة.", resourceIds: ["cses"] },
        { title: "الكومة والطابور ذي الأولوية", study: "افهم خاصية heap وتعقيدات push وpop واستخدام المكتبة القياسية.", practice: "رتب مهامًا حسب الأولوية واحتفظ بأكبر k عناصر.", deliverable: "مقارنة عملية بين heap والترتيب الكامل.", resourceIds: ["cses", "cppreference"] },
        { title: "الفرز والبحث", study: "ادرس الفرز بالمقارنة والبحث الثنائي وثوابت الحلقة.", practice: "نفذ merge sort ثم قارن بخوارزمية المكتبة.", deliverable: "تقرير قياس على بيانات بأحجام مختلفة.", resourceIds: ["cses", "cppreference"] },
        { title: "مراجعة هياكل البيانات", study: "راجع اختيار الهيكل بحسب العمليات المطلوبة وحدود الذاكرة.", practice: "حل مسائل مختلطة واشرح سبب رفض بديلين على الأقل.", deliverable: "دليل قرار مختصر لاختيار الهيكل.", resourceIds: ["cses"] }
      ],
      gates: ["تحسب Big O لحلقات متداخلة وعمليات الحاويات الشائعة.", "تختار vector أو map أو stack أو heap وفق متطلبات واضحة.", "تكتب اختبارات للحالة الفارغة والعنصر الواحد والمدخل الكبير.", "تشرح مفاضلة زمن التنفيذ والذاكرة في حلّين."]
    },
    {
      id: "algorithms", title: "الخوارزميات وحل المسائل", hours: 160,
      goal: "بناء حلول صحيحة للمسائل المتوسطة باستخدام أنماط خوارزمية معروفة.",
      weeks: [
        { title: "مؤشرات متعددة", study: "تعلم المؤشرين المتقابلين والمتوازيين، وشروط تحريك كل مؤشر.", practice: "عالج الأزواج والمقاطع المرتبة وإزالة التكرار داخل المكان.", deliverable: "دفتر حلول يشرح invariant لكل مسألة.", resourceIds: ["cses"] },
        { title: "النافذة المنزلقة", study: "افهم النوافذ الثابتة والمتغيرة ومتى يمكن تقليص الطرف الأيسر.", practice: "حل أطول مقطع بلا تكرار وأفضل مجموع ضمن نافذة.", deliverable: "قالب موثق مع حالات حدودية.", resourceIds: ["cses"] },
        { title: "الاستدعاء الذاتي والتراجع", study: "تتبع شجرة الاستدعاء وحالة الاختيار والتراجع إلى الحالة السابقة.", practice: "ولّد التباديل والمجموعات الجزئية وتركيبات بمجموع مستهدف.", deliverable: "مولد حلول مع تقليم الفروع غير الممكنة.", resourceIds: ["cses"] },
        { title: "الجشع", study: "ادرس ترتيب القرارات، برهان التبادل، ومتى يفشل الاختيار المحلي.", practice: "حل جدولة فترات واختيار أنشطة مع تفسير صحة الترتيب.", deliverable: "برهان قصير لحل جشع ومثال مضاد لبديل خاطئ.", resourceIds: ["cses"] },
        { title: "البحث الثنائي المتقدم", study: "استخدم البحث على الإجابة وحدد invariant وحدود المجال بدقة.", practice: "حل مسائل السعة الدنيا والوقت الأدنى تحت قيود.", deliverable: "دالة بحث عامة مع اختبارات حدود.", resourceIds: ["cses"] },
        { title: "الرسوم البيانية", study: "مثّل الرسم بقوائم مجاورة وادرس BFS وDFS واكتشاف المكونات.", practice: "نفذ اجتياز شبكة واكتشاف دورة ومسار غير موزون.", deliverable: "أداة تحلل رسمًا من ملف وتطبع مكوناته.", resourceIds: ["cses"] },
        { title: "أقصر المسارات والشبكات", study: "افهم متى يستخدم BFS أو Dijkstra، ومفهوم الشجرة الممتدة الدنيا.", practice: "حل مسارات موزونة وغير سالبة ومقارنة Prim وKruskal.", deliverable: "ملاحظات اختيار خوارزمية حسب خصائص الحواف.", resourceIds: ["cses"] },
        { title: "البرمجة الديناميكية", study: "صغ الحالة والانتقال والحالات الأساسية، ثم حسّن الذاكرة عند الإمكان.", practice: "حل تسلق السلالم والحقائب والتسلسل المشترك الأطول.", deliverable: "حلّان top-down وbottom-up لمسألة واحدة.", resourceIds: ["cses"] }
      ],
      gates: ["تشرح invariant أو برهانًا مناسبًا قبل اعتماد الحل.", "تحول حلًا تكراريًا إلى ديناميكي بتعريف حالة وانتقال واضحين.", "تختار BFS أو Dijkstra بناء على وجود أوزان الحواف.", "تحافظ على سجل مسائل يذكر النمط والخطأ المستفاد."]
    },
    {
      id: "systems", title: "أنظمة التشغيل والشبكات وقواعد البيانات", hours: 160,
      goal: "فهم ما يحدث خلف التطبيق من تشغيل وذاكرة واتصال وتخزين واستعلام.",
      weeks: [
        { title: "عمليات النظام والطرفية", study: "تعرّف الملفات والصلاحيات والعمليات والأنابيب وأدوات سطر الأوامر.", practice: "اكتب سكربتًا يجمع سجلات ويصفّيها ويعرض إحصاءات.", deliverable: "دليل تشغيل محلي موثق بالأوامر.", resourceIds: ["missing", "ostep"] },
        { title: "العمليات والخيوط", study: "ادرس العملية والخيط والتبديل السياقي والتوازي والتزامن.", practice: "ارسم حالات سباق محتملة وجرّب مزامنة بسيطة.", deliverable: "مذكرة تشرح سباقًا وحلًا باستخدام قفل.", resourceIds: ["ostep"] },
        { title: "الذاكرة والملفات", study: "افهم الذاكرة الافتراضية والصفحات ونظام الملفات ومقابض الملفات.", practice: "تتبع قراءة وكتابة ملف من البرنامج حتى النظام على مستوى مفاهيمي.", deliverable: "رسم تدفق يوضح الذاكرة الافتراضية وعمليات الملف.", resourceIds: ["ostep"] },
        { title: "أساسيات الشبكات", study: "راجع الطبقات والعناوين والمنافذ وDNS وTCP وUDP وHTTP.", practice: "استخدم أدوات النظام لفحص DNS والاتصال بمضيف عام دون إرسال بيانات خاصة.", deliverable: "رسم رحلة طلب HTTP من العميل إلى الخادم.", resourceIds: ["beej"] },
        { title: "مقابس واتصال عميل خادم", study: "ادرس نموذج sockets وتبادل البايتات وإغلاق الاتصال والتعامل مع الانقطاع.", practice: "اكتب عميلًا وخادمًا محليين بسيطين لتبادل رسائل نصية.", deliverable: "بروتوكول محلي موثق مع حالات فصل الاتصال.", resourceIds: ["beej"] },
        { title: "نموذج البيانات وSQL", study: "تعلم الجداول والمفاتيح والقيود وSELECT وWHERE وJOIN والتجميع.", practice: "صمم مخطط مكتبة واكتب استعلامات تقارير عملية.", deliverable: "ملف SQL ينشئ المخطط ويملؤه ويشغّل الاستعلامات.", resourceIds: ["cs50sql", "postgres"] },
        { title: "المعاملات والفهارس", study: "افهم معاملات ACID والعزل والفهارس وخطة الاستعلام ومتى يضر الفهرس.", practice: "قارن خطة استعلام قبل الفهرس وبعده على بيانات تجريبية.", deliverable: "مذكرة تبرر القيود والفهارس المختارة.", resourceIds: ["postgres"] },
        { title: "تصميم مخطط البيانات", study: "ادرس التطبيع والعلاقات واحد لمتعدد ومتعدد لمتعدد والترحيلات.", practice: "حوّل متطلبات تطبيق صغير إلى مخطط مع قيود مرجعية.", deliverable: "مخطط ER وملف ترحيل أولي قابل لإعادة الإنشاء.", resourceIds: ["cs50sql", "postgres"] }
      ],
      gates: ["تشرح الفرق بين العملية والخيط وحالة سباق نموذجية.", "ترسم رحلة طلب DNS ثم TCP ثم HTTP على مستوى مناسب.", "تصمم جداول بمفاتيح وقيود وتكتب JOIN وتجميعًا.", "تفسر فائدة فهرس ومقايضته من خطة استعلام."]
    },
    {
      id: "python-backend", title: "Python وتطوير واجهات خلفية", hours: 140,
      goal: "بناء API واضحة وآمنة نسبيًا، مع تحقق واختبارات وتخزين منظم.",
      weeks: [
        { title: "أساسيات Python", study: "ادرس الأنواع والتدفق والدوال والوحدات والاستثناءات عبر الدليل الرسمي.", practice: "حوّل تمرينين سابقين إلى Python مع اختبارات حالات حدية.", deliverable: "حزمة صغيرة قابلة للاستيراد مع README.", resourceIds: ["python-tutorial"] },
        { title: "التراكيب والملفات", study: "استخدم القوائم والقواميس والمجموعات والتكرار ومعالجة الملفات والسياقات.", practice: "حلل ملف CSV واحفظ ملخصًا مع التعامل مع الملف غير الصحيح.", deliverable: "أداة سطر أوامر لتحويل بيانات موثقة.", resourceIds: ["python-tutorial"] },
        { title: "البيئات والحزم وجودة الكود", study: "تعلم البيئات الافتراضية وإدارة الاعتماديات والتنسيق والتلميحات النوعية.", practice: "أعد مشروعًا نظيفًا قابلًا للتثبيت مع إعدادات واضحة.", deliverable: "ملف اعتماديات ودليل إعداد وتشغيل من الصفر.", resourceIds: ["python-tutorial", "missing"] },
        { title: "HTTP وتصميم REST", study: "راجع الطرق والحالات والرؤوس وJSON والموارد والتوافق في API.", practice: "اكتب عقدًا أوليًا لموارد مشروعك وأمثلة الطلب والاستجابة.", deliverable: "وثيقة API مختصرة تتضمن الأخطاء المتوقعة.", resourceIds: ["fastapi"] },
        { title: "FastAPI والتحقق", study: "ادرس المسارات والنماذج والتحقق وتوليد OpenAPI والاعتماديات.", practice: "ابنِ CRUD لذاكرة مؤقتة مع نماذج إدخال وإخراج.", deliverable: "API موثقة تلقائيًا مع تحقق من المدخلات.", resourceIds: ["fastapi"] },
        { title: "PostgreSQL داخل التطبيق", study: "اربط API بقاعدة بيانات، واستخدم معاملات واستعلامات ذات معلمات.", practice: "أضف إنشاء وقراءة وتحديث وحذف دائمًا مع قيود صحيحة.", deliverable: "طبقة تخزين منفصلة عن مسارات HTTP.", resourceIds: ["postgres", "fastapi"] },
        { title: "الاختبارات والتعامل مع الأخطاء", study: "استخدم pytest للاختبارات الوحدوية والتكاملية، وافصل الحالات المتوقعة.", practice: "اختبر النجاح والرفض وعدم الوجود وسلوك التخزين.", deliverable: "مجموعة اختبارات قابلة للتشغيل تغطي المسارات الحرجة.", resourceIds: ["pytest", "fastapi"] }
      ],
      gates: ["تنشئ بيئة مشروع قابلة لإعادة الإعداد من تعليمات مكتوبة.", "تصمم API تستخدم حالات HTTP ونماذج تحقق مناسبة.", "تستخدم استعلامات ذات معلمات ومعاملات قاعدة البيانات.", "تكتب اختبارات تلقائية للنجاح والفشل والحالات الحدية."]
    },
    {
      id: "production-project", title: "مشروع إنتاجي متكامل", hours: 200,
      goal: "تسليم خدمة متكاملة قابلة للصيانة مع اختبارات وتوثيق وتشغيل محلي موثوق.",
      weeks: [
        { title: "تحديد المشكلة والنطاق", study: "حدد المستخدمين والوظائف الأساسية والقيود ومؤشرات النجاح.", practice: "اكتب قصص مستخدم ومعايير قبول وحدود النسخة الأولى.", deliverable: "وثيقة نطاق من صفحة واحدة وقائمة أولويات.", resourceIds: ["missing", "git-book"] },
        { title: "تصميم المعمارية والبيانات", study: "ارسم المكونات وحدود المسؤوليات وتدفق الطلب ومخطط البيانات.", practice: "راجع حالات الخطأ والتغييرات المتوقعة قبل اختيار البنية.", deliverable: "مخطط معماري وقرارات تصميم موجزة.", resourceIds: ["fastapi", "postgres"] },
        { title: "هيكل المشروع وأول مسار", study: "أنشئ الإعدادات والطبقات وتسجيل السجلات ونقطة فحص الصحة.", practice: "نفذ مسارًا كاملًا من HTTP إلى التخزين والعودة.", deliverable: "هيكل قابل للتشغيل مع مسار عمودي أول.", resourceIds: ["fastapi", "git-book"] },
        { title: "الوظائف الأساسية", study: "نفذ الوظائف حسب معايير القبول، مع تحقق واضح وأخطاء متسقة.", practice: "قسّم العمل إلى تغييرات صغيرة وراجع كل وظيفة من واجهة المستخدم.", deliverable: "الوظائف الأساسية مكتملة وموثقة عبر OpenAPI.", resourceIds: ["fastapi", "postgres"] },
        { title: "التخزين والترحيلات", study: "نظم مخطط قاعدة البيانات والترحيلات والبيانات التجريبية.", practice: "اختبر إنشاء قاعدة فارغة وترقيتها وإعادة تشغيل الخدمة.", deliverable: "قاعدة قابلة للتهيئة من الصفر بترحيلات محفوظة.", resourceIds: ["postgres"] },
        { title: "الاختبارات والتكامل", study: "خطط لاختبارات الوحدة والتكامل والعقود، وحدد ما يحتاج عزله.", practice: "اختبر المسارات مع قاعدة مؤقتة ومدخلات خاطئة.", deliverable: "أوامر اختبار موثقة وتغطية للسلوك الأهم.", resourceIds: ["pytest", "fastapi"] },
        { title: "الأمن والإعدادات", study: "تعامل مع الأسرار عبر البيئة، وقلل الصلاحيات، وتحقق من المدخلات.", practice: "راجع تسرب الأسرار والحقن والوصول غير المصرح وفق نموذج التهديد.", deliverable: "قائمة إعدادات آمنة محليًا وتوثيق إعدادها.", resourceIds: ["fastapi", "postgres"] },
        { title: "المراقبة والأداء", study: "أضف سجلات مفيدة ومقاييس أساسية وحدودًا للطلبات والمهلات.", practice: "قِس مسارًا بطيئًا وحسنه باستعلام أو فهرس مبرر.", deliverable: "ملاحظات أداء قبل وبعد مع تفسير التغيير.", resourceIds: ["postgres", "missing"] },
        { title: "التوثيق وتجربة المطور", study: "اكتب خطوات الإعداد والتشغيل والاختبار واستكشاف الأعطال.", practice: "اطلب من شخص جديد اتباع الدليل إن أمكن، أو أعد الإعداد في بيئة نظيفة.", deliverable: "README كامل وأمثلة طلبات واستجابات.", resourceIds: ["git-book", "fastapi"] },
        { title: "مراجعة الإصدار", study: "راجع المتطلبات والقيود والاختبارات وقرارات التصميم.", practice: "أصلح العيوب المرصودة، ثم أنشئ وسم إصدار محليًا وسجل تغييرات.", deliverable: "إصدار 1.0 قابل للتشغيل مع سجل تغييرات.", resourceIds: ["git-book", "pytest"] }
      ],
      gates: ["يعيد مطور آخر إعداد المشروع وتشغيله باتباع README.", "تمر الوظائف الأساسية باختبارات وحدة وتكامل قابلة للتكرار.", "توجد ترحيلات وقيود بيانات وإعدادات موثقة دون أسرار ضمن المستودع.", "تشرح حدود الإصدار ومخاطره وخطة التحسين التالية."]
    },
    {
      id: "design", title: "تصميم البرمجيات والأنماط", hours: 100,
      goal: "تحسين بنية البرامج باستخدام مبادئ واضحة دون إضافة تعقيد غير لازم.",
      weeks: [
        { title: "التماسك والاقتران", study: "ادرس فصل المسؤوليات وحدود الوحدات والواجهات وتدفق الاعتماد.", practice: "حدد أسباب التغيير المختلفة في وحدات مشروعك وأعد تنظيم موضع واحد.", deliverable: "رسم قبل وبعد يوضح حدود الوحدة.", resourceIds: ["missing"] },
        { title: "التجريد والواجهات", study: "صمم واجهات صغيرة وفضّل الاعتماد على السلوك بدل التفاصيل.", practice: "استبدل مصدر تخزين تجريبيًا دون تغيير منطق الأعمال.", deliverable: "مثال يوضح نقطة فصل قابلة للاختبار.", resourceIds: ["python-tutorial", "fastapi"] },
        { title: "أنماط الإنشاء والسلوك", study: "ادرس Factory وStrategy وObserver من حيث المشكلة التي تحلها وكلفتها.", practice: "طبق نمطًا واحدًا فقط عندما يظهر احتياج فعلي في مشروعك.", deliverable: "مذكرة تشرح سبب الملاءمة والبديل الأبسط.", resourceIds: ["missing"] },
        { title: "إعادة الهيكلة", study: "تعلم خطوات إعادة الهيكلة الصغيرة مع الحفاظ على سلوك معلوم بالاختبارات.", practice: "حسّن وظيفة متضخمة على تغييرات صغيرة قابلة للمراجعة.", deliverable: "سجل تغييرات يبين السلوك قبل وبعد.", resourceIds: ["pytest", "git-book"] },
        { title: "المراجعة والصيانة", study: "استخدم مراجعة الكود لتقييم الأسماء والحدود والتعامل مع الفشل.", practice: "راجع مشروعك كزميل جديد واكتب قائمة عيوب ذات أولوية.", deliverable: "خطة صيانة عملية بثلاثة تحسينات محددة.", resourceIds: ["missing"] }
      ],
      gates: ["تشرح المشكلة التي يحلها التجريد بمثال من المشروع.", "تختار نمطًا عند وجود حاجة وتشرح كلفته والبديل الأبسط.", "تعيد هيكلة جزءًا مع اختبارات تحمي السلوك.", "تحدد حدود مسؤولية واضحة بين طبقتين."]
    },
    {
      id: "interview", title: "الاستعداد للمقابلات والمسار المهني", hours: 100,
      goal: "عرض التفكير التقني بوضوح، ومراجعة الأنماط، وتجهيز ملف مهني واقعي.",
      weeks: [
        { title: "مراجعة الأنماط", study: "راجع المصفوفات والتجزئة والمؤشرات والنوافذ والمكدس والأشجار والرسوم وDP.", practice: "حل مسألة محددة زمنيًا ثم اشرحها شفهيًا مع التعقيد.", deliverable: "بطاقات مراجعة للأنماط ونقاط الالتباس.", resourceIds: ["cses", "interview-handbook"] },
        { title: "المقابلة السلوكية", study: "نظم أمثلة الإنجاز والتحدي والتعاون والتعلم بصيغة موقف وفعل ونتيجة.", practice: "سجل إجابات موجزة وراجع وضوح دورك وأثره.", deliverable: "ست قصص مهنية قابلة للتخصيص.", resourceIds: ["interview-handbook"] },
        { title: "تصميم الأنظمة التمهيدي", study: "راجع المتطلبات والتوسع المبدئي والتخزين والتخزين المؤقت ونقاط الفشل.", practice: "صمم خدمة قصيرة مثل اختصار روابط مع توضيح الافتراضات.", deliverable: "رسم ومذكرة قرارات لتصميم مصغر.", resourceIds: ["interview-handbook", "beej"] },
        { title: "محاكاة مقابلات", study: "تدرب على الاستيضاح، أمثلة الإدخال، الحل المباشر، والتحسين والتحقق.", practice: "نفذ محاكاتين وسجل أين تعثرت في التواصل أو التحقق.", deliverable: "قائمة تحسين للمحاكاة التالية.", resourceIds: ["interview-handbook"] },
        { title: "السيرة وملف الأعمال", study: "اكتب أثرًا قابلًا للشرح لكل مشروع، وراجع وضوح المستودعات والتعليمات.", practice: "حسّن وصف المشروع وروابطه وتدرب على عرضه خلال دقيقتين.", deliverable: "سيرة موجهة وواجهة ملف أعمال محدثة.", resourceIds: ["interview-handbook", "git-book"] }
      ],
      gates: ["تشرح حلًا من الفكرة إلى التعقيد والتحقق دون قفزات.", "تنجز محاكاة مقابلة وتحدد تحسينًا عمليًا من ملاحظاتها.", "تعرض مشروعًا مع قراراته وحدوده ومساهمتك بوضوح.", "تراجع أساسيات SQL والشبكات والأنظمة إلى جانب الخوارزميات."]
    }
  ],
  resources: [
    { id: "learncpp", title: "LearnCpp.com", url: "https://www.learncpp.com/", note: "شرح مجاني منظم لـ C++؛ استخدم موضوعات اللغة والمكتبة القياسية بدل الاعتماد على ترتيب فصول ثابت." },
    { id: "cppreference", title: "cppreference: C++ reference", url: "https://en.cppreference.com/w/", note: "مرجع دقيق للأنواع والحاويات والخوارزميات وسلوك المكتبة القياسية." },
    { id: "git-book", title: "Pro Git Book", url: "https://git-scm.com/book/en/v2", note: "الكتاب الرسمي المفتوح؛ راجع بدايات Git والعمل عن بعد وإدارة المستودعات حسب الحاجة." },
    { id: "cses", title: "Competitive Programmer’s Handbook", url: "https://cses.fi/book/book.pdf", note: "كتاب مجاني يغطي تحليل التعقيد وهياكل البيانات وأنماط الخوارزميات والرسوم وDP." },
    { id: "cs50sql", title: "CS50 SQL", url: "https://cs50.harvard.edu/sql/", note: "دروس وتمارين مجانية حول الاستعلامات والتصميم والتعامل مع قواعد البيانات." },
    { id: "ostep", title: "Operating Systems: Three Easy Pieces", url: "https://pages.cs.wisc.edu/~remzi/OSTEP/", note: "كتاب مجاني من مؤلفيه عن الافتراضية والتزامن والاستمرار؛ اختر الموضوعات المتعلقة بالوحدات." },
    { id: "beej", title: "Beej’s Guide to Network Programming", url: "https://beej.us/guide/bgnet/", note: "دليل عملي مفتوح لمقابس الشبكات ومفاهيم اتصال العميل والخادم." },
    { id: "python-tutorial", title: "The Python Tutorial", url: "https://docs.python.org/3/tutorial/", note: "الدليل الرسمي للغة؛ يغطي البنية والتحكم والتراكيب والوحدات والاستثناءات والملفات." },
    { id: "fastapi", title: "FastAPI Tutorial", url: "https://fastapi.tiangolo.com/tutorial/", note: "التوثيق الرسمي لبناء API والتحقق والاعتماديات وقواعد البيانات والاختبارات." },
    { id: "pytest", title: "pytest Documentation", url: "https://docs.pytest.org/", note: "التوثيق الرسمي لكتابة الاختبارات وتشغيلها وتنظيم fixtures." },
    { id: "postgres", title: "PostgreSQL Tutorial", url: "https://www.postgresql.org/docs/current/tutorial.html", note: "البرنامج التعليمي الرسمي لـ SQL ومفاهيم PostgreSQL؛ ارجع إلى أقسام الفهارس والمعاملات عند الحاجة." },
    { id: "missing", title: "The Missing Semester of Your CS Education", url: "https://missing.csail.mit.edu/", note: "مواد MIT مجانية عن الطرفية وGit والأدوات والتصحيح وإنتاجية المطور." },
    { id: "interview-handbook", title: "Tech Interview Handbook", url: "https://www.techinterviewhandbook.org/", note: "دليل مفتوح للاستعداد للمقابلات التقنية والسلوكية والسيرة الذاتية." }
  ],
  problems: [
    { slug: "two-sum", title: "Two Sum", pattern: "تجزئة / مكمل", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "contains-duplicate", title: "Contains Duplicate", pattern: "مجموعة / تجزئة", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "valid-anagram", title: "Valid Anagram", pattern: "تكرارات / تجزئة", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "group-anagrams", title: "Group Anagrams", pattern: "تجزئة / تطبيع مفتاح", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "top-k-frequent-elements", title: "Top K Frequent Elements", pattern: "تجزئة / heap", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "product-of-array-except-self", title: "Product of Array Except Self", pattern: "بادئات تراكمية", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "valid-sudoku", title: "Valid Sudoku", pattern: "مجموعات / تحقق", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "longest-consecutive-sequence", title: "Longest Consecutive Sequence", pattern: "تجزئة / بداية تسلسل", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "valid-palindrome", title: "Valid Palindrome", pattern: "مؤشران", difficulty: "easy", phaseId: "algorithms" },
    { slug: "two-sum-ii-input-array-is-sorted", title: "Two Sum II - Input Array Is Sorted", pattern: "مؤشران متقابلان", difficulty: "medium", phaseId: "algorithms" },
    { slug: "3sum", title: "3Sum", pattern: "فرز / مؤشرات", difficulty: "medium", phaseId: "algorithms" },
    { slug: "container-with-most-water", title: "Container With Most Water", pattern: "مؤشران / جشع", difficulty: "medium", phaseId: "algorithms" },
    { slug: "best-time-to-buy-and-sell-stock", title: "Best Time to Buy and Sell Stock", pattern: "مسح / حد أدنى سابق", difficulty: "easy", phaseId: "algorithms" },
    { slug: "longest-substring-without-repeating-characters", title: "Longest Substring Without Repeating Characters", pattern: "نافذة منزلقة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "longest-repeating-character-replacement", title: "Longest Repeating Character Replacement", pattern: "نافذة منزلقة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "minimum-window-substring", title: "Minimum Window Substring", pattern: "نافذة منزلقة / عدادات", difficulty: "hard", phaseId: "algorithms" },
    { slug: "valid-parentheses", title: "Valid Parentheses", pattern: "مكدس", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "min-stack", title: "Min Stack", pattern: "مكدس مساعد", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "evaluate-reverse-polish-notation", title: "Evaluate Reverse Polish Notation", pattern: "مكدس", difficulty: "medium", phaseId: "algorithms" },
    { slug: "daily-temperatures", title: "Daily Temperatures", pattern: "مكدس رتيب", difficulty: "medium", phaseId: "algorithms" },
    { slug: "binary-search", title: "Binary Search", pattern: "بحث ثنائي", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "search-in-rotated-sorted-array", title: "Search in Rotated Sorted Array", pattern: "بحث ثنائي / invariant", difficulty: "medium", phaseId: "algorithms" },
    { slug: "find-minimum-in-rotated-sorted-array", title: "Find Minimum in Rotated Sorted Array", pattern: "بحث ثنائي", difficulty: "medium", phaseId: "algorithms" },
    { slug: "search-a-2d-matrix", title: "Search a 2D Matrix", pattern: "بحث ثنائي / فهرسة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "reverse-linked-list", title: "Reverse Linked List", pattern: "قائمة مرتبطة / مؤشرات", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "merge-two-sorted-lists", title: "Merge Two Sorted Lists", pattern: "قوائم / دمج", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "linked-list-cycle", title: "Linked List Cycle", pattern: "مؤشران سريع وبطيء", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "remove-nth-node-from-end-of-list", title: "Remove Nth Node From End of List", pattern: "مؤشران بفارق", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "reorder-list", title: "Reorder List", pattern: "قائمة / منتصف وعكس ودمج", difficulty: "medium", phaseId: "algorithms" },
    { slug: "invert-binary-tree", title: "Invert Binary Tree", pattern: "شجرة / DFS", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "maximum-depth-of-binary-tree", title: "Maximum Depth of Binary Tree", pattern: "شجرة / DFS", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "same-tree", title: "Same Tree", pattern: "شجرتان / اجتياز", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "subtree-of-another-tree", title: "Subtree of Another Tree", pattern: "أشجار / اجتياز", difficulty: "easy", phaseId: "algorithms" },
    { slug: "lowest-common-ancestor-of-a-binary-search-tree", title: "Lowest Common Ancestor of a Binary Search Tree", pattern: "BST / خاصية الترتيب", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "binary-tree-level-order-traversal", title: "Binary Tree Level Order Traversal", pattern: "شجرة / BFS", difficulty: "medium", phaseId: "algorithms" },
    { slug: "validate-binary-search-tree", title: "Validate Binary Search Tree", pattern: "شجرة / حدود النطاق", difficulty: "medium", phaseId: "algorithms" },
    { slug: "kth-smallest-element-in-a-bst", title: "Kth Smallest Element in a BST", pattern: "اجتياز inorder", difficulty: "medium", phaseId: "algorithms" },
    { slug: "construct-binary-tree-from-preorder-and-inorder-traversal", title: "Construct Binary Tree from Preorder and Inorder Traversal", pattern: "تقسيم وإعادة بناء", difficulty: "medium", phaseId: "algorithms" },
    { slug: "last-stone-weight", title: "Last Stone Weight", pattern: "طابور أولوية", difficulty: "easy", phaseId: "dsa-basics" },
    { slug: "kth-largest-element-in-an-array", title: "Kth Largest Element in an Array", pattern: "heap / اختيار", difficulty: "medium", phaseId: "dsa-basics" },
    { slug: "task-scheduler", title: "Task Scheduler", pattern: "تكرارات / جشع", difficulty: "medium", phaseId: "algorithms" },
    { slug: "find-median-from-data-stream", title: "Find Median from Data Stream", pattern: "كومة مزدوجة", difficulty: "hard", phaseId: "algorithms" },
    { slug: "subsets", title: "Subsets", pattern: "تراجع / مجموعات جزئية", difficulty: "medium", phaseId: "algorithms" },
    { slug: "combination-sum", title: "Combination Sum", pattern: "تراجع / تقليم", difficulty: "medium", phaseId: "algorithms" },
    { slug: "permutations", title: "Permutations", pattern: "تراجع / ترتيب الاختيارات", difficulty: "medium", phaseId: "algorithms" },
    { slug: "word-search", title: "Word Search", pattern: "تراجع على شبكة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "jump-game", title: "Jump Game", pattern: "جشع / أبعد مدى", difficulty: "medium", phaseId: "algorithms" },
    { slug: "gas-station", title: "Gas Station", pattern: "جشع / مجموع تراكمي", difficulty: "medium", phaseId: "algorithms" },
    { slug: "insert-interval", title: "Insert Interval", pattern: "فترات / مسح", difficulty: "medium", phaseId: "algorithms" },
    { slug: "non-overlapping-intervals", title: "Non-overlapping Intervals", pattern: "جشع / جدولة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "number-of-islands", title: "Number of Islands", pattern: "شبكات / DFS", difficulty: "medium", phaseId: "algorithms" },
    { slug: "clone-graph", title: "Clone Graph", pattern: "رسم / DFS وتجزئة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "max-area-of-island", title: "Max Area of Island", pattern: "شبكات / DFS", difficulty: "medium", phaseId: "algorithms" },
    { slug: "rotting-oranges", title: "Rotting Oranges", pattern: "شبكات / BFS متعدد المصادر", difficulty: "medium", phaseId: "algorithms" },
    { slug: "pacific-atlantic-water-flow", title: "Pacific Atlantic Water Flow", pattern: "رسم / DFS عكسي", difficulty: "medium", phaseId: "algorithms" },
    { slug: "course-schedule", title: "Course Schedule", pattern: "رسم موجه / دورة", difficulty: "medium", phaseId: "algorithms" },
    { slug: "redundant-connection", title: "Redundant Connection", pattern: "اتحاد وإيجاد", difficulty: "medium", phaseId: "algorithms" },
    { slug: "climbing-stairs", title: "Climbing Stairs", pattern: "DP أحادي البعد", difficulty: "easy", phaseId: "algorithms" },
    { slug: "house-robber", title: "House Robber", pattern: "DP / اختيار أو تخطٍ", difficulty: "medium", phaseId: "algorithms" },
    { slug: "house-robber-ii", title: "House Robber II", pattern: "DP دائري", difficulty: "medium", phaseId: "algorithms" },
    { slug: "longest-palindromic-substring", title: "Longest Palindromic Substring", pattern: "توسيع حول المركز", difficulty: "medium", phaseId: "algorithms" },
    { slug: "palindromic-substrings", title: "Palindromic Substrings", pattern: "توسيع حول المركز", difficulty: "medium", phaseId: "algorithms" },
    { slug: "decode-ways", title: "Decode Ways", pattern: "DP / حالات انتقال", difficulty: "medium", phaseId: "algorithms" },
    { slug: "coin-change", title: "Coin Change", pattern: "DP / أقل عدد", difficulty: "medium", phaseId: "algorithms" },
    { slug: "maximum-product-subarray", title: "Maximum Product Subarray", pattern: "DP / حدان أدنى وأعلى", difficulty: "medium", phaseId: "algorithms" },
    { slug: "word-break", title: "Word Break", pattern: "DP / بادئات", difficulty: "medium", phaseId: "algorithms" },
    { slug: "longest-increasing-subsequence", title: "Longest Increasing Subsequence", pattern: "DP / بحث ثنائي", difficulty: "medium", phaseId: "algorithms" },
    { slug: "unique-paths", title: "Unique Paths", pattern: "DP شبكي", difficulty: "medium", phaseId: "algorithms" },
    { slug: "longest-common-subsequence", title: "Longest Common Subsequence", pattern: "DP ثنائي الأبعاد", difficulty: "medium", phaseId: "algorithms" }
  ]
};

// Implementation notes: explicit reading scope, evidence and project contract.
ROADMAP.phases[0].weeks.splice(6,0,
 {title:"الكائنات وإدارة الموارد",study:"LearnCpp: Classes، Constructors، Destructors، const member functions، Composition، Virtual functions؛ افهم Rule of Zero وunique_ptr. تعلّم inheritance بمثال صغير فقط.",practice:"ابنِ كلاس Expense وقواعد تحقق، وافصل القراءة والحفظ عن منطق الحساب. اشرح لماذا التركيب مناسب هنا.",deliverable:"كلاسات ذات مسؤوليات محددة، بلا new/delete يدويين، مع أمثلة فشل.",resourceIds:["learncpp","cppreference"]},
 {title:"التصحيح والاختبارات من البداية",study:"LearnCpp: Debugging وAssertions؛ Missing Semester: Debugging and Profiling. تعلّم breakpoints وstack trace وتحذيرات المترجم وأساس CMake.",practice:"اكتب اختبارات تلقائية باستخدام assert للدوال النقية، أدخل خطأ ثم تتبعه. جرّب AddressSanitizer محليًا إن كان مترجمك يدعمه.",deliverable:"أمر واحد لبناء البرنامج وتشغيل اختبارات الفراغ والقيم غير الصحيحة والحدود، وتقرير خطأ أصلحته.",resourceIds:["learncpp","missing"]});
ROADMAP.resources.push(
 {id:"patterns",title:"Head First Design Patterns — نسختك المحلية",url:"4-Design Pattern/Head_First_Design_Patterns.pdf",note:"اختياري: Strategy، Observer، Factory وAdapter. افهم المشكلة والمقايضات؛ أمثلة Java لا تنقل حرفيًا إلى C++."},
 {id:"refactoring",title:"Martin Fowler — Refactoring",url:"https://refactoring.com/",note:"مرجع المؤلف لإعادة الهيكلة: اقرأ تعريفها وتصفح الكتالوج حسب المشكلة. الكتاب الكامل اختياري مدفوع."},
 {id:"mdn-http",title:"MDN — HTTP overview",url:"https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview",note:"HTTP requests/responses، methods، status codes، headers، caching؛ مرجع ويب للشبكات التطبيقية."},
 {id:"cmake",title:"CMake Tutorial",url:"https://cmake.org/cmake/help/latest/guide/tutorial/index.html",note:"ابدأ بناء executable بسيط وإضافة library وtesting؛ لا تحتاج حفظ نظام البناء كله."});
ROADMAP.phases[0].weeks[7].resourceIds.push("cmake");
ROADMAP.phases.find(p=>p.id==="design").weeks.forEach((w,i)=>{w.resourceIds=i===2?["patterns"]:["refactoring","pytest"];});
ROADMAP.phases.find(p=>p.id==="python-backend").weeks[3].resourceIds.push("mdn-http");
const scopes={
 "foundations-cpp":"LearnCpp حسب موضوع كل وحدة: Basics، Functions and Files، Debugging، Fundamental Types، Control Flow، std::vector/std::string، Classes، Object Relationships، Smart Pointers. Pro Git: Getting Started، Git Basics، Git Branching. لا تنتظر نهاية المرحلة لاستخدام Git والاختبارات.",
 "dsa-basics":"Weiss من مكتبتك: Algorithm Analysis، Lists/Stacks/Queues، Trees، Hashing، Priority Queues، Sorting — الأجزاء الأساسية فقط. CPH: Time Complexity، Data Structures، Sorting، Tree Algorithms. BST وHeap مهمان؛ AVL وSplay وCuckoo اختياريون.",
 "algorithms":"CPH: Amortized Analysis، Complete Search، Greedy Algorithms، Dynamic Programming، Basics of Graphs، Graph Traversal، Shortest Paths. أضف Topological Sort وUnion-Find؛ أجّل Flow و2-SAT وSegment Trees. راجع DP على grids وLCS بعد 1-D DP.",
 "systems":"OSTEP: Processes، Process API، Address Spaces، Paging، Threads، Locks، Condition Variables، Files and Directories. CS50 SQL بالترتيب: Querying، Relating، Designing، Writing، Viewing، Optimizing، Scaling. MDN لفهم HTTP وBeej: sockets وclient/server؛ التفاصيل المنخفضة اختياري.",
 "python-backend":"Python Tutorial: Control Flow، Data Structures، Modules، Input/Output، Errors and Exceptions، Classes، Virtual Environments. FastAPI: First Steps، Path/Query Parameters، Request Body، Dependencies، SQL Databases، Testing. pytest: Get Started، Assertions، Fixtures.",
 "production-project":"FastAPI: Security وTesting وSettings وDeployment Concepts. PostgreSQL: Constraints، Transactions، Indexes وEXPLAIN. استخدم مكتبة موثوقة لتجزئة كلمات السر، واختبر authorization لكل مورد. لا تنفذ cryptography بنفسك. النشر الخارجي اختياري وليس شرط الاجتياز.",
 "design":"Head First: Strategy، Observer، Factory وAdapter عند الحاجة؛ Clean Code: Meaningful Names وFunctions وUnit Tests كآراء تقيمها بالسياق. Fowler: Extract Function، Move Function وEncapsulate Variable. System Design: متطلبات ثم تقدير ثم تخزين ثم فشل ومقايضات.",
 "interview":"Tech Interview Handbook: Coding Interview Study Plan، Algorithms، Behavioral Interviews، Resume. حضر Fundamentals من مشروعك: SQL joins/indexes/transactions، HTTP، processes/threads، ownership. راجع متطلبات الوظيفة قبل تخصيص أي أسابيع إضافية."
};
ROADMAP.phases.forEach(p=>p.readingScope=scopes[p.id]);
ROADMAP.phases.find(p=>p.id==="algorithms").weeks[6].study += " تعلّم أيضًا Topological Sort وUnion-Find مع path compression؛ نفّذ Course Schedule وRedundant Connection.";
ROADMAP.phases.find(p=>p.id==="interview").weeks[3].practice="نفذ ٦ مقابلات: ٣ Coding وSQL وتصميم وسلوكية. قيم الفهم والحل والتنفيذ والاختبار والتواصل من ٠ إلى ٤، وكرر النوع الضعيف.";

ROADMAP.resources.push({id:"lc150",title:"LeetCode — Top Interview 150",url:"https://leetcode.com/studyplan/top-interview-150/",note:"توسع بعد القائمة الأساسية للوصول إلى ١٢٠–١٥٠ مسألة فريدة مع مراجعة متباعدة. تجاهل التكرارات بين القائمتين، وأجّل Hard إلى ما بعد تثبيت Medium. عدد المسائل ليس معيار اجتياز وحده."},{id:"sql50",title:"LeetCode — SQL 50",url:"https://leetcode.com/studyplan/top-sql-50/",note:"تدريب موازي لمرحلة SQL: SELECT ثم JOIN ثم GROUP BY ثم subqueries ثم window functions. حل ٣–٥ مسائل أسبوعيًا حسب صعوبتها. سجل ملاحظاتها في جلساتك؛ متابعة هذه القائمة خارجية."});
ROADMAP.phases.find(p=>p.id==="systems").weeks.filter(w=>/SQL|قواعد|الاستعلام|البيانات/.test(w.title)).forEach(w=>w.resourceIds.push("sql50"));
ROADMAP.phases.find(p=>p.id==="interview").weeks[0].resourceIds.push("lc150");
