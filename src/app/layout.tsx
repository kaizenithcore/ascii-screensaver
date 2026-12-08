import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ASCII.ATMOSPHERE // Generative Screensaver",
  description:
    "Interactive real-time generative ASCII art screensaver with procedural & WebGL2 scenes, Unicode, Kana, Kaomoji and integrated terminal widgets.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="w-screen h-dvh overflow-hidden bg-[#05060a]">
      <body className="w-screen h-dvh overflow-hidden bg-[#05060a] text-[#d8e2dc] antialiased">
        {children}
      </body>
    </html>
  );
}
