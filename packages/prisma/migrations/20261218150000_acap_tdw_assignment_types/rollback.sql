-- Removes the ACAP TDW types seeded by this migration, by id. A type that
-- already has assignments is kept (with its steps); check first:
--   SELECT "assignmentTypeId", COUNT(*) FROM "Assignment" WHERE "assignmentTypeId" LIKE 'cacap%' GROUP BY 1;

-- ACAP TDW: Argument, Grade 6
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacapta6b0000000000000001', 'cacapta6b0000000000000002', 'cacapta6b0000000000000003', 'cacapta6b0000000000000004', 'cacapta6b0000000000000005', 'cacapta6b0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade600000000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacapta6i0000000000000001', 'cacapta6i0000000000000002', 'cacapta6i0000000000000003', 'cacapta6i0000000000000004', 'cacapta6i0000000000000005', 'cacapta6i0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade600000000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacapta6m0000000000000001', 'cacapta6m0000000000000002', 'cacapta6m0000000000000003', 'cacapta6m0000000000000004', 'cacapta6m0000000000000005') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade600000000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacaptdwarggrade600000000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade600000000');

-- ACAP TDW: Argument, Grade 7
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacapta7b0000000000000001', 'cacapta7b0000000000000002', 'cacapta7b0000000000000003', 'cacapta7b0000000000000004', 'cacapta7b0000000000000005', 'cacapta7b0000000000000006', 'cacapta7b0000000000000007') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade700000000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacapta7i0000000000000001', 'cacapta7i0000000000000002', 'cacapta7i0000000000000003', 'cacapta7i0000000000000004', 'cacapta7i0000000000000005', 'cacapta7i0000000000000006', 'cacapta7i0000000000000007') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade700000000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacapta7m0000000000000001', 'cacapta7m0000000000000002', 'cacapta7m0000000000000003', 'cacapta7m0000000000000004', 'cacapta7m0000000000000005', 'cacapta7m0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade700000000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacaptdwarggrade700000000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade700000000');

-- ACAP TDW: Argument, Grade 8
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacapta8b0000000000000001', 'cacapta8b0000000000000002', 'cacapta8b0000000000000003', 'cacapta8b0000000000000004', 'cacapta8b0000000000000005', 'cacapta8b0000000000000006', 'cacapta8b0000000000000007') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade800000000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacapta8i0000000000000001', 'cacapta8i0000000000000002', 'cacapta8i0000000000000003', 'cacapta8i0000000000000004', 'cacapta8i0000000000000005', 'cacapta8i0000000000000006', 'cacapta8i0000000000000007') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade800000000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacapta8m0000000000000001', 'cacapta8m0000000000000002', 'cacapta8m0000000000000003', 'cacapta8m0000000000000004', 'cacapta8m0000000000000005', 'cacapta8m0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade800000000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacaptdwarggrade800000000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwarggrade800000000');

-- ACAP TDW: Informative
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacaptinb0000000000000001', 'cacaptinb0000000000000002', 'cacaptinb0000000000000003', 'cacaptinb0000000000000004', 'cacaptinb0000000000000005', 'cacaptinb0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwinformative000000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacaptini0000000000000001', 'cacaptini0000000000000002', 'cacaptini0000000000000003', 'cacaptini0000000000000004', 'cacaptini0000000000000005', 'cacaptini0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwinformative000000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacaptinm0000000000000001', 'cacaptinm0000000000000002', 'cacaptinm0000000000000003', 'cacaptinm0000000000000004', 'cacaptinm0000000000000005') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwinformative000000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacaptdwinformative000000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwinformative000000');

-- ACAP TDW: Narrative
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacaptnab0000000000000001', 'cacaptnab0000000000000002', 'cacaptnab0000000000000003', 'cacaptnab0000000000000004', 'cacaptnab0000000000000005', 'cacaptnab0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwnarrative00000000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacaptnai0000000000000001', 'cacaptnai0000000000000002', 'cacaptnai0000000000000003', 'cacaptnai0000000000000004', 'cacaptnai0000000000000005', 'cacaptnai0000000000000006') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwnarrative00000000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacaptnam0000000000000001', 'cacaptnam0000000000000002', 'cacaptnam0000000000000003') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwnarrative00000000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacaptdwnarrative00000000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacaptdwnarrative00000000');

-- ACAP Practice Test: Argument, Grade 6
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacappa6b0000000000000001', 'cacappa6b0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade6000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacappa6i0000000000000001', 'cacappa6i0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade6000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacappa6m0000000000000001') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade6000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacappractestarggrade6000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade6000');

-- ACAP Practice Test: Argument, Grade 7
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacappa7b0000000000000001', 'cacappa7b0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade7000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacappa7i0000000000000001', 'cacappa7i0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade7000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacappa7m0000000000000001') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade7000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacappractestarggrade7000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade7000');

-- ACAP Practice Test: Argument, Grade 8
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacappa8b0000000000000001', 'cacappa8b0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade8000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacappa8i0000000000000001', 'cacappa8i0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade8000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacappa8m0000000000000001') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade8000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacappractestarggrade8000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestarggrade8000');

-- ACAP Practice Test: Informative
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacappinb0000000000000001', 'cacappinb0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestinformative0');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacappini0000000000000001', 'cacappini0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestinformative0');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacappinm0000000000000001') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestinformative0');
DELETE FROM "AssignmentType" WHERE "id" = 'cacappractestinformative0' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestinformative0');

-- ACAP Practice Test: Narrative
DELETE FROM "AssignmentModuleInstructionButton" WHERE "id" IN ('cacappnab0000000000000001', 'cacappnab0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestnarrative000');
DELETE FROM "AssignmentModuleInstruction" WHERE "id" IN ('cacappnai0000000000000001', 'cacappnai0000000000000002') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestnarrative000');
DELETE FROM "AssignmentModule" WHERE "id" IN ('cacappnam0000000000000001') AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestnarrative000');
DELETE FROM "AssignmentType" WHERE "id" = 'cacappractestnarrative000' AND NOT EXISTS (SELECT 1 FROM "Assignment" WHERE "assignmentTypeId" = 'cacappractestnarrative000');
