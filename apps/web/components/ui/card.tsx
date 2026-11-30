import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl bg-white p-5 shadow-card', className)} {...p} />;
}
export function CardHeader({
  className,
  title,
  action,
  desc,
}: {
  className?: string;
  title: React.ReactNode;
  action?: React.ReactNode;
  desc?: React.ReactNode;
}) {
  return (
    <div className={cn('mb-3 flex items-start justify-between gap-2', className)}>
      <div>
        <h2 className="section-title">{title}</h2>
        {desc && <p className="mt-0.5 text-[13px] text-ink-500">{desc}</p>}
      </div>
      {action}
    </div>
  );
}
