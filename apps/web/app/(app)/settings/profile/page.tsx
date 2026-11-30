'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import type { SettingsDTO } from '@jeollo/shared';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { useToast } from '@/components/ui/toast';

export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const { data: settings, reload } = useApi<SettingsDTO>('/api/settings');
  const [name, setName] = useState(user?.name ?? '');
  const [aliases, setAliases] = useState('');
  useEffect(() => setAliases((settings?.ownerAliases ?? []).join(', ')), [settings]);
  return (
    <div className="space-y-4">
      <h1 className="page-title">내 프로필</h1>
      <Card>
        <CardHeader title="기본 정보" />
        <div className="space-y-3">
          <Field label="이메일" htmlFor="em">
            <Input id="em" value={user?.email ?? ''} disabled />
          </Field>
          <Field label="이름" htmlFor="nm">
            <Input id="nm" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            onClick={async () => {
              try {
                await api.patch('/api/me', { name });
                await refresh();
                toast('저장했어요');
              } catch (e) {
                toast(errorMessage(e), 'error');
              }
            }}
          >
            저장
          </Button>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="내 계좌 간 이체 인식"
          desc="이체 상대방 이름이 아래와 같으면 '내 계좌로 옮긴 돈'으로 보고 수입·지출에서 제외해요."
        />
        <Field
          label="다른 표기 이름 (쉼표로 구분, 최대 5개)"
          htmlFor="al"
          hint={`회원 이름(${user?.name})은 자동 포함돼요. 예: 영문 이름, 개명 전 이름`}
        >
          <Input
            id="al"
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            placeholder="HONG GILDONG"
          />
        </Field>
        <Button
          className="mt-3"
          variant="secondary"
          onClick={async () => {
            try {
              await api.patch('/api/settings', {
                ownerAliases: aliases
                  .split(',')
                  .map((s) => s.trim())
                  .filter((s) => s.length >= 2)
                  .slice(0, 5),
              });
              reload();
              toast('저장했어요');
            } catch (e) {
              toast(errorMessage(e), 'error');
            }
          }}
        >
          저장
        </Button>
      </Card>
    </div>
  );
}
