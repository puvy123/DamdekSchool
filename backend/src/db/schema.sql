-- Sala Smart (សាលាឆ្លាត) PostgreSQL Schema
-- Bilingual School Management System (Cambodia Grades 7-12, 5 classes per grade)

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) UNIQUE NOT NULL,
  phone VARCHAR(32) UNIQUE,
  email VARCHAR(120) UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'academic_director', 'department_head', 'teacher', 'student', 'parent')),
  full_name_kh VARCHAR(120) NOT NULL,
  full_name_en VARCHAR(120) NOT NULL,
  avatar_url TEXT,
  telegram_chat_id VARCHAR(64),
  active_session_id VARCHAR(128),
  preferred_lang VARCHAR(8) DEFAULT 'km',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tracks = Academic departments
--    GENERAL  : Grades 7-9 (no department classification)
--    SCIENCE  : Grades 10-12, classes A, B, C
--    SOCIAL   : Grades 10-12, classes D, E
CREATE TABLE IF NOT EXISTS tracks (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name_kh VARCHAR(100) NOT NULL,
  name_en VARCHAR(100) NOT NULL,
  description_kh TEXT,
  description_en TEXT,
  head_teacher_id INTEGER
);

-- 3. Teachers (each belongs to one department)
CREATE TABLE IF NOT EXISTS teachers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  teacher_code VARCHAR(32) UNIQUE NOT NULL,
  name_kh VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  gender VARCHAR(10) NOT NULL CHECK (gender IN ('M', 'F')),
  phone VARCHAR(32),
  track_id INTEGER REFERENCES tracks(id),
  specialization_kh VARCHAR(120),
  specialization_en VARCHAR(120),
  subject_ids JSONB DEFAULT '[]'::jsonb,
  max_hours_per_week INTEGER DEFAULT 20,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Teacher Leave Requests
CREATE TABLE IF NOT EXISTS teacher_leaves (
  id SERIAL PRIMARY KEY,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Classes (Grades 7-12 x sections A-E = 30 classes)
CREATE TABLE IF NOT EXISTS classes (
  id SERIAL PRIMARY KEY,
  name VARCHAR(32) UNIQUE NOT NULL,
  grade_level INTEGER NOT NULL CHECK (grade_level BETWEEN 7 AND 12),
  section VARCHAR(2) NOT NULL DEFAULT 'A',
  track_id INTEGER REFERENCES tracks(id),
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  homeroom_teacher_id INTEGER REFERENCES teachers(id),
  shift VARCHAR(20) NOT NULL DEFAULT 'morning' CHECK (shift IN ('morning', 'afternoon')),
  room VARCHAR(32) NOT NULL DEFAULT 'R-101',
  capacity INTEGER DEFAULT 45,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Subjects (14 subjects; offered_departments says where each one is taught)
CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name_kh VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  coefficient NUMERIC(4,2) NOT NULL DEFAULT 1,
  weekly_hours INTEGER NOT NULL DEFAULT 2,
  offered_departments JSONB NOT NULL DEFAULT '["GENERAL","SCIENCE","SOCIAL"]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 1
);

-- Teaching assignments: which teacher teaches which subject in which class
-- (a teacher may teach many classes - including classes where they are not homeroom)
CREATE TABLE IF NOT EXISTS teaching_assignments (
  id SERIAL PRIMARY KEY,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  UNIQUE (class_id, subject_id, academic_year)
);

-- 6. Parents
CREATE TABLE IF NOT EXISTS parents (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name_kh VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  phone VARCHAR(32),
  telegram_chat_id VARCHAR(64),
  occupation VARCHAR(120),
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Students
CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  student_code VARCHAR(32) UNIQUE NOT NULL,
  name_kh VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  gender VARCHAR(10) NOT NULL CHECK (gender IN ('M', 'F')),
  dob DATE NOT NULL,
  photo_url TEXT,
  grade_level INTEGER NOT NULL CHECK (grade_level BETWEEN 7 AND 12),
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  track_id INTEGER REFERENCES tracks(id),
  parent_id INTEGER REFERENCES parents(id) ON DELETE SET NULL,
  parent_name VARCHAR(120),
  parent_phone VARCHAR(32),
  parent_telegram_chat_id VARCHAR(64),
  address TEXT,
  documents JSONB DEFAULT '[]'::jsonb,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Multi-child mapping for parents
CREATE TABLE IF NOT EXISTS parent_students (
  parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relationship VARCHAR(40) DEFAULT 'parent',
  PRIMARY KEY (parent_id, student_id)
);

-- 8. Attendance
CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  session VARCHAR(20) NOT NULL DEFAULT 'morning' CHECK (session IN ('morning', 'afternoon')),
  status VARCHAR(20) NOT NULL CHECK (status IN ('present', 'absent', 'late', 'permission')),
  note TEXT,
  marked_by INTEGER REFERENCES users(id),
  telegram_notified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, attendance_date, session)
);

-- 9. Scores
--    monthly   : monthly assessment score, month_number 1..10 (1 = November ... 10 = August)
--    semester1 : Semester 1 examination score (month_number 0)
--    semester2 : Semester 2 examination score (month_number 0)
--    bacii_prep: Grade 12 national exam mock score
CREATE TABLE IF NOT EXISTS scores (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  period_type VARCHAR(30) NOT NULL CHECK (period_type IN ('monthly', 'semester1', 'semester2', 'bacii_prep')),
  month_number INTEGER DEFAULT 0,
  score NUMERIC(6,2) NOT NULL,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  remark TEXT,
  entered_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, subject_id, academic_year, period_type, month_number)
);

-- 10. Timetable (6 days x 5 periods per shift; DB-level guarantee of no teacher double-booking)
CREATE TABLE IF NOT EXISTS timetable (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  substitute_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  shift VARCHAR(20) NOT NULL DEFAULT 'morning' CHECK (shift IN ('morning', 'afternoon')),
  period_number INTEGER NOT NULL CHECK (period_number BETWEEN 1 AND 5),
  start_time VARCHAR(10) NOT NULL,
  end_time VARCHAR(10) NOT NULL,
  room VARCHAR(32) NOT NULL,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  UNIQUE (class_id, day_of_week, shift, period_number, academic_year),
  UNIQUE (teacher_id, day_of_week, shift, period_number, academic_year)
);

-- 11. Fees
CREATE TABLE IF NOT EXISTS fees (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title_kh VARCHAR(160) NOT NULL,
  title_en VARCHAR(160) NOT NULL,
  fee_type VARCHAR(30) NOT NULL DEFAULT 'registration' CHECK (fee_type IN ('registration', 'extra_class', 'exam', 'other')),
  amount NUMERIC(10,2) NOT NULL,
  paid_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  due_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
  payment_method VARCHAR(20) CHECK (payment_method IN ('cash', 'khqr', 'aba', 'wing')),
  receipt_number VARCHAR(64),
  paid_at TIMESTAMPTZ,
  reminder_sent_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  title_kh VARCHAR(200) NOT NULL,
  title_en VARCHAR(200) NOT NULL,
  content_kh TEXT NOT NULL,
  content_en TEXT NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'exam', 'holiday', 'event')),
  event_date DATE,
  target_roles JSONB DEFAULT '["admin","teacher","student","parent"]'::jsonb,
  push_telegram BOOLEAN DEFAULT FALSE,
  telegram_sent_at TIMESTAMPTZ,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. Questions (Question Bank)
CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  grade_level INTEGER NOT NULL CHECK (grade_level BETWEEN 7 AND 12),
  track_id INTEGER REFERENCES tracks(id),
  chapter VARCHAR(120) NOT NULL DEFAULT 'Chapter 1',
  difficulty VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question_type VARCHAR(30) NOT NULL CHECK (question_type IN (
    'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'essay', 'image_question'
  )),
  prompt_kh TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  image_url TEXT,
  correct_answer TEXT,
  explanation_kh TEXT,
  explanation_en TEXT,
  points NUMERIC(6,2) NOT NULL DEFAULT 5,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. Question Options
CREATE TABLE IF NOT EXISTS question_options (
  id SERIAL PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_key VARCHAR(8) NOT NULL,
  text_kh TEXT NOT NULL,
  text_en TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 1
);

-- 15. Exams
CREATE TABLE IF NOT EXISTS exams (
  id SERIAL PRIMARY KEY,
  title_kh VARCHAR(200) NOT NULL,
  title_en VARCHAR(200) NOT NULL,
  description_kh TEXT,
  description_en TEXT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  grade_level INTEGER NOT NULL CHECK (grade_level BETWEEN 7 AND 12),
  track_id INTEGER REFERENCES tracks(id),
  class_id INTEGER REFERENCES classes(id),
  exam_mode VARCHAR(20) NOT NULL DEFAULT 'online' CHECK (exam_mode IN ('online', 'practice', 'paper')),
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_minutes INTEGER NOT NULL DEFAULT 45,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  shuffle_questions BOOLEAN DEFAULT TRUE,
  shuffle_answers BOOLEAN DEFAULT TRUE,
  passing_score NUMERIC(6,2) NOT NULL DEFAULT 50,
  show_result BOOLEAN DEFAULT TRUE,
  access_code VARCHAR(32),
  status VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'closed')),
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 16. Exam Questions
CREATE TABLE IF NOT EXISTS exam_questions (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  points NUMERIC(6,2) NOT NULL DEFAULT 5,
  UNIQUE (exam_id, question_id)
);

-- 17. Exam Attempts
CREATE TABLE IF NOT EXISTS exam_attempts (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'graded')),
  auto_score NUMERIC(6,2) DEFAULT 0,
  manual_score NUMERIC(6,2) DEFAULT 0,
  total_score NUMERIC(6,2) DEFAULT 0,
  max_score NUMERIC(6,2) DEFAULT 100,
  percentage NUMERIC(6,2) DEFAULT 0,
  passed BOOLEAN DEFAULT FALSE,
  tab_switches INTEGER DEFAULT 0,
  tab_switch_log JSONB DEFAULT '[]'::jsonb,
  question_order JSONB DEFAULT '[]'::jsonb,
  session_id VARCHAR(128),
  is_practice BOOLEAN DEFAULT FALSE
);

-- 18. Exam Answers
CREATE TABLE IF NOT EXISTS exam_answers (
  id SERIAL PRIMARY KEY,
  attempt_id INTEGER NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option_ids JSONB DEFAULT '[]'::jsonb,
  text_answer TEXT,
  is_flagged BOOLEAN DEFAULT FALSE,
  is_correct BOOLEAN,
  auto_points NUMERIC(6,2) DEFAULT 0,
  manual_points NUMERIC(6,2),
  teacher_feedback TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (attempt_id, question_id)
);

-- 19. Messages (Parent <-> Teacher / Admin communication)
CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  subject VARCHAR(200),
  body TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Notification Logs (Telegram / SMS audit log)
CREATE TABLE IF NOT EXISTS notification_logs (
  id SERIAL PRIMARY KEY,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('telegram', 'sms')),
  recipient VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'sent',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Useful Indexes
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON attendance(class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_scores_student_period ON scores(student_id, period_type, month_number);
CREATE INDEX IF NOT EXISTS idx_scores_class_year ON scores(class_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_assignments_teacher ON teaching_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_questions_subject_grade ON questions(subject_id, grade_level);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_student ON exam_attempts(student_id, exam_id);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_id, is_read);
