# 절로착착 가계부

> 돈이 **절로** 모이고, 지출이 **착착** 정리되고, 자산이 차곡차곡 쌓이는 가계부
> **"돈 관리, 이제 절로착착!"**

웹(PC·모바일 브라우저)과 Android·iOS 앱이 **같은 계정·같은 데이터**를 사용하는 스마트 가계부입니다.
은행·카드 연동(현재 Mock 모드), Android 금융 문자·알림 자동 인식, 엑셀 가져오기/내보내기, 예산·통계·자산 관리를 제공합니다.

---

## 1. 5분 만에 실행하기 (처음 한 번)

필요한 프로그램: **Node.js 20 이상**(https://nodejs.org LTS), **PostgreSQL 16**(Docker Desktop 사용 권장)

```bash
npm install
```

```bash
docker compose up -d db
```

```bash
npm run setup
```

```bash
npm run db:seed
```

```bash
npm run dev
```

- 웹: http://localhost:3000 (데모 계정 `demo@jeollo.dev` / `demo1234`, 모든 데이터는 가상)
- API: http://localhost:4000/api/health

`npm run setup` 이 `.env` 파일과 보안 키를 자동으로 만들고, DB 마이그레이션까지 적용합니다.
Docker 없이 PostgreSQL을 직접 설치했다면 `.env` 의 `DATABASE_URL` 만 고친 뒤 `npm run setup` 을 다시 실행하세요. 자세한 내용은 [docs/SETUP.md](docs/SETUP.md).

## 2. 명령어 모음

| 명령                                  | 하는 일                                               |
| ------------------------------------- | ----------------------------------------------------- |
| `npm run dev`                         | API(4000) + 웹(3000) 개발 서버 동시 실행              |
| `npm run dev:web` / `npm run dev:api` | 웹 / API 만 실행                                      |
| `npm run dev:mobile`                  | 모바일 앱 개발 서버(Expo) 실행                        |
| `npm run build`                       | Prisma 생성 + API 빌드 + 웹 빌드                      |
| `npm start`                           | 빌드된 API + 웹 실행                                  |
| `npm run lint`                        | 코드 검사 (ESLint)                                    |
| `npm run test`                        | 단위 테스트 + API 통합 테스트 (`*_test` DB 자동 사용) |
| `npm run test:e2e`                    | 브라우저 E2E 테스트 (Playwright)                      |
| `npm run db:migrate`                  | DB 스키마 변경 적용(개발)                             |
| `npm run db:seed`                     | 데모 데이터 생성                                      |
| `npm run db:studio`                   | DB 내용을 브라우저에서 보기                           |

## 3. 모바일 앱 실행

```bash
npm run dev:mobile
```

- 휴대폰에 **Expo Go** 설치 → 터미널의 QR 코드 스캔 → 기본 기능(가계부·통계·예산·엑셀·연동 화면) 사용
- PC와 휴대폰이 **같은 Wi-Fi** 여야 하며, API 주소는 `apps/mobile/.env` 의 `EXPO_PUBLIC_API_URL` (setup 이 자동 설정)
- **문자·알림 자동 인식(Android)** 은 네이티브 모듈이라 Expo Go 에서는 동작하지 않습니다. Android Studio 설치 후
  `cd apps/mobile && npx expo run:android` 또는 EAS 개발 빌드가 필요합니다. ([docs/SETUP.md](docs/SETUP.md#5-android-문자알림-연동-개발-빌드))

## 4. 폴더 구조

```
jeollo-chakchak/
├─ apps/
│  ├─ api/        Express + Prisma REST API (인증, 거래, 예산, 통계, 연동, 엑셀, 백업)
│  ├─ web/        Next.js 15 웹 (PC·모바일 반응형, Tailwind, shadcn/ui 구조, Recharts)
│  └─ mobile/     Expo(React Native) 앱 + Android 문자·알림 수집 네이티브 모듈(modules/jeollo-capture)
├─ packages/
│  ├─ shared/     웹·앱·API 공통: 타입, 입력 검증, 문자 파서, 자동 분류, 중복·이체 판별, 통계·예산 계산, 문제해결 안내
│  ├─ ui/         디자인 토큰 (딥그린·민트·옐로)
│  └─ config/     환경변수 검증 (필수/선택 분리)
├─ prisma/        schema.prisma, migrations, seed.ts
├─ e2e/           Playwright 테스트
├─ docs/          SETUP / API / BANK_INTEGRATION / TROUBLESHOOTING
└─ docker-compose.yml
```

## 5. 주요 기능 상태

| 기능                                                                    | 상태                                                                                     |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 이메일 회원가입·로그인·비밀번호 재설정·탈퇴                             | ✅ 구현 (메일 서버 미설정 시 개발 모드에서 링크를 화면/콘솔에 표시)                      |
| 수입·지출 CRUD, 검색·필터, 영수증 첨부, 반복 거래                       | ✅                                                                                       |
| 자동 분류(키워드 + 사용자 수정 학습)                                    | ✅                                                                                       |
| 엑셀/CSV 가져오기(열 자동 인식·매핑 저장·미리보기·중복 확인) / 내보내기 | ✅ XLSX·CSV·은행 HTML형 XLS. 구형 바이너리 XLS는 미지원(변환 안내)                       |
| 예산·알림(70/90/초과)·전월 복사, 통계·월간 리포트, 자산·부채·순자산     | ✅                                                                                       |
| 정기 지출·구독(자동 등록, 구독 후보 탐지)                               | ✅                                                                                       |
| **내 계좌 간 이체 자동 제외**, 카드대금 이중 계상 방지                  | ✅                                                                                       |
| 은행·카드 연동                                                          | ⚠️ **Mock 모드로 동작**. 오픈뱅킹 어댑터는 작성됐으나 실 API 미검증 (계약·인증정보 필요) |
| Android 문자·알림 인식                                                  | ⚠️ JS·서버 로직은 테스트 완료, Kotlin 네이티브 모듈은 **실기기 빌드 미검증**             |
| 휴대폰 푸시 알림                                                        | ❌ 미구현 (앱·웹 알림함만 제공, FCM/APNs 설정 필요)                                      |
| 소셜 로그인                                                             | ❌ 미구현 (DB 구조만 준비)                                                               |

## 6. 보안 원칙

- 은행·카드 **비밀번호를 받거나 저장하지 않음**. 금융 토큰·문자 원문은 AES-256-GCM 암호화
- 비밀번호 bcrypt 해시, 웹은 httpOnly 쿠키 + CSRF 헤더 검증, 앱은 기기 보안 저장소(Keystore/Keychain)
- 모든 데이터 조회에 사용자 ID 조건 적용(통합 테스트로 다른 사용자 접근 차단 검증)
- 로그에 금액·계좌·문자 내용 미기록, 문자·알림 수집은 사용자 동의 후에만, 연동 해제 시 토큰 즉시 삭제
- 테스트·데모 데이터는 모두 가상 데이터
