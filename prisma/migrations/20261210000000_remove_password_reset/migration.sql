-- v0.6: password reset removed from the product scope (FR-23, FR-24 withdrawn).
-- Dropping the table also drops its indexes, CHECK constraints and foreign key.

-- DropTable
DROP TABLE "password_reset_tokens";
