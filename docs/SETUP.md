# 설치·실행 가이드 (SETUP)

개발 경험이 없어도 순서대로 따라 하면 실행할 수 있도록 작성했습니다. 명령은 프로젝트 폴더(`jeollo-chakchak`)에서 실행합니다.

## 1. 준비물

| 프로그램              | 버전                  | 용도                                                   |
| --------------------- | --------------------- | ------------------------------------------------------ |
| Node.js               | 20 이상 (22 LTS 권장) | 웹·API·앱 실행                                         |
| PostgreSQL            | 16                    | 데이터베이스 — **Docker Desktop**으로 띄우는 것을 권장 |
| (선택) Android Studio | 최신                  | Android 문자·알림 연동 테스트용 개발 빌드              |

## 2. 의존성 설치

```bash
npm install
```

## 3. 데이터베이스 실행

Docker Desktop을 쓰는 경우:

```bash
docker compose up -d db
```

PostgreSQL을 직접 설치한 경우에는 사용자·DB를 만든 뒤 `.env` 의 `DATABASE_URL` 을 수정합니다.
테스트(`npm run test`)는 `<DB이름>_test` 데이터베이스를 자동으로 만들기 때문에 DB 사용자에게 **CREATEDB 권한**이 필요합니다.

```sql
CREATE USER jeollo WITH PASSWORD 'jeollo_dev_pw' CREATEDB;
CREATE DATABASE jeollo OWNER jeollo;
```

## 4. 초기 설정 → 실행

```bash
npm run setup
```

```bash
npm run db:seed
```

```bash
npm run dev
```

`npm run setup` 이 하는 일

1. `.env` 가 없으면 `.env.example` 을 복사하고 `AUTH_SECRET`, `ENCRYPTION_KEY` 를 무작위로 생성
2. `apps/mobile/.env` 생성 (PC 내부 IP 로 API 주소 설정)
3. Prisma 클라이언트 생성, DB 마이그레이션 적용

### 환경변수 (필수 / 선택)

| 변수                                                                               | 구분      | 없을 때 동작                                                                             |
| ---------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                     | **필수**  | 서버 시작 불가 (안내 메시지 출력)                                                        |
| `AUTH_SECRET`                                                                      | 운영 필수 | 개발: 임시 키 사용 + 경고 / 운영: 시작 거부                                              |
| `ENCRYPTION_KEY`                                                                   | 운영 필수 | 개발: 임시 키 사용 + 경고 / 운영: 시작 거부. **운영 중 변경 시 기존 암호문 복호화 불가** |
| `APP_URL`, `API_BASE_URL`, `API_PORT`                                              | 선택      | `localhost:3000/4000` 기본값                                                             |
| `BANK_API_KEY`, `BANK_API_SECRET` (+ `BANK_API_REDIRECT_URI`, `BANK_API_ORG_CODE`) | 선택      | **Mock 금융 모드**                                                                       |
| `SMTP_URL`, `MAIL_FROM`                                                            | 선택      | 비밀번호 재설정 메일을 콘솔에 출력(개발)                                                 |
| `EXPO_PUBLIC_API_URL`                                                              | 선택(앱)  | Metro 서버 PC 주소:4000 자동 사용                                                        |

## 5. Android 문자·알림 연동 (개발 빌드)

문자·알림 수집은 네이티브 코드(`apps/mobile/modules/jeollo-capture`, Kotlin)를 포함하므로 **Expo Go에서는 동작하지 않습니다.**

```bash
cd apps/mobile
```

```bash
npx expo run:android
```

- Android Studio + Android SDK + 실기기(USB 디버깅) 또는 에뮬레이터가 필요합니다.
- ⚠ 이 네이티브 모듈은 작성 환경에 Android SDK가 없어 **컴파일·실기기 검증을 하지 못했습니다.** 첫 빌드 시 오류가 나면 Gradle 메시지를 확인해 주세요.
- 에뮬레이터에서 SMS 테스트: Android Studio 에뮬레이터 `Extended controls → Phone → SMS` 로 가상 문자 전송 (예: `[Web발신] 신한카드(1234)승인 홍*동 12,500원 11/24 12:30 스타벅스`)
- APK 직접 설치 시 Android 13+ 에서는 알림 접근/SMS 권한이 "제한된 설정"으로 막힐 수 있습니다 → 앱 정보 ⋮ → 제한된 설정 허용.

## 6. 테스트

```bash
npm run test
```

```bash
npm run test:e2e
```

- `npm run test` = 공통 로직 단위 테스트 + API 통합 테스트 (실제 PostgreSQL `jeollo_test` DB 사용, 개발 DB는 건드리지 않음)
- `npm run test:e2e` = 웹 서버를 자동 실행해 Chromium 으로 화면 테스트 (처음이면 `npx playwright install chromium` 필요)

## 7. Docker 로 전체 실행 (선택)

```bash
docker compose up -d --build
```

DB + API + 웹을 컨테이너로 실행합니다. ⚠ compose 파일의 `AUTH_SECRET`/`ENCRYPTION_KEY` 기본값은 개발용이므로 운영에서는 반드시 환경변수로 바꾸세요.
(이 compose 구성은 작성 환경의 네트워크 제한으로 이미지 빌드를 끝까지 검증하지 못했습니다.)

## 8. 자주 겪는 설치 문제

| 증상                                      | 해결                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| `데이터베이스에 연결할 수 없습니다`       | PostgreSQL 실행 여부, `.env` 의 `DATABASE_URL` 확인                                |
| `P1010 User was denied access`            | DB 사용자 권한 확인 (`CREATEDB` 포함)                                              |
| 포트 3000/4000 사용 중                    | 다른 프로그램 종료 또는 `API_PORT` 변경(웹은 `apps/web/package.json` 의 `-p 3000`) |
| 휴대폰 앱에서 "서버에 연결할 수 없습니다" | PC·휴대폰 같은 Wi-Fi, `apps/mobile/.env` 의 IP, PC 방화벽에서 4000 포트 허용       |
