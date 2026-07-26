import type { Metadata } from "next";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { LocationsProvider } from "@/lib/store";
import RoleSwitcher from "@/components/RoleSwitcher";

export const metadata: Metadata = {
  title: "Breaking Map VN — Demo",
  description: "Demo UI/UX tìm địa điểm tập breaking/hiphop công cộng tại Việt Nam",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans" suppressHydrationWarning>
        <LocationsProvider>
          <RoleSwitcher />
          <div className="mx-auto flex min-h-screen max-w-md flex-col bg-surface-bg pt-11">
            {children}
          </div>
        </LocationsProvider>
      </body>
    </html>
  );
}
