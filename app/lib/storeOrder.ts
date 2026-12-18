import type { Product } from "../components/products/types";
const CATEGORY_ORDER: string[] = [
  // ── آيفون 18 ──
  "ابل ايفون 18 برو ماكس",
  "ابل ايفون 18 برو",
  "ابل ايفون 18",
  // ── آيفون 17 ──
  "أبل آيفون 17 برو ماكس",
  "ابل ايفون 17 برو ماكس",
  "أبل آيفون 17 برو",
  "ابل ايفون 17 برو",
  "أبل آيفون 17 اير",
  "ابل ايفون 17 اير",
  "أبل آيفون 17",
  "ابل ايفون 17",
  // ── آيفون 16 ──
  "ابل ايفون 16 برو ماكس",
  "ابل ايفون 16 برو",
  "ابل ايفون 16 بلس",
  "ابل ايفون 16",
  // ── آيفون 15 ──
  "ابل ايفون 15 برو ماكس",
  "ابل ايفون 15 برو",
  "ابل ايفون 15 بلس",
  "ابل ايفون 15",
  // ── آيفون 14 ──
  "ابل ايفون 14 برو ماكس",
  "ابل ايفون 14 برو",
  "ابل ايفون 14 بلس",
  "ابل ايفون 14",
  // ── آيفون 13 ──
  "ابل ايفون 13 برو ماكس",
  "ابل ايفون 13 برو",
  // ── سامسونج ──
  "سامسونج جالاكسي S26",
  "سامسونج جالاكسي S25",
  "سامسونج جالاكسي S24",
  "سامسونج جالاكسي S23",
  "سامسونج جلاكسي S23 الترا",
  "سامسونج جالاكسي S22",
  // ── باقي الأقسام ──
  "ساعات ابل",
  "ساعات أبل",
  "ساعات ذكية",
  "الساعات الذكية",
  "سماعات ابل",
  "سماعات أبل",
  "أجهزة صوت و سماعات",
  "أجهزة صوت وسماعات",
  "أجهزة بلاي ستيشن",
  "بلاي ستيشن",
  "لابتوبات وشاشات",
  "لابتوبات",
  "الاجهزة اللوحية ايبادات",
  "الأجهزة اللوحية",
  "بطاريات متنقلة وكيابل",
  "بطاريات متنقله",
  "ملحقات",
  "ألعاب الفيديو",
  "العاب",
];

const priority = new Map(CATEGORY_ORDER.map((name,i) => [name.trim().toLowerCase(),i]));
export function getCategoryPriority(cat?: string) {
  return cat ? priority.get(cat.trim().toLowerCase()) ?? 9000 : 9999;
}

function extractModelNumber(p: Product): number {
  const src = `${p.name ?? ""} ${p.category ?? ""}`;
  const nums = (src.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n < 100);
  return nums.length ? Math.max(...nums) : 0;
}

export function sortByNewest(arr: Product[]): Product[] {
  return [...arr].sort((a, b) => {
    // أولاً: ترتيب القسم
    const catDiff = getCategoryPriority(a.category) - getCategoryPriority(b.category);
    if (catDiff !== 0) return catDiff;
    // ثانياً: داخل نفس القسم — رقم الموديل تنازلي
    const modelDiff = extractModelNumber(b) - extractModelNumber(a);
    if (modelDiff !== 0) return modelDiff;
    // ثالثاً: السعر تصاعدي
    const pa = (a.salePrice && a.salePrice > 0 ? a.salePrice : a.originalPrice) ?? 0;
    const pb = (b.salePrice && b.salePrice > 0 ? b.salePrice : b.originalPrice) ?? 0;
    return pa - pb;
  });
}
