import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Manrope } from "next/font/google";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { Toaster } from "@/components/toast";
import "./globals.css";

const body = Manrope({ subsets: ["latin"], variable: "--f-body", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-display", weight: ["600", "700"], display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], variable: "--f-mono", weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${mono.variable}`}>
      <body>
        <Toaster>{children}</Toaster>
      </body>
    </html>
  );
}
