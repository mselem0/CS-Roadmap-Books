# تنبيه: هذه وثيقة أرشيفية لخطة سابقة

> منهج التطبيق (`app/src/data/curriculum.js` و`app/src/data/stages/`) هو مصدر الحقيقة الآن؛ هذا الملف هو الخطة الأرشيفية ذات الـ24 أسبوعًا.

المحتوى أدناه محفوظ كسجل تاريخي ومادة مرجعية، لكنه **ليس المنهج الذي يقرأه التطبيق حاليًا**. قد تتضمن أقسامه مددًا أسبوعية وأعدادًا وأهدافًا قديمة؛ لا تعتمدها لقياس تقدم التطبيق. المرجع الحالي هو [`app/src/data/curriculum.js`](app/src/data/curriculum.js) (v2)، الذي يُبنى منه العرض في [`app/src/data/plan.js`](app/src/data/plan.js): 9 مراحل، وميزانية 15 ساعة أسبوعيًا موزعة على 5 أيام يختارها المستخدم، مع مدة إنجاز متغيرة تحكمها بوابات الدليل والإتقان، لا تقويم ثابت.

يحافظ التطبيق على معرّفات أيام PDF القديمة ومراسي الصفحات والتعليقات، ويضيف دروس v2 حولها. تقدم مشاهدة الدورات لا يثبت الإتقان. تسجيل نتائج LeetCode وCodeforces يدوي وبإقرار المستخدم؛ تُوحّد هوية المسألة لتجنب تكرار العدّ، ويتطلب الإتقان حلين مستقلين بلا مساعدة AI يفصل بينهما 7 أيام على الأقل. هذه أدلة تعلم ولا تضمن وظيفة.

للتشغيل والبناء والاختبارات، راجع تعليمات [`README.md`](README.md). صدّر نسخة JSON قبل إعادة الضبط أو الاستعادة؛ التطبيق ينزّل نسخة من الحالة الحالية قبل الاستعادة، وتبقى النوتس الخارجية وتعليقات الكتب محفوظة وفق سلوك التطبيق.

---

# 🏆 الخطة الذهبية المعتمدة (Pure Books + LeetCode + System Design)

> **قرار المينتور النهائي:** تم تنقية مكتبتك من الكتب المكررة أو الموضوعة بالخطأ، وتم **تحميل وإضافة 5 كتب PDF حديثة وعالمية** مباشرة إلى مجلداتك لسد كافة الثغرات، مع **إلغاء شيت أسيوط تماماً** والاعتماد على **تمارين الكتب نفسها في التأسيس $\leftarrow$ ثم الدخول المباشر على مسائل LeetCode ومسابقات الـ Competitive Programming $\leftarrow$ ثم تصميم الأنظمة (System Design)**.

---

## 📚 1. الكتب الـ 5 الجديدة التي تم تحميلها وإضافتها لمجلداتك الآن

| # | الكتاب الجديد المضاف (PDF كامل داخل مجلدك) | الصفحات | لماذا أضفناه للخطة؟ |
|---|---|---|---|
| 1 | [Modern_CPP_Tutorial_C++11_14_17_20.pdf](file:///Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/1-C++/Modern_CPP_Tutorial_C++11_14_17_20.pdf) *(Changkun Ou)* | 111 | كتاب رشيق وحديث جداً يغطي **C++11/14/17/20** (Smart Pointers, Lambdas, Move Semantics, Containers) في 100 صفحة مركزة بدلاً من التوهان في 3000 صفحة في Deitel! |
| 2 | [Competitive_Programmers_Handbook_Antti_Laaksonen.pdf](file:///Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/3-Algorithms/Competitive_Programmers_Handbook_Antti_Laaksonen.pdf) *(Antti Laaksonen)* | 296 | **الكتاب رقم 1 عالمياً لإتقان الخوارزميات والـ Problem Solving بلغة C++**. يشرح تكتيكات الحل السريع، الـ Dynamic Programming، والـ Bit Manipulation بأسلوب عملي مباشر لـ LeetCode. |
| 3 | [Cracking_the_Coding_Interview_6th_Edition.pdf](file:///Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/3-Algorithms/Cracking_the_Coding_Interview_6th_Edition.pdf) *(Gayle McDowell)* | 708 | المرجع الأشهر عالمياً لأسئلة مقابلات شركات الـ Big Tech (189 مسألة مشروحة بالتفصيل مع طريقة التفكير في كل مسألة). |
| 4 | [Head_First_Design_Patterns.pdf](file:///Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/4-Design%20Pattern/Head_First_Design_Patterns.pdf) *(Freeman & Robson — النسخة الكاملة)* | 681 | **بديل كتاب GoF القديم (1994)** وبديل كتاب الـ Python الذي كان موضوعاً بالخطأ في مجلدك! يشرح أنماط التصميم بأسلوب بصري ممتع جداً وبدون أي ملل. |
| 5 | [System_Design_Interview_Alex_Xu.pdf](file:///Users/mohamedselem/Documents/GitHub/CS-Roadmap-Books/Extra/System_Design_Interview_Alex_Xu.pdf) *(Alex Xu)* | 269 | الكتاب الذي كان ينقص مكتبتك لتصبح **Software Engineer متكامل**: يعلمك كيف تصمم الأنظمة العملاقة (Scaling to Millions, Load Balancers, Caching, Databases, Rate Limiters). |

---

## 🗂️ 2. الخريطة النهائية لكتبك الـ 10 المعتمدة (وما تم استبعاده لمنع التكرار)

### 🟢 الكتب الـ 10 المعتمدة للقراءة بالترتيب (كتاب واحد أساسي في كل مرحلة):
1. **Robert Lafore — OOP in C++** (`1-C++/2-ObjectOrientedProgramminginC4thEdition.pdf`): الفصول **2 إلى 11** (لتأسيس C++ والـ Pointers والـ OOP بأمتع أسلوب).
2. **Modern C++ Tutorial (C++11/14/17/20)** (`1-C++/Modern_CPP_Tutorial_C++11_14_17_20.pdf`) + **Deitel Ch 15–16**: لإتقان C++ الحديثة ومكتبة الـ STL.
3. **Mark Allen Weiss — Data Structures & Algorithm Analysis in C++ (4th Ed)** (`2-Data Structure/1-DataStructures.pdf`): الفصول **2 إلى 8** (العمود الفقري لهياكل البيانات).
4. **Antti Laaksonen — Competitive Programmer's Handbook** (`3-Algorithms/Competitive_Programmers_Handbook_Antti_Laaksonen.pdf`): لتكتيكات الخوارزميات والـ Dynamic Programming وفرم مسائل LeetCode.
5. **Gayle McDowell — Cracking the Coding Interview (6th Ed)** (`3-Algorithms/Cracking_the_Coding_Interview_6th_Edition.pdf`): للتدريب على أسئلة المقابلات الحقيقية.
6. **Robert Sedgewick — Algorithms in C++ Part 5: Graph Algorithms** (`3-Algorithms/2-Noor-Book.com  algorithms in c part 5 graph algorithms.pdf`): **مرجع فقط (مش قراءة إجبارية)** — الفصول 17 إلى 21 ترجعلها لو نقطة في الـ Graphs محتاجة تفصيل أكتر من Laaksonen.
7. **Head First Design Patterns** (`4-Design Pattern/Head_First_Design_Patterns.pdf`): الفصول **1 إلى 12** (بدلاً من قراءة كتاب GoF الأكاديمي الصعب).
8. **Alan Beaulieu — Learning SQL** (`mysql/Alan_Beaulieu-Learning_SQL-EN.pdf`): الفصول **1 إلى 13** (لإتقان قواعد البيانات).
9. **Uncle Bob — Clean Code** (`Extra/Clean.Code.A.Handbook.of.Agile.Software.Craftsmanship.pdf`): الفصول **1 إلى 6** فقط. و*Code Complete* **مرجع فقط (مش قراءة إجبارية)**.
10. **Alex Xu — System Design Interview** (`Extra/System_Design_Interview_Alex_Xu.pdf`): الفصول **1 إلى 15** (لتصميم الأنظمة الكبيرة).

### 🔴 الكتب التي تم إيقاف قراءتها (لمنع التكرار والملل):
- **Goodrich Data Structures** & **Sedgewick Parts 1–4**: مكررة بنسبة 85% مع كتابي *Weiss* و *Antti Laaksonen*.
- **GoF (`2-articulo.pdf`)**: تم استبداله بـ *Head First Design Patterns* الأمتع والأحدث (ويبقى GoF كقاموس فقط).
- **Head First Learn to Code (`1-head_first_learn_to_code.pdf`)**: مستبعد لأنه كتاب Python للمبتدئين.

---

## 🧭 3. المراحل الـ 8 الزمنية (24 أسبوعاً — بدون شيت أسيوط)

- **المرحلة 1 (الأسابيع 1–3): تأسيس C++ والبرمجة الكائنية OOP**
  - 📖 الكتاب: *Robert Lafore* (الفصول 2 إلى 11) + *Writing Secure Code* (Ch 5: Buffer Overrun).
  - 🧩 التطبيق اليومي: حل **التمارين البرمجية (Exercises) الموجودة في نهاية كل فصل في كتاب Lafore**.
- **المرحلة 2 (الأسابيع 4–5): Modern C++ (11/14/17/20) ومكتبة الـ STL**
  - 📖 الكتاب: *Modern C++ Tutorial* (الفصول 1 إلى 5) + *Deitel* (الفصل 15 و 16 للـ STL).
  - 🧩 التطبيق اليومي: بداية الدخول المباشر على **LeetCode** (حل أول 25 مسألة على Arrays, Strings, Hash Maps, Two Pointers).
- **المرحلة 3 (الأسابيع 6–9): هياكل البيانات الأساسية والمتقدمة (Data Structures)**
  - 📖 الكتاب: *Mark Allen Weiss* (الفصول 2، 3، 4، 5، 6، 8) + الفصول المناظرة في *Cracking the Coding Interview*.
  - 🧩 التطبيق اليومي: حل مسائل كل هيكل بيانات مباشرة على **LeetCode** فور إنهاء فصله في الكتاب (Stacks, Monotonic Stack, Linked Lists, Trees, BST, Heaps, Tries).
- **المرحلة 4 (الأسابيع 10–13): الخوارزميات وتكتيكات المسابقات و LeetCode**
  - 📖 الكتاب: *Competitive Programmer's Handbook (Antti Laaksonen)* (الفصول 1 إلى 10 + 15) + *Weiss* (الفصل 7 و 10).
  - 🧩 التطبيق اليومي: مسائل **LeetCode** على (Sorting, Binary Search on Answer, Backtracking, Greedy, 1D & 2D Dynamic Programming).
- **المرحلة 5 (الأسابيع 14–15): خوارزميات الرسوم البيانية (Graph Algorithms)**
  - 📖 الكتاب: *Antti Laaksonen* (الفصول 11 إلى 16) + *Sedgewick Part 5* كمرجع فقط (مش إجباري).
  - 🧩 التطبيق اليومي: مسائل الـ Graphs على **LeetCode** (BFS, DFS, Topological Sort, Union-Find, Dijkstra, MST).
- **المرحلة 6 (الأسابيع 16–18): أنماط التصميم الحديثة (Design Patterns)**
  - 📖 الكتاب: *Head First Design Patterns* (الفصول 1 إلى 12).
  - 🧩 التطبيق اليومي: كتابة كل Pattern بلغة C++ الحديثة + الاستمرار في مسابقة LeetCode الأسبوعية.
- **المرحلة 7 (الأسابيع 19–20): قواعد البيانات العلائقية ولغة SQL**
  - 📖 الكتاب: *Learning SQL — Alan Beaulieu* (الفصول 1 إلى 13).
  - 🧩 التطبيق اليومي: تمارين نهاية فصول الكتاب + شيت **LeetCode SQL 50**.
- **المرحلة 8 (الأسابيع 21–24): الكود النظيف وتصميم الأنظمة العملاقة (Clean Code & System Design)**
  - 📖 الكتاب: *Clean Code* (الفصول 1 إلى 6) + *System Design Interview — Alex Xu* (الفصول 1 إلى 15). *Code Complete* مرجع فقط.
  - 🧩 التطبيق اليومي: تصميم أنظمة كاملة (Rate Limiter, URL Shortener, Chat System, News Feed) + بناء مشروع تخرج متكامل على GitHub.


---

## 🎯 4. طبقة التمرين (LeetCode + المقابلات) — في تطبيق «رحلتي» → تبويب «تمرّن»

بدل «حل مسائل» المبهمة، فيه نظام بسيط يتابع كل حاجة:

1. **عدّاد المسائل:** الهدف **٢٥٠ مسألة** (NeetCode 150 حسب النمط + إضافات). من **المرحلة 3 (أسبوع ١٨)** الهدف الأسبوعي **١٢ مسألة**، ثم **١٥** من المرحلة 4. قبلها كل مسألة بتتحسب من غير هدف أسبوعي. تسجيل المسألة بياخد ثواني: الاسم أو اللينك، النمط، الصعوبة، حليتها (لوحدي / بمساعدة / معرفتش)، وهل بتايمر وكام دقيقة.
2. **قايمة «راجع النهارده»:** أي مسألة حليتها بمساعدة أو معرفتش ترجعلك تحلها تاني بعد **٣ أيام** ثم **٧ أيام**. لو حليتها لوحدك بتتقدم للي بعده وتتقفل؛ ولو احتجت مساعدة تاني الدورة بتبدأ من أول.
3. **مقابلة تجريبية أسبوعية من أسبوع ١٤:** مرة كل أسبوع على Pramp أو interviewing.io أو مع صاحبك، وتتكلم **بالإنجليزي بصوت عالي** وإنت بتحل. بعدها تكتب تأمل قصير: إيه اللي مشي كويس وإيه اللي هتحسّنه.
4. **تحضير الـ Behavioral من أسبوع ١٨:** **٦–٨ قصص STAR** (تحدّي صعب، خلاف مع زميل، غلطة وإصلاحها، مبادرة، تعلّم سريع، ضغط، فيدباك، إنجاز) + قايمة CV والمشاريع على GitHub وLinkedIn والتقديم على أول وظايف.
