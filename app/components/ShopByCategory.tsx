import Link from "next/link";
import CategorySlider from "./CategorySlider";
import { getHomeCategories } from "../lib/categoriesCache";
import { resolveCategoryHref } from "../lib/categoryConfig";

type Category = { name: string; count: number; image: string; href: string };

export default async function ShopByCategory() {
  const categories: Category[] = (await getHomeCategories()).map(c => ({ ...c, href: resolveCategoryHref(c.name) }));
  if (!categories.length) return null;

  return (
    <section
      className="w-full bg-white px-4 sm:px-8 lg:px-12 pt-7 pb-8"
      dir="rtl"
    >
      <div className="max-w-7xl mx-auto">
        {/* عنوان */}
        <div className="flex items-center gap-3 mb-6">
          <h2 className="text-base sm:text-lg font-black shrink-0" style={{ color: "#003048" }}>
            تسوق حسب القسم
          </h2>
          <div
            className="flex-1 h-px"
            style={{ background: "linear-gradient(to left, transparent, #D4E8F2 40%, transparent)" }}
          />
          <Link prefetch={false}
            href="/store"
            className="text-xs font-bold shrink-0 transition-colors hover:text-[#003048]"
            style={{ color: "#0889A2" }}
          >
            عرض الكل ←
          </Link>
        </div>

        {/* الدواير */}
        <CategorySlider categories={categories} />
      </div>
    </section>
  );
}
