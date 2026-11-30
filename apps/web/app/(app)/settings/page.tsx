'use client';
import Link from 'next/link';
import {
  ChevronRight,
  User,
  Landmark,
  MessageSquare,
  BellRing,
  FileSpreadsheet,
  Tags,
  Bell,
  Shield,
  DatabaseBackup,
  LifeBuoy,
  Headset,
  LogOut,
  Wallet,
  Repeat,
  ArchiveRestore,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Card } from '@/components/ui/card';

const MENU = [
  [
    { href: '/settings/profile', label: '내 프로필', icon: User },
    { href: '/assets', label: '자산·부채 관리', icon: Wallet },
    { href: '/recurring', label: '정기 지출·구독 관리', icon: Repeat },
  ],
  [
    { href: '/settings/connections', label: '은행 및 카드 연동', icon: Landmark },
    { href: '/settings/sms', label: '문자 연동', icon: MessageSquare },
    { href: '/settings/notification-capture', label: '알림 연동', icon: BellRing },
    { href: '/settings/excel', label: '엑셀 연동', icon: FileSpreadsheet },
  ],
  [
    { href: '/settings/categories', label: '카테고리 관리', icon: Tags },
    { href: '/settings/notifications', label: '알림 설정', icon: Bell },
    { href: '/settings/security', label: '보안 설정', icon: Shield },
    { href: '/settings/backup', label: '데이터 백업', icon: DatabaseBackup },
    { href: '/settings/backup#restore', label: '데이터 복원', icon: ArchiveRestore },
  ],
  [
    { href: '/settings/troubleshooting', label: '연동 문제 해결 센터', icon: LifeBuoy },
    { href: '/settings/support', label: '고객지원', icon: Headset },
  ],
];

export default function SettingsPage() {
  const { user, logout } = useAuth();
  return (
    <div className="space-y-4">
      <h1 className="page-title">설정</h1>
      <Card className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">
          {user?.name.slice(0, 1)}
        </span>
        <div>
          <p className="font-bold">{user?.name}</p>
          <p className="text-[13px] text-ink-500">{user?.email}</p>
        </div>
      </Card>
      {MENU.map((group, i) => (
        <Card key={i} className="p-2">
          {group.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-ink-50"
            >
              <Icon className="h-5 w-5 text-brand-700" aria-hidden />
              <span className="flex-1 text-[15px] font-semibold">{label}</span>
              <ChevronRight className="h-4 w-4 text-ink-400" />
            </Link>
          ))}
        </Card>
      ))}
      <Card className="p-2">
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-ink-50"
        >
          <LogOut className="h-5 w-5 text-ink-500" />{' '}
          <span className="text-[15px] font-semibold">로그아웃</span>
        </button>
      </Card>
      <p className="text-center text-[12px] text-ink-400">절로착착 v0.1.0</p>
    </div>
  );
}
