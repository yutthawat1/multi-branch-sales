'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';

type ViewRow = {
  sale_date: string;
  shift: 'morning' | 'afternoon' | 'night' | 'total';
  branch_code: string;
  branch_sort_key: number;
  item_id: string;
  item_name: string;
  input_count: 1 | 2;
  unit_1: string;
  unit_2: string | null;
  val_1: number | null;
  val_2: number | null;
};

type ItemOption = {
  id: string;
  name: string;
  input_count: 1 | 2;
  unit_1: string;
  unit_2: string | null;
};

const BRANCH_COLORS = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#e11d48', '#0891b2', '#ca8a04'];

function getBangkokDateOffset(daysAgo: number) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d);
}

export default function ChartsDashboard({ maxDays }: { maxDays: number }) {
  const supabase = createClient();

  const [rows, setRows] = useState<ViewRow[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [selectedDate, setSelectedDate] = useState(getBangkokDateOffset(0));
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedMetric, setSelectedMetric] = useState<'val_1' | 'val_2'>('val_1');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const fromDate = getBangkokDateOffset(maxDays);

      const [{ data: viewData }, { data: itemData }] = await Promise.all([
        supabase
          .from('v_daily_sales_30d')
          .select('*')
          .gte('sale_date', fromDate)
          .order('sale_date', { ascending: true }),
        supabase
          .from('sales_items')
          .select('id, name, input_count, unit_1, unit_2')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
      ]);

      const safeRows = (viewData as ViewRow[]) || [];
      setRows(safeRows);

      if (itemData && itemData.length > 0) {
        setItems(itemData as ItemOption[]);
        setSelectedItemId(itemData[0].id);
      }

      // ถ้าวันนี้ยังไม่มีข้อมูล ให้เลือกวันที่ล่าสุดที่มีข้อมูลอัตโนมัติ
      if (safeRows.length > 0) {
        const latestDate = safeRows[safeRows.length - 1].sale_date;
        setSelectedDate(latestDate);
      }

      setLoading(false);
    }
    load();
  }, [supabase, maxDays]);

  // รายชื่อสาขาที่มีข้อมูลบันทึกแล้ว (เรียงเลขสาขาน้อยไปมาก)
  const activeBranches = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => map.set(r.branch_code, r.branch_sort_key));
    return Array.from(map.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([code]) => code);
  }, [rows]);

  // กราฟที่ 1: ยอดขายรายผลัด (เช้า/บ่าย/ดึก) ของทุกสาขาที่บันทึกแล้วในวันที่เลือก
  const shiftChartData = useMemo(() => {
    const map: Record<string, { branch: string; เช้า: number; บ่าย: number; ดึก: number }> = {};

    rows
      .filter(
        (r) =>
          r.sale_date === selectedDate &&
          r.item_name === 'ยอดขาย' &&
          r.shift !== 'total' &&
          r.val_1 !== null
      )
      .forEach((r) => {
        if (!map[r.branch_code]) {
          map[r.branch_code] = { branch: `สาขา ${r.branch_code}`, เช้า: 0, บ่าย: 0, ดึก: 0 };
        }
        if (r.shift === 'morning') map[r.branch_code].เช้า = Number(r.val_1);
        if (r.shift === 'afternoon') map[r.branch_code].บ่าย = Number(r.val_1);
        if (r.shift === 'night') map[r.branch_code].ดึก = Number(r.val_1);
      });

    return activeBranches
      .filter((code) => map[code])
      .map((code) => map[code]);
  }, [rows, selectedDate, activeBranches]);

  // กราฟที่ 2: ยอดขายรายวัน (รวมทั้งวัน) ของทุกสาขาย้อนหลังตามสิทธิ์ (7 หรือ 30 วัน)
  const dailyChartData = useMemo(() => {
    const dateMap: Record<string, Record<string, string | number>> = {};

    rows
      .filter((r) => r.item_name === 'ยอดขาย' && r.shift === 'total' && r.val_1 !== null)
      .forEach((r) => {
        if (!dateMap[r.sale_date]) {
          dateMap[r.sale_date] = { date: r.sale_date };
        }
        dateMap[r.sale_date][r.branch_code] = Number(r.val_1);
      });

    return Object.values(dateMap).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );
  }, [rows]);

  // กราฟที่ 3: เปรียบเทียบยอดสินค้าในวันนั้นๆ แบบเลือกเป็นรายตัว
  const selectedItem = items.find((i) => i.id === selectedItemId);

  const productCompareData = useMemo(() => {
    if (!selectedItemId) return [];

    // ใช้ยอดรวมทั้งวัน (total) ก่อน ถ้ายังไม่ปิดผลัดดึกจะรวมผลัดที่บันทึกแล้วให้แทน
    const perBranch: Record<string, { totalVal: number | null; partialSum: number; hasPartial: boolean }> = {};

    rows
      .filter((r) => r.sale_date === selectedDate && r.item_id === selectedItemId)
      .forEach((r) => {
        const raw = selectedMetric === 'val_2' && selectedItem?.input_count === 2 ? r.val_2 : r.val_1;
        if (raw === null) return;

        if (!perBranch[r.branch_code]) {
          perBranch[r.branch_code] = { totalVal: null, partialSum: 0, hasPartial: false };
        }
        if (r.shift === 'total') {
          perBranch[r.branch_code].totalVal = Number(raw);
        } else {
          perBranch[r.branch_code].partialSum += Number(raw);
          perBranch[r.branch_code].hasPartial = true;
        }
      });

    return activeBranches
      .filter((code) => perBranch[code] && (perBranch[code].totalVal !== null || perBranch[code].hasPartial))
      .map((code) => ({
        branch: `สาขา ${code}`,
        value: perBranch[code].totalVal !== null ? perBranch[code].totalVal : perBranch[code].partialSum,
      }));
  }, [rows, selectedDate, selectedItemId, selectedMetric, selectedItem, activeBranches]);

  const activeUnit =
    selectedMetric === 'val_2' && selectedItem?.unit_2
      ? selectedItem.unit_2
      : selectedItem?.unit_1 || '';

  if (loading) {
    return <div className="p-10 text-center text-slate-500">กำลังโหลดข้อมูลกราฟ...</div>;
  }

  return (
    <div className="space-y-6">
      {/* แถบควบคุมวันที่ */}
      <div className="bg-white rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-800">รายงานกราฟยอดขาย</h1>
          <p className="text-xs text-slate-500">
            สิทธิ์ของคุณสามารถดูข้อมูลย้อนหลังได้สูงสุด {maxDays} วัน
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-600">เลือกวันที่สำหรับดูรายผลัด/สินค้า:</label>
          <input
            type="date"
            value={selectedDate}
            min={getBangkokDateOffset(maxDays)}
            max={getBangkokDateOffset(0)}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="border rounded-lg px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* กราฟที่ 1 & กราฟที่ 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* กราฟที่ 1: ยอดขายรายผลัด */}
        <div className="bg-white rounded-xl border p-5">
          <h2 className="font-bold text-slate-800 mb-4">
            1. ยอดขายรายผลัดของทุกสาขา (วันที่ {selectedDate})
          </h2>
          <div className="h-72">
            {shiftChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                ยังไม่มีข้อมูลยอดขายในวันที่เลือก
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={shiftChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="branch" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="เช้า" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="บ่าย" fill="#f97316" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ดึก" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* กราฟที่ 2: ยอดขายรายวันย้อนหลัง */}
        <div className="bg-white rounded-xl border p-5">
          <h2 className="font-bold text-slate-800 mb-4">
            2. ยอดขายรายวันรวมทั้งวันของทุกสาขา (ย้อนหลัง {maxDays} วัน)
          </h2>
          <div className="h-72">
            {dailyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                ยังไม่มีข้อมูลสรุปรวมทั้งวัน (บันทึกผลัดดึกเพื่อสร้างยอดรวม)
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  {activeBranches.map((code, idx) => (
                    <Line
                      key={code}
                      type="monotone"
                      dataKey={code}
                      name={`สาขา ${code}`}
                      stroke={BRANCH_COLORS[idx % BRANCH_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* กราฟที่ 3: เปรียบเทียบยอดสินค้าในวันนั้นๆ แบบเลือกเป็นรายตัว */}
      <div className="bg-white rounded-xl border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-bold text-slate-800">
            3. เปรียบเทียบยอดสินค้ารายตัว (วันที่ {selectedDate})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedItemId}
              onChange={(e) => {
                setSelectedItemId(e.target.value);
                setSelectedMetric('val_1');
              }}
              className="border rounded-lg px-3 py-1.5 text-sm bg-white"
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.unit_1}{item.unit_2 ? ` / ${item.unit_2}` : ''})
                </option>
              ))}
            </select>

            {selectedItem?.input_count === 2 && selectedItem.unit_2 && (
              <div className="flex bg-slate-100 p-1 rounded-lg text-xs">
                <button
                  onClick={() => setSelectedMetric('val_1')}
                  className={`px-3 py-1 rounded ${
                    selectedMetric === 'val_1' ? 'bg-white shadow font-medium' : 'text-slate-600'
                  }`}
                >
                  หน่วย: {selectedItem.unit_1}
                </button>
                <button
                  onClick={() => setSelectedMetric('val_2')}
                  className={`px-3 py-1 rounded ${
                    selectedMetric === 'val_2' ? 'bg-white shadow font-medium' : 'text-slate-600'
                  }`}
                >
                  หน่วย: {selectedItem.unit_2}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="h-80">
          {productCompareData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              ยังไม่มีข้อมูลของสินค้านี้ในวันที่เลือก
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productCompareData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="branch" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(val) => [`${Number(val).toLocaleString()} ${activeUnit}`, selectedItem?.name]} />
                <Bar
                  dataKey="value"
                  name={`${selectedItem?.name || ''} (${activeUnit})`}
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={64}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}