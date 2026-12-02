// Renders the marketing HTML in this folder to PDFs one level up.
// Usage (from the repo root): node docs/marketing/src/build.cjs
const path = require('path');
const { chromium } = require('playwright');

const docs = [
  ['yawp-overview.html', 'Yawp! Overview for Schools.pdf'],
  ['yawp-free-classroom.html', 'Yawp! Free Classroom for Teachers.pdf'],
  ['yawp-curriculum.html', 'Yawp! Curriculum - The Thesis-Driven Essay.pdf'],
];

(async () => {
  // PW_EXECUTABLE_PATH lets a pinned Playwright use a browser installed elsewhere.
  const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {});
  const page = await browser.newPage();
  for (const [src, out] of docs) {
    await page.goto('file://' + path.join(__dirname, src));
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: path.join(__dirname, '..', out),
      width: '8.5in',
      height: '11in',
      printBackground: true,
      preferCSSPageSize: true,
    });
    console.log('wrote', out);
  }
  await browser.close();
})();
