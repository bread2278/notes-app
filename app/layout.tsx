import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { DEFAULT_THEME } from "@/lib/themes";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Notes",
  description: "Private notes, backed by Supabase",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // Default theme for the server render and for visitors without JS.
      // theme-init.js swaps in the saved theme before the first paint, so
      // React would otherwise warn that the attribute changed.
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Must block rendering: it sets data-theme before the first paint, which
            is what prevents a flash of the default theme. A same-origin file,
            so the CSP's script-src 'self' allows it (no inline script). */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- intentional, see above */}
        <script src="/theme-init.js" />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
