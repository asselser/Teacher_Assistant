-- ҚМЖ layout: whole-lesson goal and homework, and per-stage phase, thinking level,
-- student actions, assessment and resources. Nullable so plans saved earlier stay valid.
ALTER TABLE "lesson_plans"
ADD COLUMN "lesson_goal" TEXT,
ADD COLUMN "homework" TEXT;

ALTER TABLE "lesson_plan_modules"
ADD COLUMN "phase" VARCHAR(6),
ADD COLUMN "thinking_level" VARCHAR(30),
ADD COLUMN "student_activity" TEXT,
ADD COLUMN "assessment" TEXT,
ADD COLUMN "resources" TEXT;

ALTER TABLE "lesson_plan_modules" ADD CONSTRAINT "lesson_plan_modules_phase_chk"
CHECK ("phase" IS NULL OR "phase" IN ('START', 'MIDDLE', 'END'));
