import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { MainNavigation } from "@/components/layout/main-navigation";
import { findPriceAlerts } from "@/domain/price-alerts";
import { CookViewBar } from "@/features/cook-view/components/cook-view-bar";
import { SamplesNotice } from "@/features/samples/components/samples-notice";
import { VoiceBar } from "@/features/voice/components/voice-bar";
import { VoiceProvider } from "@/features/voice/voice-context";
import { isCookView } from "@/server/access";
import { getKitchen } from "@/server/kitchen";

/** The frame around every screen: title, tabs, voice control and the sample data notice. */
export default async function KitchenLayout({ children }: { children: ReactNode }) {
  const [kitchen, cookView] = await Promise.all([getKitchen(), isCookView()]);
  const hasSamples = [...Object.values(kitchen.recipes), ...Object.values(kitchen.products)].some(
    (item) => item.isSample,
  );

  return (
    <VoiceProvider>
      <div className="mx-auto flex max-w-[1080px] flex-col gap-2.5 px-4 pt-3 pb-16">
        {cookView && <CookViewBar />}
        <AppHeader />
        {!cookView && <MainNavigation alertCount={findPriceAlerts(kitchen).length} />}
        <VoiceBar />
        <main className="flex flex-col gap-2.5">{children}</main>
        {hasSamples && !cookView && <SamplesNotice />}
      </div>
    </VoiceProvider>
  );
}
