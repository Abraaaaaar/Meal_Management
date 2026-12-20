import type { Metadata } from "next";
import "./globals.css";
import FooterLinks from "./footer-links";

export const metadata: Metadata = {
  title: "Meal Management",
  description: "Meals, groceries, deposits and settlements for your shared household.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}<footer className="creator-credit"><FooterLinks/></footer></body>
    </html>
  );
}
