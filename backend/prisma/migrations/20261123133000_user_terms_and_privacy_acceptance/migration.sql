-- AlterTable: add Terms & Conditions and Data Privacy acceptance tracking with version
ALTER TABLE `users`
  ADD COLUMN `has_accepted_terms` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `terms_accepted_at` DATETIME(3) NULL,
  ADD COLUMN `terms_version` VARCHAR(32) NULL;
