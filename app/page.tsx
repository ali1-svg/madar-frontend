import HeroSection from "./components/HeroSection";
import MarqueeBar from "./components/MarqueeBar";
import ShopByCategory from "./components/ShopByCategory";
import HomeCategorySections from "./components/HomeCategorySections";
import CustomerReviews from "./components/CustomerReviews";
import { getPublicReviews } from "./lib/productsCache";

export const revalidate = 86400; // 24 hours (updated instantly on-demand via admin revalidation)

async function Reviews() {
  return <CustomerReviews initialReviews={await getPublicReviews()} />;
}

// Let the category sections render in parallel with the reviews request.
export default function Home() {

  return (
    <main>
      <HeroSection />
      <MarqueeBar />
      <ShopByCategory />
      <HomeCategorySections />
      <Reviews />
    </main>
  );
}
