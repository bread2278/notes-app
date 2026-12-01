import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import Link from "next/link";
import { SITE_DESCRIPTION, SITE_NAME, siteUrl } from "@/lib/site";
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

// Absolute URLs (og:image, og:url) resolve against SITE_URL. The icon,
// apple-icon, and opengraph-image files in app/ add their own tags.
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: "/",
  },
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
        <footer className="px-4 pt-2 pb-6 text-center text-xs text-muted-foreground">
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            Privacy
          </Link>
          <span aria-hidden="true"> · </span>
          <span>© 2026 Cayden · MIT License</span>
        </footer>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
