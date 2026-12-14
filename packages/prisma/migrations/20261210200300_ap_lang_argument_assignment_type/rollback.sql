-- Removes the AP Lang: Argument Essay type seeded by 20261210200300_ap_lang_argument_assignment_type, by id.
-- Assignments made from it keep their rows only if this is not run; check first:
--   SELECT COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" = 'caplangargument0000000000';
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('caplangargbtn000000000001', 'caplangargbtn000000000002', 'caplangargbtn000000000003', 'caplangargbtn000000000004', 'caplangargbtn000000000005', 'caplangargbtn000000000006', 'caplangargbtn000000000007');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('caplangargins000000000001', 'caplangargins000000000002', 'caplangargins000000000003', 'caplangargins000000000004', 'caplangargins000000000005', 'caplangargins000000000006', 'caplangargins000000000007');
DELETE FROM "AssignmentModule" WHERE "id" IN ('caplangargmod000000000001', 'caplangargmod000000000002', 'caplangargmod000000000003', 'caplangargmod000000000004', 'caplangargmod000000000005', 'caplangargmod000000000006', 'caplangargmod000000000007');
DELETE FROM "AssignmentType" WHERE "id" = 'caplangargument0000000000'
  AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'caplangargument0000000000');
