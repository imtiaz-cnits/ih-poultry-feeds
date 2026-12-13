import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "IH Poultry Feeds | মেসার্স ইমাম হাসমী — ফিড, বাচ্চা, ডিম ও পরিবহন ব্যবস্থাপনা",
  description:
    "মেসার্স ইমাম হাসমী (IH Poultry Feeds) — ডিলার: সিপি বাংলাদেশ কোঃ লিঃ। পোল্ট্রি ও মাছের ফিড, ১ দিনের বাচ্চা, ডিম, ঔষধ এবং নিজস্ব পরিবহন ব্যবস্থাপনা সিস্টেম।",
  icons: {
    icon: [{ url: "/fav-icon.png?v=ih2026", type: "image/png" }],
    apple: [{ url: "/fav-icon.png?v=ih2026", type: "image/png" }],
    shortcut: ["/fav-icon.png?v=ih2026"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/fav-icon.png?v=ih2026" type="image/png" />
        <link rel="apple-touch-icon" href="/fav-icon.png?v=ih2026" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@400;500;600;700;800&family=Valley+Sans:ital,wght@0,300..800;1,300..800&display=swap"
          rel="stylesheet"
        />
        <script
          id="theme-initializer"
          async
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var stored = localStorage.getItem('theme');
                if (stored === 'dark') {
                  document.documentElement.classList.add('dark');
                  document.documentElement.setAttribute('light-mode', 'dark');
                  document.documentElement.setAttribute('data-theme', 'dark');
                } else {
                  document.documentElement.classList.remove('dark');
                  document.documentElement.removeAttribute('light-mode');
                  document.documentElement.removeAttribute('data-theme');
                }
              } catch (e) {}
            `,
          }}
          suppressHydrationWarning
        />
      </head>
      <body className="min-h-screen flex flex-col justify-between antialiased">
        <Providers>
          <div className="flex-1 flex flex-col">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
