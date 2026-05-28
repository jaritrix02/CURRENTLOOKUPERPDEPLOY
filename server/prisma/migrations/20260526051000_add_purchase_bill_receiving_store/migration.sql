ALTER TABLE "purchase_bills"
ADD COLUMN IF NOT EXISTS "receivingStoreId" TEXT;

CREATE INDEX IF NOT EXISTS "purchase_bills_receivingStoreId_idx"
ON "purchase_bills"("receivingStoreId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'purchase_bills_receivingStoreId_fkey'
      AND table_name = 'purchase_bills'
  ) THEN
    ALTER TABLE "purchase_bills"
    ADD CONSTRAINT "purchase_bills_receivingStoreId_fkey"
    FOREIGN KEY ("receivingStoreId") REFERENCES "stores"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
