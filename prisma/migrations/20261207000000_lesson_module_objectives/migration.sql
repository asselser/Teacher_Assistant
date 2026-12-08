ALTER TABLE "lesson_plan_modules"
ADD COLUMN "objectives" TEXT NOT NULL DEFAULT '';

ALTER TABLE "lesson_plan_modules"
ALTER COLUMN "objectives" DROP DEFAULT;
