'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { CategoryDTO } from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert, Dialog, Segmented } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';

export default function CategoriesPage() {
  const toast = useToast();
  const { data, reload } = useApi<CategoryDTO[]>('/api/categories');
  const [kind, setKind] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [dlg, setDlg] = useState<CategoryDTO | 'new' | null>(null);
  const [f, setF] = useState({ name: '', icon: '' });
  const [err, setErr] = useState<string | null>(null);
  const list = (data ?? []).filter((c) => c.kind === kind);

  const open = (c: CategoryDTO | null) => {
    setErr(null);
    setDlg(c ?? 'new');
    setF({ name: c?.name ?? '', icon: c?.icon ?? '' });
  };
  async function save() {
    try {
      if (dlg && dlg !== 'new')
        await api.patch(`/api/categories/${dlg.id}`, { name: f.name, icon: f.icon || null });
      else await api.post('/api/categories', { name: f.name, icon: f.icon || null, kind });
      toast('저장했어요');
      setDlg(null);
      reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }
  async function remove() {
    if (!dlg || dlg === 'new' || !confirm(`'${dlg.name}' 카테고리를 삭제할까요?`)) return;
    const r = await api.del<{ archived: boolean; message?: string }>(`/api/categories/${dlg.id}`);
    toast(r.message ?? '삭제했어요');
    setDlg(null);
    reload();
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">카테고리 관리</h1>
        <Button size="sm" onClick={() => open(null)}>
          <Plus className="h-4 w-4" /> 추가
        </Button>
      </div>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'EXPENSE', label: '지출' },
          { value: 'INCOME', label: '수입' },
        ]}
      />
      <Card className="p-2">
        <CardHeader
          className="px-3 pt-3"
          title={`${kind === 'EXPENSE' ? '지출' : '수입'} 카테고리 ${list.length}개`}
          desc="거래의 카테고리를 바꾸면 같은 거래처는 다음부터 자동 분류돼요."
        />
        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {list.map((c) => (
            <li key={c.id}>
              <button
                className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left hover:bg-ink-50"
                onClick={() => open(c)}
              >
                <span className="text-lg" aria-hidden>
                  {c.icon}
                </span>
                <span className="font-semibold">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <Dialog
        open={Boolean(dlg)}
        onClose={() => setDlg(null)}
        title={dlg === 'new' ? '카테고리 추가' : '카테고리 수정'}
        footer={
          <>
            {dlg && dlg !== 'new' && (
              <Button variant="outline" className="text-danger" onClick={remove}>
                삭제
              </Button>
            )}
            <Button className="flex-1" onClick={save} disabled={!f.name.trim()}>
              저장
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {err && <Alert tone="error">{err}</Alert>}
          <Field label="이름" htmlFor="cn">
            <Input
              id="cn"
              maxLength={20}
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>
          <Field label="아이콘 (이모지)" htmlFor="ci">
            <Input
              id="ci"
              maxLength={4}
              value={f.icon}
              onChange={(e) => setF({ ...f, icon: e.target.value })}
              placeholder="🐶"
            />
          </Field>
          {dlg && dlg !== 'new' && (
            <p className="text-[12px] text-ink-500">
              거래가 있는 카테고리는 삭제 시 숨김 처리되며, 기존 거래의 분류는 유지돼요.
            </p>
          )}
        </div>
      </Dialog>
    </div>
  );
}
