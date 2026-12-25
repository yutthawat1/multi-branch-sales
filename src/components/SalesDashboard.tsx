/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Plus,
  Trash2,
  Save,
  Edit3,
  CheckCircle2,
  CalendarPlus,
  Sun,
  Sunset,
  Moon,
  Store,
  Calendar,
  PackagePlus,
  Lock,
  X,
  AlertCircle,
  Table2,
  RotateCcw,
  Layers,
  Copy,
  Check,
} from 'lucide-react';

type Profile = {
  id: string;
  full_name: string;
  role: 'admin' | 'fc' | 'user';
  position: string;
  branch_code: string | null;
};

type Branch = { branch_code: string; name: string | null; branch_sort_key: number };
type SalesItem = {
  id: string;
  name: string;
  is_fixed: boolean;
  input_count: 1 | 2;
  unit_1: string;
  unit_2: string | null;
  sort_order: number;
};
type Entry = {
  branch_code: string;
  item_id: string;
  shift: 'morning' | 'afternoon' | 'night' | 'total';
  val_1: number | null;
  val_2: number | null;
};

type ShiftKey = 'morning' | 'afternoon' | 'night';
type NoticeState = { type: 'success' | 'error' | 'info'; text: string } | null;


const SHIFTS: {
  key: ShiftKey;
  label: string;
  activeClass: string;
  icon: typeof Sun;
}[] = [
  {
    key: 'morning',
    label: 'ผลัดเช้า',
    activeClass: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md shadow-blue-500/20',
    icon: Sun,
  },
  {
    key: 'afternoon',
    label: 'ผลัดบ่าย',
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-orange-500/20',
    icon: Sunset,
  },
  {
    key: 'night',
    label: 'ผลัดดึก',
    activeClass: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20',
    icon: Moon,
  },
];

const ALL_TABLE_SHIFTS = [
  { key: 'total', label: 'รวมทั้งวัน', activeClass: 'bg-emerald-600 text-white shadow-sm' },
  { key: 'morning', label: 'เช้า', activeClass: 'bg-blue-600 text-white shadow-sm' },
  { key: 'afternoon', label: 'บ่าย', activeClass: 'bg-orange-500 text-white shadow-sm' },
  { key: 'night', label: 'ดึก', activeClass: 'bg-indigo-600 text-white shadow-sm' },
] as const;

function getBangkokToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

export default function SalesDashboard({ profile }: { profile: Profile }) {
  const supabase = useMemo(() => createClient(), []);

  const [saleDate, setSaleDate] = useState(getBangkokToday());
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [items, setItems] = useState<SalesItem[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);

  // สถานะการกรอกผลัด
  const [activeShift, setActiveShift] = useState<ShiftKey>('morning');
  const [selectedBranch, setSelectedBranch] = useState<string>(profile.branch_code || '');
  const [formValues, setFormValues] = useState<Record<string, { val_1: string; val_2: string }>>({});
  const [isEditMode, setIsEditMode] = useState(false);

  // แท็บดูตารางหลังบันทึก
  const [viewTableShift, setViewTableShift] = useState<'total' | ShiftKey>('morning');

  // เพิ่มแถวสินค้าใหม่ (แชร์ทุกสาขา)
  const [newProductName, setNewProductName] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  // โหลดสาขาและรายการสินค้าทั้งหมด
  const loadBaseData = useCallback(async () => {
    const [{ data: bData }, { data: iData }] = await Promise.all([
      supabase
        .from('branches')
        .select('branch_code, name, branch_sort_key')
        .eq('is_active', true)
        .order('branch_sort_key', { ascending: true }),
      supabase
        .from('sales_items')
        .select('id, name, is_fixed, input_count, unit_1, unit_2, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    if (bData) {
      setBranches(bData);
      if (!selectedBranch && bData.length > 0) {
        setSelectedBranch(profile.branch_code || bData[0].branch_code);
      }
    }
    if (iData) setItems(iData as SalesItem[]);
  }, [supabase, profile.branch_code, selectedBranch]);

  // โหลดหัวตารางและยอดขายของวันที่เลือก
  const loadDailyData = useCallback(async () => {
    setLoading(true);
    const { data: sheet } = await supabase
      .from('daily_sheets')
      .select('id')
      .eq('sale_date', saleDate)
      .maybeSingle();

    if (!sheet) {
      setSheetId(null);
      setEntries([]);
      setLoading(false);
      return;
    }

    setSheetId(sheet.id);
    const { data: entryData } = await supabase
      .from('daily_sales_entries')
      .select('branch_code, item_id, shift, val_1, val_2')
      .eq('sheet_id', sheet.id);

    setEntries((entryData as Entry[]) || []);
    setLoading(false);
  }, [supabase, saleDate]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    loadDailyData();
    setIsEditMode(false);
  }, [loadDailyData]);

  // ตรวจสอบสถานะการบันทึกของแต่ละผลัดในสาขาที่เลือก
  const savedShiftsMap = useMemo(() => {
    const map: Record<ShiftKey, boolean> = {
      morning: false,
      afternoon: false,
      night: false,
    };
    entries.forEach((e) => {
      if (e.branch_code === selectedBranch && e.shift !== 'total') {
        map[e.shift] = true;
      }
    });
    return map;
  }, [entries, selectedBranch]);

  const isShiftSaved = savedShiftsMap[activeShift];

  // แยก 11 แถวมาตรฐาน กับ แถวสินค้าเพิ่มเติม
  const fixedItems = useMemo(() => items.filter((i) => i.is_fixed), [items]);
  const customItems = useMemo(() => items.filter((i) => !i.is_fixed), [items]);

  // ฟังก์ชันโหลดค่าเดิมกลับเข้าฟอร์ม
  const resetFormFromEntries = useCallback(() => {
    const nextForm: Record<string, { val_1: string; val_2: string }> = {};
    items.forEach((item) => {
      const found = entries.find(
        (e) =>
          e.branch_code === selectedBranch &&
          e.shift === activeShift &&
          e.item_id === item.id
      );
      nextForm[item.id] = {
        val_1: found?.val_1 !== null && found?.val_1 !== undefined ? String(found.val_1) : '',
        val_2: found?.val_2 !== null && found?.val_2 !== undefined ? String(found.val_2) : '',
      };
    });
    setFormValues(nextForm);
  }, [items, entries, selectedBranch, activeShift]);

  useEffect(() => {
    resetFormFromEntries();
    setIsEditMode(false);
  }, [resetFormFromEntries]);

  // สร้างตารางยอดขายรายวันใหม่
  async function handleCreateDailySheet() {
    setSaving(true);
    setNotice(null);
    const { data, error } = await supabase
      .from('daily_sheets')
      .insert({ sale_date: saleDate, created_by: profile.id })
      .select('id')
      .single();

    if (error) {
      setNotice({ type: 'error', text: `ไม่สามารถสร้างตารางได้: ${error.message}` });
    } else if (data) {
      setSheetId(data.id);
      setNotice({ type: 'success', text: `สร้างตารางประจำวันที่ ${saleDate} เรียบร้อยแล้ว` });
    }
    setSaving(false);
  }

  // บันทึกข้อมูล (ครั้งแรก) หรือ บันทึกการแก้ไข
 // บันทึกข้อมูล (ครั้งแรก) หรือ บันทึกการแก้ไข พร้อมซิงค์เข้า Google Sheet ทันที
  async function handleSaveShift() {
    if (!sheetId || !selectedBranch) return;
    if (isShiftSaved && !isEditMode) {
      setNotice({
        type: 'info',
        text: 'ผลัดนี้บันทึกไปแล้ว ไม่สามารถบันทึกซ้ำได้ กรุณากดปุ่ม "แก้ไขข้อมูล" หากต้องการเปลี่ยนแปลง',
      });
      return;
    }

    setSaving(true);
    setNotice(null);

    const actionType: 'save' | 'edit' = isEditMode ? 'edit' : 'save';

    const payload = items.map((item) => {
      const v = formValues[item.id] || { val_1: '', val_2: '' };
      return {
        sheet_id: sheetId,
        branch_code: selectedBranch,
        item_id: item.id,
        shift: activeShift,
        val_1: v.val_1.trim() === '' ? null : Number(v.val_1),
        val_2: item.input_count === 2 && v.val_2.trim() !== '' ? Number(v.val_2) : null,
        updated_by: profile.id,
      };
    });

    const { error } = await supabase
      .from('daily_sales_entries')
      .upsert(payload, { onConflict: 'sheet_id,branch_code,item_id,shift' });

    if (error) {
      setNotice({ type: 'error', text: `บันทึกไม่สำเร็จ: ${error.message}` });
      setSaving(false);
      return;
    }

    // คำนวณรวมทั้งวันเมื่อบันทึกกะดึก หรือเมื่อแก้ไขกะเช้า/บ่ายหลังกะดึกถูกบันทึกไปแล้ว
    const shouldFinalizeTotals = activeShift === 'night' || savedShiftsMap.night;
    if (shouldFinalizeTotals) {
      const { error: rpcError } = await supabase.rpc('finalize_night_shift_totals', {
        p_sheet_id: sheetId,
        p_branch_code: selectedBranch,
      });
      if (rpcError) {
        await loadDailyData();
        setSaving(false);
        setNotice({
          type: 'error',
          text: `บันทึกผลัดแล้ว แต่คำนวณยอดรวมทั้งวันไม่สำเร็จ: ${rpcError.message}`,
        });
        return;
      }
    }

    // อัปเดตตารางบนหน้าเว็บทันที
    await loadDailyData();
    setIsEditMode(false);
    setViewTableShift(shouldFinalizeTotals ? 'total' : activeShift);

    // ส่งคำสั่งให้ Google Sheet อัปเดตแท็บของวันนั้นทันที
    try {
      const syncRes = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: saleDate,
          branch_code: selectedBranch,
          shift: activeShift,
          action: actionType,
        }),
      });

      const syncData = await syncRes.json().catch(() => ({}));
      if (!syncRes.ok || !syncData.ok) {
        setNotice({
          type: 'error',
          text: `บันทึกในระบบแล้ว แต่ซิงค์ไป Google Sheet ไม่สำเร็จ: ${syncData.error || syncRes.status}`,
        });
      } else {
        const prefix = actionType === 'edit' ? 'บันทึกการแก้ไขและอัปเดต' : 'บันทึกข้อมูลและส่งไปยัง';
        const totalMsg = shouldFinalizeTotals ? ' (รวมทั้งวันถูกคำนวณและแสดงเรียบร้อย)' : '';
        setNotice({
          type: 'success',
          text: `${prefix} Google Sheet เรียบร้อยแล้ว${totalMsg}`,
        });
      }
    } catch {
      setNotice({
        type: 'error',
        text: 'บันทึกในระบบแล้ว แต่ไม่สามารถเชื่อมต่อ API ซิงค์ Google Sheet ได้',
      });
    } finally {
      setSaving(false);
    }
  }

  // เพิ่มแถวสินค้าใหม่ (แสดงให้ทุกสาขากรอก แต่แยกข้อมูลตามสาขา)
  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!newProductName.trim()) return;

    const { error } = await supabase.from('sales_items').insert({
      name: newProductName.trim(),
      is_fixed: false,
      input_count: 1,
      unit_1: 'ชุด',
      unit_2: null,
      sort_order: items.length + 100,
      created_by: profile.id,
    });

    if (error) {
      setNotice({ type: 'error', text: `เพิ่มสินค้าไม่สำเร็จ: ${error.message}` });
    } else {
      setNewProductName('');
      await loadBaseData();
      setNotice({
        type: 'success',
        text: 'เพิ่มแถวสินค้าใหม่เรียบร้อย (สาขาอื่นจะเห็นแถวนี้เพื่อกรอกแยกตามสาขาของตน)',
      });
    }
  }

  // ลบแถวสินค้าที่เพิ่มเอง (11 แถวมาตรฐานลบไม่ได้)
  async function handleDeleteProduct(item: SalesItem) {
    if (item.is_fixed) return;
    if (!confirm(`ยืนยันการลบสินค้า "${item.name}"?`)) return;

    const { error } = await supabase.from('sales_items').delete().eq('id', item.id);
    if (error) {
      setNotice({ type: 'error', text: `ลบไม่สำเร็จ: ${error.message}` });
    } else {
      await loadBaseData();
      await loadDailyData();
      setNotice({ type: 'info', text: `ลบแถวสินค้า "${item.name}" เรียบร้อยแล้ว` });
    }
  }

  // ตัวช่วยค้นหาตัวเลขเพื่อแสดงในตารางรวมทุกสาขา
  function getCellDisplay(branchCode: string, item: SalesItem, shift: string) {
    const found = entries.find(
      (e) => e.branch_code === branchCode && e.item_id === item.id && e.shift === shift
    );
    if (!found || (found.val_1 === null && found.val_2 === null)) return null;

    const v1 = found.val_1 !== null ? found.val_1.toLocaleString() : '-';
    if (item.input_count === 2) {
      const v2 = found.val_2 !== null ? found.val_2.toLocaleString() : '-';
      return `${v1} ${item.unit_1} / ${v2} ${item.unit_2}`;
    }
    return `${v1}`;
  }

  const [copied, setCopied] = useState(false);

  async function handleCopyTable() {
    const shiftLabel =
      ALL_TABLE_SHIFTS.find((s) => s.key === viewTableShift)?.label ?? viewTableShift;

    // หัวตาราง (คั่นด้วย Tab เพื่อให้วางใน Excel / Google Sheets ลงช่องอัตโนมัติ)
    const headers = [
      'รายการ',
      'หน่วย',
      ...branches.map((b) => `สาขา ${b.branch_code}${b.name ? ` (${b.name})` : ''}`),
    ];

    // แถวข้อมูลแต่ละรายการ
    const rows = items.map((item) => {
      const unitLabel =
        item.input_count === 2 && item.unit_2
          ? `${item.unit_1} / ${item.unit_2}`
          : item.unit_1;

      const values = branches.map(
        (b) => getCellDisplay(b.branch_code, item, viewTableShift) ?? '-'
      );

      return [item.name, unitLabel, ...values];
    });

    const tsvText = [
      `ยอดขายประจำวันที่ ${saleDate} (${shiftLabel})`,
      headers.join('\t'),
      ...rows.map((r) => r.join('\t')),
    ].join('\n');

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(tsvText);
      } else {
        // รองรับกรณีเปิดผ่าน HTTP / IP วง LAN
        const textarea = document.createElement('textarea');
        textarea.value = tsvText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopied(true);
      setNotice({
        type: 'success',
        text: `คัดลอกตาราง (${shiftLabel}) เรียบร้อยแล้ว สามารถนำไปวางใน Excel, Google Sheets หรือแชทได้ทันที`,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice({ type: 'error', text: 'ไม่สามารถคัดลอกตารางได้ กรุณาลองใหม่อีกครั้ง' });
    }
  }

  const canChangeBranch = profile.role === 'admin' || profile.role === 'fc';
  const formLocked = isShiftSaved && !isEditMode;
  const activeShiftMeta = SHIFTS.find((s) => s.key === activeShift)!;
  const ActiveShiftIcon = activeShiftMeta.icon;

  const inputBaseClass =
    'w-full border rounded-xl pl-3.5 pr-16 py-2.5 text-sm font-medium text-black bg-white placeholder:text-slate-400 transition-all outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-50 disabled:text-black disabled:border-slate-200 disabled:cursor-not-allowed';

  // ตัวช่วยเรนเดอร์แต่ละแถวในฟอร์ม
  function renderItemRow(item: SalesItem, index: number) {
    const v = formValues[item.id] || { val_1: '', val_2: '' };
    return (
      <div
        key={item.id}
        className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 items-center gap-3 hover:bg-slate-50/80 transition-colors"
      >
        <div className="md:col-span-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold flex items-center justify-center shrink-0">
              {index + 1}
            </span>
            <div className="min-w-0">
              <span className="text-sm font-semibold text-black block truncate">{item.name}</span>
              {!item.is_fixed && (
                <span className="inline-block text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-full mt-0.5">
                  สินค้าเพิ่มเติม
                </span>
              )}
            </div>
          </div>

          {!item.is_fixed && (
            <button
              type="button"
              onClick={() => handleDeleteProduct(item)}
              className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
              title="ลบแถวสินค้านี้"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* ช่องกรอกที่ 1 */}
          <div className="relative">
            <input
              type="number"
              step="any"
              disabled={formLocked}
              placeholder="เว้นว่างได้"
              value={v.val_1}
              onChange={(e) =>
                setFormValues((prev) => ({
                  ...prev,
                  [item.id]: { ...v, val_1: e.target.value },
                }))
              }
              className={`${inputBaseClass} ${
                isEditMode ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-500/20' : 'border-slate-300'
              }`}
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded-md">
              {item.unit_1}
            </span>
          </div>

          {/* ช่องกรอกที่ 2 (เฉพาะแถวที่ใส่ 2 อย่าง) */}
          {item.input_count === 2 && item.unit_2 && (
            <div className="relative">
              <input
                type="number"
                step="any"
                disabled={formLocked}
                placeholder="เว้นว่างได้"
                value={v.val_2}
                onChange={(e) =>
                  setFormValues((prev) => ({
                    ...prev,
                    [item.id]: { ...v, val_2: e.target.value },
                  }))
                }
                className={`${inputBaseClass} ${
                  isEditMode ? 'border-amber-300 focus:border-amber-500 focus:ring-amber-500/20' : 'border-slate-300'
                }`}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded-md">
                {item.unit_2}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-black pb-12">
      {/* แผงควบคุมหลัก: วันที่, สาขา และเลือกผลัด */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500" />
        <div className="p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="flex flex-wrap items-end gap-4">
            {/* เลือกวันที่ */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                วันที่ยอดขาย
              </label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-medium text-black bg-white [color-scheme:light] focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none shadow-xs"
              />
            </div>

            {/* เลือกสาขา */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                <Store className="w-3.5 h-3.5 text-indigo-600" />
                สาขาที่กรอกข้อมูล
              </label>
              <select
                value={selectedBranch}
                disabled={!canChangeBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-medium text-black bg-white disabled:bg-slate-100 disabled:text-black focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none shadow-xs min-w-44"
              >
                {branches.map((b) => (
                  <option key={b.branch_code} value={b.branch_code} className="text-black bg-white">
                    สาขา {b.branch_code} {b.name ? `(${b.name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ปุ่มเลือกผลัดพร้อมจุดสถานะการบันทึก */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-500 lg:text-right">
              เลือกผลัดที่ต้องการบันทึก
            </span>
            <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100/90 p-1.5 rounded-xl border border-slate-200/70">
              {SHIFTS.map((s) => {
                const Icon = s.icon;
                const isActive = activeShift === s.key;
                const done = savedShiftsMap[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setActiveShift(s.key)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                      isActive ? s.activeClass : 'text-slate-600 hover:text-black hover:bg-white/70'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{s.label}</span>
                    {done && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActive ? 'bg-emerald-300 ring-2 ring-white/40' : 'bg-emerald-500'
                        }`}
                        title="บันทึกแล้ว"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* แถบแจ้งเตือน */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-sm font-medium shadow-xs ${
            notice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors cursor-pointer"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* สถานะกำลังโหลด */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-500 font-medium">กำลังโหลดข้อมูลยอดขายวันที่ {saleDate}...</p>
        </div>
      ) : !sheetId ? (
        /* กรณียังไม่สร้างตารางของวันนั้น */
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-5 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <CalendarPlus className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900">ยังไม่มีตารางยอดขายประจำวัน</h3>
            <p className="text-sm text-slate-500">
              กดปุ่มด้านล่างเพื่อเปิดตารางสำหรับวันที่{' '}
              <span className="font-semibold text-black">{saleDate}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateDailySheet}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-6 py-3 rounded-xl text-sm font-semibold shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            {saving ? 'กำลังสร้างตาราง...' : 'สร้างตารางยอดขายประจำวัน'}
          </button>
        </div>
      ) : (
        <>
          {/* ส่วนที่ 1: การ์ดฟอร์มกรอกข้อมูลผลัดที่เลือก */}
          <div
            className={`bg-white rounded-2xl shadow-sm border overflow-hidden transition-all ${
              isEditMode ? 'border-amber-300 ring-2 ring-amber-400/20' : 'border-slate-200/80'
            }`}
          >
            {/* หัวการ์ดฟอร์ม */}
            <div className="px-5 py-4 border-b border-slate-200/80 bg-gradient-to-r from-slate-50 to-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <ActiveShiftIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      สาขา {selectedBranch} — {activeShiftMeta.label}
                    </h2>
                    {isShiftSaved && !isEditMode && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        <Lock className="w-3 h-3" /> บันทึกแล้ว (ล็อกกันซ้ำ)
                      </span>
                    )}
                    {isEditMode && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full">
                        <Edit3 className="w-3 h-3" /> กำลังแก้ไขข้อมูล
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeShift === 'night'
                      ? 'เมื่อบันทึกผลัดดึก ระบบจะคำนวณผลรวมทั้งวัน (SUM) ให้อัตโนมัติ'
                      : 'ช่องที่ไม่มีรายการสามารถเว้นว่างไว้ได้ (บันทึกเป็น NULL)'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isShiftSaved && !isEditMode ? (
                  <button
                    type="button"
                    onClick={() => setIsEditMode(true)}
                    className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-all cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" /> แก้ไขข้อมูล
                  </button>
                ) : (
                  <>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => {
                          resetFormFromEntries();
                          setIsEditMode(false);
                        }}
                        className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" /> ยกเลิก
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveShift}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {saving
                        ? 'กำลังบันทึก...'
                        : isEditMode
                          ? 'บันทึกการแก้ไข'
                          : 'บันทึกตารางผลัดนี้'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* กลุ่มที่ 1: 11 รายการมาตรฐาน */}
            <div className="px-5 py-2 bg-slate-100/70 border-b border-slate-200/70 flex items-center gap-2 text-xs font-bold text-slate-600 uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              รายการยอดขายหลัก ({fixedItems.length} รายการมาตรฐาน)
            </div>
            <div className="divide-y divide-slate-100">
              {fixedItems.map((item, idx) => renderItemRow(item, idx))}
            </div>

            {/* กลุ่มที่ 2: สินค้าเพิ่มเติม (ถ้ามี) */}
            {customItems.length > 0 && (
              <>
                <div className="px-5 py-2 bg-amber-50/70 border-y border-amber-200/60 flex items-center gap-2 text-xs font-bold text-amber-800 uppercase tracking-wider">
                  <PackagePlus className="w-3.5 h-3.5 text-amber-600" />
                  รายการสินค้าเพิ่มเติม ({customItems.length} รายการ • หน่วย: ชุด)
                </div>
                <div className="divide-y divide-slate-100">
                  {customItems.map((item, idx) => renderItemRow(item, fixedItems.length + idx))}
                </div>
              </>
            )}

            {/* ฟอร์มเพิ่มแถวสินค้าใหม่ */}
            <form
              onSubmit={handleAddProduct}
              className="p-4 sm:p-5 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center gap-3"
            >
              <div className="flex items-center gap-2 text-slate-600 shrink-0">
                <PackagePlus className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-semibold">เพิ่มสินค้าใหม่:</span>
              </div>
              <input
                type="text"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                placeholder="พิมพ์ชื่อสินค้า (หน่วย: ชุด) เพื่อแสดงให้ทุกสาขากรอก..."
                className="flex-1 min-w-60 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-black bg-white placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เพิ่มแถวสินค้า
              </button>
            </form>
          </div>

          {/* ส่วนที่ 2: ตารางแสดงยอดขายของวันนั้นๆ หลังบันทึก (เรียงเลขสาขาน้อยไปมาก) */}
          {entries.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/80 bg-gradient-to-r from-emerald-50/60 to-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Table2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      ตารางยอดขายประจำวันที่ {saleDate}
                    </h2>
                    <p className="text-xs text-slate-500">
                      เรียงคอลัมน์ตามเลขสาขาจากน้อยไปมาก ({branches.length} สาขา)
                    </p>
                  </div>
                </div>

                
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70">
                    {ALL_TABLE_SHIFTS.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setViewTableShift(s.key)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          viewTableShift === s.key
                            ? s.activeClass
                            : 'text-slate-600 hover:text-black'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyTable}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      copied
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 hover:text-black'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'คัดลอกแล้ว' : 'คัดลอกตาราง'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse text-black">
                  <thead>
                    <tr className="bg-slate-100/90 text-slate-800 border-b border-slate-200">
                      <th className="py-3 px-5 font-bold sticky left-0 z-10 bg-slate-100 min-w-44 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                        รายการ
                      </th>
                      <th className="py-3 px-3 font-bold text-center min-w-24">หน่วย</th>
                      {branches.map((b) => {
                        const isCurrent = b.branch_code === selectedBranch;
                        return (
                          <th
                            key={b.branch_code}
                            className={`py-3 px-4 font-bold text-right min-w-36 ${
                              isCurrent ? 'bg-blue-50/80 text-blue-900' : ''
                            }`}
                          >
                            <div>สาขา {b.branch_code}</div>
                            {b.name && (
                              <div className="text-[11px] font-normal text-slate-500 truncate max-w-32 ml-auto">
                                {b.name}
                              </div>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => {
                      const rowBg = !item.is_fixed
                        ? 'bg-amber-50/30'
                        : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-slate-50/50';

                      return (
                        <tr key={item.id} className={`${rowBg} hover:bg-blue-50/30 transition-colors`}>
                          <td
                            className={`py-2.5 px-5 font-semibold text-black sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] ${
                              !item.is_fixed ? 'bg-amber-50' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                            }`}
                          >
                            {item.name}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="inline-block text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                              {item.input_count === 2
                                ? `${item.unit_1} / ${item.unit_2}`
                                : item.unit_1}
                            </span>
                          </td>
                          {branches.map((b) => {
                            const val = getCellDisplay(b.branch_code, item, viewTableShift);
                            const isCurrent = b.branch_code === selectedBranch;
                            return (
                              <td
                                key={b.branch_code}
                                className={`py-2.5 px-4 text-right tabular-nums ${
                                  isCurrent ? 'bg-blue-50/30' : ''
                                } ${val ? 'font-medium text-black' : 'text-slate-300'}`}
                              >
                                {val ?? '—'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}