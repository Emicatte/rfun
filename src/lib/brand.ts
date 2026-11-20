/** The platform's name (Rfun, at rfun.io, since 2026-11-20): everything user-facing reads it from here. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "Rfun",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || null,
};
