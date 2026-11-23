-- Objective 8: STRIKE Plagiarism & AI-Generated Content API Integration
-- Additive migration extending ThesisRecord (1-to-1 check allowance) and
-- PlagiarismResult (persistent async tracking, exact ThesisDocument binding,
-- Plagiat.pl v3.0.39 similarity + AI detection fields, Managed Storage keys).

ALTER TABLE `thesis_records`
  ADD COLUMN `strike_allowed_checks` INTEGER NOT NULL DEFAULT 1;

ALTER TABLE `plagiarism_results`
  ADD COLUMN `thesis_document_id` VARCHAR(191) NULL,
  ADD COLUMN `document_checksum_sha256` VARCHAR(64) NULL,
  ADD COLUMN `external_document_id` VARCHAR(128) NULL,
  ADD COLUMN `status` ENUM('SUBMITTED', 'PROCESSING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'COMPLETED',
  ADD COLUMN `report_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `report_mime_type` VARCHAR(100) NULL,
  ADD COLUMN `ai_report_file_path` VARCHAR(512) NULL,
  ADD COLUMN `ai_report_storage_key` VARCHAR(512) NULL,
  ADD COLUMN `factor1` DECIMAL(6, 4) NULL,
  ADD COLUMN `factor2` DECIMAL(6, 4) NULL,
  ADD COLUMN `ai_detection_factor` DECIMAL(6, 4) NULL,
  ADD COLUMN `ai_content_indicator` DECIMAL(6, 4) NULL,
  ADD COLUMN `similarity_threshold` DECIMAL(5, 2) NOT NULL DEFAULT 20.00,
  ADD COLUMN `submitted_by_id` VARCHAR(191) NULL,
  ADD COLUMN `completed_at` DATETIME(3) NULL,
  ADD COLUMN `failure_reason` VARCHAR(500) NULL,
  MODIFY COLUMN `similarity_percentage` DECIMAL(5, 2) NOT NULL;

CREATE INDEX `plagiarism_results_thesis_document_id_idx` ON `plagiarism_results`(`thesis_document_id`);
CREATE INDEX `plagiarism_results_external_document_id_idx` ON `plagiarism_results`(`external_document_id`);
CREATE INDEX `plagiarism_results_submitted_by_id_idx` ON `plagiarism_results`(`submitted_by_id`);

ALTER TABLE `plagiarism_results`
  ADD CONSTRAINT `plagiarism_results_thesis_document_id_fkey`
  FOREIGN KEY (`thesis_document_id`) REFERENCES `thesis_documents`(`document_id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `plagiarism_results`
  ADD CONSTRAINT `plagiarism_results_submitted_by_id_fkey`
  FOREIGN KEY (`submitted_by_id`) REFERENCES `users`(`user_id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
