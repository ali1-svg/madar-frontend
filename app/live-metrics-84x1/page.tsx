"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  FiUsers,
  FiCompass,
  FiSmartphone,
  FiMonitor,
  FiRefreshCw,
  FiExternalLink,
  FiClock,
  FiGlobe,
  FiMapPin,
  FiHelpCircle,
  FiCreditCard,
} from "react-icons/fi";
import {
  SiGoogle,
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiSnapchat,
  SiX,
  SiWhatsapp,
  SiTelegram,
  SiYoutube,
} from "react-icons/si";

interface VisitorLogItem {
  _id: string;
  visitorId: string;
  source: string;
  path?: string;
  entryExplanation?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  flag?: string;
  device: string;
  browser: string;
  os: string;
  createdAt: string;
}

interface SourceItem {
  source: string;
  explanation?: string;
  count: number;
  percentage: string | number;
}

interface CountryItem {
  country: string;
  countryCode: string;
  flag: string;
  count: number;
  percentage: string | number;
}

interface CityItem {
  city: string;
  country: string;
  count: number;
}

interface DeviceItem {
  device: string;
  count: number;
  percentage: string | number;
}

interface StatsData {
  range: string;
  summary: {
    totalPeople: number;
    todayPeople: number;
    totalOrders: number;
    todayOrders: number;
    mobileCount: number;
    desktopCount: number;
  };
  sources: SourceItem[];
  countries: CountryItem[];
  cities: CityItem[];
  devices: DeviceItem[];
  recentVisits: VisitorLogItem[];
}

export default function SecretAnalyticsDashboard() {
  const [range, setRange] = useState<string>("2d");
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const active = useRef<AbortController | null>(null);
  const fetchStats = useCallback(async (selectedRange: string) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    try {
      setLoading(true);
      const res = await fetch(`/api/traffic-stats?range=${encodeURIComponent(selectedRange)}`, {
        cache: "no-store", signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        if (controller.signal.aborted) return;
        setData(json);
        setLastUpdated(new Date());
      }
    } catch (err) {
      if (!controller.signal.aborted) console.error("Error fetching stats:", err);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchStats(range);
    return () => { active.current?.abort(); active.current = null; };
  }, [range, fetchStats]);

  useEffect(() => {
    if (!autoRefresh) return;
    let interval: number;
    const schedule = () => {
      window.clearInterval(interval);
      if (!document.hidden) interval = window.setInterval(() => void fetchStats(range), 60000);
    };
    const onVisibility = () => {
      schedule();
      if (!document.hidden) void fetchStats(range);
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autoRefresh, range, fetchStats]);

  const getSourceIcon = (sourceName: string) => {
    const s = (sourceName || "").toLowerCase();
    if (s.includes("google")) return <SiGoogle className="text-red-500 text-xl" />;
    if (s.includes("facebook")) return <SiFacebook className="text-blue-600 text-xl" />;
    if (s.includes("instagram")) return <SiInstagram className="text-pink-600 text-xl" />;
    if (s.includes("tiktok")) return <SiTiktok className="text-gray-900 dark:text-white text-xl" />;
    if (s.includes("snapchat")) return <SiSnapchat className="text-yellow-500 text-xl" />;
    if (s.includes("x") || s.includes("twitter")) return <SiX className="text-gray-800 dark:text-gray-200 text-xl" />;
    if (s.includes("whatsapp")) return <SiWhatsapp className="text-green-500 text-xl" />;
    if (s.includes("telegram")) return <SiTelegram className="text-sky-500 text-xl" />;
    if (s.includes("youtube")) return <SiYoutube className="text-red-600 text-xl" />;
    if (s.includes("direct") || s.includes("مباشر") || s.includes("بيده")) return <FiCompass className="text-emerald-500 text-xl" />;
    return <FiExternalLink className="text-teal-500 text-xl" />;
  };

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString("ar-SA", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  };

  const topCountry = data?.countries && data.countries.length > 0 ? data.countries[0] : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 lg:p-8 font-sans antialiased" dir="rtl">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                كم واحد دخل الموقع ودخلوا منين؟
              </h1>
              <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs px-2.5 py-0.5 rounded-full font-bold">
                بدون تكرار نهائياً
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              تقرير واضح ومباشر: عدد الأشخاص الفعليين الذين زاروا الموقع، وكيف وصلوا بالتحديد ومن أي دولة.
            </p>
          </div>

          {/* Controls: Range, Refresh, Auto-refresh */}
          <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto justify-between md:justify-end">
            <div className="inline-flex rounded-xl bg-slate-800 p-1 border border-slate-700 text-xs font-semibold">
              <button
                onClick={() => setRange("today")}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  range === "today"
                    ? "bg-emerald-600 text-white font-bold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                اليوم
              </button>
              <button
                onClick={() => setRange("2d")}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  range === "2d"
                    ? "bg-emerald-600 text-white font-bold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                اليوم وإمبارح
              </button>
            </div>

            <button
              onClick={() => fetchStats(range)}
              disabled={loading}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-2 rounded-xl text-xs font-bold transition-all"
              title="تحديث البيانات الآن"
            >
              <FiRefreshCw className={`text-sm ${loading ? "animate-spin text-emerald-400" : ""}`} />
              <span>تحديث</span>
            </button>

            <label className="flex items-center gap-1.5 cursor-pointer bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 px-2.5 py-2 rounded-xl text-xs select-none">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded accent-emerald-500"
              />
              <span className="text-slate-300 text-[11px]">مباشر</span>
            </label>
          </div>
        </header>

        {/* The 5 KPI Boxes: عدد الناس اللي دخلت وعدد الناس اللي طلبت */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          {/* Box 1: Total People */}
          <div className="bg-slate-900 border-2 border-emerald-500/30 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-400 text-xs sm:text-sm font-bold mb-2">
              <span>كم واحد دخل الموقع؟</span>
              <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                <FiUsers className="text-lg" />
              </div>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-emerald-400 tracking-tight">
              {data ? data.summary.totalPeople.toLocaleString("ar-SA") : "..."}{" "}
              <span className="text-sm font-normal text-slate-400">شخص</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 font-medium">
              أشخاص حقيقيين مختلفين (بدون تكرار)
            </div>
          </div>

          {/* Box 2: Today People */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between text-slate-400 text-xs sm:text-sm font-bold mb-2">
              <span>دخلوا النهاردة (اليوم)</span>
              <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl">
                <FiClock className="text-lg" />
              </div>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-blue-400 tracking-tight">
              {data ? data.summary.todayPeople.toLocaleString("ar-SA") : "..."}{" "}
              <span className="text-sm font-normal text-slate-400">شخص</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 font-medium">
              أشخاص دخلوا الموقع لأول مرة اليوم
            </div>
          </div>

          {/* Box 3: Total Unique People Who Ordered */}
          <div className="col-span-2 sm:col-span-1 bg-slate-900 border-2 border-amber-500/50 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden group">
            <div className="flex items-center justify-between text-slate-400 text-xs sm:text-sm font-bold mb-2">
              <span className="text-amber-300">كم شخص طلب؟ (بدون تكرار)</span>
              <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
                <FiCreditCard className="text-lg" />
              </div>
            </div>
            <div className="text-3xl sm:text-4xl font-black text-amber-400 tracking-tight">
              {data ? (data.summary.totalOrders || 0).toLocaleString("ar-SA") : "..."}{" "}
              <span className="text-sm font-normal text-slate-400">شخص</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 font-medium">
              أشخاص أدخلوا البطاقة وراحوا للتحقق (اليوم: <span className="text-amber-300 font-bold">{data ? (data.summary.todayOrders || 0).toLocaleString("ar-SA") : 0}</span>) - بدون تكرار لنفس البطاقة
            </div>
          </div>

          {/* Box 4: Top Country */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between text-slate-400 text-xs sm:text-sm font-bold mb-2">
              <span>أكثر دولة دخلوا منها</span>
              <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                <FiGlobe className="text-lg" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-300 flex items-center gap-2 truncate">
              <span>{topCountry ? topCountry.flag : "🌐"}</span>
              <span className="truncate">{topCountry ? topCountry.country : "قيد التحليل"}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 font-medium">
              {topCountry ? `${topCountry.count.toLocaleString("ar-SA")} شخص (${topCountry.percentage}%)` : "في انتظار البيانات"}
            </div>
          </div>

          {/* Box 5: Device breakdown */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
            <div className="flex items-center justify-between text-slate-400 text-xs sm:text-sm font-bold mb-2">
              <span>جوال ولا كمبيوتر؟</span>
              <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl">
                <FiSmartphone className="text-lg" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-purple-300 flex items-center gap-3">
              <span className="flex items-center gap-1 text-sm font-bold text-slate-200">
                <FiSmartphone className="text-indigo-400" />
                {data ? (data.summary.mobileCount || 0).toLocaleString("ar-SA") : 0} جوال
              </span>
              <span className="text-slate-600">|</span>
              <span className="flex items-center gap-1 text-sm font-bold text-slate-200">
                <FiMonitor className="text-cyan-400" />
                {data ? (data.summary.desktopCount || 0).toLocaleString("ar-SA") : 0} كمبيوتر
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-2 font-medium">
              أغلبية العملاء يتصفحون عبر الهواتف الذكية
            </div>
          </div>
        </div>

        {/* Section 1: دخلو منين؟ (مصادر الزيارات مع الشرح الصريح) */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <FiCompass className="text-emerald-400" />
                دخلوا منين؟ (المصادر بالتفصيل والشرح)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                توضيح صريح ومباشر: كم شخص بحث على جوجل، وكم شخص كتب الرابط بيده، وكم شخص دخل من فيسبوك أو إنستغرام أو واتساب.
              </p>
            </div>
            <span className="text-xs bg-slate-800 text-slate-300 px-3 py-1 rounded-xl font-bold">
              {data?.sources?.length || 0} مصدر
            </span>
          </div>

          {data?.sources && data.sources.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2">
              {data.sources.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition-all space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl mt-0.5">
                        {getSourceIcon(item.source)}
                      </div>
                      <div>
                        <div className="text-base font-black text-white">{item.source}</div>
                        <div className="text-xs font-bold text-emerald-400">
                          {item.count.toLocaleString("ar-SA")} شخص ({item.percentage}%)
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-900/40 p-2.5 rounded-lg leading-relaxed font-medium">
                    💬 <strong>الشرح:</strong> {item.explanation || "تم فتح الرابط مباشرة"}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 text-slate-500 text-sm">
              {loading ? "جارٍ جلب البيانات..." : "لا توجد زيارات مسجلة بعد في هذه الفترة."}
            </div>
          )}
        </section>

        {/* Section 2: سجل الزوار المباشر بالتفصيل */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <FiClock className="text-emerald-400" />
                سجل الأشخاص الذين دخلوا الموقع (شخص بشخص)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                يوضح وقت الدخول، الدولة والمدينة، كيف وصل بالظبط، والصفحة التي دخل عليها.
              </p>
            </div>
            <div className="text-xs text-slate-400 font-mono">
              آخر تحديث: {lastUpdated.toLocaleTimeString("ar-SA")}
            </div>
          </div>

          {data?.recentVisits && data.recentVisits.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold bg-slate-950/60">
                    <th className="py-3 px-3">وقت الدخول</th>
                    <th className="py-3 px-3">الدولة والمدينة</th>
                    <th className="py-3 px-3">المصدر</th>
                    <th className="py-3 px-3 min-w-[280px]">كيف دخل؟ (الشرح بالتفصيل)</th>
                    <th className="py-3 px-3">الصفحة اللي دخل عليها</th>
                    <th className="py-3 px-3">الجهاز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-medium">
                  {data.recentVisits.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap text-slate-300 font-mono">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-bold text-white">
                          <span className="text-base">{item.flag || "🌐"}</span>
                          <span>{item.country || "غير محدد"}</span>
                          {item.city && (
                            <span className="text-slate-400 text-[11px] font-normal">
                              ({item.city})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-200">{item.source}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-300 leading-relaxed">
                        <span className="text-emerald-300 bg-emerald-950/50 border border-emerald-900/50 px-2.5 py-1.5 rounded-md text-xs inline-block">
                          {item.entryExplanation || "زيارة مباشرة للموقع"}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-emerald-400">
                        {item.path === "/" ? "الرئيسية (/)" : item.path || "الرئيسية (/)"}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-300">
                        {item.device === "mobile" ? "جوال 📱" : item.device === "tablet" ? "تابلت" : "كمبيوتر 💻"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-10 text-slate-500 text-sm">
              لا توجد زيارات مسجلة حديثاً بعد.
            </div>
          )}
        </section>

        {/* Section 3: الدول والمدن */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Countries */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <FiGlobe className="text-emerald-400" />
              الدول التي دخل منها الزوار
            </h3>
            {data?.countries && data.countries.length > 0 ? (
              <div className="space-y-2.5">
                {data.countries.map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-xs bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{c.flag}</span>
                      <span className="font-bold text-white">{c.country}</span>
                    </div>
                    <span className="font-bold text-emerald-400 font-mono">
                      {c.count.toLocaleString("ar-SA")} شخص ({c.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-slate-500 text-xs">لا توجد بيانات دول بعد.</div>
            )}
          </div>

          {/* Cities */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <FiMapPin className="text-amber-400" />
              أبرز المدن
            </h3>
            {data?.cities && data.cities.length > 0 ? (
              <div className="space-y-2.5">
                {data.cities.map((city, i) => (
                  <div key={i} className="flex items-center justify-between text-xs bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{city.city}</span>
                      <span className="text-[11px] text-slate-500">({city.country})</span>
                    </div>
                    <span className="font-bold text-amber-400 font-mono">
                      {city.count.toLocaleString("ar-SA")} شخص
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-slate-500 text-xs">يتم تحديد المدن مع استمرار الزيارات.</div>
            )}
          </div>
        </section>

        {/* Tip Box */}
        <div className="bg-emerald-950/20 border border-emerald-900/30 rounded-2xl p-4 text-xs text-slate-300 flex items-start gap-2.5">
          <FiHelpCircle className="text-emerald-400 text-base shrink-0 mt-0.5" />
          <div>
            إذا أردت معرفة كم شخص دخل من إعلان سناب شات أو بوست فيسبوك بالتحديد، ضع في نهاية الرابط:
            <code className="bg-emerald-950/60 text-emerald-300 px-1.5 py-0.5 rounded font-mono mx-1" dir="ltr">
              ?utm_source=snapchat_ad
            </code>
            وسيظهر لك هنا فوراً كم شخص نقر على هذا الإعلان بالتحديد.
          </div>
        </div>

        {/* Footer info */}
        <footer className="text-center text-xs text-slate-600 pt-4 pb-2">
          لوحة مراقبة مصادر الزوار الخاصة بمتجر مدار للإلكترونيات &copy; {new Date().getFullYear()} - صفحة خاصة غير مفهرسة
        </footer>
      </div>
    </div>
  );
}
