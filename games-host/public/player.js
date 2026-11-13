// Loads an unchanged Unity WebGL build with the same config as the template Unity
// exported (see <game>/index.html), but in a canvas that keeps the game's aspect ratio
// and fits the frame. Usage: /player.html?game=<id>
"use strict";

const GAMES = {
  dominobreak: {
    dir: "/dominobreak/",
    loader: "Build/Dominos.loader.js",
    dataUrl: "Build/Dominos.data",
    frameworkUrl: "Build/Dominos.framework.js",
    codeUrl: "Build/Dominos.wasm",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "StareOutGames",
    productName: "DominoBreak",
    productVersion: "1.0",
    width: 450,
    height: 800,
  },
  "pizza-panic": {
    dir: "/pizza-panic/",
    loader: "Build/PizzaPanicWebGL.loader.js",
    dataUrl: "Build/PizzaPanicWebGL.data.br",
    frameworkUrl: "Build/PizzaPanicWebGL.framework.js.br",
    codeUrl: "Build/PizzaPanicWebGL.wasm.br",
    // Same module with a 512 MB starting heap (games-host/tools/presize-heap.mjs): on phones the
    // kitchen scene behind Start otherwise grows the heap to ~500 MB in steps, and iOS Safari
    // reloads the page at one of them.
    phoneCodeUrl: "Build/PizzaPanicWebGL.mobile.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Pizza Panic",
    productVersion: "1.4",
    width: 480,
    height: 848,
  },
};

// Unity's own analytics (in Pizza Panic: config.uca.cloud.unity3d.com, cdp.cloud.unity3d.com)
// are not allowed to leave the browser: no privacy notice or consent covers them. The CSP would
// block them anyway, but every blocked attempt prints two console errors, so they are answered
// here with an empty response instead: the game carries on, nothing is sent, the console stays
// readable. Everything else goes to the real fetch (and the CSP still applies).
const realFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
  let url;
  try {
    url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, location.href);
  } catch {
    return realFetch(input, init);
  }
  if (url.origin !== location.origin && /(^|\.)unity3d\.com$/.test(url.hostname)) {
    const isConfig = url.hostname.startsWith("config.");
    return Promise.resolve(
      isConfig
        ? new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } })
        : new Response(null, { status: 204 }),
    );
  }
  return realFetch(input, init);
};

const root = document.documentElement;
const canvas = document.getElementById("unity-canvas");
const banner = document.getElementById("banner");
const fill = document.getElementById("bar-fill");
const text = document.getElementById("loading-text");

let aspect = null;

// Phones and tablets: less memory than a computer, and iOS Safari reloads a page that goes over
// its limit without any error. iPadOS reports itself as a Mac, hence the pointer check.
const phone = matchMedia("(pointer: coarse)").matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const params = new URLSearchParams(location.search);

// Tell the page that shows us (the RWorld portal) our load state and aspect ratio, so it can
// size the frame. Nothing else is shared; the payload is not sensitive, hence "*".
function setState(state) {
  root.dataset.state = state;
  if (window.parent !== window) window.parent.postMessage({ type: "rworld:frame", state, aspect }, "*");
}

// The portal may attach its listener after we have already reported (it hydrates later than a
// cached game starts), so it can ask again.
window.addEventListener("message", (e) => {
  if (e.source === window.parent && e.data && e.data.type === "rworld:frame-ping") setState(root.dataset.state);
});

function showBanner(message, type) {
  const div = document.createElement("div");
  div.textContent = String(message);
  if (type === "error") div.className = "error";
  banner.appendChild(div);
  banner.hidden = false;
  if (type !== "error") {
    setTimeout(() => {
      div.remove();
      banner.hidden = banner.children.length === 0;
    }, 5000);
  }
}

function fail(message) {
  setState("error");
  text.textContent = "This game could not start.";
  showBanner(message, "error");
}

function fit(game) {
  const scale = Math.min(window.innerWidth / game.width, window.innerHeight / game.height);
  canvas.style.width = Math.floor(game.width * scale) + "px";
  canvas.style.height = Math.floor(game.height * scale) + "px";
}

function start() {
  const id = params.get("game");
  const game = Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : null;
  if (!game) return fail("Unknown game.");

  aspect = game.width / game.height;
  setState("loading");
  document.title = game.productName;
  document.getElementById("loading-name").textContent = game.productName;
  fit(game);
  window.addEventListener("resize", () => fit(game));

  // On a phone: the presized module when the game has one (unless it already failed there), and
  // at most 1.5 device pixels per CSS pixel. Unity otherwise renders at the full ratio (3 on an
  // iPhone, nine times the pixels of 1), and every render target, post-processing ones included,
  // grows with it. 1.5 still draws these games above their design resolution on a phone.
  const presized = phone && game.phoneCodeUrl && params.get("heap") !== "standard";
  root.dataset.profile = phone ? "phone" : "computer";
  const config = {
    arguments: [],
    dataUrl: game.dir + game.dataUrl,
    frameworkUrl: game.dir + game.frameworkUrl,
    codeUrl: game.dir + (presized ? game.phoneCodeUrl : game.codeUrl),
    ...(phone ? { devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5) } : {}),
    streamingAssetsUrl: game.dir + game.streamingAssetsUrl,
    companyName: game.companyName,
    productName: game.productName,
    productVersion: game.productVersion,
    showBanner,
    // Save files sync to IndexedDB on every change (Unity's recommended mode; the builds' manual
    // JS_FileSystem_Sync calls otherwise print a deprecation warning).
    autoSyncPersistentDataPath: true,
  };

  const script = document.createElement("script");
  script.src = game.dir + game.loader;
  script.onerror = () => fail("The game files could not be loaded.");
  script.onload = () => {
    // createUnityInstance is defined by Unity's loader script.
    window
      .createUnityInstance(canvas, config, (progress) => {
        const pct = Math.round(progress * 100);
        fill.style.width = pct + "%";
        text.textContent = pct < 100 ? `Loading… ${pct}%` : "Starting…";
      })
      .then(() => {
        setState("ready");
        canvas.focus();
      })
      .catch((message) => {
        // A phone that cannot reserve the bigger heap at once gets the standard module (once).
        if (presized) {
          const retry = new URL(location.href);
          retry.searchParams.set("heap", "standard");
          location.replace(retry.href);
          return;
        }
        fail(message);
      });
  };
  document.body.appendChild(script);
}

start();
