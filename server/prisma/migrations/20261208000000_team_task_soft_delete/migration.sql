ALTER TABLE "TeamTask" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "TeamTask" ADD COLUMN "deletionToken" TEXT;

CREATE INDEX "TeamTask_deletedAt_idx" ON "TeamTask"("deletedAt");
