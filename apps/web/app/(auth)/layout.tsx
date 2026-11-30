import { Logo } from '@/components/logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-brand-50 to-ink-50 px-4 py-10">
      <div className="mb-6 text-center">
        <Logo size={40} />
        <p className="mt-3 text-[15px] font-semibold text-brand-800">돈 관리, 이제 절로착착!</p>
      </div>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-card">{children}</div>
    </div>
  );
}
