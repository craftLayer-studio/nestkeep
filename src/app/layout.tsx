import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://nestkeep.craftlayer.store"),
  title: { default: "NestKeep: rent, beds and complaints for PGs and hostels", template: "%s | NestKeep" },
  description:
    "NestKeep runs PGs, hostels and co-living in India: bed board, rent ledger with UPI links and reminders, room QR complaints, meal opt-out, visitor log, KYC and deposits.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
