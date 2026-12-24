import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const instrument = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Intern Hub · CodeSprint Labs",
  description: "Daily reports, tasks and team chat for CodeSprint Labs interns and mentors.",
  icons: { apple: "/icons/180" },
  appleWebApp: { capable: true, title: "Intern Hub", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4f2eb",
  width: "device-width",
  initialScale: 1,
  // App-like on phones: the page keeps one size (no pinch, double-tap or focus zoom).
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${instrument.variable} h-full antialiased`}>
      <body className="h-full">{children}</body>
    </html>
  );
}
