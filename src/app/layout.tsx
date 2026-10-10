import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { Nav } from "./_components/Nav";
import { ThemeProvider } from "./_components/ThemeContext";
import { ToastProvider } from "./_components/ToastContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "NeoStats — Collaborative Project Management",
  description:
    "Real-time project management: Kanban boards, role-based access, optimistic concurrency and a full audit trail.",
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{if(localStorage.getItem("neostats_theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-paper font-sans text-ink">
        <ThemeProvider>
          <ToastProvider>
            <Suspense fallback={null}>
              <Nav />
            </Suspense>
            <div id="app-content" className="flex flex-1 flex-col">{children}</div>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
