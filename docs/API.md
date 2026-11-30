# API 명세 (REST)

- 기본 주소: `http://localhost:4000` (웹은 같은 도메인 `/api` 로 프록시)
- 인증: 웹 = httpOnly 쿠키(`jc_at`, `jc_rt`) + 상태 변경 요청 시 `X-Requested-With: jeollo` 헤더 필수(CSRF 방지) / 앱 = `Authorization: Bearer <accessToken>`
- 금액은 항상 **문자열**(`"12500.00"`), 날짜는 ISO 8601(UTC). 월 경계·일 집계는 한국 시간(KST) 기준
- 오류 형식: `{ "error": { "code": "...", "message": "사용자에게 보여줄 문구", "details"?: ..., "guideId"?: "연동 문제 해결 안내 ID" } }`

## 인증

| 메서드 | 경로                             | 설명                                                                                                        |
| ------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| POST   | /api/auth/signup                 | `{email, password, name, agreeTerms:true, platform?: web\|ios\|android}` → 201. 앱은 본문에 토큰, 웹은 쿠키 |
| POST   | /api/auth/login                  | `{email, password, platform?}`                                                                              |
| POST   | /api/auth/refresh                | 앱 `{refreshToken}` / 웹 쿠키. 리프레시 토큰 회전, 재사용 감지 시 전체 세션 폐기                            |
| POST   | /api/auth/logout                 | 현재 세션 폐기                                                                                              |
| POST   | /api/auth/password-reset/request | `{email}` — 계정 존재 여부와 무관하게 같은 응답                                                             |
| POST   | /api/auth/password-reset/confirm | `{token, password}` — 성공 시 모든 세션 종료                                                                |

## 내 정보 / 설정

| 메서드    | 경로               | 설명                                                                                                      |
| --------- | ------------------ | --------------------------------------------------------------------------------------------------------- |
| GET/PATCH | /api/me            | 프로필 조회/이름 변경                                                                                     |
| POST      | /api/me/password   | `{currentPassword, newPassword}`                                                                          |
| GET       | /api/me/sessions   | 로그인 기기 목록                                                                                          |
| POST      | /api/me/logout-all | 모든 기기 로그아웃                                                                                        |
| DELETE    | /api/me            | `{password, confirm:"탈퇴합니다"}` 계정·데이터 영구 삭제                                                  |
| GET/PATCH | /api/settings      | 알림 ON/OFF, 문자·알림 수집 동의, 원문 보관, `selfTransferMode`(SKIP\|RECORD_AS_TRANSFER), `ownerAliases` |

## 가계부

| 메서드                | 경로                                                       | 설명                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET                   | /api/dashboard?month=YYYY-MM                               | 대시보드 10개 항목 한 번에                                                                                                                                  |
| GET                   | /api/transactions                                          | `from,to,type,categoryId,accountId,source,q,minAmount,maxAmount,page,pageSize`                                                                              |
| POST                  | /api/transactions                                          | `{occurredAt, amount, type, categoryId?, merchant?, paymentMethod?, accountId?, memo?, clientRequestId?, repeat?}` — clientRequestId 같으면 중복 등록 안 함 |
| GET/PATCH/DELETE      | /api/transactions/:id                                      | PATCH 에 `includeInStats: true` 로 자동 제외(이체 추정 등) 해제                                                                                             |
| POST/GET/DELETE       | /api/transactions/:id/receipt                              | 영수증(이미지·PDF 10MB)                                                                                                                                     |
| GET/POST/PATCH/DELETE | /api/categories                                            | 거래가 있는 카테고리는 삭제 시 숨김 처리                                                                                                                    |
| GET/POST/PATCH/DELETE | /api/accounts                                              | 계좌·카드·현금                                                                                                                                              |
| GET/PUT               | /api/budgets?month=                                        | PUT `{month, total, categories:[{categoryId, amount}]}` (0 이면 삭제)                                                                                       |
| POST                  | /api/budgets/copy                                          | `{from, to}` 전월 예산 복사                                                                                                                                 |
| GET/POST/PATCH/DELETE | /api/assets, /api/liabilities                              | 자산·부채                                                                                                                                                   |
| GET                   | /api/networth                                              | 총자산·총부채·순자산                                                                                                                                        |
| GET/POST/PATCH/DELETE | /api/recurring                                             | 정기 거래·구독                                                                                                                                              |
| GET                   | /api/recurring/upcoming, /api/recurring/suggestions        | 예정 목록 / 구독 후보 탐지                                                                                                                                  |
| GET                   | /api/stats/summary, /series, /yearly, /categories, /report | 통계·월간 리포트                                                                                                                                            |
| GET                   | /api/notifications, POST /:id/read, POST /read-all         | 알림함                                                                                                                                                      |

## 연동

| 메서드 | 경로                                      | 설명                                                                                                                            |
| ------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| GET    | /api/connections/institutions             | 모드(MOCK/LIVE), 지원 기관, (Mock) 오류 시뮬레이션 목록                                                                         |
| GET    | /api/connections                          | 연결 목록(상태·마지막 동기화·오류·guideId·계좌)                                                                                 |
| POST   | /api/connections                          | `{institutionCode, consent:true, simulateError?, simulateSyncError?}` → Mock: 즉시 연결+동기화 / LIVE: `{kind:"REDIRECT", url}` |
| POST   | /api/connections/callback                 | LIVE OAuth 콜백 `{code, state, connectionId}`                                                                                   |
| POST   | /api/connections/:id/sync, /:id/reconnect | 동기화 / 재연결                                                                                                                 |
| DELETE | /api/connections/:id?deleteData=true      | 연동 해제(토큰 즉시 삭제)                                                                                                       |
| POST   | /api/ingest/messages                      | 앱이 수집한 문자·알림 `{messages:[{source,text,title?,packageName?,receivedAt,clientId?}]}` (?manual=true 붙여넣기)             |
| POST   | /api/ingest/parse                         | 문자 분석만 (저장 안 함)                                                                                                        |
| GET    | /api/ingest/logs                          | 최근 수집 처리 결과(내용 미포함)                                                                                                |
| POST   | /api/imports                              | multipart `file` → 열 자동 인식 결과                                                                                            |
| POST   | /api/imports/:id/preview                  | `{mapping, options:{positiveAmountAs}, accountId?}` → 행별 OK/DUPLICATE/ERROR/SELF_TRANSFER                                     |
| POST   | /api/imports/:id/commit                   | `+ {skipDuplicates, saveMappingName?, excludeRows?}`                                                                            |
| GET    | /api/exports/transactions                 | `format=xlsx\|csv, from, to, categoryId, accountId, type`                                                                       |
| GET    | /api/backup · POST /api/backup/restore    | 백업 JSON / `{mode: merge\|replace, data}`                                                                                      |
| GET    | /api/sync/changes?since=                  | 증분 동기화(변경·삭제 ID)                                                                                                       |
| POST   | /api/sync/report                          | 앱 오프라인 전송 결과 기록                                                                                                      |
| GET    | /api/troubleshooting/guides, /status      | 해결 안내 / 서버가 확실히 아는 상태만                                                                                           |
| GET    | /api/health                               | DB·모드 상태                                                                                                                    |

## 자동 수집 처리 결과(status)

`CREATED` 등록 · `DUPLICATE` 중복 · `CANCEL_MATCHED` 원거래 취소 처리 · `SELF_TRANSFER_SKIPPED` 내 계좌 간 이체로 기록 안 함 · `RECORDED_AS_TRANSFER` 이체로 기록(통계 제외) · `UNRECOGNIZED` 인식 실패 · `NO_CONSENT` 수집 미동의
