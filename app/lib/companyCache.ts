import { cache } from "react";
import { unstable_cache, unstable_noStore } from "next/cache";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const COMPANY_TAG = "company";

const loadCompany = unstable_cache(async () => {
  const res = await fetch(BACKEND + `/api/admin/company?readAt=${Date.now()}`, { cache: "no-store", signal:AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error("Company unavailable");
  return res.json();
}, ["company-data-v3"], { tags: [COMPANY_TAG], revalidate: 600 });

// Keep transient errors out of the shared data cache.
export const getCompanyData = cache(async () => loadCompany().catch(() => { unstable_noStore(); return {}; }));
