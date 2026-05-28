ALTER TABLE "purchase_orders"
  ADD COLUMN "orderReferenceNo" TEXT,
  ADD COLUMN "quotationNo" TEXT,
  ADD COLUMN "modeOfDispatch" TEXT,
  ADD COLUMN "paymentMode" TEXT,
  ADD COLUMN "deliveryTerms" TEXT,
  ADD COLUMN "orderSchedule" TEXT,
  ADD COLUMN "termsConditions" TEXT,
  ADD COLUMN "attachmentRefs" TEXT,
  ADD COLUMN "chargesBreakup" JSONB;
