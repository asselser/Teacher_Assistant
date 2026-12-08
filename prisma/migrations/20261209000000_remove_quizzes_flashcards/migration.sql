-- v0.5: the project scope is the short-term lesson plan (ҚМЖ) only.
-- Quizzes, flashcards and their child tables were designed in v0.2 but never used by the
-- application, so they are removed. Children are dropped before their parents; their indexes,
-- foreign keys and CHECK constraints go with the tables.

DROP TABLE "question_options";
DROP TABLE "quiz_questions";
DROP TABLE "quizzes";
DROP TABLE "flashcards";
DROP TABLE "flashcard_decks";
