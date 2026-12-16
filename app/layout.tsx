import type { Metadata } from "next";
import DiveCurtain from '@/components/DiveCurtain'
import { Inter, Share_Tech_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import SiteChrome from "@/components/SiteChrome";
import Footer from "@/components/Footer";
import { getSiteSettings } from "@/sanity/lib/api";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const shareTechMono = Share_Tech_Mono({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-share-tech-mono",
});

export const metadata: Metadata = {
  title: "Studio Pilz - Creative Technology & Design",
  description: "A creative technology and design studio specializing in web design, development, festival installations, and photography.",
  icons: {
    icon: '/icon.png',
  },
  openGraph: {
    title: "Studio Pilz",
    description: "A creative technology and design studio specializing in web design, development, festival installations, and photography.",
    url: "https://studiopilz.art",
    siteName: "Studio Pilz",
    type: "website",
  },
};

export default async function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  // a project opened over the page (app/@modal)
  modal: React.ReactNode;
}>) {
  const siteSettings = await getSiteSettings()

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${shareTechMono.variable} font-sans antialiased text-black dark:text-white`}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <SiteChrome settings={siteSettings ?? null} />
          {/* always there, so a new page can only land inside it: leaving home swaps the page and
              brings in the footer at once, and side by side the page could end up under it */}
          <div>{children}</div>
          <Footer settings={siteSettings ?? null} />
          <DiveCurtain />
          {modal}
        </ThemeProvider>
      </body>
    </html>
  );
}
