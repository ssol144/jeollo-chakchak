import { expect, test } from '@playwright/test';
import { signup } from './helpers';

test('모바일 화면: 하단 네비게이션 5개 메뉴 + 가로 스크롤 없음', async ({ page }) => {
  await signup(page);
  const nav = page.getByRole('navigation', { name: '하단 메뉴' });
  await expect(nav).toBeVisible();
  for (const m of ['홈', '내역', '통계', '예산', '설정'])
    await expect(nav.getByRole('link', { name: m })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await nav.getByRole('link', { name: '예산' }).click();
  await expect(page.getByRole('heading', { name: '예산' })).toBeVisible();
});
