import { getBulkBanners } from "../../lib/categoriesCache";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { slugConfigs, filterProducts } from "../../lib/categoryConfig";
import { getCatalogIndex, getCards } from "../../lib/productsCache";
import { sortProducts } from "../../lib/sortProducts";
import CategoryPageClient from "./CategoryPageClient";
import { getCompanyData } from "../../lib/companyCache";
import { SITE_URL, DEFAULT_OG_IMAGE, getFullImageUrl, getBreadcrumbJsonLd } from "../../lib/seo";

export const revalidate = 604800;

export function generateStaticParams() {
  return Object.keys(slugConfigs).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  if (!Object.prototype.hasOwnProperty.call(slugConfigs, slug)) notFound();
  const config = slugConfigs[slug];
  const company = await getCompanyData();

  const siteName = company?.nameAr || "مدار للإلكترونيات";
  const label = config?.label ?? slug;
  const parentLabel = config?.parentLabel ?? "";

  const title = parentLabel ? `${label} - ${parentLabel} | اشتري بالتقسيط من ${siteName}` : `${label} | أفضل الأسعار والتقسيط المريح من ${siteName}`;
  const description = `تسوق ${label} بأفضل الأسعار وبالتقسيط المريح بدون فوائد في متجر ${siteName}. ${parentLabel ? `ضمن قسم ${parentLabel}.` : ""} شحن سريع لجميع مناطق المملكة وضمان معتمد على جميع المنتجات.`;

  const ogImage = company?.logo ? getFullImageUrl(company.logo) : DEFAULT_OG_IMAGE;

  return {
    title,
    description,
    keywords: [label, parentLabel, siteName, "أقساط جوالات", "شراء بالتقسيط", "السعودية", "تقسيط بدون فوائد"].filter(Boolean),
    openGraph: {
      type: "website",
      url: `${SITE_URL}/${slug}`,
      title: `${title} | ${siteName}`,
      description,
      siteName,
      locale: "ar_SA",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `${label} - ${siteName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${siteName}`,
      description,
      images: [ogImage],
    },
    alternates: {
      canonical: `${SITE_URL}/${slug}`,
    },
  };
}

export default async function CategorySlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!Object.prototype.hasOwnProperty.call(slugConfigs, slug)) notFound();
  const config = slugConfigs[slug];
  const allProducts = await getCatalogIndex();
  const matches = sortProducts(filterProducts(allProducts, slug));
  const names = Array.from(new Set([
    ...matches.map(p => p.category?.trim()).filter((name): name is string => !!name),
    ...(config.filters.category ? [config.filters.category.trim()] : []),
    ...(config.filters.categories ?? []),
  ]));
  const [initialProducts, banners] = await Promise.all([
    getCards(matches.slice(0, 12)), getBulkBanners(names),
  ]);
  const configured = names.filter(name => Object.hasOwn(banners, name));
  const heroImages = configured.length
    ? Array.from(new Set(configured.flatMap(name => banners[name])))
    : config.heroImages;

  const label = config?.label ?? slug;
  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "الرئيسية", url: "/" },
    { name: config?.parentLabel || "المتجر", url: config?.parentHref || "/store" },
    { name: label, url: `/${slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <CategoryPageClient key={slug} heroImages={heroImages} ids={matches.map(p => p._id)} slug={slug} initialProducts={initialProducts} />
    </>
  );
}
