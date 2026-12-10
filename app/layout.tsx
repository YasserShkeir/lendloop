import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Gabarito, Instrument_Sans } from "next/font/google";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

// Gabarito for anything that names a thing (headings, tools, buttons);
// Instrument Sans for everything that is read.
const heading = Gabarito({ variable: "--font-heading", subsets: ["latin"] });
const text = Instrument_Sans({ variable: "--font-text", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don't. A tool-lending board for neighbors.",
};

export const viewport: Viewport = { themeColor: "#ffc914" };

const clerkAppearance = {
  variables: {
    colorPrimary: "#0e1a4b",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-text), ui-sans-serif, system-ui, sans-serif",
  },
};

// Clerk's own title uses the name set in its dashboard; say the product's name instead.
const clerkWording = { signIn: { start: { title: "Sign in to LendLoop" } } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${heading.variable} ${text.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <ClerkProvider appearance={clerkAppearance} localization={clerkWording}>
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
