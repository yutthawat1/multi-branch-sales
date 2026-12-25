import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const VALID_SHIFTS = new Set(['morning', 'afternoon', 'night']);
const VALID_ACTIONS = new Set(['save', 'edit']);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ ok: false, error: 'กรุณาเข้าสู่ระบบใหม่' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, branch_code, is_banned')
      .eq('id', user.id)
      .single();

    if (!profile || profile.is_banned) {
      return NextResponse.json({ ok: false, error: 'ไม่มีสิทธิ์เข้าถึงระบบ' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const date = String(body.date || '');
    const branchCode = String(body.branch_code || '');
    const shift = String(body.shift || '');
    const action = VALID_ACTIONS.has(body.action) ? body.action : 'save';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !branchCode || !VALID_SHIFTS.has(shift)) {
      return NextResponse.json({ ok: false, error: 'ข้อมูลที่ส่งซิงค์ไม่ถูกต้อง' }, { status: 400 });
    }

    // พนักงานทั่วไปซิงค์ได้เฉพาะสาขาตัวเอง
    if (profile.role !== 'admin' && profile.role !== 'fc' && profile.branch_code !== branchCode) {
      return NextResponse.json({ ok: false, error: 'ไม่สามารถซิงค์ข้อมูลสาขาอื่นได้' }, { status: 403 });
    }

    const webhookUrl = process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL;
    const syncSecret = process.env.GOOGLE_SHEET_SYNC_SECRET;

    if (!webhookUrl || !syncSecret) {
      return NextResponse.json(
        { ok: false, error: 'ยังไม่ได้ตั้งค่า GOOGLE_APPS_SCRIPT_WEBHOOK_URL หรือ GOOGLE_SHEET_SYNC_SECRET' },
        { status: 500 }
      );
    }

    const gasRes = await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: syncSecret,
        date,
        branch_code: branchCode,
        shift,
        action,
      }),
      cache: 'no-store',
    });

    const rawText = await gasRes.text();
    let parsed: { ok?: boolean; error?: string; hasTotal?: boolean } | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: 'Apps Script ไม่ตอบกลับเป็น JSON (กรุณาเช็กว่าตั้งสิทธิ์ Web app เป็น "ทุกคน / Anyone" แล้ว)',
        },
        { status: 502 }
      );
    }

    if (!gasRes.ok || !parsed?.ok) {
      return NextResponse.json(
        { ok: false, error: parsed?.error || `Apps Script Error (${gasRes.status})` },
        { status: 502 }
      );
    }

    return NextResponse.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการซิงค์ Google Sheet';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}