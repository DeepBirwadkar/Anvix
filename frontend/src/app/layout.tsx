import type { Metadata } from "next";
import { AuthProvider } from "@/context/AuthContext";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "Anvix — Your AI Learning Twin",
  description:
    "Anvix is a multi-modal AI platform for learners. Chat, scan documents, run scenario simulations and track your knowledge — all in one place.",
  icons: {
    icon: "/anvix-icon.svg",
    shortcut: "/anvix-icon.svg",
    apple: "/anvix-icon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&family=Caveat:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#fff7e8] text-[#1d1b2e] font-sans antialiased min-h-screen selection:bg-[#ffc53d] selection:text-[#1d1b2e]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
