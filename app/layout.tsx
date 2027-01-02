import type { Metadata } from "next";
import { Bebas_Neue, Space_Grotesk } from "next/font/google";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-headline",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Crémilo",
  description: "Crémilo - Money Orchestrator",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // --font-display is declared on :root, so the headline font has to be set here, not on <body>.
    <html lang="en" className={bebasNeue.variable}>
      <body className={spaceGrotesk.variable}>
        {children}
      </body>
    </html>
  );
}
