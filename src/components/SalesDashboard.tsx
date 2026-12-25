/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Save, Edit3, CheckCircle2, CalendarPlus } from 'lucide-react';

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

const SHIFTS: { key: ShiftKey; label: string }[] = [
  { key: 'morning', label: 'ผลัดเช้า' },
  { key: 'afternoon', label: 'ผลัดบ่าย' },
  { key: 'night', label: 'ผลัดดึก' },
];

const ALL_TABLE_SHIFTS = [
  { key: 'total', label: 'รวมทั้งวัน' },
  { key: 'morning', label: 'เช้า' },
  { key: 'afternoon', label: 'บ่าย' },
  { key: 'night', label: 'ดึก' },
] as const;

function getBangkokToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

export default function SalesDashboard({ profile }: { profile: Profile }) {
  const supabase = createClient();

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
  const [notice, setNotice] = useState<string | null>(null);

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

  // ตรวจสอบว่า (วันที่ + สาขา + ผลัด) นี้ถูกบันทึกไปแล้วหรือยัง (กันบันทึกซ้ำ)
  const isShiftSaved = useMemo(() => {
    return entries.some(
      (e) => e.branch_code === selectedBranch && e.shift === activeShift
    );
  }, [entries, selectedBranch, activeShift]);

  // เติมค่าลงฟอร์มตามผลัดและสาขาที่เลือก
  useEffect(() => {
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
    setIsEditMode(false);
  }, [items, entries, selectedBranch, activeShift]);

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
      setNotice(`ไม่สามารถสร้างตารางได้: ${error.message}`);
    } else if (data) {
      setSheetId(data.id);
      setNotice(`สร้างตารางประจำวันที่ ${saleDate} เรียบร้อย`);
    }
    setSaving(false);
  }

  // บันทึกข้อมูล (ครั้งแรก) หรือ บันทึกการแก้ไข
  async function handleSaveShift() {
    if (!sheetId || !selectedBranch) return;
    // กันบันทึกซ้ำหากบันทึกแล้วและไม่ได้กดปุ่ม "แก้ไข"
    if (isShiftSaved && !isEditMode) {
      setNotice('ผลัดนี้บันทึกไปแล้ว ไม่สามารถบันทึกซ้ำได้ กรุณากดปุ่ม "แก้ไขข้อมูล" หากต้องการเปลี่ยนแปลง');
      return;
    }

    setSaving(true);
    setNotice(null);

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
      setNotice(`บันทึกไม่สำเร็จ: ${error.message}`);
      setSaving(false);
      return;
    }

    // ถ้าเป็นผลัดดึก ให้สั่งคำนวณ SUM รวมทั้งวันทันที (ครอบคลุมสินค้าที่เป็น NULL ในผลัดดึกด้วย)
    if (activeShift === 'night') {
      await supabase.rpc('finalize_night_shift_totals', {
        p_sheet_id: sheetId,
        p_branch_code: selectedBranch,
      });
    }

    await loadDailyData();
    setIsEditMode(false);
    setViewTableShift(activeShift === 'night' ? 'total' : activeShift);
    setNotice(
      activeShift === 'night'
        ? 'บันทึกผลัดดึกและคำนวณยอดรวมทั้งวัน (SUM) เรียบร้อยแล้ว'
        : 'บันทึกข้อมูลเรียบร้อยแล้ว'
    );
    setSaving(false);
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
      setNotice(`เพิ่มสินค้าไม่สำเร็จ: ${error.message}`);
    } else {
      setNewProductName('');
      await loadBaseData();
      setNotice('เพิ่มแถวสินค้าใหม่เรียบร้อย (สาขาอื่นจะเห็นแถวนี้เพื่อกรอกแยกตามสาขาของตน)');
    }
  }

  // ลบแถวสินค้าที่เพิ่มเอง (11 แถวมาตรฐานลบไม่ได้)
  async function handleDeleteProduct(item: SalesItem) {
    if (item.is_fixed) return;
    if (!confirm(`ยืนยันการลบสินค้า "${item.name}"?`)) return;

    const { error } = await supabase.from('sales_items').delete().eq('id', item.id);
    if (error) {
      setNotice(`ลบไม่สำเร็จ: ${error.message}`);
    } else {
      await loadBaseData();
      await loadDailyData();
    }
  }

  // ตัวช่วยค้นหาตัวเลขเพื่อแสดงในตารางรวมทุกสาขา
  function getCellDisplay(branchCode: string, item: SalesItem, shift: string) {
    const found = entries.find(
      (e) => e.branch_code === branchCode && e.item_id === item.id && e.shift === shift
    );
    if (!found || (found.val_1 === null && found.val_2 === null)) return '-';

    const v1 = found.val_1 !== null ? found.val_1.toLocaleString() : '-';
    if (item.input_count === 2) {
      const v2 = found.val_2 !== null ? found.val_2.toLocaleString() : '-';
      return `${v1} ${item.unit_1} / ${v2} ${item.unit_2}`;
    }
    return `${v1}`;
  }

  const canChangeBranch = profile.role === 'admin' || profile.role === 'fc';
  const formLocked = isShiftSaved && !isEditMode;

  return (
    <div className="space-y-6">
      {/* แถบเลือกวันที่ + เลือกสาขา */}
      <div className="bg-white rounded-xl shadow-sm border p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">วันที่ยอดขาย</label>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="border rounded-lg px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">สาขาที่กรอกข้อมูล</label>
            <select
              value={selectedBranch}
              disabled={!canChangeBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="border rounded-lg px-3 py-1.5 text-sm bg-white disabled:bg-slate-100"
            >
              {branches.map((b) => (
                <option key={b.branch_code} value={b.branch_code}>
                  สาขา {b.branch_code} {b.name ? `(${b.name})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ปุ่มเลือกผลัด เช้า / บ่าย / ดึก */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {SHIFTS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActiveShift(s.key)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
                activeShift === s.key
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-lg text-sm">
          {notice}
        </div>
      )}

      {/* กรณียังไม่สร้างตารางของวันนั้น */}
      {!loading && !sheetId ? (
        <div className="bg-white rounded-xl border p-10 text-center space-y-4">
          <p className="text-slate-600">ยังไม่มีตารางยอดขายสำหรับวันที่ {saleDate}</p>
          <button
            onClick={handleCreateDailySheet}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-medium"
          >
            <CalendarPlus className="w-4 h-4" /> สร้างตารางยอดขายประจำวัน
          </button>
        </div>
      ) : (
        <>
          {/* ส่วนที่ 1: ฟอร์มกรอกข้อมูลผลัดที่เลือก */}
          <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
            <div className="p-4 border-b bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-slate-800">
                  กรอกข้อมูล สาขา {selectedBranch} — {SHIFTS.find((s) => s.key === activeShift)?.label}
                </h2>
                {isShiftSaved && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium bg-emerald-100 text-emerald-700 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> บันทึกแล้ว (กันบันทึกซ้ำ)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isShiftSaved && !isEditMode ? (
                  <button
                    onClick={() => setIsEditMode(true)}
                    className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
                  >
                    <Edit3 className="w-4 h-4" /> แก้ไขข้อมูล
                  </button>
                ) : (
                  <button
                    onClick={handleSaveShift}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'กำลังบันทึก...' : isEditMode ? 'บันทึกการแก้ไข' : 'บันทึกตารางผลัดนี้'}
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y">
              {items.map((item) => {
                const v = formValues[item.id] || { val_1: '', val_2: '' };
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 items-center gap-3 hover:bg-slate-50"
                  >
                    <div className="sm:col-span-4 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-800">
                        {item.name}
                        {!item.is_fixed && (
                          <span className="ml-2 text-xs text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                            สินค้าเพิ่มเติม
                          </span>
                        )}
                      </span>
                      {!item.is_fixed && (
                        <button
                          onClick={() => handleDeleteProduct(item)}
                          className="text-slate-400 hover:text-red-600 p-1"
                          title="ลบแถวสินค้านี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="sm:col-span-8 flex flex-wrap gap-3">
                      <div className="flex items-center gap-2 flex-1 min-w-40">
                        <input
                          type="number"
                          step="any"
                          disabled={formLocked}
                          placeholder="เว้นว่าง = NULL"
                          value={v.val_1}
                          onChange={(e) =>
                            setFormValues((prev) => ({
                              ...prev,
                              [item.id]: { ...v, val_1: e.target.value },
                            }))
                          }
                          className="w-full border rounded-lg px-3 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                        />
                        <span className="text-xs text-slate-500 w-12 shrink-0">{item.unit_1}</span>
                      </div>

                      {item.input_count === 2 && item.unit_2 && (
                        <div className="flex items-center gap-2 flex-1 min-w-40">
                          <input
                            type="number"
                            step="any"
                            disabled={formLocked}
                            placeholder="เว้นว่าง = NULL"
                            value={v.val_2}
                            onChange={(e) =>
                              setFormValues((prev) => ({
                                ...prev,
                                [item.id]: { ...v, val_2: e.target.value },
                              }))
                            }
                            className="w-full border rounded-lg px-3 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                          />
                          <span className="text-xs text-slate-500 w-12 shrink-0">{item.unit_2}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ฟอร์มเพิ่มแถวสินค้าใหม่ (หน่วย = ชุด) */}
            <form
              onSubmit={handleAddProduct}
              className="p-4 bg-slate-50 border-t flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newProductName}
                onChange={(e) => setNewProductName(e.target.value)}
                placeholder="เพิ่มชื่อสินค้าใหม่ (หน่วย: ชุด) เพื่อแสดงให้ทุกสาขากรอก..."
                className="flex-1 min-w-60 border rounded-lg px-3 py-2 text-sm bg-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium"
              >
                <Plus className="w-4 h-4" /> เพิ่มแถวสินค้า
              </button>
            </form>
          </div>

          {/* ส่วนที่ 2: ตารางแสดงยอดขายของวันนั้นๆ หลังบันทึก (คอลัมน์เรียงตามเลขสาขาน้อยไปมาก) */}
          {entries.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
              <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-bold text-slate-800">
                  ตารางยอดขายประจำวันที่ {saleDate} (เรียงตามเลขสาขา)
                </h2>
                <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                  {ALL_TABLE_SHIFTS.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => setViewTableShift(s.key)}
                      className={`px-3 py-1 rounded-md text-xs font-medium ${
                        viewTableShift === s.key
                          ? 'bg-emerald-600 text-white shadow'
                          : 'text-slate-600'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b">
                      <th className="py-2.5 px-4 font-semibold sticky left-0 bg-slate-100 min-w-40">
                        รายการ
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-center min-w-22.5">หน่วย</th>
                      {branches.map((b) => (
                        <th
                          key={b.branch_code}
                          className="py-2.5 px-4 font-semibold text-right min-w-32.5"
                        >
                          สาขา {b.branch_code}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2 px-4 font-medium text-slate-800 sticky left-0 bg-white">
                          {item.name}
                        </td>
                        <td className="py-2 px-3 text-center text-xs text-slate-500">
                          {item.input_count === 2 ? `${item.unit_1} / ${item.unit_2}` : item.unit_1}
                        </td>
                        {branches.map((b) => (
                          <td key={b.branch_code} className="py-2 px-4 text-right tabular-nums">
                            {getCellDisplay(b.branch_code, item, viewTableShift)}
                          </td>
                        ))}
                      </tr>
                    ))}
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