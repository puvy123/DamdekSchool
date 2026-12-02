/** Static seed data for Sala Smart */

const TRACKS = [
  {
    code: 'GENERAL', kh: 'ថ្នាក់ទូទៅ (ថ្នាក់ទី៧-៩)', en: 'General (Grades 7-9)',
    dkh: 'កម្មវិធីសិក្សាទូទៅ គ្មានការបែងចែកផ្នែក', den: 'General curriculum - no department classification',
  },
  {
    code: 'SCIENCE', kh: 'ផ្នែកវិទ្យាសាស្ត្រ', en: 'Science Department',
    dkh: 'ថ្នាក់ A, B, C (ថ្នាក់ទី១០-១២)', den: 'Classes A, B, C (Grades 10-12)',
  },
  {
    code: 'SOCIAL', kh: 'ផ្នែកវិទ្យាសាស្ត្រសង្គម', en: 'Social Science Department',
    dkh: 'ថ្នាក់ D, E (ថ្នាក់ទី១០-១២)', den: 'Classes D, E (Grades 10-12)',
  },
];

const ALL = ['GENERAL', 'SCIENCE', 'SOCIAL'];

// 14 subjects. weekly_hours = periods per week per class.
const SUBJECTS = [
  { code: 'MATH', kh: 'គណិតវិទ្យា', en: 'Mathematics', hours: 4, depts: ALL },
  { code: 'PHYS', kh: 'រូបវិទ្យា', en: 'Physics', hours: 3, depts: ['GENERAL', 'SCIENCE'] },
  { code: 'CHEM', kh: 'គីមីវិទ្យា', en: 'Chemistry', hours: 3, depts: ['GENERAL', 'SCIENCE'] },
  { code: 'BIO', kh: 'ជីវវិទ្យា', en: 'Biology', hours: 2, depts: ['GENERAL', 'SCIENCE'] },
  { code: 'KHMR', kh: 'ភាសាខ្មែរ', en: 'Khmer Language', hours: 4, depts: ALL },
  { code: 'HIST', kh: 'ប្រវត្តិវិទ្យា', en: 'History', hours: 2, depts: ALL },
  { code: 'ENGL', kh: 'ភាសាអង់គ្លេស', en: 'English Language', hours: 3, depts: ALL },
  { code: 'MORAL', kh: 'សីលធម៌-ពលរដ្ឋវិជ្ជា', en: 'Moral-Civics Education', hours: 1, depts: ALL },
  { code: 'EARTH', kh: 'ផែនដីវិទ្យា', en: 'Earth Science', hours: 2, depts: ALL },
  { code: 'GEOG', kh: 'ភូមិវិទ្យា', en: 'Geography', hours: 2, depts: ALL },
  { code: 'ECON', kh: 'សេដ្ឋកិច្ចវិទ្យា', en: 'Economics', hours: 3, depts: ['SOCIAL'] },
  { code: 'IT', kh: 'ព័ត៌មានវិទ្យា', en: 'Information Technology (IT)', hours: 1, depts: ALL },
  { code: 'PE', kh: 'អប់រំកាយ', en: 'Physical Education (PE)', hours: 1, depts: ALL },
  { code: 'HEALTH', kh: 'អប់រំសុខភាព', en: 'Health Education', hours: 1, depts: ALL },
];

// Teacher specialties: subjects that one teacher can teach together
const TEACHER_GROUPS = [
  ['MATH'], ['PHYS'], ['CHEM'], ['BIO'], ['KHMR'], ['HIST'], ['ENGL'],
  ['MORAL'], ['EARTH'], ['GEOG'], ['ECON'], ['IT'], ['PE', 'HEALTH'],
];

const SURNAMES = [
  ['សុខ', 'Sok'], ['ចាន់', 'Chan'], ['លី', 'Ly'], ['កែវ', 'Keo'], ['ហេង', 'Heng'],
  ['គឹម', 'Kim'], ['ម៉ម', 'Mom'], ['នួន', 'Nuon'], ['ស៊ុន', 'Sun'], ['តាំង', 'Tang'],
  ['មាស', 'Meas'], ['វ៉ាន់', 'Vann'], ['សំ', 'Sam'], ['ជា', 'Chea'], ['រ៉េត', 'Ret'],
  ['ឈុន', 'Chhun'], ['យ៉ាង', 'Yang'], ['ពេជ្រ', 'Pich'], ['សៅ', 'Sao'], ['ហ៊ុន', 'Hun'],
  ['លឹម', 'Lim'], ['ទូច', 'Touch'], ['សៀង', 'Sieng'], ['ឌី', 'Dy'], ['ម៉ៅ', 'Mao'],
];

const MALE_NAMES = [
  ['ដារ៉ា', 'Dara'], ['វិសាល', 'Visal'], ['បញ្ញា', 'Panha'], ['សុវណ្ណ', 'Sovann'], ['រតនា', 'Ratana'],
  ['វិបុល', 'Vibol'], ['ចំរើន', 'Chamroeun'], ['វីរៈ', 'Vireak'], ['មុនី', 'Mony'], ['ភិរម្យ', 'Phirom'],
  ['សំណាង', 'Samnang'], ['ពិសិដ្ឋ', 'Piseth'], ['មករា', 'Makara'], ['សុភ័ក្រ', 'Sopheak'], ['រិទ្ធី', 'Rithy'],
  ['សោភ័ណ', 'Sophon'], ['បូរ៉ា', 'Bora'], ['សម្បត្តិ', 'Sombat'], ['វណ្ណៈ', 'Vannak'], ['ឧត្តម', 'Oudom'],
];

const FEMALE_NAMES = [
  ['ស្រីនិច្ច', 'Sreynich'], ['សុខលីន', 'Soklin'], ['ម៉ាលីស', 'Malis'], ['កញ្ញា', 'Kanha'], ['បុប្ផា', 'Bopha'],
  ['ចន្ទ្រា', 'Chantrea'], ['ស្រីពៅ', 'Sreypov'], ['នីតា', 'Nita'], ['រចនា', 'Rachana'], ['ស្រីម៉ុច', 'Sreymoch'],
  ['រស្មី', 'Reaksmey'], ['កក្កដា', 'Kakkada'], ['ធីតា', 'Thida'], ['សុខុម', 'Sokhom'], ['លក្ខិណា', 'Leakhena'],
  ['សុភា', 'Sophea'], ['ម៉ាលី', 'Maly'], ['ស្រីល័ក្ខ', 'Sreyleak'], ['ចរិយា', 'Chariya'], ['ដាលីន', 'Dalin'],
];

const ADDRESSES = [
  'Phnom Penh, Toul Kork', 'Phnom Penh, Sen Sok', 'Phnom Penh, Boeung Keng Kang', 'Phnom Penh, Chamkar Mon',
  'Phnom Penh, Meanchey', 'Phnom Penh, Russey Keo', 'Kandal, Ta Khmau', 'Phnom Penh, Chroy Changvar',
  'Phnom Penh, Daun Penh', 'Phnom Penh, Chbar Ampov',
];

const SAMPLE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="180" viewBox="0 0 360 180"><rect width="360" height="180" fill="#f8fafc" rx="12"/><polygon points="60,145 260,145 60,40" fill="#dbeafe" stroke="#1e3a8a" stroke-width="3"/><rect x="60" y="127" width="18" height="18" fill="none" stroke="#1e3a8a" stroke-width="2"/><text x="32" y="98" font-family="sans-serif" font-size="16" fill="#0f172a" font-weight="bold">6 cm</text><text x="145" y="168" font-family="sans-serif" font-size="16" fill="#0f172a" font-weight="bold">8 cm</text><text x="172" y="85" font-family="sans-serif" font-size="16" fill="#dc2626" font-weight="bold">c = ?</text></svg>'
)}`;

const T = (kh, en, ok) => ({ kh, en, ok });

// Question bank for the two seeded exams (Grade 12 Science)
const QUESTIONS = [
  {
    subj: 'MATH', ch: 'Chapter 1: Algebra', diff: 'easy', type: 'single_choice', pts: 10,
    pkh: 'ដោះស្រាយសមីការ៖ 2x + 6 = 14', pen: 'Solve the equation: 2x + 6 = 14',
    ekh: '2x = 14 - 6 = 8 ដូច្នេះ x = 4', een: '2x = 14 - 6 = 8, therefore x = 4.',
    options: [T('x = 2', 'x = 2', false), T('x = 4', 'x = 4', true), T('x = 6', 'x = 6', false), T('x = 8', 'x = 8', false)],
  },
  {
    subj: 'MATH', ch: 'Chapter 2: Derivatives', diff: 'medium', type: 'single_choice', pts: 10,
    pkh: 'រកដេរីវេនៃអនុគមន៍ f(x) = x³ - 3x² + 5', pen: 'Find the derivative of f(x) = x³ - 3x² + 5',
    ekh: "f'(x) = 3x² - 6x", een: "Using the power rule: f'(x) = 3x² - 6x.",
    options: [T('3x² - 6x', '3x² - 6x', true), T('3x² - 3x', '3x² - 3x', false), T('x² - 6x', 'x² - 6x', false), T('3x² + 6x', '3x² + 6x', false)],
  },
  {
    subj: 'MATH', ch: 'Chapter 1: Algebra', diff: 'medium', type: 'multiple_choice', pts: 15,
    pkh: 'ជ្រើសរើសចម្លើយត្រឹមត្រូវទាំងអស់៖ តើចំនួនណាខ្លះជាឫសនៃ x² - 5x + 6 = 0?',
    pen: 'Select ALL correct answers: Which values are roots of x² - 5x + 6 = 0?',
    ekh: '(x - 2)(x - 3) = 0 ដូច្នេះ x = 2 និង x = 3', een: '(x - 2)(x - 3) = 0, so x = 2 and x = 3.',
    options: [T('x = 1', 'x = 1', false), T('x = 2', 'x = 2', true), T('x = 3', 'x = 3', true), T('x = 6', 'x = 6', false)],
  },
  {
    subj: 'MATH', ch: 'Chapter 3: Limits', diff: 'easy', type: 'true_false', pts: 10,
    pkh: 'ត្រូវ ឬ ខុស៖ លីមីត lim(x→0) (sin x / x) = 1', pen: 'True or False: The limit lim(x→0) (sin x / x) = 1',
    ekh: 'ត្រឹមត្រូវ! នេះជាលីមីតមូលដ្ឋានត្រីកោណមាត្រ។', een: 'True! This is a fundamental trigonometric limit.',
    options: [T('ត្រូវ (True)', 'True', true), T('ខុស (False)', 'False', false)],
  },
  {
    subj: 'MATH', ch: 'Chapter 4: Geometry', diff: 'easy', type: 'image_question', pts: 15,
    pkh: 'មើលរូបត្រីកោណកែងខាងលើ។ រកប្រវែងអ៊ីប៉ូតេនុស c (ជា cm)។',
    pen: 'Look at the right triangle diagram above. Find the hypotenuse length c (in cm).',
    img: SAMPLE_SVG,
    ekh: 'តាមទ្រឹស្តីបទពីតាគ័រ៖ c = √(6² + 8²) = √100 = 10 cm', een: 'By Pythagorean theorem: c = √(6² + 8²) = √100 = 10 cm.',
    options: [T('9 cm', '9 cm', false), T('10 cm', '10 cm', true), T('12 cm', '12 cm', false), T('14 cm', '14 cm', false)],
  },
  {
    subj: 'MATH', ch: 'Chapter 2: Integrals', diff: 'medium', type: 'fill_blank', pts: 10,
    pkh: 'បំពេញចន្លោះ៖ អាំងតេក្រាល ∫₀² 2x dx = ____', pen: 'Fill in the blank: The definite integral ∫₀² 2x dx = ____',
    correct: '4', ekh: '[x²] ពី 0 ដល់ 2 = 2² - 0² = 4', een: '[x²] from 0 to 2 equals 2² - 0² = 4.',
  },
  {
    subj: 'MATH', ch: 'Chapter 5: Complex Numbers', diff: 'medium', type: 'short_answer', pts: 10,
    pkh: 'តើម៉ូឌុលនៃចំនួនកុំផ្លិច z = 3 + 4i ស្មើប៉ុន្មាន?', pen: 'What is the modulus |z| of the complex number z = 3 + 4i?',
    correct: '5', ekh: '|z| = √(3² + 4²) = 5', een: '|z| = √(3² + 4²) = 5.',
  },
  {
    subj: 'MATH', ch: 'Chapter 2: Derivatives', diff: 'hard', type: 'essay', pts: 20,
    pkh: 'ពន្យល់ពីរបៀបប្រើដេរីវេទី១ ដើម្បីរកអតិបរមា និងអប្បបរមាធៀបនៃអនុគមន៍មួយ ព្រមទាំងលើកឧទាហរណ៍។',
    pen: 'Explain how to use the first derivative test to find local maxima and minima of a function, and give a short example.',
    correct: "Rubric: find critical points where f'(x)=0, test sign change.",
    ekh: "រកចំណុចសំខាន់ f'(x)=0 រួចសិក្សាសញ្ញានៃ f'(x)។", een: "Find critical points f'(x)=0 and analyze sign changes.",
  },
  {
    subj: 'PHYS', ch: 'Chapter 1: Mechanics', diff: 'easy', type: 'single_choice', pts: 20,
    pkh: 'តើខ្នាតអន្តរជាតិ (SI) នៃកម្លាំងជាអ្វី?', pen: 'What is the SI unit of Force?',
    ekh: 'ខ្នាតនៃកម្លាំងគឺ ញូតុន (N)', een: 'The SI unit of force is the Newton (N).',
    options: [T('ស៊ូល (Joule)', 'Joule (J)', false), T('ញូតុន (Newton)', 'Newton (N)', true), T('វ៉ាត់ (Watt)', 'Watt (W)', false), T('ប៉ាស្កាល់ (Pascal)', 'Pascal (Pa)', false)],
  },
  {
    subj: 'PHYS', ch: 'Chapter 2: Electricity', diff: 'medium', type: 'single_choice', pts: 20,
    pkh: 'រេស៊ីស្តង់ R = 10Ω មានចរន្ត I = 2A ឆ្លងកាត់។ រកតង់ស្យុង U។', pen: 'A resistor R = 10Ω carries current I = 2A. Find voltage U.',
    ekh: 'តាមច្បាប់អូម U = I × R = 2 × 10 = 20V', een: "By Ohm's Law, U = I × R = 2 × 10 = 20V.",
    options: [T('5 V', '5 V', false), T('12 V', '12 V', false), T('20 V', '20 V', true), T('40 V', '40 V', false)],
  },
  {
    subj: 'PHYS', ch: 'Chapter 3: Waves', diff: 'easy', type: 'true_false', pts: 20,
    pkh: 'ត្រូវ ឬ ខុស៖ រលកសំឡេងអាចធ្វើដំណើរក្នុងលំហទទេ (Vacuum) បាន។', pen: 'True or False: Sound waves can travel through a vacuum.',
    ekh: 'ខុស! រលកសំឡេងត្រូវការមជ្ឈដ្ឋានរូបធាតុ។', een: 'False! Sound waves are mechanical waves and require a medium.',
    options: [T('ត្រូវ (True)', 'True', false), T('ខុស (False)', 'False', true)],
  },
  {
    subj: 'PHYS', ch: 'Chapter 1: Mechanics', diff: 'medium', type: 'fill_blank', pts: 20,
    pkh: 'បំពេញចន្លោះ៖ ថាមពលស៊ីនេទិច Ec = ½mv²។ បើ m = 2kg និង v = 3m/s នោះ Ec = ____ J',
    pen: 'Fill in the blank: Kinetic energy KE = ½mv². If m = 2kg and v = 3m/s, then KE = ____ J',
    correct: '9', ekh: 'Ec = 0.5 × 2 × 3² = 9 J', een: 'KE = 0.5 × 2 × 9 = 9 J.',
  },
  {
    subj: 'PHYS', ch: 'Chapter 4: Thermodynamics', diff: 'hard', type: 'single_choice', pts: 20,
    pkh: 'សីតុណ្ហភាព 27°C ស្មើនឹងប៉ុន្មានកែលវិន (K)?', pen: 'What is 27°C in Kelvin (K)?',
    ekh: 'T(K) = 27 + 273 = 300 K', een: 'T(K) = 27 + 273 = 300 K.',
    options: [T('246 K', '246 K', false), T('273 K', '273 K', false), T('300 K', '300 K', true), T('327 K', '327 K', false)],
  },
];

module.exports = {
  TRACKS, SUBJECTS, TEACHER_GROUPS, SURNAMES, MALE_NAMES, FEMALE_NAMES, ADDRESSES, QUESTIONS,
};
