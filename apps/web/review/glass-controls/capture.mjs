import { chromium } from 'playwright';
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
for (const theme of ['dark', 'light']) {
  await page.goto(`http://127.0.0.1:43179/review/glass-controls/?theme=${theme}`);
  await page.screenshot({ path: `${process.env.TMPDIR}/glass-${theme}.png` });
}
await browser.close();
