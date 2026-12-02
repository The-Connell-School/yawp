-- Takes the Thesis-Driven Essay back out of the free bundle. Free orgs keep
-- their links (additive, like the C-E-R bundle migration); without the kind,
-- the app no longer offers the type to them.
UPDATE "AssignmentType"
SET "kind" = NULL, "updatedAt" = NOW()
WHERE "id" = 'clxiepcvs0004h87lutw2n5lt'
  AND "kind" = 'thesis_driven_essay';
