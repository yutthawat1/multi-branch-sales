'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BarChart3, Table2, FileSpreadsheet, LogOut } from 'lucide-react';

type Profile = {
  full_name: string;
  role: 'admin' | 'fc' | 'user';
  position: string;
  branch_code: string | null;
};

export default function Navbar({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <nav className="bg-white border-b sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 sm:gap-6">
          <span className="font-bold text-slate-800 text-lg">SalesDaily</span>

          <Link
            href="/"
            className={`flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg ${
              pathname === '/' ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Table2 className="w-4 h-4" /> หน้าหลัก
          </Link>

          <Link
            href="/charts"
            className={`flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg ${
              pathname === '/charts' ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> กราฟยอดขาย
          </Link>

          {(profile.role === 'admin' || profile.role === 'fc') &&
            process.env.NEXT_PUBLIC_GOOGLE_SHEET_URL && (
              <a
                href={process.env.NEXT_PUBLIC_GOOGLE_SHEET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-4 h-4" /> Google Sheet
              </a>
            )}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-sm font-medium text-slate-800">{profile.full_name}</div>
            <div className="text-xs text-slate-500">
              {profile.position} {profile.branch_code ? `• สาขา ${profile.branch_code}` : ''}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
            title="ออกจากระบบ"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}