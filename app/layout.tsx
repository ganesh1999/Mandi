import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const body = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "MANDI — Modern Agri-Network for Digital Invoicing",
  description:
    "MANDI: Modern Agri-Network for Digital Invoicing — voice-first bookkeeping for Indian fruit & flower wholesale vendors",
  applicationName: "MANDI",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#2f6b3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="hi"
      className={`${display.variable} ${body.variable} h-full antialiased`}
      style={{ colorScheme: "light" }}
    >
      <body className="h-full overflow-hidden text-[var(--mandi-ink)]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
