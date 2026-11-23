-- Objective 4 (P3): Research Repository Review Workflow, Instruments & Admin Direct Cataloging
-- Additive migration extending `e_library` with:
-- 1. Optional `thesis_id` (enabling Admin direct cataloging of historical approved theses / standalone instruments)
-- 2. Admin validation lifecycle (`review_status`, `review_remarks`, `reviewed_by_id`, `reviewed_at`)
-- 3. Catalog metadata (`author_name`, `adviser_name`, `program_id`, `academic_year`, `defense_year`)
-- 4. Dedicated managed-storage artifact metadata for Manuscript, Research Instrument, Certifications, and DPA Respondent Data

ALTER TABLE `e_library`
  DROP FOREIGN KEY `e_library_thesis_id_fkey`;

ALTER TABLE `e_library`
  MODIFY COLUMN `thesis_id` VARCHAR(191) NULL,
  MODIFY COLUMN `title` VARCHAR(500) NOT NULL,
  MODIFY COLUMN `keywords` TEXT NULL,
  ADD COLUMN `author_name` VARCHAR(180) NULL,
  ADD COLUMN `adviser_name` VARCHAR(180) NULL,
  ADD COLUMN `program_id` VARCHAR(191) NULL,
  ADD COLUMN `academic_year` VARCHAR(32) NULL,
  ADD COLUMN `defense_year` INTEGER NULL,
  ADD COLUMN `review_status` ENUM('PENDING_REVIEW', 'REVISION_REQUIRED', 'APPROVED_PRIVATE', 'PUBLISHED') NOT NULL DEFAULT 'PENDING_REVIEW',
  ADD COLUMN `review_remarks` TEXT NULL,
  ADD COLUMN `reviewed_by_id` VARCHAR(191) NULL,
  ADD COLUMN `reviewed_at` DATETIME(3) NULL,
  ADD COLUMN `manuscript_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `manuscript_filename` VARCHAR(255) NULL,
  ADD COLUMN `manuscript_mime_type` VARCHAR(100) NULL,
  ADD COLUMN `manuscript_size_bytes` INTEGER NULL,
  ADD COLUMN `instrument_title` VARCHAR(300) NULL,
  ADD COLUMN `instrument_type` ENUM(
    'SURVEY_QUESTIONNAIRE',
    'INTERVIEW_GUIDE',
    'ASSESSMENT_TOOL',
    'OBSERVATION_CHECKLIST',
    'EVALUATION_RUBRIC',
    'OTHER',
    'NOT_APPLICABLE'
  ) NULL,
  ADD COLUMN `instrument_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `instrument_filename` VARCHAR(255) NULL,
  ADD COLUMN `instrument_mime_type` VARCHAR(100) NULL,
  ADD COLUMN `instrument_size_bytes` INTEGER NULL,
  ADD COLUMN `certification_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `certification_filename` VARCHAR(255) NULL,
  ADD COLUMN `certification_mime_type` VARCHAR(100) NULL,
  ADD COLUMN `certification_size_bytes` INTEGER NULL,
  ADD COLUMN `respondent_data_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `respondent_data_filename` VARCHAR(255) NULL,
  ADD COLUMN `respondent_data_mime_type` VARCHAR(100) NULL,
  ADD COLUMN `respondent_data_size_bytes` INTEGER NULL,
  ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- Preserve publication consistency for any already-published rows
UPDATE `e_library`
SET `review_status` = 'PUBLISHED'
WHERE `is_public` = 1;

CREATE INDEX `e_library_reviewed_by_id_fkey` ON `e_library`(`reviewed_by_id`);
CREATE INDEX `e_library_program_id_fkey` ON `e_library`(`program_id`);
CREATE INDEX `e_library_public_review_idx` ON `e_library`(`is_public`, `review_status`, `published_at`);

ALTER TABLE `e_library`
  ADD CONSTRAINT `e_library_thesis_id_fkey`
  FOREIGN KEY (`thesis_id`) REFERENCES `thesis_records`(`thesis_id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `e_library`
  ADD CONSTRAINT `e_library_reviewed_by_id_fkey`
  FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`user_id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `e_library`
  ADD CONSTRAINT `e_library_program_id_fkey`
  FOREIGN KEY (`program_id`) REFERENCES `programs`(`program_id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
