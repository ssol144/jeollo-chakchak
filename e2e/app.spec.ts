import { expect, test } from '@playwright/test';
import { signup } from './helpers';

test('회원가입 → 대시보드 → 로그아웃 → 로그인', async ({ page }) => {
  const email = await signup(page);
  for (const t of [
    '이번 달 수입',
    '이번 달 지출',
    '현재 순자산',
    '이번 달 저축',
    '이번 달 예산',
    '카테고리별 지출',
    '최근 거래',
    '다가오는 고정 지출',
    '금융 연동 상태',
  ]) {
    await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
  }
  await page.goto('/settings');
  await page.getByRole('button', { name: '로그아웃' }).click();
  await page.waitForURL('**/login');
  await page.fill('#email', email);
  await page.fill('#password', 'pass1234word');
  await page.getByRole('button', { name: '로그인' }).click();
  await expect(page.getByRole('heading', { name: '돈 관리, 이제 절로착착!' })).toBeVisible();
});

test('로그인하지 않으면 로그인 화면으로 이동', async ({ page }) => {
  await page.goto('/transactions');
  await page.waitForURL('**/login**');
});

test('거래 등록 → 자동 분류 → 수정 → 삭제', async ({ page }) => {
  await signup(page);
  await page.goto('/transactions');
  await page.getByRole('button', { name: '등록' }).click();
  await page.fill('#amount', '4500');
  await page.fill('#merchant', '스타벅스 역삼');
  await page.getByRole('button', { name: '저장' }).click();
  const item = page.getByTestId('tx-item').filter({ hasText: '스타벅스 역삼' });
  await expect(item).toContainText('카페');
  await expect(item).toContainText('4,500원');
  await item.click();
  await page.fill('#amount', '5000');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(item).toContainText('5,000원');
  page.once('dialog', (d) => d.accept());
  await item.click();
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page.getByText('거래내역이 없어요')).toBeVisible();
});

test('엑셀(CSV) 가져오기: 열 자동 인식 → 미리보기 → 가져오기', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/excel');
  const csv =
    '\uFEFF거래일시,적요,출금액,입금액\n2026-11-20 12:30,스타벅스,5500,\n2026-11-21 09:00,급여,,3000000\n합계,,5500,3000000\n';
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: '업로드' }).click();
  await expect(page.getByText('열을 자동으로 인식했어요', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '미리보기' }).click();
  await expect(page.getByRole('button', { name: '2건 가져오기' })).toBeVisible();
  await expect(page.getByText('날짜를 인식할 수 없습니다', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '2건 가져오기' }).click();
  await expect(page.getByText('2건을 등록했어요', { exact: false })).toBeVisible();
});

test('엑셀 업로드 실패 시 원인별 해결 안내', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/excel');
  await page.getByTestId('import-file').setInputFiles({
    name: 'statement.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await page.getByRole('button', { name: '업로드' }).click();
  await expect(page.getByText('파일 형식을 확인해 주세요')).toBeVisible();
  await expect(page.getByText('다른 이름으로 저장', { exact: false })).toBeVisible();
});

test('금융 연동 실패(Mock 점검 시뮬레이션) 시 원인·해결 단계 표시', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/connections');
  await expect(page.getByText('Mock(모의) 모드')).toBeVisible();
  await page.getByRole('button', { name: '연결 추가' }).click();
  await page.getByRole('button', { name: '우리은행' }).click();
  await page.getByRole('checkbox').check();
  await page.getByText('개발용: 오류 상황 시뮬레이션').click();
  await page.selectOption('#se', 'INSTITUTION_MAINTENANCE');
  await page.getByRole('button', { name: '연결하기' }).click();
  await expect(page.getByText('연결하지 못했어요')).toBeVisible();
  await expect(page.getByText('금융기관 점검 중')).toBeVisible();
  await expect(page.getByText('점검 시간이 지난 뒤', { exact: false })).toBeVisible();
});

test('Mock 은행 연결 → 대시보드 연동 상태 표시', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/connections');
  await page.getByRole('button', { name: '연결 추가' }).click();
  await page.getByRole('button', { name: '신한카드' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '연결하기' }).click();
  await expect(page.getByText('신한카드 (가상 카드)')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('정상')).toBeVisible();
});

test('문자 연동: 웹에서는 권한 상태를 추측하지 않고 안내', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/sms');
  await expect(page.getByText('Android 앱 전용 기능')).toBeVisible();
  await page.getByRole('button', { name: /문자 연동이 되지 않아요/ }).click();
  await expect(
    page.getByText('웹에서는 서버에 기록된 수집 동의 상태만', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('삼성 갤럭시 (One UI 5~7)')).toBeVisible();
});

test('연동 문제 해결 센터: 문제 유형별 안내', async ({ page }) => {
  await signup(page);
  await page.goto('/settings/troubleshooting');
  await expect(page.getByRole('heading', { name: '연동 문제 해결 센터' })).toBeVisible();
  await page.getByRole('tab', { name: '알림 연동' }).click();
  await page.getByRole('button', { name: /알림 연동이 되지 않아요/ }).click();
  await expect(page.getByText('특별한 앱 액세스', { exact: false })).toBeVisible();
});
