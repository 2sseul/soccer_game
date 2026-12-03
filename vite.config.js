import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 배포 버전: GitHub Actions 에서는 커밋 해시, 로컬 빌드는 빌드 시각
const VERSION = process.env.GITHUB_SHA?.slice(0, 7) || `local-${Date.now()}`;

// dist/version.json 생성 → 앱이 주기적으로 확인해서 새 버전이면 업데이트 알림
const versionFile = () => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: VERSION }) });
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), versionFile()],
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
});
