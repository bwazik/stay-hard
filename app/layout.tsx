import type { Metadata, Viewport } from "next";
import Script from "next/script";

import { ToasterProvider } from "@/components/ui/toast";
import { IosAlertProvider } from "@/components/ui/ios-alert";
import "./globals.css";

// App shell — React port of Fadebook resources/views/layouts/app.blade.php.
// Kept: rtl html, viewport-fit, dual theme-color, manifest, dark+accent
// bootstrap before paint, body classes, centered mobile column, toast mount.
// Dropped (out of scope here): SEO/OG/analytics, Livewire/Alpine/stores,
// verification reminder, global search, bottom nav (hidden on auth screens).

export const metadata: Metadata = {
  title: {
    default: "Stay Hard",
    template: "%s | Stay Hard",
  },
  description: "متابعة التحدي اليومي",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.png",
    apple: "/icons/apple-touch-icon.png",
    other: [
      { rel: "apple-touch-icon", url: "/icons/apple-touch-icon.png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Stay Hard",
    statusBarStyle: "black-translucent",
    startupImage: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

// Runs before paint: OS-default dark mode with localStorage override +
// saved accent color. Inline (not a file) so it executes before CSS paint.
const THEME_BOOTSTRAP = `(function(){try{
if(localStorage.getItem('darkMode')==='true'||(!('darkMode' in localStorage)&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}
else{document.documentElement.classList.remove('dark');}
var saved=localStorage.getItem('banhafade_accent');
if(saved){document.documentElement.style.setProperty('--color-banhafade-accent',saved);}
}catch(e){}})();`;

const SW_REGISTER = `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js');});}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="bg-[#f2f2f7] dark:bg-[#000000] font-sans antialiased text-gray-900 dark:text-gray-100 flex justify-center min-h-screen selection:bg-banhafade-accent/30">
        <Script id="theme-bootstrap" strategy="beforeInteractive">
          {THEME_BOOTSTRAP}
        </Script>
        <Script id="sw-register" strategy="afterInteractive">
          {SW_REGISTER}
        </Script>
        <div className="w-full min-h-screen">
          <ToasterProvider>
            <IosAlertProvider>
              <main className="w-full max-w-md mx-auto relative min-h-screen pb-32 pt-6 px-4 shadow-2xl bg-white/30 dark:bg-white/5">
                {children}
              </main>
            </IosAlertProvider>
          </ToasterProvider>
        </div>
      </body>
    </html>
  );
}
