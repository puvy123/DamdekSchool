import { API_BASE } from '../api/client';

/**
 * Configuration for connecting the public school website to the existing Sala Smart dashboard.
 * Replace these values if you deploy the public website on a separate domain from the dashboard.
 */
export const PORTAL_CONFIG = {
  // Base URL of the existing dashboard (leave '' when served from the same origin, or e.g. 'https://portal.damdek.edu.kh')
  DASHBOARD_URL: '',

  // Login API endpoint (uses VITE_API_URL when deployed separately from the backend, or 'none' if no login API exists)
  LOGIN_API_URL: `${API_BASE}/auth/login`,

  // School identity
  khmerName: 'វិទ្យាល័យដំដែក', // Always shown in Khmer
  englishName: 'DamDek High School',
  motto: '“ចំណេះដឹង គឺជាអនាគតដ៏ភ្លឺស្វាង”',
  addressKh: 'ភូមិដំដែក ឃុំដំដែក ស្រុកសូទ្រនិគម ខេត្តសៀមរាប',
  addressEn: 'Prek Damdeak Village, Damdeak Commune, Sot Nikum District, Siem Reap Province',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=DamDek+High+School+Sot+Nikum+Siem+Reap',
  logoSrc: '/images/school-logo.webp',

  // Contact placeholders (replace with real school office contacts before going live)
  contactPlaceholders: {
    phone: '[លេខទូរស័ព្ទការិយាល័យ / Office Phone Placeholder]',
    email: '[អ៊ីមែលសាលា / School Email Placeholder]',
    hoursKh: '[ម៉ោងធ្វើការ / Office Hours Placeholder]',
    hoursEn: '[Office Hours Placeholder]',
  },
};

/**
 * 14 Official School Subjects (Grades 7-12)
 */
export const SCHOOL_SUBJECTS = [
  { no: 1, kh: 'គណិតវិទ្យា', en: 'Mathematics', dept: 'ALL' },
  { no: 2, kh: 'រូបវិទ្យា', en: 'Physics', dept: 'SCI_GEN' },
  { no: 3, kh: 'គីមីវិទ្យា', en: 'Chemistry', dept: 'SCI_GEN' },
  { no: 4, kh: 'ជីវវិទ្យា', en: 'Biology', dept: 'SCI_GEN' },
  { no: 5, kh: 'ភាសាខ្មែរ', en: 'Khmer Language', dept: 'ALL' },
  { no: 6, kh: 'ប្រវត្តិវិទ្យា', en: 'History', dept: 'ALL' },
  { no: 7, kh: 'ភាសាអង់គ្លេស', en: 'English Language', dept: 'ALL' },
  { no: 8, kh: 'សីលធម៌-ពលរដ្ឋវិជ្ជា', en: 'Moral-Civics Education', dept: 'ALL' },
  { no: 9, kh: 'ផែនដីវិទ្យា', en: 'Earth Science', dept: 'ALL' },
  { no: 10, kh: 'ភូមិវិទ្យា', en: 'Geography', dept: 'ALL' },
  { no: 11, kh: 'សេដ្ឋកិច្ចវិជ្ជា', en: 'Economics', dept: 'SOC' },
  { no: 12, kh: 'ព័ត៌មានវិទ្យា', en: 'Information Technology', dept: 'ALL' },
  { no: 13, kh: 'អប់រំកាយ', en: 'Physical Education', dept: 'ALL' },
  { no: 14, kh: 'អប់រំសុខភាព', en: 'Health Education', dept: 'ALL' },
];

/**
 * 3 Sample News Items (Replace with real announcements before publishing)
 */
export const SAMPLE_NEWS = [
  {
    id: 1,
    tagKh: 'គំរូ',
    tagEn: 'Sample',
    datePlaceholder: '[កាលបរិច្ឆេទ / Date Placeholder]',
    titleKh: 'សេចក្តីជូនដំណឹងអំពីការចុះឈ្មោះចូលរៀនឆ្នាំសិក្សាថ្មី (ថ្នាក់ទី៧-១២)',
    titleEn: 'New Academic Year Enrollment Notice (Grades 7–12)',
    summaryKh: 'ព័ត៌មានគំរូ៖ ការចុះឈ្មោះសិស្សថ្មី និងការបែងចែកថ្នាក់ A–E សម្រាប់គ្រប់កម្រិតថ្នាក់។ សូមជំនួសដោយសេចក្តីជូនដំណឹងពិតប្រាកដរបស់សាលា។',
    summaryEn: 'Sample notice: Student registration and class placement (A–E) across Grades 7–12. Replace this placeholder with your official school announcement.',
  },
  {
    id: 2,
    tagKh: 'គំរូ',
    tagEn: 'Sample',
    datePlaceholder: '[កាលបរិច្ឆេទ / Date Placeholder]',
    titleKh: 'ការជ្រើសរើសផ្នែកវិទ្យាសាស្ត្រ (A–C) និងវិទ្យាសាស្ត្រសង្គម (D–E) ថ្នាក់ទី១០',
    titleEn: 'Grade 10 Department Orientation: Science (A–C) & Social Science (D–E)',
    summaryKh: 'ព័ត៌មានគំរូ៖ ការណែនាំអំពីកម្មវិធីសិក្សាទាំង ១៤ មុខវិជ្ជា និងការជ្រើសរើសផ្នែកសិក្សាចាប់ពីថ្នាក់ទី១០។ សូមជំនួសដោយកាលវិភាគពិត។',
    summaryEn: 'Sample notice: Orientation covering the 14 subjects and Science vs. Social Science department choices starting from Grade 10. Replace with real details.',
  },
  {
    id: 3,
    tagKh: 'គំរូ',
    tagEn: 'Sample',
    datePlaceholder: '[កាលបរិច្ឆេទ / Date Placeholder]',
    titleKh: 'ការប្រើប្រាស់ប្រព័ន្ធ Sala Smart សម្រាប់មាតាបិតា និងសិស្ស',
    titleEn: 'Using the Sala Smart School Portal for Parents & Students',
    summaryKh: 'ព័ត៌មានគំរូ៖ របៀបចូលមើលលទ្ធផលសិក្សា វត្តមាន និងកាលវិភាគប្រឡងឆមាសទី១ និងទី២ តាមប្រព័ន្ធឌីជីថល។',
    summaryEn: 'Sample notice: Guide for checking monthly progress, attendance summaries, and Semester 1 & 2 exam results via the school portal.',
  },
];
