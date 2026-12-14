CREATE TYPE "DigitalProductKind" AS ENUM ('COURSE', 'EBOOK');

CREATE TYPE "StoreOrderStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

CREATE TABLE "DigitalProduct" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "DigitalProductKind" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priceUsdCents" INTEGER NOT NULL,
    "accessUrl" TEXT NOT NULL,
    "imageUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DigitalProduct_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DigitalProduct_priceUsdCents_check" CHECK ("priceUsdCents" >= 50)
);

CREATE TABLE "StoreOrder" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "status" "StoreOrderStatus" NOT NULL DEFAULT 'PENDING',
    "amountUsdCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreOrder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StoreOrder_amountUsdCents_check" CHECK ("amountUsdCents" >= 50)
);

CREATE TABLE "StoreOrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "titleSnapshot" TEXT NOT NULL,
    "priceUsdCents" INTEGER NOT NULL,
    "accessUrlSnapshot" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreOrderItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StoreOrderItem_priceUsdCents_check" CHECK ("priceUsdCents" >= 50)
);

CREATE TABLE "DigitalProductEntitlement" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "orderItemId" INTEGER NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "DigitalProductEntitlement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Payment" ADD COLUMN "storeOrderId" INTEGER;

CREATE UNIQUE INDEX "DigitalProduct_slug_key" ON "DigitalProduct"("slug");
CREATE INDEX "DigitalProduct_active_kind_idx" ON "DigitalProduct"("active", "kind");
CREATE INDEX "StoreOrder_userId_createdAt_idx" ON "StoreOrder"("userId", "createdAt");
CREATE INDEX "StoreOrder_status_createdAt_idx" ON "StoreOrder"("status", "createdAt");
CREATE UNIQUE INDEX "StoreOrderItem_orderId_productId_key" ON "StoreOrderItem"("orderId", "productId");
CREATE INDEX "StoreOrderItem_productId_idx" ON "StoreOrderItem"("productId");
CREATE UNIQUE INDEX "DigitalProductEntitlement_orderItemId_key" ON "DigitalProductEntitlement"("orderItemId");
CREATE UNIQUE INDEX "DigitalProductEntitlement_userId_productId_key" ON "DigitalProductEntitlement"("userId", "productId");
CREATE INDEX "DigitalProductEntitlement_userId_revokedAt_idx" ON "DigitalProductEntitlement"("userId", "revokedAt");
CREATE UNIQUE INDEX "Payment_storeOrderId_key" ON "Payment"("storeOrderId");

ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoreOrderItem" ADD CONSTRAINT "StoreOrderItem_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "StoreOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreOrderItem" ADD CONSTRAINT "StoreOrderItem_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "DigitalProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DigitalProductEntitlement" ADD CONSTRAINT "DigitalProductEntitlement_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DigitalProductEntitlement" ADD CONSTRAINT "DigitalProductEntitlement_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "DigitalProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DigitalProductEntitlement" ADD CONSTRAINT "DigitalProductEntitlement_orderItemId_fkey"
    FOREIGN KEY ("orderItemId") REFERENCES "StoreOrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_storeOrderId_fkey"
    FOREIGN KEY ("storeOrderId") REFERENCES "StoreOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
