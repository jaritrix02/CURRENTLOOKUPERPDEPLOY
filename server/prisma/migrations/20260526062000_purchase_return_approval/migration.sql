ALTER TABLE "purchase_returns"
ADD COLUMN IF NOT EXISTS "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "approvedById" TEXT,
ADD COLUMN IF NOT EXISTS "approvalDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "approvalRemark" TEXT;

CREATE INDEX IF NOT EXISTS "purchase_returns_grnId_idx"
ON "purchase_returns"("grnId");

CREATE INDEX IF NOT EXISTS "purchase_returns_status_idx"
ON "purchase_returns"("status");
