-- P5: Announcements, Memos & Public Landing News Sync
-- Additive migration extending `memos` with category, public landing visibility,
-- pinning, display publish date, and slug for idempotent official seeding, plus
-- `memo_attachments` for multi-image poster galleries and managed PDF circulars.

ALTER TABLE `memos`
  ADD COLUMN `slug` VARCHAR(128) NULL,
  ADD COLUMN `category` ENUM(
    'OFFICIAL_MEMO',
    'IMPORTANT_ANNOUNCEMENT',
    'EXAMINATION_RESULTS',
    'ENROLLMENT_ADVISORY',
    'DEFENSE_ADVISORY',
    'GENERAL'
  ) NOT NULL DEFAULT 'OFFICIAL_MEMO',
  ADD COLUMN `is_public` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `is_pinned` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `published_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

CREATE UNIQUE INDEX `memos_slug_key` ON `memos`(`slug`);
CREATE INDEX `memos_public_feed_idx` ON `memos`(`is_public`, `is_archived`, `is_pinned`, `published_at`);

CREATE TABLE `memo_attachments` (
  `attachment_id` VARCHAR(191) NOT NULL,
  `memo_id` VARCHAR(191) NOT NULL,
  `kind` ENUM('IMAGE', 'PDF') NOT NULL,
  `storage_key` VARCHAR(512) NULL,
  `storage_provider` VARCHAR(64) NULL,
  `static_public_path` VARCHAR(512) NULL,
  `original_filename` VARCHAR(255) NULL,
  `verified_mime_type` VARCHAR(100) NULL,
  `size_bytes` INTEGER NULL,
  `caption` VARCHAR(255) NULL,
  `display_order` INTEGER NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `memo_attachments_memo_order_idx`(`memo_id`, `display_order`),
  INDEX `memo_attachments_storage_key_idx`(`storage_key`),
  PRIMARY KEY (`attachment_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `memo_attachments`
  ADD CONSTRAINT `memo_attachments_memo_id_fkey`
  FOREIGN KEY (`memo_id`) REFERENCES `memos`(`memo_id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
