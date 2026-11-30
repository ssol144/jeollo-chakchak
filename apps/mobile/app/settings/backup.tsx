import { useState } from 'react';
import { Alert } from 'react-native';
import { api, errorMessage } from '../../src/lib/api';
import { downloadAndShare, pickFile, readText } from '../../src/lib/files';
import { Button, Card, Notice, Screen, Segmented } from '../../src/components/ui';

export default function Backup() {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <Card title="데이터 백업">
        <Notice>
          거래·카테고리·예산·자산 등을 JSON 파일로 저장해요. 비밀번호·금융 토큰·문자 원문은 포함되지
          않아요. 백업 파일은 안전한 곳에 보관하세요.
        </Notice>
        <Button
          title="백업 파일 저장·공유"
          onPress={async () => {
            try {
              await downloadAndShare(
                '/api/backup',
                `jeollo-backup-${new Date().toISOString().slice(0, 10)}.json`,
                'application/json',
              );
            } catch (e) {
              Alert.alert('백업 실패', errorMessage(e));
            }
          }}
        />
      </Card>
      <Card title="데이터 복원">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'merge', label: '합치기' },
            { value: 'replace', label: '덮어쓰기' },
          ]}
        />
        <Notice tone={mode === 'replace' ? 'warning' : 'info'}>
          {mode === 'merge'
            ? '현재 데이터는 유지하고 백업에만 있는 거래를 추가해요.'
            : '현재 거래·카테고리·예산·자산을 모두 지우고 백업으로 바꿔요.'}
        </Notice>
        <Button
          title="백업 파일 선택해 복원"
          variant={mode === 'replace' ? 'danger' : 'primary'}
          loading={busy}
          onPress={async () => {
            const f = await pickFile(['application/json', '*/*']);
            if (!f) return;
            const run = async () => {
              setBusy(true);
              try {
                const data = JSON.parse(await readText(f.uri));
                const r = await api.post<{ restored: Record<string, number> }>(
                  '/api/backup/restore',
                  { mode, data },
                );
                Alert.alert(
                  '복원 완료',
                  `거래 ${r.restored.transactions}건, 카테고리 ${r.restored.categories}개를 복원했어요.`,
                );
              } catch (e) {
                Alert.alert(
                  '복원 실패',
                  e instanceof SyntaxError ? '절로착착 백업 파일이 아니에요.' : errorMessage(e),
                );
              } finally {
                setBusy(false);
              }
            };
            if (mode === 'replace')
              Alert.alert('덮어쓰기', '현재 데이터를 모두 지우고 복원할까요?', [
                { text: '취소' },
                { text: '복원', style: 'destructive', onPress: run },
              ]);
            else await run();
          }}
        />
      </Card>
    </Screen>
  );
}
