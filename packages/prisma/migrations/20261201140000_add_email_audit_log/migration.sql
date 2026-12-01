-- CreateEnum
CREATE TYPE "EmailLogStatus" AS ENUM ('triggered', 'provider_accepted', 'failed', 'delivered', 'bounced', 'complained', 'suppressed');

-- CreateTable
CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "kind" TEXT,
    "to" TEXT NOT NULL,
    "cc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bcc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "from" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "renderedHtml" TEXT NOT NULL,
    "renderedText" TEXT NOT NULL,
    "userId" TEXT,
    "organizationId" TEXT,
    "triggerSource" TEXT,
    "dedupeKey" TEXT,
    "status" "EmailLogStatus" NOT NULL DEFAULT 'triggered',
    "providerMessageId" TEXT,
    "providerResponse" JSONB,
    "providerError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "acceptedAt" TIMESTAMPTZ(6),
    "deliveredAt" TIMESTAMPTZ(6),
    "bouncedAt" TIMESTAMPTZ(6),
    "failedAt" TIMESTAMPTZ(6),
    "complainedAt" TIMESTAMPTZ(6),
    "lastEventAt" TIMESTAMPTZ(6),

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailLog_createdAt_idx" ON "EmailLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "EmailLog_to_idx" ON "EmailLog"("to");

-- CreateIndex
CREATE INDEX "EmailLog_kind_idx" ON "EmailLog"("kind");

-- CreateIndex
CREATE INDEX "EmailLog_status_idx" ON "EmailLog"("status");

-- CreateIndex
CREATE INDEX "EmailLog_providerMessageId_idx" ON "EmailLog"("providerMessageId");

-- CreateIndex
CREATE INDEX "EmailLog_dedupeKey_idx" ON "EmailLog"("dedupeKey");