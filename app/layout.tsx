import type { Metadata } from "next";
import "./globals.css";
import "./projects.css";

export const metadata: Metadata = {
  title: "QuotePilot · 采购评审",
  description: "采购报价评审与澄清助手",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
