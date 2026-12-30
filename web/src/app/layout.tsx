import "./globals.css";

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { APP_NAME } from "@/config";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Recipes, food cost and inventory for a restaurant kitchen.",
};

export const viewport: Viewport = { themeColor: "#f1ede2" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* The painted background stays put while the page scrolls over it. */}
        <div
          aria-hidden
          className="fixed inset-0 -z-10 bg-[linear-gradient(rgb(250_247_240/0.78),rgb(250_247_240/0.78)),url('/kitchen-background.webp')] bg-cover bg-center"
        />
        {children}
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
