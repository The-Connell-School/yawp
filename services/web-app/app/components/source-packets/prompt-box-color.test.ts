import { expect, test } from 'bun:test';
import { join } from 'node:path';

// Brian, Dec 11: every assignment prompt box uses the same background as the
// sources column (bg-background), not yellow.
const APP = join(import.meta.dir, '../..');
const PROMPT_BOXES = [
  'routes/app_.documents_.$id/document-editor/document-editor.tsx',
  'routes/app_.documents_.$id/assignment-prompt-panel.tsx',
  'routes/app_.documents_.$id/editor-v2/assignment-prompt-panel.tsx',
  'routes/app_.documents_.$id/route.tsx',
  'routes/app_.collab-documents_.$id/collab-prompt-panel.tsx',
  'routes/app_.revise_.$submissionId/route.tsx',
];

test.each(PROMPT_BOXES)('%s: the prompt box is not yellow', async (file) => {
  const source = await Bun.file(join(APP, file)).text();
  const promptBoxes = source
    .split('\n')
    .filter((line) => /className="[^"]*border-b bg-|flex-col border-r bg-|flex-col bg-/.test(line));
  for (const line of promptBoxes) {
    expect(line).not.toMatch(/bg-amber|bg-yellow/);
  }
  expect(source).toContain('bg-background');
});

test('v2 prompt strip uses the background color', async () => {
  const css = await Bun.file(
    join(APP, 'routes/app_.documents_.$id/editor-v2/document-editor/document-editor-redesign.css')
  ).text();
  const strip = css.slice(css.indexOf('.doc-editor-prompt-strip {'));
  const block = strip.slice(0, strip.indexOf('}'));
  expect(block).toContain('background: hsl(var(--background))');
});
