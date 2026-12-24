import "./globals.css";
import { Poppins } from "next/font/google";
import type { Metadata, Viewport } from "next";
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-poppins" });
export const metadata: Metadata = { title: "Back-To-School Inventory Planner", icons: "/first-pack-logo.png" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0d1a1d" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className={`${poppins.variable} font-sans`}>{children}</body></html>;
}
