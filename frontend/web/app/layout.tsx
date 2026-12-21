import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
  },
  title: {
    default: "OpportunityHub — Know if you're eligible before you apply",
    template: "%s · OpportunityHub",
  },
  description:
    "OpportunityHub gathers scattered internships, scholarships, and graduate roles, checks the fine print against your real profile, and keeps every application in one pipeline.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "OpportunityHub — Know if you're eligible before you apply.",
    description:
      "Gather scattered internships, scholarships, and graduate roles. Verify eligibility with exact sentence proof before you apply.",
    type: "website",
    locale: "en_US",
    siteName: "OpportunityHub",
  },
  twitter: {
    card: "summary_large_image",
    title: "OpportunityHub — Know if you're eligible before you apply.",
    description:
      "Gather scattered internships, scholarships, and graduate roles. Verify eligibility with exact sentence proof before you apply.",
  },
};

const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("oh:theme")==="dark"?"dark":"light";document.documentElement.setAttribute("data-theme",t);document.documentElement.classList.toggle("dark",t==="dark");}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col overflow-x-clip bg-[var(--canvas)] text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
