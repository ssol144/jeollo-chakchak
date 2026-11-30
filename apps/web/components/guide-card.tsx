'use client';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { GUIDE_ACTION_LABEL, type TroubleshootingGuide } from '@jeollo/shared';
import { cn } from '@/lib/utils';

/** 연동 문제 해결 안내 카드 - 원인 / 필요한 권한 / 해결 단계 / 기기별 경로 / 대체 방법 */
export function GuideCard({
  guide,
  defaultOpen,
  status,
  actions,
}: {
  guide: TroubleshootingGuide;
  defaultOpen?: boolean;
  status?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <section id={guide.id} className="scroll-mt-20 rounded-2xl border border-ink-100 bg-white">
      <button
        className="flex w-full items-center justify-between gap-3 p-4 text-left"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span>
          <span className="block font-bold">{guide.title}</span>
          <span className="mt-0.5 block text-[13px] text-ink-500">{guide.summary}</span>
        </span>
        <ChevronDown
          className={cn('h-5 w-5 shrink-0 text-ink-400 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div className="space-y-4 border-t border-ink-100 p-4 text-[14px]">
          {status && (
            <div>
              <h4 className="mb-1 text-[12px] font-bold text-ink-500">현재 상태</h4>
              {status}
            </div>
          )}
          <div>
            <h4 className="mb-1 text-[12px] font-bold text-ink-500">발생 원인</h4>
            <ul className="list-disc space-y-1 pl-5 text-ink-700">
              {guide.causes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          {guide.requiredPermissions.length > 0 && (
            <div>
              <h4 className="mb-1 text-[12px] font-bold text-ink-500">필요한 권한</h4>
              <ul className="list-disc space-y-1 pl-5 text-ink-700">
                {guide.requiredPermissions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h4 className="mb-1 text-[12px] font-bold text-ink-500">해결 방법</h4>
            <ol className="space-y-2">
              {guide.steps.map((s, i) => (
                <li key={s} className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="text-ink-800">{s}</span>
                </li>
              ))}
            </ol>
          </div>
          {guide.variants && (
            <div className="space-y-2">
              <h4 className="text-[12px] font-bold text-ink-500">
                기기별 설정 경로{' '}
                <span className="font-normal">(OS 버전에 따라 메뉴 이름이 다를 수 있어요)</span>
              </h4>
              {guide.variants.map((v) => (
                <div key={v.label} className="rounded-xl bg-ink-50 p-3">
                  <p className="text-[13px] font-bold">{v.label}</p>
                  <ul className="mt-1 space-y-0.5 text-[13px] text-ink-700">
                    {v.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {guide.alternatives && (
            <div>
              <h4 className="mb-1 text-[12px] font-bold text-ink-500">다른 방법</h4>
              <ul className="list-disc space-y-1 pl-5 text-ink-700">
                {guide.alternatives.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">{actions}</div>
          <p className="text-[12px] text-ink-400">
            이 화면에서 지원하는 조치: {guide.actions.map((a) => GUIDE_ACTION_LABEL[a]).join(', ')}
          </p>
        </div>
      )}
    </section>
  );
}
