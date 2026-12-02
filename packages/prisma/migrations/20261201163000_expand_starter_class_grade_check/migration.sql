-- Expand FreeTierApplication.starterClassGrade to match CLASS_GRADES in
-- services/web-app/app/domain/free-tier/class-preparation.ts
-- (6, 7, 8, 9, 10, 11, 12, mixed). The previous check allowed only 9–12 and
-- mixed, so teachers who selected 6–8 hit a 500 / Oops page on class setup.
-- Grades 5 and K are not in the parser and stay rejected.
-- No other grade-like CHECK constraints exist (Class.grade is unconstrained).

ALTER TABLE "FreeTierApplication" DROP CONSTRAINT "FreeTierApplication_starterClassGrade_check";

ALTER TABLE "FreeTierApplication" ADD CONSTRAINT "FreeTierApplication_starterClassGrade_check"
  CHECK ("starterClassGrade" IS NULL OR "starterClassGrade" IN ('6', '7', '8', '9', '10', '11', '12', 'mixed'));
