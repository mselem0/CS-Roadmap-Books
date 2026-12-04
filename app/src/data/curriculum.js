import cpp from './stages/cpp.js';
import ds from './stages/ds.js';
import algorithms from './stages/algorithms.js';
import engineering from './stages/engineering.js';
import design from './stages/design.js';
import systems from './stages/systems.js';
import backend from './stages/backend.js';
import frontend from './stages/frontend.js';
import interview from './stages/interview.js';

export const CURRICULUM = {
  version: 2,
  goal: 'تأهيل تدريجي لمهندس Backend يعمل أساسًا بـ Laravel ويملك واجهة React، مع أساس متين في C++ وDSA والأنظمة والمقابلات. الدراسة 3 ساعات × 5 أيام أسبوعيًا؛ لا موعد نهائي، والتقدم تحكمه بوابات إتقان مستقلة لا عدد الأسابيع. هذا المسار يدعم الجاهزية ولا يضمن وظيفة.',
  weeklyHours: 15,
  stages: [
    cpp,
    ds,
    algorithms,
    engineering,
    design,
    systems,
    backend,
    frontend,
    interview,
  ],
};

export default CURRICULUM;
