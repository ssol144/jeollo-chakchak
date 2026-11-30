import { expect, type Page } from '@playwright/test';

export async function signup(page: Page, name = '홍길동') {
  const email = `e2e${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`;
  await page.goto('/signup');
  await page.fill('#name', name);
  await page.fill('#email', email);
  await page.fill('#password', 'pass1234word');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '가입하고 시작하기' }).click();
  await expect(page.getByRole('heading', { name: '돈 관리, 이제 절로착착!' })).toBeVisible();
  return email;
}
