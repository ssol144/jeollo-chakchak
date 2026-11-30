import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // 워크스페이스 공통 패키지(TS 소스)는 번들에 포함, 나머지 npm 패키지는 외부 의존성으로 유지
  noExternal: [/^@jeollo\//],
});
