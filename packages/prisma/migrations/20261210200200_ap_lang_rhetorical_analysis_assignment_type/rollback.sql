-- Removes the AP Lang: Rhetorical Analysis Essay type seeded by 20261210200200_ap_lang_rhetorical_analysis_assignment_type, by id.
-- Assignments made from it keep their rows only if this is not run; check first:
--   SELECT COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" = 'caplangrhetanalysis000000';
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('caplangrabtn0000000000001', 'caplangrabtn0000000000002', 'caplangrabtn0000000000003', 'caplangrabtn0000000000004', 'caplangrabtn0000000000005', 'caplangrabtn0000000000006');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('caplangrains0000000000001', 'caplangrains0000000000002', 'caplangrains0000000000003', 'caplangrains0000000000004', 'caplangrains0000000000005', 'caplangrains0000000000006');
DELETE FROM "AssignmentModule" WHERE "id" IN ('caplangramod0000000000001', 'caplangramod0000000000002', 'caplangramod0000000000003', 'caplangramod0000000000004', 'caplangramod0000000000005', 'caplangramod0000000000006');
DELETE FROM "AssignmentType" WHERE "id" = 'caplangrhetanalysis000000'
  AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'caplangrhetanalysis000000');
