import type { ActionFunctionArgs } from 'react-router';
import { getUserId } from '~/utils/auth.server';
import { submitStudentProblemReport } from '~/utils/student-problem-report.server';
import { testerFeedbackDependencies } from '~/utils/tester-feedback-runtime.server';

export const action = ({ request }: ActionFunctionArgs) =>
  submitStudentProblemReport(request, {
    getUserId: async (req) => (await getUserId(req)) ?? null,
    environment: testerFeedbackDependencies.environment,
    save: testerFeedbackDependencies.save,
  });
