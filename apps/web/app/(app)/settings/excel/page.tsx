'use client';
import { useState } from 'react';
import { Upload, Download } from 'lucide-react';
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_LABELS,
  formatKRW,
  formatKstDateTime,
  getGuide,
  monthKey,
  monthRange,
  shiftMonth,
  type AccountDTO,
  type CategoryDTO,
  type ImportPreviewDTO,
  type ImportUploadDTO,
} from '@jeollo/shared';
import { api, errorMessage, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Switch } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { GuideCard } from '@/components/guide-card';
import { cn } from '@/lib/utils';

const STEPS = ['파일 선택', '열 매핑', '미리보기·검증', '완료'];
const STATUS_BADGE = {
  OK: ['가져오기', 'green'],
  DUPLICATE: ['중복', 'yellow'],
  ERROR: ['오류', 'red'],
  SELF_TRANSFER: ['내 계좌 이체', 'gray'],
} as const;

export default function ExcelPage() {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState<ImportUploadDTO | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [positiveAs, setPositiveAs] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [accountId, setAccountId] = useState('');
  const [preview, setPreview] = useState<ImportPreviewDTO | null>(null);
  const [skipDup, setSkipDup] = useState(true);
  const [mappingName, setMappingName] = useState('');
  const [error, setError] = useState<{ message: string; guideId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    importedRows: number;
    duplicateRows: number;
    errorRows: number;
    skippedSelfTransfers: number;
  } | null>(null);
  const { data: accounts } = useApi<AccountDTO[]>('/api/accounts');
  const { data: history, reload: reloadHistory } = useApi<
    Array<{
      id: string;
      fileName: string;
      status: string;
      importedRows: number;
      createdAt: string;
      errorMessage: string | null;
    }>
  >('/api/imports');

  const fail = (e: unknown) =>
    setError({ message: errorMessage(e), guideId: e instanceof ApiError ? e.guideId : undefined });
  const reset = () => {
    setStep(0);
    setFile(null);
    setJob(null);
    setPreview(null);
    setResult(null);
    setError(null);
  };

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await api.upload<ImportUploadDTO>('/api/imports', form);
      setJob(r);
      setMapping(r.suggestedMapping);
      setMappingName(r.savedMappingName ?? '');
      setStep(1);
    } catch (e) {
      fail(e);
      reloadHistory();
    } finally {
      setBusy(false);
    }
  }

  async function runPreview() {
    if (!job) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<ImportPreviewDTO>(`/api/imports/${job.jobId}/preview`, {
        mapping,
        options: { positiveAmountAs: positiveAs },
        accountId: accountId || null,
      });
      if (r.mappingErrors.length) {
        setError({ message: r.mappingErrors.join(' '), guideId: 'excel-required' });
        return;
      }
      setPreview(r);
      setStep(2);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!job) return;
    setBusy(true);
    try {
      const r = await api.post<typeof result>(`/api/imports/${job.jobId}/commit`, {
        mapping,
        options: { positiveAmountAs: positiveAs },
        accountId: accountId || null,
        skipDuplicates: skipDup,
        saveMappingName: mappingName || null,
      });
      setResult(r);
      setStep(3);
      reloadHistory();
      toast('가져오기를 완료했어요');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const guide = error?.guideId ? getGuide(error.guideId) : undefined;

  return (
    <div className="space-y-4">
      <h1 className="page-title">엑셀 연동</h1>
      <Card>
        <CardHeader
          title="거래내역 가져오기"
          desc="은행·카드사에서 내려받은 XLSX, XLS, CSV 파일 (최대 5MB, 5,000행)"
        />
        <ol className="mb-4 flex gap-1 text-[12px]" aria-label="진행 단계">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className={cn(
                'flex-1 rounded-lg px-2 py-1.5 text-center font-semibold',
                i === step
                  ? 'bg-brand-700 text-white'
                  : i < step
                    ? 'bg-brand-50 text-brand-800'
                    : 'bg-ink-100 text-ink-500',
              )}
            >
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        {error && (
          <Alert tone="error" className="mb-3" title="문제가 있어요">
            {error.message}
          </Alert>
        )}
        {guide && (
          <div className="mb-3">
            <GuideCard
              guide={guide}
              defaultOpen
              actions={
                <Button size="sm" variant="outline" onClick={reset}>
                  파일 다시 올리기
                </Button>
              }
            />
          </div>
        )}

        {step === 0 && (
          <div className="space-y-3">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 p-8 text-center hover:border-brand-400">
              <Upload className="h-8 w-8 text-brand-600" />
              <span className="font-semibold">{file ? file.name : '파일을 선택하세요'}</span>
              <span className="text-[12px] text-ink-500">
                은행마다 양식이 달라도 열을 자동으로 찾아요
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
                data-testid="import-file"
              />
            </label>
            <Button className="w-full" size="lg" disabled={!file} loading={busy} onClick={upload}>
              업로드
            </Button>
          </div>
        )}

        {step === 1 && job && (
          <div className="space-y-4">
            <Alert tone="success">
              {job.fileName} · {job.fileType} · {job.totalRows}행{' '}
              {job.savedMappingName
                ? `· 저장된 매핑 '${job.savedMappingName}' 자동 적용`
                : '· 열을 자동으로 인식했어요. 확인해 주세요.'}
            </Alert>
            <div className="overflow-x-auto rounded-xl border border-ink-100">
              <table className="w-full min-w-[480px] text-[12px]">
                <thead className="bg-ink-50">
                  <tr>
                    {job.headers.map((h, i) => (
                      <th key={i} className="px-2 py-1.5 text-left font-semibold">
                        {h || `열 ${i + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {job.sampleRows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-t border-ink-100">
                      {job.headers.map((_, j) => (
                        <td key={j} className="max-w-[140px] truncate px-2 py-1.5">
                          {r[j]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {IMPORT_FIELDS.map((f) => (
                <Field
                  key={f}
                  label={`${IMPORT_FIELD_LABELS[f]}${f === 'datetime' ? ' *' : ''}`}
                  htmlFor={`m-${f}`}
                >
                  <Select
                    id={`m-${f}`}
                    value={mapping[f] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      const next = { ...mapping };
                      if (v === '') delete next[f];
                      else next[f] = Number(v);
                      setMapping(next);
                    }}
                  >
                    <option value="">사용 안 함</option>
                    {job.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `열 ${i + 1}`}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
            <p className="text-[12px] text-ink-500">
              * 금액은 &apos;입금액/출금액&apos; 또는 &apos;거래금액&apos; 중 하나 이상 지정해야
              해요.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="부호 없는 금액은" htmlFor="pa" hint="카드 명세서는 보통 '지출'">
                <Select
                  id="pa"
                  value={positiveAs}
                  onChange={(e) => setPositiveAs(e.target.value as 'EXPENSE' | 'INCOME')}
                >
                  <option value="EXPENSE">지출로 처리</option>
                  <option value="INCOME">수입으로 처리</option>
                </Select>
              </Field>
              <Field
                label="이 파일의 계좌/카드 (선택)"
                htmlFor="acc"
                hint="지정하면 내 계좌 간 이체를 더 정확히 찾아요"
              >
                <Select id="acc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">지정 안 함</option>
                  {(accounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={reset}>
                처음으로
              </Button>
              <Button className="flex-1" loading={busy} onClick={runPreview}>
                미리보기
              </Button>
            </div>
          </div>
        )}

        {step === 2 && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-2 text-center text-[13px]">
              {[
                ['가져올 거래', preview.summary.ok, 'text-brand-700'],
                ['중복', preview.summary.duplicate, 'text-amber-700'],
                ['오류', preview.summary.error, 'text-danger'],
                ['내 계좌 이체', preview.summary.selfTransfer, 'text-ink-600'],
              ].map(([l, v, c]) => (
                <div key={l as string} className="rounded-xl bg-ink-50 p-2">
                  <p className="text-ink-500">{l}</p>
                  <p className={cn('num text-lg font-extrabold', c as string)}>{v}</p>
                </div>
              ))}
            </div>
            {preview.summary.error > 0 && (
              <Alert tone="warning">
                오류 행은 가져오지 않아요. 날짜·금액 열 지정이 맞는지 확인하세요. (합계 행 등은
                오류로 표시되는 것이 정상입니다)
              </Alert>
            )}
            <div className="max-h-[420px] overflow-auto rounded-xl border border-ink-100">
              <table className="w-full min-w-[560px] text-[12px]">
                <thead className="sticky top-0 bg-ink-50">
                  <tr>
                    <th className="px-2 py-1.5 text-left">행</th>
                    <th className="text-left">상태</th>
                    <th className="text-left">일시</th>
                    <th className="text-left">거래처</th>
                    <th className="text-left">카테고리</th>
                    <th className="px-2 text-right">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber} className="border-t border-ink-100 align-top">
                      <td className="px-2 py-1.5 text-ink-500">{r.rowNumber}</td>
                      <td>
                        <Badge tone={STATUS_BADGE[r.status][1]}>{STATUS_BADGE[r.status][0]}</Badge>
                      </td>
                      <td>{r.occurredAt ? formatKstDateTime(r.occurredAt) : '-'}</td>
                      <td className="max-w-[160px]">
                        {r.merchant ?? '-'}
                        {r.errors.length > 0 && (
                          <span className="block text-danger">{r.errors.join(' ')}</span>
                        )}
                      </td>
                      <td>{r.categoryName ?? '-'}</td>
                      <td
                        className={cn(
                          'num px-2 text-right font-semibold',
                          r.type === 'INCOME' && 'text-income',
                        )}
                      >
                        {r.amount
                          ? `${r.type === 'INCOME' ? '+' : '-'}${formatKRW(r.amount)}`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="flex items-center justify-between text-[14px] font-semibold">
              중복 거래는 건너뛰기
              <Switch label="중복 건너뛰기" checked={skipDup} onChange={setSkipDup} />
            </label>
            <Field
              label="이 열 매핑 저장 (선택)"
              htmlFor="mn"
              hint="같은 양식 파일을 올리면 자동으로 적용돼요"
            >
              <Input
                id="mn"
                value={mappingName}
                onChange={(e) => setMappingName(e.target.value)}
                placeholder="예: 국민은행 입출금"
              />
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                매핑 수정
              </Button>
              <Button
                className="flex-1"
                loading={busy}
                onClick={commit}
                disabled={preview.summary.ok + (skipDup ? 0 : preview.summary.duplicate) === 0}
              >
                {preview.summary.ok}건 가져오기
              </Button>
            </div>
          </div>
        )}

        {step === 3 && result && (
          <div className="space-y-3">
            <Alert tone="success" title="가져오기 완료">
              {result.importedRows}건을 등록했어요. 중복 {result.duplicateRows}건, 오류{' '}
              {result.errorRows}건
              {result.skippedSelfTransfers
                ? `, 내 계좌 간 이체 ${result.skippedSelfTransfers}건은 기록하지 않았어요`
                : ''}
              .
            </Alert>
            <Button onClick={reset}>다른 파일 가져오기</Button>
          </div>
        )}
      </Card>

      <ExportCard />

      {history && history.length > 0 && (
        <Card>
          <CardHeader title="가져오기 기록" />
          <ul className="space-y-1.5 text-[13px]">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between gap-2">
                <span className="truncate">{h.fileName}</span>
                <span className="shrink-0 text-ink-500">
                  {h.status === 'COMPLETED'
                    ? `${h.importedRows}건 완료`
                    : h.status === 'FAILED'
                      ? `실패 (${h.errorMessage})`
                      : '진행 중'}{' '}
                  · {formatKstDateTime(h.createdAt).slice(5)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function ExportCard() {
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const { data: accounts } = useApi<AccountDTO[]>('/api/accounts');
  const now = monthKey(new Date());
  const [from, setFrom] = useState(shiftMonth(now, -2));
  const [to, setTo] = useState(now);
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const q = new URLSearchParams({
    format,
    from: monthRange(from).start.toISOString(),
    to: monthRange(to < from ? from : to).end.toISOString(),
    ...(categoryId ? { categoryId } : {}),
    ...(accountId ? { accountId } : {}),
  });
  return (
    <Card>
      <CardHeader title="거래내역 내보내기" desc="기간별·카테고리별·계좌별로 내려받기" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="시작 월" htmlFor="ef">
          <Input id="ef" type="month" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="종료 월" htmlFor="et">
          <Input id="et" type="month" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="카테고리" htmlFor="ec">
          <Select id="ec" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">전체</option>
            {(cats ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="계좌/카드" htmlFor="ea">
          <Select id="ea" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">전체</option>
            {(accounts ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="형식" htmlFor="efm">
          <Select
            id="efm"
            value={format}
            onChange={(e) => setFormat(e.target.value as 'xlsx' | 'csv')}
          >
            <option value="xlsx">Excel (XLSX)</option>
            <option value="csv">CSV (UTF-8)</option>
          </Select>
        </Field>
      </div>
      <a href={`/api/exports/transactions?${q}`} className="mt-4 block">
        <Button className="w-full">
          <Download className="h-4 w-4" /> 내려받기
        </Button>
      </a>
    </Card>
  );
}
