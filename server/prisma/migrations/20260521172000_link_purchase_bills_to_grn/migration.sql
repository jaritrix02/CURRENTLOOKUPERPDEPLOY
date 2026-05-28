ALTER TABLE "purchase_bills"
  ADD COLUMN IF NOT EXISTS "grnId" TEXT;

CREATE INDEX IF NOT EXISTS "purchase_bills_grnId_idx" ON "purchase_bills"("grnId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'purchase_bills_grnId_fkey'
  ) THEN
    ALTER TABLE "purchase_bills"
      ADD CONSTRAINT "purchase_bills_grnId_fkey"
      FOREIGN KEY ("grnId") REFERENCES "grns"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;
