import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BioAuth — 얼굴 인증 서비스",
  description: "안전하고 빠른 얼굴 생체 인증 서비스",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#2563eb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100">
        {/* 모바일 최대 너비 래퍼 */}
        <div className="relative mx-auto min-h-screen max-w-[430px] overflow-hidden bg-white shadow-2xl">
          {children}
        </div>
      </body>
    </html>
  );
}
