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
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Pizza Panic",
    productVersion: "1.4",
    width: 480,
    height: 848,
  },
};

const root = document.documentElement;
const canvas = document.getElementById("unity-canvas");
const banner = document.getElementById("banner");
const fill = document.getElementById("bar-fill");
const text = document.getElementById("loading-text");

let aspect = null;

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
  const id = new URLSearchParams(location.search).get("game");
  const game = Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : null;
  if (!game) return fail("Unknown game.");

  aspect = game.width / game.height;
  setState("loading");
  document.title = game.productName;
  document.getElementById("loading-name").textContent = game.productName;
  fit(game);
  window.addEventListener("resize", () => fit(game));

  const config = {
    arguments: [],
    dataUrl: game.dir + game.dataUrl,
    frameworkUrl: game.dir + game.frameworkUrl,
    codeUrl: game.dir + game.codeUrl,
    streamingAssetsUrl: game.dir + game.streamingAssetsUrl,
    companyName: game.companyName,
    productName: game.productName,
    productVersion: game.productVersion,
    showBanner,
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
      .catch((message) => fail(message));
  };
  document.body.appendChild(script);
}

start();
