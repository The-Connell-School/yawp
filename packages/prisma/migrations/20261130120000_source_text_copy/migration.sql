SET lock_timeout = '5s';

-- Yawp!'s own copy of each registered public-domain text (Nov 30): saved the
-- first time a work is fetched, so an outage at Project Gutenberg no longer
-- leaves every lesson's quotations unchecked.
CREATE TABLE "SourceTextCopy" (
    "workId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SourceTextCopy_pkey" PRIMARY KEY ("workId")
);
