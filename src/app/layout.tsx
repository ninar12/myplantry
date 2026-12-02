import type { Metadata } from "next"
import localFont from "next/font/local"
import "./globals.css"
import Providers from "@/components/Providers"
import { Analytics } from "@vercel/analytics/next"

// Fonts are self-hosted from @fontsource-variable packages instead of next/font/google,
// so builds don't depend on downloading from Google Fonts (which started crashing
// next/font's Google loader in Dec 2026).
const outfit = localFont({
  src: "../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
})

const plusJakartaSans = localFont({
  src: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  variable: "--font-plus-jakarta",
  weight: "200 800",
  display: "swap",
})

const manrope = localFont({
  src: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
})

export const metadata: Metadata = {
  title: "MyPlantry",
  description: "A plan for your pantry.",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#003527" />
      </head>
      <body
        className={`${outfit.variable} ${plusJakartaSans.variable} ${manrope.variable} antialiased`}>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  )
}
