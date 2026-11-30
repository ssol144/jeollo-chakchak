'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, Home, List, PieChart, Settings, Target, Wallet, Repeat } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from './logo';
import { useApi } from '@/lib/hooks';
import type { NotificationDTO } from '@jeollo/shared';

const NAV = [
  { href: '/', label: '홈', icon: Home },
  { href: '/transactions', label: '내역', icon: List },
  { href: '/stats', label: '통계', icon: PieChart },
  { href: '/budget', label: '예산', icon: Target },
  { href: '/settings', label: '설정', icon: Settings },
];
const EXTRA = [
  { href: '/assets', label: '자산·부채', icon: Wallet },
  { href: '/recurring', label: '정기지출·구독', icon: Repeat },
];

function active(path: string, href: string) {
  return href === '/' ? path === '/' : path.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data: notes } = useApi<NotificationDTO[]>('/api/notifications', { p: path });
  const unread = notes?.filter((n) => !n.readAt).length ?? 0;
  return (
    <div className="min-h-dvh md:flex">
      {/* PC 사이드바 */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-ink-100 bg-white px-4 py-6 md:flex">
        <Link href="/" className="px-2">
          <Logo />
        </Link>
        <nav className="mt-8 flex flex-col gap-1" aria-label="주 메뉴">
          {[...NAV, ...EXTRA].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold',
                active(path, href) ? 'bg-brand-50 text-brand-800' : 'text-ink-600 hover:bg-ink-50',
              )}
            >
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto px-3 text-[11px] leading-relaxed text-ink-400">
          돈이 절로 모이고,
          <br />
          지출이 착착 정리되는 가계부
        </p>
      </aside>

      <div className="min-w-0 flex-1">
        {/* 상단 바 */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-ink-100 bg-white/90 px-4 backdrop-blur md:px-8">
          <Link href="/" className="md:hidden">
            <Logo size={24} />
          </Link>
          <span className="hidden md:block" />
          <Link
            href="/notifications"
            className="relative rounded-xl p-2 text-ink-600 hover:bg-ink-100"
            aria-label={`알림 ${unread}개`}
          >
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute right-1 top-1 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 text-white">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Link>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 md:px-8 md:pb-12">
          {children}
        </main>
      </div>

      {/* 모바일 하단 네비게이션 */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink-100 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="하단 메뉴"
      >
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold',
              active(path, href) ? 'text-brand-700' : 'text-ink-400',
            )}
          >
            <Icon className="h-[22px] w-[22px]" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
