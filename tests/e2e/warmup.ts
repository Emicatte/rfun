/** The suite runs against `next dev` (the dev IdP and the sandbox are refused in production
 *  builds), so compile every route once before the first test to avoid reload-on-compile. */
export default async function warmup() {
  const base = "http://localhost:3100";
  for (const p of ["/", "/games", "/games/scrapline", "/games/rfun", "/games/ring-shift", "/games/pizza-panic", "/games/dominobreak", "/games/jellymerge", "/games/emoji-down-the-hill", "/games/shootyclocks", "/games/endless-turns", "/games/minesweeping", "/games/stack-it", "/games/bicycles-race", "/games/ball-sort", "/games/rainbow-jump", "/games/tomino", "/games/arrow-escape", "/games/color-connect-3d", "/games/card-stack", "/games/hexagon-stack", "/rfun", "/arcade/ring-shift", "/arcade/pizza-panic", "/arcade/dominobreak", "/arcade/jellymerge", "/arcade/emoji-down-the-hill", "/arcade/shootyclocks", "/arcade/endless-turns", "/arcade/minesweeping", "/arcade/stack-it", "/arcade/bicycles-race", "/arcade/ball-sort", "/arcade/rainbow-jump", "/arcade/tomino", "/arcade/arrow-escape", "/arcade/color-connect-3d", "/arcade/card-stack", "/arcade/hexagon-stack", "/profile", "/support", "/admin", "/admin/products", "/admin/audit", "/recharge/return", "/dev/recharge-sandbox", "/signin-unavailable", "/legal/privacy"]) {
    await fetch(base + p, { redirect: "manual" }).catch(() => {});
  }
}
