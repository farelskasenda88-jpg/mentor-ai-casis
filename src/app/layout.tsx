import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/pwa";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "Mentor AI", template: "%s · Mentor AI" },
  description: "Bimbingan persiapan seleksi TNI, Polri, Kedinasan, dan lainnya bersama Rumah Binlat.",
  applicationName: "Mentor AI",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Mentor AI", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b1a33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // isi sampai tepi layar HP berponi; jarak aman diatur lewat env(safe-area-inset-*)
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className="min-h-dvh font-sans antialiased">
        {process.env.UJI_COBA === "1" && (
          <div className="bg-danger-600 px-4 py-1.5 text-center text-xs font-bold text-white">
            MODE UJI COBA · jangan memasukkan data siswa sungguhan
          </div>
        )}
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
