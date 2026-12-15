import { MetadataRoute } from "next";
import { SITE_URL } from "./lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/_next/static/", "/_next/image/", "/og-image.png", "/og-image.jpg", "/logo.webp", "/favicon.ico"],
        disallow: ["/admin/", "/checkout/verify/", "/api/", "/live-metrics-84x1/"],
      },
      {
        userAgent: [
          "Scrapy",
          "HttpClient",
          "Python-urllib",
          "python-requests",
          "aiohttp",
          "httpx",
          "Wget",
          "curl",
        ],
        disallow: ["/"],
      },
      {
        userAgent: "Googlebot",
        allow: "/",
        disallow: ["/admin/", "/checkout/verify/", "/api/", "/live-metrics-84x1/"],
      },
      {
        userAgent: "Googlebot-Image",
        allow: ["/", "/public/", "/_next/image/"],
      },
      {
        userAgent: "Bingbot",
        allow: "/",
        disallow: ["/admin/", "/checkout/verify/", "/api/", "/live-metrics-84x1/"],
      },
      {
        userAgent: "Twitterbot",
        allow: "/",
      },
      {
        userAgent: "facebookexternalhit",
        allow: "/",
      },
      {
        userAgent: "WhatsApp",
        allow: "/",
      },
      {
        userAgent: "TelegramBot",
        allow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
