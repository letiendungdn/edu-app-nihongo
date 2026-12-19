ALTER TABLE "StoreOrder" DROP CONSTRAINT "StoreOrder_amountUsdCents_check";
ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_amountUsdCents_check"
  CHECK ("amountUsdCents" >= 0);

ALTER TABLE "StoreOrderItem" DROP CONSTRAINT "StoreOrderItem_priceUsdCents_check";
ALTER TABLE "StoreOrderItem" ADD CONSTRAINT "StoreOrderItem_priceUsdCents_check"
  CHECK ("priceUsdCents" >= 0);
