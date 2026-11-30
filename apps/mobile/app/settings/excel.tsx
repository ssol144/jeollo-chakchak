import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_LABELS,
  formatKRW,
  monthKey,
  monthRange,
  shiftMonth,
  type ImportPreviewDTO,
  type ImportUploadDTO,
} from '@jeollo/shared';
import { api, ApiError, errorMessage } from '../../src/lib/api';
import { downloadAndShare, pickFile } from '../../src/lib/files';
import { Button, Card, Notice, Screen, Segmented, Toggle, s } from '../../src/components/ui';
import { t } from '../../src/theme';

export default function Excel() {
  const [job, setJob] = useState<ImportUploadDTO | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [editField, setEditField] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewDTO | null>(null);
  const [skipDup, setSkipDup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState<'1' | '3' | '12'>('3');

  const fail = (e: unknown) => {
    const guide = e instanceof ApiError ? e.guideId : undefined;
    Alert.alert('가져오기 실패', errorMessage(e), [
      { text: '닫기' },
      ...(guide
        ? [
            {
              text: '해결 방법',
              onPress: () =>
                router.push({ pathname: '/settings/troubleshooting', params: { guide } }),
            },
          ]
        : []),
    ]);
  };

  async function upload() {
    const f = await pickFile([
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'text/comma-separated-values',
      '*/*',
    ]);
    if (!f) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', {
        uri: f.uri,
        name: f.name,
        type: f.mimeType ?? 'application/octet-stream',
      } as unknown as Blob);
      const r = await api.upload<ImportUploadDTO>('/api/imports', form);
      setJob(r);
      setMapping(r.suggestedMapping);
      setPreview(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Card title="엑셀·CSV 가져오기">
        <Text style={s.sub}>
          은행·카드사 앱/홈페이지에서 내려받은 XLSX, XLS, CSV (5MB, 5,000행 이하)
        </Text>
        {!job ? (
          <Button title="파일 선택" loading={busy} onPress={upload} />
        ) : (
          <>
            <Notice tone="success">{`${job.fileName} · ${job.totalRows}행 · 열 자동 인식 완료`}</Notice>
            <Text style={s.label}>열 매핑 (눌러서 변경)</Text>
            {IMPORT_FIELDS.map((f) => (
              <View key={f}>
                <Pressable
                  onPress={() => setEditField(editField === f ? null : f)}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: 6,
                  }}
                >
                  <Text style={{ fontWeight: '600' }}>{IMPORT_FIELD_LABELS[f]}</Text>
                  <Text style={{ color: mapping[f] === undefined ? t.sub : t.brand }}>
                    {mapping[f] === undefined
                      ? '사용 안 함'
                      : job.headers[mapping[f]] || `열 ${mapping[f] + 1}`}{' '}
                    ›
                  </Text>
                </Pressable>
                {editField === f && (
                  <View
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 8 }}
                  >
                    {['사용 안 함', ...job.headers].map((h, i) => (
                      <Pressable
                        key={i}
                        onPress={() => {
                          const m = { ...mapping };
                          if (i === 0) delete m[f];
                          else m[f] = i - 1;
                          setMapping(m);
                          setEditField(null);
                          setPreview(null);
                        }}
                        style={{
                          padding: 6,
                          borderWidth: 1,
                          borderColor: t.border,
                          borderRadius: 8,
                        }}
                      >
                        <Text style={{ fontSize: 12 }}>{h || `열 ${i}`}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            ))}
            <Button
              title="미리보기"
              variant="secondary"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  const r = await api.post<ImportPreviewDTO>(`/api/imports/${job.jobId}/preview`, {
                    mapping,
                  });
                  if (r.mappingErrors.length)
                    Alert.alert('열 매핑 확인', r.mappingErrors.join('\n'));
                  else setPreview(r);
                } catch (e) {
                  fail(e);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </>
        )}
      </Card>
      {preview && job && (
        <Card title="미리보기·검증">
          <Text>
            가져올 거래 {preview.summary.ok} · 중복 {preview.summary.duplicate} · 오류{' '}
            {preview.summary.error} · 내 계좌 이체 {preview.summary.selfTransfer}
          </Text>
          {preview.rows.slice(0, 30).map((r) => (
            <View
              key={r.rowNumber}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 4,
                borderBottomWidth: 1,
                borderBottomColor: '#F1F3F5',
              }}
            >
              <Text
                style={{ flex: 1, fontSize: 12, color: r.status === 'ERROR' ? t.danger : t.text }}
                numberOfLines={2}
              >
                {r.rowNumber}행{' '}
                {r.status === 'OK'
                  ? ''
                  : `[${r.status === 'DUPLICATE' ? '중복' : r.status === 'ERROR' ? '오류' : '이체'}] `}
                {r.merchant ?? r.errors.join(' ')}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '700' }}>
                {r.amount ? formatKRW(r.amount) : '-'}
              </Text>
            </View>
          ))}
          {preview.rows.length > 30 && <Text style={s.sub}>외 {preview.rows.length - 30}행</Text>}
          <Toggle label="중복 거래 건너뛰기" value={skipDup} onChange={setSkipDup} />
          <Button
            title={`${preview.summary.ok}건 가져오기`}
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                const r = await api.post<{
                  importedRows: number;
                  duplicateRows: number;
                  errorRows: number;
                }>(`/api/imports/${job.jobId}/commit`, { mapping, skipDuplicates: skipDup });
                Alert.alert(
                  '가져오기 완료',
                  `${r.importedRows}건 등록 · 중복 ${r.duplicateRows} · 오류 ${r.errorRows}`,
                );
                setJob(null);
                setPreview(null);
              } catch (e) {
                fail(e);
              } finally {
                setBusy(false);
              }
            }}
          />
        </Card>
      )}
      <Card title="거래내역 내보내기">
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: '1', label: '이번 달' },
            { value: '3', label: '최근 3개월' },
            { value: '12', label: '최근 1년' },
          ]}
        />
        {(['xlsx', 'csv'] as const).map((fmt) => (
          <Button
            key={fmt}
            title={fmt === 'xlsx' ? 'Excel 파일로 공유' : 'CSV 파일로 공유'}
            variant={fmt === 'xlsx' ? 'primary' : 'outline'}
            onPress={async () => {
              const now = monthKey(new Date());
              const q = `format=${fmt}&from=${encodeURIComponent(monthRange(shiftMonth(now, -(Number(range) - 1))).start.toISOString())}&to=${encodeURIComponent(monthRange(now).end.toISOString())}`;
              try {
                await downloadAndShare(
                  `/api/exports/transactions?${q}`,
                  `jeollo-${now}.${fmt}`,
                  fmt === 'xlsx'
                    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    : 'text/csv',
                );
              } catch (e) {
                Alert.alert('내보내기 실패', errorMessage(e));
              }
            }}
          />
        ))}
      </Card>
    </Screen>
  );
}
