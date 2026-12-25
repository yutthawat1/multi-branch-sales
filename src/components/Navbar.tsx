'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  BarChart3,
  Table2,
  FileSpreadsheet,
  LogOut,
  ExternalLink,
  Store,
  Menu,
  X,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';

type Profile = {
  full_name: string;
  role: 'admin' | 'fc' | 'user';
  position: string;
  branch_code: string | null;
};

const ROLE_STYLES: Record<
  Profile['role'],
  { avatar: string; badge: string; label?: string }
> = {
  admin: {
    avatar: 'bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-indigo-500/25',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  fc: {
    avatar: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/25',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  user: {
    avatar: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-blue-500/25',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export default function Navbar({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const sheetUrl = process.env.NEXT_PUBLIC_GOOGLE_SHEET_URL;
  const canViewSheet = (profile.role === 'admin' || profile.role === 'fc') && Boolean(sheetUrl);
  const roleStyle = ROLE_STYLES[profile.role];
  const initial = (profile.full_name?.trim().charAt(0) || 'U').toUpperCase();

  async function handleLogout() {
    setLoggingOut(true);
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const navItems = [
    { href: '/', label: 'หน้าหลัก', icon: Table2, active: pathname === '/' },
    {
      href: '/charts',
      label: 'กราฟยอดขาย',
      icon: BarChart3,
      active: pathname.startsWith('/charts'),
    },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-xs text-black">
      {/* เส้นไล่เฉดด้านบนคุมโทนเดียวกับ SalesDashboard */}
      <div className="h-1 bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* ด้านซ้าย: โลโก้ + เมนูนำทาง */}
        <div className="flex items-center gap-4 lg:gap-6 min-w-0">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-500/25 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <div className="font-extrabold text-slate-900 text-base tracking-tight">
                SalesDaily
              </div>
              <div className="text-[11px] text-slate-500 font-medium hidden sm:block">
                ระบบยอดขายรายวัน
              </div>
            </div>
          </Link>

          {/* เมนูหลัก (Desktop) */}
          <nav className="hidden md:flex items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 text-sm font-semibold px-3.5 py-1.5 rounded-lg transition-all ${
                    item.active
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/20'
                      : 'text-slate-600 hover:text-black hover:bg-white/80'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* ปุ่มลิงก์ Google Sheet (เฉพาะ Admin / FC) */}
          {canViewSheet && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 text-sm font-semibold px-3.5 py-1.5 rounded-xl text-emerald-700 bg-emerald-50 border border-emerald-200/80 hover:bg-emerald-100 hover:border-emerald-300 transition-all shadow-2xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Google Sheet</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
          )}
        </div>

        {/* ด้านขวา: ข้อมูลผู้ใช้ + ปุ่มออกจากระบบ */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2.5">
            <div className="text-right leading-tight">
              <div className="text-sm font-semibold text-slate-900 max-w-44 truncate">
                {profile.full_name}
              </div>
              <div className="flex items-center justify-end gap-1.5 mt-0.5">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${roleStyle.badge}`}
                >
                  {profile.role === 'admin' && <ShieldCheck className="w-3 h-3" />}
                  {profile.position}
                </span>
                {profile.branch_code && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                    <Store className="w-3 h-3 text-slate-500" />
                    {profile.branch_code}
                  </span>
                )}
              </div>
            </div>

            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shadow-sm shrink-0 ${roleStyle.avatar}`}
              title={profile.full_name}
            >
              {initial}
            </div>
          </div>

          <div className="hidden sm:block h-7 w-px bg-slate-200" />

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-all cursor-pointer disabled:opacity-50"
            title="ออกจากระบบ"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden lg:inline">{loggingOut ? 'กำลังออก...' : 'ออกจากระบบ'}</span>
          </button>

          {/* ปุ่มเปิดเมนูบนมือถือ */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* เมนูดรอปดาวน์สำหรับหน้าจอมือถือ */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200/80 bg-white px-4 py-4 space-y-3 shadow-lg">
          {/* การ์ดผู้ใช้บนมือถือ */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shadow-sm shrink-0 ${roleStyle.avatar}`}
            >
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 truncate">{profile.full_name}</div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${roleStyle.badge}`}
                >
                  {profile.role === 'admin' && <ShieldCheck className="w-3 h-3" />}
                  {profile.position}
                </span>
                {profile.branch_code && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                    <Store className="w-3 h-3 text-slate-500" />
                    สาขา {profile.branch_code}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 text-sm font-semibold px-3.5 py-2.5 rounded-xl transition-all ${
                    item.active
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}

            {canViewSheet && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between text-sm font-semibold px-3.5 py-2.5 rounded-xl text-emerald-700 bg-emerald-50 border border-emerald-200/80 hover:bg-emerald-100 transition-all"
              >
                <span className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-4 h-4" />
                  เปิด Google Sheet
                </span>
                <ExternalLink className="w-4 h-4 opacity-70" />
              </a>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-red-600 bg-red-50 border border-red-200/80 rounded-xl hover:bg-red-100 transition-all cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              {loggingOut ? 'กำลังออกจากระบบ...' : 'ออกจากระบบ'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}