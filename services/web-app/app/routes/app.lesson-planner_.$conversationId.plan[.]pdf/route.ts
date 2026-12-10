/**
 * The concise lesson plan as a PDF (Brian's run 2, D1), for printing. The
 * full packet stays at packet.pdf. 404 unless lesson_planner_plan_export_v2
 * is on. With ?view=inline it is shown in the page, for the preview.
 */
import type { LoaderFunctionArgs } from 'react-router';
import { pdfDisposition, wantsInlinePdf } from '~/domain/lesson-planner/pdf-disposition';
import { loadLessonPlan } from '~/domain/lesson-planner/load-lesson-plan-doc.server';
import { renderKitPlanPdf } from '~/domain/lesson-planner/kit-plan-render.server';
import {
  lessonPlanFilename,
  renderLessonPlanPdf,
} from '~/domain/lesson-planner/lesson-plan-render.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { doc, kit } = await loadLessonPlan({ request, conversationId: params.conversationId });
  // With the Lesson Deck Kit on, the plan to its lesson plan spec v1.
  const file = kit ? await renderKitPlanPdf(kit) : await renderLessonPlanPdf(doc);
  const filename = lessonPlanFilename(kit?.title ?? doc.title, 'pdf');
  return new Response(file as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      // The preview shows it in the page; every other link saves it (Dec 10).
      'Content-Disposition': pdfDisposition(filename, { inline: wantsInlinePdf(new URL(request.url)) }),
      'Content-Length': String(file.byteLength),
      'Cache-Control': 'private, no-store',
    },
  });
}
