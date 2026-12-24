-- CreateEnum
CREATE TYPE "OrganizationDataAuditAction" AS ENUM ('EXPORT', 'SCHEDULE_DELETION', 'CANCEL_DELETION', 'DELETE');

-- CreateEnum
CREATE TYPE "OrganizationDeletionScheduleStatus" AS ENUM ('PENDING', 'CANCELLED', 'COMPLETED');

-- CreateTable
CREATE TABLE "OrganizationDataAudit" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorUserId" TEXT,
    "actorEmail" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "action" "OrganizationDataAuditAction" NOT NULL,
    "details" JSONB,

    CONSTRAINT "OrganizationDataAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationDeletionSchedule" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "requestedByUserId" TEXT,
    "requestedByEmail" TEXT NOT NULL,
    "scheduledFor" TIMESTAMPTZ(6) NOT NULL,
    "status" "OrganizationDeletionScheduleStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMPTZ(6),
    "cancelledAt" TIMESTAMPTZ(6),

    CONSTRAINT "OrganizationDeletionSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationDataAudit_organizationId_createdAt_idx" ON "OrganizationDataAudit"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "OrganizationDataAudit_createdAt_idx" ON "OrganizationDataAudit"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationDeletionSchedule_organizationId_key" ON "OrganizationDeletionSchedule"("organizationId");

-- CreateIndex
CREATE INDEX "OrganizationDeletionSchedule_status_scheduledFor_idx" ON "OrganizationDeletionSchedule"("status", "scheduledFor");
