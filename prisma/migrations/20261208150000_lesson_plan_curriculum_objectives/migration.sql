-- Curriculum learning objectives typed by the teacher ("Оқу бағдарламасына сәйкес оқыту
-- мақсаттары"). The API requires 1 to 300 characters; NULL only for plans saved earlier.
ALTER TABLE "lesson_plans" ADD COLUMN "curriculum_objectives" VARCHAR(300);

ALTER TABLE "lesson_plans" ADD CONSTRAINT "lesson_plans_curriculum_objectives_not_blank_chk"
CHECK ("curriculum_objectives" IS NULL OR btrim("curriculum_objectives") <> '');
