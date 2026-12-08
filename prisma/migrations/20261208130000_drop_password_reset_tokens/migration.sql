-- Password reset (FR-23, FR-24) was removed from the implementation, so drop its table.
-- Dropping the table also drops its index, foreign key and CHECK constraints.
DROP TABLE "password_reset_tokens";
