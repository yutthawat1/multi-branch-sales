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
  const router = useRouter();

  // ป้องกันหน้าเว็บพังและปุ่มค้าง หากยังไม่ได้ตั้งค่า .env.local หรือยังไม่รีสตาร์ทเซิร์ฟเวอร์
  const { supabase, initError } = useMemo(() => {
    try {
      return { supabase: createClient(), initError: null as string | null };
    } catch (err) {
      return {
        supabase: null,
        initError:
          err instanceof Error
            ? `ตั้งค่า Supabase ไม่ถูกต้อง: ${err.message}`
            : 'ไม่สามารถเชื่อมต่อ Supabase ได้ กรุณาตรวจสอบไฟล์ .env.local',
      };
    }
  }, []);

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
    if (!supabase) return;

    async function loadBranches() {
      const { data, error } = await supabase!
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

  function handleSwitchMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setMessage(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    if (!supabase) {
      setMessage({ type: 'error', text: initError || 'ยังไม่ได้เชื่อมต่อ Supabase' });
      return;
    }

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

  const inputClass =
    'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-black bg-white placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4 text-black">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-6 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900">ระบบยอดขายรายวันหลายสาขา</h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'login' ? 'เข้าสู่ระบบด้วย Gmail ของคุณ' : 'ลงทะเบียนผู้ใช้งานใหม่'}
          </p>
        </div>

        {initError && (
          <div className="p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">
            {initError}
          </div>
        )}

        {/* ปุ่มสลับเมนู เข้าสู่ระบบ / สมัครสมาชิก */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => handleSwitchMode('login')}
            className={`py-2 rounded-md text-sm font-medium cursor-pointer transition ${
              mode === 'login'
                ? 'bg-white shadow text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('register')}
            className={`py-2 rounded-md text-sm font-medium cursor-pointer transition ${
              mode === 'register'
                ? 'bg-white shadow text-blue-600'
                : 'text-slate-600 hover:text-slate-900'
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
                  className={inputClass}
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
                          : 'border-slate-200 text-slate-800 bg-white'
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
                    className={inputClass}
                  >
                    <option value="" className="text-black bg-white">
                      -- เลือกเลขสาขา --
                    </option>
                    {branches.map((b) => (
                      <option key={b.branch_code} value={b.branch_code} className="text-black bg-white">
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
              className={inputClass}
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
              className={inputClass}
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
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg text-sm cursor-pointer disabled:opacity-50 transition"
          >
            {loading ? 'กำลังดำเนินการ...' : mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
          </button>
        </form>
      </div>
    </div>
  );
}