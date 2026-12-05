// Starts Ring Shift. When the portal meters play time it opens this page with ?grant=…, and the
// grant goes with game.js, the one file the server checks (see src/proxy.ts).
(function () {
  var grant = new URLSearchParams(location.search).get("grant");
  var s = document.createElement("script");
  s.src = "game.js" + (grant ? "?grant=" + encodeURIComponent(grant) : "");
  document.body.appendChild(s);
})();
