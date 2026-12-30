import { DEMO, DemoBanner } from "@/lib/demo-mode";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// What a shared link to the public demo shows. The normal app gets none of it.
const demoTitle = "Money Coach | Live demo";
const demoDescription = "Try Money Coach, a budget app that shows one number: what I can safely spend. No login needed, and all the data is made up.";
const demoImage = { url: "/share.png", width: 1200, height: 630, alt: "Money Coach sample data: $515.79 safe to spend this month" };
const demoMetadata: Metadata = {
  metadataBase: new URL("https://money-coach-demo.vercel.app"),
  title: demoTitle,
  description: demoDescription,
  openGraph: { type: "website", url: "/", siteName: "Money Coach", title: demoTitle, description: demoDescription, images: [demoImage] },
  twitter: { card: "summary_large_image", title: demoTitle, description: demoDescription, images: [demoImage] },
};

export const metadata: Metadata = {
  title: "Money Coach",
  description: "Personal spending, savings and credit tracker",
  ...(DEMO && demoMetadata),
  appleWebApp: { capable: true, title: "Money", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0F11" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The script below may add data-theme before React loads.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Applies the theme picked in Settings before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
