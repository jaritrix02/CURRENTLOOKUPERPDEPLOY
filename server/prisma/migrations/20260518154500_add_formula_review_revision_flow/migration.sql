ALTER TABLE "work_orders"
ADD COLUMN IF NOT EXISTS "formulaRevision" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "qc_reports"
ADD COLUMN IF NOT EXISTS "processId" TEXT;

CREATE TABLE IF NOT EXISTS "work_order_formula_reviews" (
  "id" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "previousBomId" TEXT NOT NULL,
  "approvedBomId" TEXT NOT NULL,
  "reviewedById" TEXT,
  "reviewedByName" TEXT,
  "status" "ApprovalStatus" NOT NULL,
  "revisionBefore" INTEGER NOT NULL DEFAULT 1,
  "revisionAfter" INTEGER NOT NULL DEFAULT 1,
  "formulaChanged" BOOLEAN NOT NULL DEFAULT false,
  "previousSnapshot" JSONB,
  "approvedSnapshot" JSONB,
  "remark" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "work_order_formula_reviews_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'work_order_formula_reviews_workOrderId_fkey'
  ) THEN
    ALTER TABLE "work_order_formula_reviews"
    ADD CONSTRAINT "work_order_formula_reviews_workOrderId_fkey"
    FOREIGN KEY ("workOrderId") REFERENCES "work_orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
