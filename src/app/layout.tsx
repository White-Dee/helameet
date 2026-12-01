import type { Metadata } from "next";
import "./globals.css";
import { IdentityProvider } from "@/context/IdentityContext";

export const metadata: Metadata = {
  title: "HelaMeet — Real-Time Video Rooms & Live Collaboration",
  description:
    "Instant browser-based video conferencing with collaborative whiteboards, shared meeting notes, live polls, Q&A, and zero-friction guest access.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090D14] text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
        <IdentityProvider>{children}</IdentityProvider>
      </body>
    </html>
  );
}
