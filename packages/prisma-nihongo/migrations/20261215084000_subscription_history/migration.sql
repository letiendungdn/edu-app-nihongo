CREATE TYPE "SubscriptionHistoryEventType" AS ENUM (
    'BASELINE',
    'STARTED',
    'PLAN_CHANGED',
    'CANCEL_SCHEDULED',
    'CANCEL_UNSCHEDULED',
    'CANCELED',
    'STATUS_CHANGED'
);

CREATE TABLE "SubscriptionHistoryEvent" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "subscriptionId" INTEGER,
    "eventType" "SubscriptionHistoryEventType" NOT NULL,
    "fromPlan" "SubscriptionPlan",
    "toPlan" "SubscriptionPlan",
    "fromStatus" "SubscriptionStatus",
    "toStatus" "SubscriptionStatus",
    "cancelAtPeriodEnd" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionHistoryEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SubscriptionHistoryEvent_userId_createdAt_idx"
    ON "SubscriptionHistoryEvent"("userId", "createdAt");
CREATE INDEX "SubscriptionHistoryEvent_eventType_createdAt_idx"
    ON "SubscriptionHistoryEvent"("eventType", "createdAt");

ALTER TABLE "SubscriptionHistoryEvent"
    ADD CONSTRAINT "SubscriptionHistoryEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SubscriptionHistoryEvent"
    ADD CONSTRAINT "SubscriptionHistoryEvent_subscriptionId_fkey"
    FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "SubscriptionHistoryEvent" (
    "userId",
    "subscriptionId",
    "eventType",
    "toPlan",
    "toStatus",
    "cancelAtPeriodEnd",
    "createdAt"
)
SELECT
    "userId",
    "id",
    'BASELINE',
    "plan",
    "status",
    "cancelAtPeriodEnd",
    CURRENT_TIMESTAMP
FROM "Subscription"
WHERE "plan" <> 'FREE';
