-- AP Lang: teachers can turn off the final "Score my Essay" step (Brian, Dec 11, 2026).
ALTER TABLE "Assignment" ADD COLUMN "scoreStepEnabled" BOOLEAN NOT NULL DEFAULT true;
