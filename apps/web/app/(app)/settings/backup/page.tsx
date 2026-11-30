'use client';
import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { downloadBlob } from '@/lib/utils';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, Segmented } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';

export default function BackupPage() {
  const toast = useToast();
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  return (
    <div className="space-y-4">
      <h1 className="page-title">데이터 백업·복원</h1>
      <Card>
        <CardHeader
          title="데이터 백업"
          desc="거래·카테고리·예산·자산·부채·정기 거래·설정을 JSON 파일로 내려받아요."
        />
        <Alert tone="info" className="mb-3">
          보안을 위해 비밀번호, 금융 연동 토큰, 문자 원문, 영수증 파일은 백업에 포함되지 않아요.
          백업 파일에는 금융 거래 내역이 들어 있으니 안전한 곳에 보관하세요.
        </Alert>
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const blob = await api.request<Blob>('/api/backup', { raw: true });
              downloadBlob(blob, `jeollo-backup-${new Date().toISOString().slice(0, 10)}.json`);
              toast('백업 파일을 내려받았어요');
            } catch (e) {
              toast(errorMessage(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download className="h-4 w-4" /> 백업 파일 받기
        </Button>
      </Card>
      <Card id="restore" className="scroll-mt-20">
        <CardHeader title="데이터 복원" desc="절로착착 백업 파일(.json)로 데이터를 되살려요." />
        {msg && (
          <Alert tone={msg.tone} className="mb-3">
            {msg.text}
          </Alert>
        )}
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'merge', label: '합치기 (기존 유지)' },
            { value: 'replace', label: '덮어쓰기 (기존 삭제)' },
          ]}
        />
        <p className="mt-2 text-[12px] text-ink-500">
          {mode === 'merge'
            ? '지금 데이터는 그대로 두고, 백업에만 있는 거래를 추가해요. 같은 거래는 중복으로 추가되지 않아요.'
            : '현재 거래·카테고리·예산·자산 데이터를 모두 지우고 백업 내용으로 바꿔요. 은행 연동 정보는 유지돼요.'}
        </p>
        <input
          type="file"
          accept="application/json,.json"
          className="mt-3 block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-800"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <Button
          className="mt-3"
          variant={mode === 'replace' ? 'danger' : 'default'}
          disabled={!file}
          loading={busy}
          onClick={async () => {
            if (!file) return;
            if (
              mode === 'replace' &&
              !confirm('현재 데이터를 모두 지우고 백업으로 덮어씁니다. 계속할까요?')
            )
              return;
            setBusy(true);
            setMsg(null);
            try {
              let data: unknown;
              try {
                data = JSON.parse(await file.text());
              } catch {
                throw new Error(
                  '백업 파일을 읽을 수 없어요. 절로착착에서 받은 .json 파일인지 확인해 주세요.',
                );
              }
              const r = await api.post<{ restored: Record<string, number> }>(
                '/api/backup/restore',
                { mode, data },
              );
              setMsg({
                tone: 'success',
                text: `복원 완료: 거래 ${r.restored.transactions}건, 카테고리 ${r.restored.categories}개, 예산 ${r.restored.budgets}개, 자산 ${r.restored.assets}개, 부채 ${r.restored.liabilities}개`,
              });
            } catch (e) {
              setMsg({ tone: 'error', text: errorMessage(e) });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Upload className="h-4 w-4" /> 복원하기
        </Button>
      </Card>
    </div>
  );
}
