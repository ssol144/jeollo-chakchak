import { useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatKRW, formatKstDateTime, type ConnectionDTO } from '@jeollo/shared';
import { api, ApiError, errorMessage } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import { Badge, Button, Card, Empty, Notice, Screen, s } from '../../src/components/ui';
import { t } from '../../src/theme';

interface Inst {
  mode: 'MOCK' | 'LIVE';
  notice: string;
  institutions: Array<{ code: string; name: string; type: string }>;
}
const STATUS: Record<string, [string, 'green' | 'red' | 'yellow' | 'gray']> = {
  CONNECTED: ['연결됨', 'green'],
  SYNCING: ['동기화 중', 'yellow'],
  ERROR: ['오류', 'red'],
  EXPIRED: ['재연결 필요', 'red'],
  DISCONNECTED: ['인증 대기', 'gray'],
};

export default function Connections() {
  const { data: inst } = useApi<Inst>('/api/connections/institutions');
  const { data, reload } = useApi<ConnectionDTO[]>('/api/connections');
  const [picking, setPicking] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const showFailure = (e: unknown) => {
    const guide = e instanceof ApiError ? e.guideId : undefined;
    Alert.alert('연동 실패', errorMessage(e), [
      { text: '닫기' },
      ...(guide
        ? [
            {
              text: '해결 방법 보기',
              onPress: () =>
                router.push({ pathname: '/settings/troubleshooting', params: { guide } }),
            },
          ]
        : []),
    ]);
  };

  async function connect() {
    setBusy('new');
    try {
      const r = await api.post<{
        kind: string;
        url?: string;
        sync?: { ok: boolean; added: number; message?: string };
      }>('/api/connections', { institutionCode: code, consent: true });
      if (r.kind === 'REDIRECT' && r.url)
        await Linking.openURL(r.url); // 금융결제원 인증 화면 (본인이 직접 인증)
      else
        Alert.alert(
          r.sync?.ok ? '연결 완료' : '동기화 실패',
          r.sync?.ok ? `${r.sync.added}건을 가져왔어요.` : r.sync?.message,
        );
      setPicking(false);
      reload();
    } catch (e) {
      showFailure(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen onRefresh={reload}>
      {inst && (
        <Notice
          tone={inst.mode === 'MOCK' ? 'warning' : 'info'}
          title={inst.mode === 'MOCK' ? 'Mock(모의) 모드' : '오픈뱅킹'}
        >
          {inst.notice}
        </Notice>
      )}
      <Notice>
        은행·카드 비밀번호는 절대 받지 않아요. 연결할 수 없는 금융기관은 엑셀 가져오기를 이용하세요.
      </Notice>
      {(data ?? []).length ? (
        data!.map((c) => (
          <Card key={c.id}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontWeight: '800', fontSize: 16 }}>
                {c.institutionName}
                {c.isMock ? ' (Mock)' : ''}
              </Text>
              <Badge text={STATUS[c.status][0]} tone={STATUS[c.status][1]} />
            </View>
            <Text style={s.sub}>
              마지막 동기화 {c.lastSyncedAt ? formatKstDateTime(c.lastSyncedAt) : '-'}
            </Text>
            {c.lastErrorMessage && (
              <Pressable
                onPress={() =>
                  c.guideId &&
                  router.push({
                    pathname: '/settings/troubleshooting',
                    params: { guide: c.guideId },
                  })
                }
              >
                <Notice tone="error" title={c.lastErrorMessage}>
                  원인과 해결 방법 보기 ›
                </Notice>
              </Pressable>
            )}
            {c.accounts.map((a) => (
              <Text key={a.id} style={{ color: t.text }}>
                {a.name} · {a.maskedNumber} · {formatKRW(a.balance)}
              </Text>
            ))}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Button
                  small
                  title="동기화"
                  variant="secondary"
                  loading={busy === c.id}
                  onPress={async () => {
                    setBusy(c.id);
                    try {
                      const r = await api.post<{
                        sync: { ok: boolean; added: number; message?: string };
                      }>(`/api/connections/${c.id}/sync`);
                      Alert.alert(
                        r.sync.ok ? '동기화 완료' : '동기화 실패',
                        r.sync.ok ? `새 거래 ${r.sync.added}건` : r.sync.message,
                      );
                    } catch (e) {
                      showFailure(e);
                    } finally {
                      setBusy(null);
                      reload();
                    }
                  }}
                />
              </View>
              {(c.status === 'EXPIRED' || c.status === 'ERROR') && (
                <View style={{ flex: 1 }}>
                  <Button
                    small
                    title="다시 연결"
                    onPress={async () => {
                      try {
                        await api.post(`/api/connections/${c.id}/reconnect`);
                      } catch (e) {
                        showFailure(e);
                      }
                      reload();
                    }}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Button
                  small
                  title="연동 해제"
                  variant="outline"
                  onPress={() =>
                    Alert.alert(
                      '연동 해제',
                      '연동을 해제하면 금융 토큰이 즉시 삭제돼요. 가져온 거래는 유지됩니다.',
                      [
                        { text: '취소' },
                        {
                          text: '해제',
                          style: 'destructive',
                          onPress: async () => {
                            await api.del(`/api/connections/${c.id}`);
                            reload();
                          },
                        },
                      ],
                    )
                  }
                />
              </View>
            </View>
          </Card>
        ))
      ) : (
        <Card>
          <Empty title="연결된 금융기관이 없어요" />
        </Card>
      )}
      {picking ? (
        <Card title="금융기관 선택">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(inst?.institutions ?? [])
              .filter((i) => !data?.some((c) => c.institutionCode === i.code))
              .map((i) => (
                <Pressable
                  key={i.code}
                  onPress={() => setCode(i.code)}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: code === i.code ? t.brand : t.border,
                    backgroundColor: code === i.code ? t.brandSoft : '#fff',
                  }}
                >
                  <Text style={{ fontWeight: '600' }}>{i.name}</Text>
                </Pressable>
              ))}
          </View>
          <Text style={s.sub}>
            연결하기를 누르면 선택한 금융기관의 계좌·카드 목록, 잔액, 거래내역 조회에 동의하는
            것으로 처리돼요. 연동 해제로 언제든 철회할 수 있어요.
          </Text>
          <Button
            title="동의하고 연결하기"
            disabled={!code}
            loading={busy === 'new'}
            onPress={connect}
          />
        </Card>
      ) : (
        <Button title="+ 은행·카드 연결" onPress={() => setPicking(true)} />
      )}
    </Screen>
  );
}
