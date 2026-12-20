import { Collections } from "@/components/layout/collections";
import { HeroSection } from "@/components/layout/hero";
import { Navbar } from "@/components/layout/navbar";
import { getGithubStar } from "@/lib/github";
import ChristmasSnow from "@/components/ui/christmas-snow";

export default async function Home() {
  const starsCount = await getGithubStar("NetMods/Drapes-UI");

  return (
    <main className="flex flex-col">
      {/* Home page only. Flakes pass behind [data-snow-occluder] cards; piles stay on top */}
      <ChristmasSnow />
      <Navbar initialStars={starsCount} />
      <HeroSection />
      <Collections />
    </main>
  );
}
