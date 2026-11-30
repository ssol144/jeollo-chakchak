import { writeFileSync } from 'node:fs';
import {
  TROUBLESHOOTING_GUIDES,
  GUIDE_CATEGORY_LABEL,
  ERROR_CODE_TO_GUIDE,
  GUIDE_ACTION_LABEL,
} from '../packages/shared/src/index';
let md = `# 연동 문제 해결 가이드 (TROUBLESHOOTING)

앱·웹의 **설정 → 연동 문제 해결 센터**에 표시되는 안내와 동일한 내용입니다.
원본 데이터: \`packages/shared/src/troubleshooting.ts\` (웹·앱·API가 함께 사용 — 이 파일만 고치면 모든 화면이 바뀝니다)

## 원칙
- 실패 시 "연동 실패"만 표시하지 않고 **원인 → 현재 상태 → 필요한 권한 → 해결 단계 → 설정 바로가기/다시 연결/고객지원** 순으로 안내
- **현재 상태는 실제로 확인할 수 있을 때만 표시**: Android 앱은 OS 권한(SMS, 알림 접근)을 직접 조회해 표시하고, 웹은 서버에 기록된 동의 상태만 표시 (휴대폰 권한은 추측하지 않음)
- 제조사·OS 버전별 메뉴 이름 차이는 경로 예시로 안내하고, 앱에서는 설정 화면 바로가기를 우선 제공
- 아래 설정 경로는 Android 13~15 / One UI 5~7 기준이며 업데이트에 따라 달라질 수 있습니다.

## 오류 코드 → 안내
| 오류 코드 | 안내 ID |
|---|---|
${Object.entries(ERROR_CODE_TO_GUIDE)
  .map(([k, v]) => `| ${k} | ${v} |`)
  .join('\n')}

`;
for (const cat of Object.keys(GUIDE_CATEGORY_LABEL) as Array<keyof typeof GUIDE_CATEGORY_LABEL>) {
  const gs = TROUBLESHOOTING_GUIDES.filter((g) => g.category === cat);
  if (!gs.length) continue;
  md += `\n## ${GUIDE_CATEGORY_LABEL[cat]}\n`;
  for (const g of gs) {
    md += `\n### ${g.title} \`${g.id}\`\n${g.summary}\n\n**원인**\n${g.causes.map((c) => `- ${c}`).join('\n')}\n`;
    if (g.requiredPermissions.length)
      md += `\n**필요한 권한**\n${g.requiredPermissions.map((c) => `- ${c}`).join('\n')}\n`;
    md += `\n**해결 방법**\n${g.steps.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n`;
    if (g.variants)
      md += `\n**기기별 경로**\n${g.variants.map((v) => `- ${v.label}: ${v.steps.join(' / ')}`).join('\n')}\n`;
    if (g.alternatives)
      md += `\n**다른 방법**\n${g.alternatives.map((c) => `- ${c}`).join('\n')}\n`;
    md += `\n**화면 버튼**: ${g.actions.map((a) => GUIDE_ACTION_LABEL[a]).join(', ')}\n`;
  }
}
md += `
## 개발자용 점검
| 증상 | 확인 |
|---|---|
| 문자가 와도 등록 안 됨 | 설정 → 문자 연동 → 최근 인식 결과(UNRECOGNIZED/DUPLICATE/SELF_TRANSFER_SKIPPED) 확인, \`packages/shared/src/sms.test.ts\` 에 형식 추가 후 \`parsers/sms.ts\` 보완 |
| 같은 거래 두 번 | 금액·시각이 3분 이상 차이나면 중복으로 보지 않음(\`dedupe.ts\`) |
| 내 계좌 이체가 지출로 잡힘 | 상대방 이름이 회원 이름과 다르면 짝이 와야만 제외됨 → 프로필에서 다른 표기 이름 등록 |
| 연동 상태가 계속 오류 | \`sync_logs\` 테이블의 errorCode 확인 |
`;
writeFileSync('docs/TROUBLESHOOTING.md', md);
console.log('ok', md.length);
