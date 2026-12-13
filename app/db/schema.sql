-- 鉴微 VeriSpect · RDS for MySQL 8.0 schema
-- 使用方式（在 ECS 上以 root 执行）：
--   mysql -h <RDS内网地址> -P 3306 -u root -p < db/schema.sql

CREATE DATABASE IF NOT EXISTS verispect
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE verispect;

CREATE TABLE IF NOT EXISTS analysis_task (
  id VARCHAR(32) NOT NULL COMMENT '任务 ID / 报告 ID',
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
  file_type VARCHAR(128) NOT NULL DEFAULT '',
  kind VARCHAR(16) NOT NULL DEFAULT 'video' COMMENT 'video | audio',
  sha256 CHAR(64) NOT NULL DEFAULT '',
  status VARCHAR(24) NOT NULL DEFAULT 'queued' COMMENT 'queued | processing | succeeded | failed',
  mode VARCHAR(16) NOT NULL DEFAULT 'deep' COMMENT 'deep | fast',
  sample_id VARCHAR(64) DEFAULT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  error_code VARCHAR(64) DEFAULT NULL,
  error_message VARCHAR(500) DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  completed_at DATETIME(3) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_task_created (created_at),
  KEY idx_task_sha256 (sha256),
  KEY idx_task_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analysis_report (
  id VARCHAR(32) NOT NULL,
  task_id VARCHAR(32) NOT NULL,
  verdict VARCHAR(16) NOT NULL COMMENT 'forged | suspicious | authentic',
  verdict_label VARCHAR(64) NOT NULL DEFAULT '',
  tone VARCHAR(16) NOT NULL DEFAULT 'safe' COMMENT 'danger | warn | safe',
  risk VARCHAR(16) NOT NULL DEFAULT '',
  score DECIMAL(6,4) NOT NULL DEFAULT 0,
  confidence DECIMAL(6,4) NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  report_json JSON NOT NULL COMMENT '完整 Report JSON，前端直接渲染',
  processing_ms INT UNSIGNED NOT NULL DEFAULT 0,
  model_versions JSON DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_report_created (created_at),
  KEY idx_report_verdict (verdict),
  KEY idx_report_task (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS modality_score (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id VARCHAR(32) NOT NULL,
  modality VARCHAR(24) NOT NULL COMMENT 'visual | audio | temporal | metadata',
  label VARCHAR(64) NOT NULL DEFAULT '',
  score DECIMAL(6,4) NOT NULL DEFAULT 0,
  weight DECIMAL(6,4) NOT NULL DEFAULT 0,
  note VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'safe' COMMENT 'danger | warn | safe',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_report_modality (report_id, modality),
  KEY idx_modality_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evidence_segment (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id VARCHAR(32) NOT NULL,
  segment_id VARCHAR(16) NOT NULL DEFAULT '',
  start_sec DECIMAL(8,2) NOT NULL DEFAULT 0,
  end_sec DECIMAL(8,2) NOT NULL DEFAULT 0,
  label VARCHAR(255) NOT NULL DEFAULT '',
  score DECIMAL(6,4) NOT NULL DEFAULT 0,
  color VARCHAR(16) NOT NULL DEFAULT 'warn',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_segment_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id VARCHAR(32) NOT NULL,
  verdict VARCHAR(16) NOT NULL COMMENT 'correct | incorrect',
  note VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_feedback_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS model_version (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(64) NOT NULL,
  version VARCHAR(32) NOT NULL,
  task VARCHAR(128) NOT NULL DEFAULT '',
  metrics_json JSON DEFAULT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'online',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_model_version (name, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
