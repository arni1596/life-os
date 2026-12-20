import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { PwaRegister } from "@/components/pwa-register";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const instrumentSans = localFont({
  src: "../fonts/instrument/InstrumentSans-Variable.woff2",
  variable: "--font-sans",
  weight: "400 700",
  display: "swap",
  preload: true,
});

const siteUrl = process.env.LIFE_OS_SITE_URL;
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: "Life OS",
  description:
    "A local day planner for full days, minimum days, and the commitments already on the calendar.",
  applicationName: "Life OS",
  icons: {
    icon: [
      { url: `${basePath}/icon.svg`, type: "image/svg+xml" },
      { url: `${basePath}/icon-192.png`, sizes: "192x192", type: "image/png" },
    ],
    apple: `${basePath}/icon-192.png`,
  },
  openGraph: {
    title: "Life OS",
    description:
      "Choose a full day or a minimum day, place flexible tasks into the free windows, and keep the schedule in this browser.",
    type: "website",
    images: [{ url: "social-preview.png", width: 1200, height: 630, alt: "Life OS" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${instrumentSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider>
          <PwaRegister />
          {children}
        </TooltipProvider>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'document.querySelectorAll("[data-boot-date]").forEach(function(node){node.textContent=String(new Date().getDate());});',
          }}
        />
      </body>
    </html>
  );
}
