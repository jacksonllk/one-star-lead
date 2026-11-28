import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "600"],
});
// The name beside the logo only (Jackson, 23 Nov: option B; 24 Nov: smaller and lighter). Everything else stays Inter.
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["600"],
});

const name = "One Star Lead";
// 59 characters: search results and link previews show 50 to 60.
const title = "One Star Lead: find local businesses with unhappy customers";
// The title already says what it finds, so the description goes on from there.
const description =
  "Their customers left one star. You are left with the lead. An open source lead finder for freelancers and agencies.";

// metadataBase makes the preview image's address absolute. On Vercel it is the production domain, which Vercel sets on
// every deployment (VERCEL_PROJECT_PRODUCTION_URL, without https://). Elsewhere, link previews need the copy's address.
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(vercel ? `https://${vercel.replace(/^https?:\/\//, "")}` : "http://localhost:3000"),
  title,
  description,
  openGraph: { siteName: name, type: "website", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
