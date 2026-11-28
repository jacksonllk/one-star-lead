import { ImageResponse } from "next/og";
import { HomeCard, OG_FONTS } from "./og/cards";

export const alt = "One Star Lead: find local businesses with unhappy customers";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(<HomeCard button />, { ...size, fonts: OG_FONTS });
}
