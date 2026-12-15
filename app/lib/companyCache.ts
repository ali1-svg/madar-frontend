import { cache } from "react";
import { unstable_cache } from "next/cache";

const BACKEND = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const COMPANY_TAG = "company";

const loadCompany = unstable_cache(async () => {
  const res = await fetch(BACKEND + "/api/admin/company", { cache: "no-store" });
  if (!res.ok) throw new Error("Company unavailable");
  return res.json();
}, ["company-data-v2"], { tags: [COMPANY_TAG], revalidate: 86400 });

// Keep transient errors out of the shared data cache.
export const getCompanyData = cache(async () => loadCompany().catch(() => ({})));
