'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const POSITIONS = [
  { label: 'FC', value: 'FC' },
  { label: 'ผู้จัดการ', value: 'ผู้จัดการร้าน' },
  { label: 'ผู้ช่วยผู้จัดการ', value: 'ผู้ช่วยผู้จัดการร้าน' },
  { label: 'พนักงาน', value: 'พนักงานธรรมดา' },
];

type Branch = { branch_code: string; name: string | null };

export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchLoadError, setBranchLoadError] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('พนักงานธรรมดา');
  const [branchCode, setBranchCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    async function loadBranches() {
      const { data, error } = await supabase
        .from('branches')
        .select('branch_code, name')
        .eq('is_active', true)
        .order('branch_sort_key', { ascending: true });

      if (error) {
        console.error('Load branches error:', error);
        setBranchLoadError(`โหลดรายชื่อสาขาไม่สำเร็จ: ${error.message}`);
        return;
      }

      if (!data || data.length === 0) {
        setBranchLoadError('ยังไม่มีข้อมูลสาขาในระบบ กรุณาเพิ่มสาขาในตาราง branches บน Supabase ก่อน');
        return;
      }

      setBranchLoadError(null);
      setBranches(data);
    }

    loadBranches();
  }, [supabase]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith('@gmail.com')) {
      setMessage({ type: 'error', text: 'กรุณาใช้บัญชี Gmail (@gmail.com) เท่านั้น' });
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        const { data: profile, error: profileErr } = await supabase
          .from('profiles')
          .select('is_banned')
          .eq('id', data.user.id)
          .single();

        if (profileErr) throw profileErr;

        if (profile?.is_banned) {
          await supabase.auth.signOut();
          throw new Error('บัญชีของคุณถูกระงับการใช้งาน กรุณาติดต่อ Admin');
        }

        router.push('/');
        router.refresh();
      } else {
        if (!fullName.trim()) throw new Error('กรุณากรอกชื่อ-นามสกุลจริง');
        if (position !== 'FC' && !branchCode) throw new Error('กรุณาเลือกเลขสาขา');

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              position,
              branch_code: position === 'FC' ? null : branchCode,
            },
          },
        });
        if (error) throw error;

        // กรณีปิด Confirm Email ไว้ Supabase จะสร้าง Session ให้ทันที
        if (data.session) {
          router.push('/');
          router.refresh();
          return;
        }

        setMessage({
          type: 'success',
          text: 'สมัครสมาชิกสำเร็จ! หากเปิดยืนยันอีเมลไว้ กรุณากดลิงก์ใน Gmail ก่อนเข้าสู่ระบบ',
        });
        setMode('login');
      }
    } catch (err: unknown) {
      console.error('Auth error:', err);
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ';
      setMessage({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-6 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-800">ระบบยอดขายรายวันหลายสาขา</h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'login' ? 'เข้าสู่ระบบด้วย Gmail ของคุณ' : 'ลงทะเบียนผู้ใช้งานใหม่'}
          </p>
        </div>

        {/* สลับโหมด Login / สมัครสมาชิก */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => { setMode('login'); setMessage(null); }}
            className={`py-2 rounded-md text-sm font-medium transition ${
              mode === 'login' ? 'bg-white shadow text-blue-600' : 'text-slate-600'
            }`}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setMessage(null); }}
            className={`py-2 rounded-md text-sm font-medium transition ${
              mode === 'register' ? 'bg-white shadow text-blue-600' : 'text-slate-600'
            }`}
          >
            สมัครสมาชิก
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  ชื่อ - นามสกุลจริง
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="เช่น สมชาย ใจดี"
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  ตำแหน่ง
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {POSITIONS.map((pos) => (
                    <label
                      key={pos.value}
                      className={`flex items-center gap-2 border rounded-lg px-3 py-2 cursor-pointer text-sm ${
                        position === pos.value
                          ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                          : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="position"
                        value={pos.value}
                        checked={position === pos.value}
                        onChange={(e) => setPosition(e.target.value)}
                        className="accent-blue-600"
                      />
                      {pos.label}
                    </label>
                  ))}
                </div>
              </div>

              {position !== 'FC' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    เลขสาขา
                  </label>
                  <select
                    required
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- เลือกเลขสาขา --</option>
                    {branches.map((b) => (
                      <option key={b.branch_code} value={b.branch_code}>
                        สาขา {b.branch_code} {b.name ? `(${b.name})` : ''}
                      </option>
                    ))}
                  </select>
                  {branchLoadError && (
                    <p className="text-xs text-red-600 mt-1">{branchLoadError}</p>
                  )}
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Gmail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">รหัสผ่าน</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="อย่างน้อย 6 ตัวอักษร"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {message && (
            <div
              className={`p-3 rounded-lg text-sm ${
                message.type === 'error'
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-green-50 text-green-700 border border-green-200'
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg text-sm disabled:opacity-50 transition"
          >
            {loading ? 'กำลังดำเนินการ...' : mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
          </button>
        </form>
      </div>
    </div>
  );
}