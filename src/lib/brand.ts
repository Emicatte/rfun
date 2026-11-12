/** The umbrella brand is provisional: everything user-facing reads the name from here. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "RWorld",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || null,
};
