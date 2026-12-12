import { Instrument_Sans, Unbounded } from "next/font/google";

/** Downloaded at build time and served from this site (no request to Google from visitors). */
export const displayFont = Unbounded({ subsets: ["latin"], variable: "--font-display", display: "swap" });
export const bodyFont = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });
