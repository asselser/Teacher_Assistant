-- Curriculum subjects are reference data the planner needs on every database, including
-- production, where prisma/seed.sql is not run. Same order as the seed, so a fresh database
-- gets ids 1 to 10 and running the seed afterwards changes nothing.
INSERT INTO "subjects" ("code", "name") VALUES
    ('MATH', 'Mathematics'),
    ('PHYS', 'Physics'),
    ('KAZ_LANG', 'Kazakh Language'),
    ('HIST', 'History'),
    ('BIO', 'Biology'),
    ('INF', 'Informatics'),
    ('ENG', 'English'),
    ('GEO', 'Geography'),
    ('CHEM', 'Chemistry'),
    ('PRIMARY', 'Primary Education')
ON CONFLICT ("code") DO NOTHING;
