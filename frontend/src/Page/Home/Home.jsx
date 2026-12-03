import Hero from "./Hero";
import MainCategories from "./MainCategories";
import Products from "./Products";
import TopSell from "./TopSell";
import Trust from "./Trust";

export default function Home() {
  return (
    <main className="space-y-12 pb-12 md:space-y-20">
      <Hero />
      <MainCategories />
      <TopSell />
      <Products />
      <Trust />
    </main>
  );
}
