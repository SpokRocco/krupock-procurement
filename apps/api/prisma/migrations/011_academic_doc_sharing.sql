-- ============================================================================
-- 11. ACADEMIC DOCUMENT REPORT SHARING, QR TOKENS & SOCIAL AUDIT LOGS
-- ============================================================================

ALTER TABLE academic_documents
    ADD COLUMN IF NOT EXISTS share_token VARCHAR(80) UNIQUE,
    ADD COLUMN IF NOT EXISTS share_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS share_default_mode VARCHAR(30) NOT NULL DEFAULT 'FULL_PP5',
    ADD COLUMN IF NOT EXISTS share_views INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS share_logs_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Partial index for fast public shared-report lookups (only active shared docs)
CREATE INDEX IF NOT EXISTS idx_academic_docs_share_token_enabled
    ON academic_documents (share_token)
    WHERE share_enabled = TRUE;

COMMENT ON COLUMN academic_documents.share_token IS 'Opaque URL-safe token for read-only public report sharing (/share/pp5/:token)';
COMMENT ON COLUMN academic_documents.share_enabled IS 'PDPA opt-in switch; public viewer and downloads work only when TRUE';
COMMENT ON COLUMN academic_documents.share_default_mode IS 'Default report tab opened when shared: FULL_PP5 | RANKING | INDIVIDUAL_PP6 | TRAITS_SUMMARY';
COMMENT ON COLUMN academic_documents.share_logs_json IS 'Array of social share audit entries (platform, mode, sharedBy, createdAt)';
