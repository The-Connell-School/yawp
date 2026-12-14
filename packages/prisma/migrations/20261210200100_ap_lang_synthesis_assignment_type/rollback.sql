-- Removes the AP Lang: Synthesis Essay type seeded by 20261210200100, by id.
-- Assignments made from it keep their rows only if this is not run; check first:
--   SELECT COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" = 'caplangsynthesis000000000';
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('caplangsynbtn000000000001', 'caplangsynbtn000000000002', 'caplangsynbtn000000000003', 'caplangsynbtn000000000004', 'caplangsynbtn000000000005', 'caplangsynbtn000000000006', 'caplangsynbtn000000000007');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('caplangsynins000000000001', 'caplangsynins000000000002', 'caplangsynins000000000003', 'caplangsynins000000000004', 'caplangsynins000000000005', 'caplangsynins000000000006', 'caplangsynins000000000007');
DELETE FROM "AssignmentModule" WHERE "id" IN ('caplangsynmod000000000001', 'caplangsynmod000000000002', 'caplangsynmod000000000003', 'caplangsynmod000000000004', 'caplangsynmod000000000005', 'caplangsynmod000000000006', 'caplangsynmod000000000007');
DELETE FROM "AssignmentType" WHERE "id" = 'caplangsynthesis000000000'
  AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'caplangsynthesis000000000');
