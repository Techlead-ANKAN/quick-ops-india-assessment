import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Request queue | QuickOps",
  description: "Manage operational requests and agent capacity.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
