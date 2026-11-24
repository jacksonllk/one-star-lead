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

const title = "One Star Lead";
const description =
  "Find local businesses with unhappy customers, see what their bad reviews say, and get a ready-to-send pitch for each.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { siteName: title, type: "website", title, description },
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
