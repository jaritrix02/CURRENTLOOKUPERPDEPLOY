ALTER TYPE "StoreType" ADD VALUE IF NOT EXISTS 'FLOOR';

CREATE TABLE IF NOT EXISTS "item_openings" (
    "id" TEXT NOT NULL,
    "openingNo" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "productId" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "batchNo" TEXT,
    "openingDate" DATE NOT NULL,
    "remark" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_openings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "item_openings_openingNo_key" ON "item_openings"("openingNo");
CREATE INDEX IF NOT EXISTS "item_openings_category_idx" ON "item_openings"("category");
CREATE INDEX IF NOT EXISTS "item_openings_itemId_idx" ON "item_openings"("itemId");
CREATE INDEX IF NOT EXISTS "item_openings_storeId_idx" ON "item_openings"("storeId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'item_openings_itemId_fkey'
  ) THEN
    ALTER TABLE "item_openings"
      ADD CONSTRAINT "item_openings_itemId_fkey"
      FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'item_openings_storeId_fkey'
  ) THEN
    ALTER TABLE "item_openings"
      ADD CONSTRAINT "item_openings_storeId_fkey"
      FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'item_openings_productId_fkey'
  ) THEN
    ALTER TABLE "item_openings"
      ADD CONSTRAINT "item_openings_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
