// Loads an unchanged Unity WebGL build with the same config as the template Unity
// exported (see <game>/index.html), but in a canvas that keeps the game's aspect ratio
// and fits the frame. Usage: /player.html?game=<id>
"use strict";

const GAMES = {
  jellymerge: {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/jellymerge/",
    // File names as Unity exported them (with a space); the browser encodes it as %20.
    loader: "Build/GSS-0001 JellyMerge.loader.js",
    dataUrl: "Build/GSS-0001 JellyMerge.data.gz",
    frameworkUrl: "Build/GSS-0001 JellyMerge.framework.js.gz",
    codeUrl: "Build/GSS-0001 JellyMerge.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "gamesurgestudio",
    productName: "JellyMerge",
    productVersion: "1.0.0",
    width: 480,
    height: 848,
  },
  "emoji-down-the-hill": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/emoji-down-the-hill/",
    loader: "Build/EmojiDownToHill_Webgl.loader.js",
    dataUrl: "Build/EmojiDownToHill_Webgl.data.gz",
    frameworkUrl: "Build/EmojiDownToHill_Webgl.framework.js.gz",
    codeUrl: "Build/EmojiDownToHill_Webgl.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "gamesurgestudio",
    productName: "EmojiDownTheHill",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  shootyclocks: {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/shootyclocks/",
    loader: "Build/ShootyClocks_Webgl.loader.js",
    dataUrl: "Build/ShootyClocks_Webgl.data.gz",
    frameworkUrl: "Build/ShootyClocks_Webgl.framework.js.gz",
    codeUrl: "Build/ShootyClocks_Webgl.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "ShootyClocks",
    productVersion: "1.0",
    width: 448,
    height: 848,
  },
  "endless-turns": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/endless-turns/",
    loader: "Build/EndlessTurn_Webgl.loader.js",
    dataUrl: "Build/EndlessTurn_Webgl.data.gz",
    frameworkUrl: "Build/EndlessTurn_Webgl.framework.js.gz",
    codeUrl: "Build/EndlessTurn_Webgl.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "EndlessTurns",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  // The next three came uncompressed; their files are stored Brotli-compressed (games-host/tools/
  // brotli.mjs) and served with Content-Encoding: br, so the game receives the same bytes.
  minesweeping: {
    studioPanel: true,
    dir: "/minesweeping/",
    loader: "Build/GSS-0005 Minesweeping.loader.js",
    dataUrl: "Build/GSS-0005 Minesweeping.data.br",
    frameworkUrl: "Build/GSS-0005 Minesweeping.framework.js.br",
    codeUrl: "Build/GSS-0005 Minesweeping.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Minesweeping",
    productVersion: "1.0",
    width: 1080,
    height: 1920,
  },
  "stack-it": {
    studioPanel: true,
    dir: "/stack-it/",
    loader: "Build/GSS-0006 StackIt.loader.js",
    dataUrl: "Build/GSS-0006 StackIt.data.br",
    frameworkUrl: "Build/GSS-0006 StackIt.framework.js.br",
    codeUrl: "Build/GSS-0006 StackIt.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Stack It",
    productVersion: "1.0",
    width: 720,
    height: 1280,
  },
  "bicycles-race": {
    studioPanel: true,
    dir: "/bicycles-race/",
    loader: "Build/GSS-0008 BicyclesRace.loader.js",
    dataUrl: "Build/GSS-0008 BicyclesRace.data.br",
    frameworkUrl: "Build/GSS-0008 BicyclesRace.framework.js.br",
    codeUrl: "Build/GSS-0008 BicyclesRace.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GameSurgeStudio",
    productName: "Bicycles Race",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  "ball-sort": {
    studioPanel: true,
    dir: "/ball-sort/",
    loader: "Build/GSS-0009 BallSort.loader.js",
    dataUrl: "Build/GSS-0009 BallSort.data.gz",
    frameworkUrl: "Build/GSS-0009 BallSort.framework.js.gz",
    codeUrl: "Build/GSS-0009 BallSort.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Ball Sort",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  // Came uncompressed: stored Brotli-compressed (tools/brotli.mjs), same bytes once decoded.
  "rainbow-jump": {
    studioPanel: true,
    dir: "/rainbow-jump/",
    loader: "Build/GSS-0010 RainbowJump.loader.js",
    dataUrl: "Build/GSS-0010 RainbowJump.data.br",
    frameworkUrl: "Build/GSS-0010 RainbowJump.framework.js.br",
    codeUrl: "Build/GSS-0010 RainbowJump.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Rainbow_Jump",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  tomino: {
    studioPanel: true,
    // Its (older) Unity loader runs the framework from a blob: URL; see frameworkFromBlob below.
    frameworkFromBlob: true,
    dir: "/tomino/",
    loader: "Build/GSS-0011 Tomino.loader.js",
    dataUrl: "Build/GSS-0011 Tomino.data.br",
    frameworkUrl: "Build/GSS-0011 Tomino.framework.js.br",
    codeUrl: "Build/GSS-0011 Tomino.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Tomino",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  // Came uncompressed with hashed file names (and a Windows build in the same ZIP, not copied):
  // stored as Brotli (tools/brotli.mjs).
  "arrow-escape": {
    studioPanel: true,
    dir: "/arrow-escape/",
    loader: "Build/ec02c42475681b2ff1e52b4d6f157078.loader.js",
    dataUrl: "Build/f1df4e8cb0dc833e1b024fbcbf7d6fec.data.br",
    frameworkUrl: "Build/6a769dcc2c3db69f19439b5ebe3eed47.framework.js.br",
    codeUrl: "Build/02a8158cfb5c97cacd4c0498ea968e0d.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "ArrowEscape",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  // Came as .unityweb files: gzip with Unity's marker. Stored under .gz names (same bytes) so the
  // host sends Content-Encoding: gzip instead of the loader unpacking them in a worker.
  "color-connect-3d": {
    studioPanel: true,
    // Older Unity loader, like Tomino's: runs framework.js from a blob: URL.
    frameworkFromBlob: true,
    dir: "/color-connect-3d/",
    loader: "Build/GSS-0012 ColorConnect3D.loader.js",
    dataUrl: "Build/GSS-0012 ColorConnect3D.data.gz",
    frameworkUrl: "Build/GSS-0012 ColorConnect3D.framework.js.gz",
    codeUrl: "Build/GSS-0012 ColorConnect3D.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "ColorConnect3D",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  // The next two came uncompressed (stored as Brotli). Their ZIPs also held an older
  // "GSS-0013 PuzzleGame" build in Build/, not referenced by their index.html and not copied.
  "card-stack": {
    studioPanel: true,
    dir: "/card-stack/",
    loader: "Build/GSS-0013 CardStack.loader.js",
    dataUrl: "Build/GSS-0013 CardStack.data.br",
    frameworkUrl: "Build/GSS-0013 CardStack.framework.js.br",
    codeUrl: "Build/GSS-0013 CardStack.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "CardStack",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "hexagon-stack": {
    studioPanel: true,
    dir: "/hexagon-stack/",
    loader: "Build/GSS-0013 HexagonStack.loader.js",
    dataUrl: "Build/GSS-0013 HexagonStack.data.br",
    frameworkUrl: "Build/GSS-0013 HexagonStack.framework.js.br",
    codeUrl: "Build/GSS-0013 HexagonStack.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "HexagonStack",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "park-inc": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/park-inc/",
    loader: "Build/Park Inc.loader.js",
    dataUrl: "Build/Park Inc.data.gz",
    frameworkUrl: "Build/Park Inc.framework.js.gz",
    codeUrl: "Build/Park Inc.wasm.gz",
    // Its loader runs framework.js from a blob:, which the CSP refuses (see tomino).
    frameworkFromBlob: true,
    companyName: "DefaultCompany",
    productName: "Park Inc",
    productVersion: "1.3.6",
    width: 440,
    height: 777,
  },
  "rescue-animal": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/rescue-animal/",
    loader: "Build/Pet Doctor.loader.js",
    dataUrl: "Build/Pet Doctor.data.gz",
    frameworkUrl: "Build/Pet Doctor.framework.js.gz",
    codeUrl: "Build/Pet Doctor.wasm.gz",
    companyName: "DefaultCompany",
    productName: "RescueAnimals",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  "tile-match": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/tile-match/",
    loader: "Build/Tile Match.loader.js",
    dataUrl: "Build/Tile Match.data.gz",
    frameworkUrl: "Build/Tile Match.framework.js.gz",
    codeUrl: "Build/Tile Match.wasm.gz",
    companyName: "GSS Games",
    productName: "Tile Match",
    productVersion: "1.0.0",
    width: 440,
    height: 777,
  },
  "vehicle-factory": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/vehicle-factory/",
    loader: "Build/Vehicle Factory.loader.js",
    dataUrl: "Build/Vehicle Factory.data.gz",
    frameworkUrl: "Build/Vehicle Factory.framework.js.gz",
    codeUrl: "Build/Vehicle Factory.wasm.gz",
    companyName: "DefaultCompany",
    productName: "VehicleFactory",
    productVersion: "1.2.2",
    width: 440,
    height: 777,
  },
  "endless-runner": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/endless-runner/",
    loader: "Build/Epic Runner.loader.js",
    dataUrl: "Build/Epic Runner.data.gz",
    frameworkUrl: "Build/Epic Runner.framework.js.gz",
    codeUrl: "Build/Epic Runner.wasm.gz",
    // Its loader runs framework.js from a blob:, which the CSP refuses (see tomino).
    frameworkFromBlob: true,
    companyName: "DefaultCompany",
    productName: "EndlessRunner",
    productVersion: "1.0.0",
    width: 440,
    height: 777,
  },
  "puzzle-match": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/puzzle-match/",
    loader: "Build/PuzzleMatchKit.loader.js",
    dataUrl: "Build/PuzzleMatchKit.data.gz",
    frameworkUrl: "Build/PuzzleMatchKit.framework.js.gz",
    codeUrl: "Build/PuzzleMatchKit.wasm.gz",
    // Its loader runs framework.js from a blob:, which the CSP refuses (see tomino).
    frameworkFromBlob: true,
    companyName: "GSS Games",
    productName: "Puzzle Match",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  "water-sort-puzzle": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/water-sort-puzzle/",
    loader: "Build/Water Sort Puzzle.loader.js",
    dataUrl: "Build/Water Sort Puzzle.data.gz",
    frameworkUrl: "Build/Water Sort Puzzle.framework.js.gz",
    codeUrl: "Build/Water Sort Puzzle.wasm.gz",
    companyName: "Dotmob",
    productName: "Water Puzzle",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  "squad-shooter": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/squad-shooter/",
    loader: "Build/Squad Shooter.loader.js",
    dataUrl: "Build/Squad Shooter.data.br",
    frameworkUrl: "Build/Squad Shooter.framework.js.br",
    codeUrl: "Build/Squad Shooter.wasm.br",
    companyName: "GSS Games",
    productName: "Squad Shooter",
    productVersion: "1.0.0.0",
    width: 440,
    height: 777,
  },
  "cube-jump": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/cube-jump/",
    loader: "Build/Cube Jump.loader.js",
    dataUrl: "Build/Cube Jump.data.gz",
    frameworkUrl: "Build/Cube Jump.framework.js.gz",
    codeUrl: "Build/Cube Jump.wasm.gz",
    companyName: "GSS Games",
    productName: "Cube Jump",
    productVersion: "1.1",
    width: 440,
    height: 777,
  },
  "brick-breaker": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/brick-breaker/",
    loader: "Build/Brick Breaker.loader.js",
    dataUrl: "Build/Brick Breaker.data.br",
    frameworkUrl: "Build/Brick Breaker.framework.js.br",
    codeUrl: "Build/Brick Breaker.wasm.br",
    companyName: "GSS Games",
    productName: "Brick Breaker",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  connect: {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/connect/",
    loader: "Build/GSS-0024 Connect.loader.js",
    dataUrl: "Build/GSS-0024 Connect.data.gz",
    frameworkUrl: "Build/GSS-0024 Connect.framework.js.gz",
    codeUrl: "Build/GSS-0024 Connect.wasm.gz",
    companyName: "DefaultCompany",
    productName: "Connect",
    productVersion: "1",
    width: 440,
    height: 777,
  },
  "match-fresh-juice": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/match-fresh-juice/",
    loader: "Build/Match Fresh Juice.loader.js",
    dataUrl: "Build/Match Fresh Juice.data.gz",
    frameworkUrl: "Build/Match Fresh Juice.framework.js.gz",
    codeUrl: "Build/Match Fresh Juice.wasm.gz",
    companyName: "GSS Games",
    productName: "Match Fresh Juice",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "fast-food-rush": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/fast-food-rush/",
    loader: "Build/Fast Food Rush.loader.js",
    dataUrl: "Build/Fast Food Rush.data.gz",
    frameworkUrl: "Build/Fast Food Rush.framework.js.gz",
    codeUrl: "Build/Fast Food Rush.wasm.gz",
    companyName: "GSS Games",
    productName: "Fast Food Rush",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "bus-stop-jam": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/bus-stop-jam/",
    loader: "Build/Bus Stop Jam.loader.js",
    dataUrl: "Build/Bus Stop Jam.data.br",
    frameworkUrl: "Build/Bus Stop Jam.framework.js.br",
    codeUrl: "Build/Bus Stop Jam.wasm.br",
    companyName: "GSS Games",
    productName: "Bus Stop Jam",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "ball-hop": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/ball-hop/",
    loader: "Build/GSS-0030 BallHop.loader.js",
    dataUrl: "Build/GSS-0030 BallHop.data.gz",
    frameworkUrl: "Build/GSS-0030 BallHop.framework.js.gz",
    codeUrl: "Build/GSS-0030 BallHop.wasm.gz",
    companyName: "sansdevs",
    productName: "BallHop",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  "tennis-smash": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/tennis-smash/",
    loader: "Build/GSS-0036 TennisSmash.loader.js",
    dataUrl: "Build/GSS-0036 TennisSmash.data.gz",
    frameworkUrl: "Build/GSS-0036 TennisSmash.framework.js.gz",
    codeUrl: "Build/GSS-0036 TennisSmash.wasm.gz",
    companyName: "DefaultCompany",
    productName: "TennisSmash",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  "foam-shooter": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/foam-shooter/",
    loader: "Build/GSS-0035 FoamShooter.loader.js",
    dataUrl: "Build/GSS-0035 FoamShooter.data.gz",
    frameworkUrl: "Build/GSS-0035 FoamShooter.framework.js.gz",
    codeUrl: "Build/GSS-0035 FoamShooter.wasm.gz",
    companyName: "DefaultCompany",
    productName: "FoamShooter",
    productVersion: "1.0.0",
    width: 440,
    height: 777,
  },
  "boat-ride": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/boat-ride/",
    loader: "Build/GSS-0036 BoatRide.loader.js",
    dataUrl: "Build/GSS-0036 BoatRide.data.br",
    frameworkUrl: "Build/GSS-0036 BoatRide.framework.js.br",
    codeUrl: "Build/GSS-0036 BoatRide.wasm.br",
    companyName: "DefaultCompany",
    productName: "BoatRide",
    productVersion: "0.1",
    width: 440,
    height: 777,
  },
  "knife-hit": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/knife-hit/",
    loader: "Build/Knife Hit.loader.js",
    dataUrl: "Build/Knife Hit.data.gz",
    frameworkUrl: "Build/Knife Hit.framework.js.gz",
    codeUrl: "Build/Knife Hit.wasm.gz",
    companyName: "Moana Games",
    productName: "Knife Hit",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
  "merge-room": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/merge-room/",
    loader: "Build/Merge Room.loader.js",
    dataUrl: "Build/Merge Room.data.gz",
    frameworkUrl: "Build/Merge Room.framework.js.gz",
    codeUrl: "Build/Merge Room.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS Games",
    productName: "Merge Room",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "stealth-assassins": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/stealth-assassins/",
    loader: "Build/Stealth Assassins.loader.js",
    dataUrl: "Build/Stealth Assassins.data.gz",
    frameworkUrl: "Build/Stealth Assassins.framework.js.gz",
    codeUrl: "Build/Stealth Assassins.wasm.gz",
    companyName: "GSS Games",
    productName: "Stealth Assassin",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "hide-find-seek": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/hide-find-seek/",
    loader: "Build/Hide Find Seek.loader.js",
    dataUrl: "Build/Hide Find Seek.data.gz",
    frameworkUrl: "Build/Hide Find Seek.framework.js.gz",
    codeUrl: "Build/Hide Find Seek.wasm.gz",
    companyName: "GSS Games",
    productName: "Hide Find Seek",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  // GSS-0041…0049 (2026-12-08). Perfect Hotel came uncompressed and is stored as Brotli.
  "perfect-hotel": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/perfect-hotel/",
    loader: "Build/Perfect Hotel.loader.js",
    dataUrl: "Build/Perfect Hotel.data.br",
    frameworkUrl: "Build/Perfect Hotel.framework.js.br",
    codeUrl: "Build/Perfect Hotel.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "Perfect Hotel",
    productVersion: "0.0.1",
    width: 440,
    height: 777,
  },
  "prison-escape-plan": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/prison-escape-plan/",
    loader: "Build/Prison Escape Plan.loader.js",
    dataUrl: "Build/Prison Escape Plan.data.gz",
    frameworkUrl: "Build/Prison Escape Plan.framework.js.gz",
    codeUrl: "Build/Prison Escape Plan.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS Games",
    productName: "PRISON ESCAPE PLAN",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "stamp-it": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/stamp-it/",
    loader: "Build/Stamp It.loader.js",
    dataUrl: "Build/Stamp It.data.gz",
    frameworkUrl: "Build/Stamp It.framework.js.gz",
    codeUrl: "Build/Stamp It.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS Games",
    productName: "Stamp it",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "war-friends": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/war-friends/",
    loader: "Build/War Friends.loader.js",
    dataUrl: "Build/War Friends.data.gz",
    frameworkUrl: "Build/War Friends.framework.js.gz",
    codeUrl: "Build/War Friends.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS Games",
    productName: "War Friends",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "zombie-drive": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/zombie-drive/",
    loader: "Build/Zombie Drive.loader.js",
    dataUrl: "Build/Zombie Drive.data.br",
    frameworkUrl: "Build/Zombie Drive.framework.js.br",
    codeUrl: "Build/Zombie Drive.wasm.br",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS Games",
    productName: "Zombie Drive",
    productVersion: "0.1.0",
    width: 440,
    height: 777,
  },
  "rescue-hero-2": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/rescue-hero-2/",
    loader: "Build/GSS-0045 RescueHero2.loader.js",
    dataUrl: "Build/GSS-0045 RescueHero2.data.gz",
    frameworkUrl: "Build/GSS-0045 RescueHero2.framework.js.gz",
    codeUrl: "Build/GSS-0045 RescueHero2.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "GSS",
    productName: "HeroRescue2",
    productVersion: "1.5",
    width: 440,
    height: 777,
  },
  "zigzag-infinite-runner": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs). Landscape.
    studioPanel: true,
    dir: "/zigzag-infinite-runner/",
    loader: "Build/GSS-0036 ZigzagInfiniteRunner.loader.js",
    dataUrl: "Build/GSS-0036 ZigzagInfiniteRunner.data.gz",
    frameworkUrl: "Build/GSS-0036 ZigzagInfiniteRunner.framework.js.gz",
    codeUrl: "Build/GSS-0036 ZigzagInfiniteRunner.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefaultCompany",
    productName: "ZigzagInfiniteRunnner",
    productVersion: "1.0",
    width: 777,
    height: 440,
  },
  "master-gun": {
    // Game Surge Studios: reads its control panel (STUDIO_PANEL in headers.mjs).
    studioPanel: true,
    dir: "/master-gun/",
    loader: "Build/GSS-0049 MasterGun.loader.js",
    dataUrl: "Build/GSS-0049 MasterGun.data.gz",
    frameworkUrl: "Build/GSS-0049 MasterGun.framework.js.gz",
    codeUrl: "Build/GSS-0049 MasterGun.wasm.gz",
    streamingAssetsUrl: "StreamingAssets",
    companyName: "DefautCompany",
    productName: "Master Gun",
    productVersion: "1.0",
    width: 440,
    height: 777,
  },
};

// Unity's own analytics (config.uca.cloud.unity3d.com, cdp.cloud.unity3d.com), which Unity builds
// can call, are not allowed to leave the browser: no privacy notice or consent covers them. The CSP would
// block them anyway, but every blocked attempt prints two console errors, so they are answered
// here with an empty response instead: the game carries on, nothing is sent, the console stays
// readable. Everything else goes to the real fetch (and the CSP still applies).
const realFetch = window.fetch.bind(window);
/** The game this page runs, set by start(); read by the fetch rules below. */
let currentGame = null;
window.fetch = function (input, init) {
  let url;
  try {
    url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, location.href);
  } catch {
    return realFetch(input, init);
  }
  // Firebase: only Game Surge Studios' games may reach their studio's control panel (they read a
  // ServiceStatus before starting and send play time per device; allowed by the owner, and the
  // only outside address in the CSP). Any other Firebase call, or a call from another game, fails
  // the way the CSP would make it fail, as a network error, without the CSP's console errors.
  if (url.origin !== location.origin && /(^|\.)firebaseio\.com$/.test(url.hostname)) {
    if (currentGame?.studioPanel && url.origin === "https://panelstatus-default-rtdb.firebaseio.com") {
      return realFetch(input, init);
    }
    return Promise.reject(new TypeError("Failed to fetch"));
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
// ?device=phone|computer overrides the guess (for testing a phone build on a computer).
const params = new URLSearchParams(location.search);
const phone =
  params.get("device") === "phone" ||
  (params.get("device") !== "computer" &&
    (matchMedia("(pointer: coarse)").matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)));

// Tell the page that shows us (the Rfun portal) our load state and aspect ratio, so it can
// size the frame. Nothing else is shared; the payload is not sensitive, hence "*".
function setState(state) {
  root.dataset.state = state;
  // input: true says this page reports the player's input (below), so the portal may pause a game
  // nobody is playing.
  if (window.parent !== window) window.parent.postMessage({ type: "rworld:frame", state, aspect, input: true }, "*");
}

// The portal may attach its listener after we have already reported (it hydrates later than a
// cached game starts), so it can ask again.
// It may also pause and resume the game when the portal meters play time (the portal's own page is
// the only parent the CSP frame-ancestors allows). Pausing stops Unity's main loop: no frame,
// no game logic and no input handling run until the portal resumes it. Not a CSS overlay.
// A pause is three things, all real: Unity's main loop stops (no frame, no game logic), its Web
// Audio contexts are suspended (looping music would otherwise keep playing), and input events are
// stopped before they reach the game (Unity queues them and would apply them on resume). The
// portal is told whether the pause took effect; a build without pauseMainLoop is closed instead.
let unity = null;
let pauseWanted = false;
window.addEventListener("message", (e) => {
  if (e.source !== window.parent || !e.data) return;
  if (e.data.type === "rworld:frame-ping") setState(root.dataset.state);
  else if (e.data.type === "rworld:pause") setPaused(true);
  else if (e.data.type === "rworld:resume") setPaused(false);
});

const audioContexts = [];
for (const name of ["AudioContext", "webkitAudioContext"]) {
  const Real = window[name];
  if (typeof Real !== "function") continue;
  const Tracked = function (...args) {
    const ctx = new Real(...args);
    audioContexts.push(ctx);
    return ctx;
  };
  Tracked.prototype = Real.prototype;
  window[name] = Tracked;
}

const INPUT = ["pointerdown", "pointerup", "pointermove", "mousedown", "mouseup", "mousemove", "click", "dblclick", "contextmenu", "wheel", "touchstart", "touchmove", "touchend", "touchcancel", "keydown", "keyup", "keypress"];
// The portal pauses a game nobody is playing (its game time is charged only for play): each input
// tells it someone is there, at most once every 2 s. Only that it happened, never what it was.
let inputReportedAt = -Infinity;
function reportInput() {
  if (window.parent === window) return;
  const now = performance.now();
  if (now - inputReportedAt < 2000) return;
  inputReportedAt = now;
  window.parent.postMessage({ type: "rworld:input" }, "*");
}
// Registered before Unity's own listeners, in the capture phase of the window: runs first.
for (const type of INPUT) {
  window.addEventListener(
    type,
    (e) => {
      if (!pauseWanted) return reportInput();
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    },
    { capture: true, passive: false },
  );
}

function setPaused(paused) {
  pauseWanted = paused;
  root.dataset.paused = paused ? "1" : "0";
  for (const ctx of audioContexts) {
    if (paused && ctx.state === "running") ctx.suspend().catch(() => {});
    else if (!paused && ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  const m = unity && unity.Module;
  // Not loaded yet: the pause is applied as soon as the instance exists (see start()).
  const supported = !m || (typeof m.pauseMainLoop === "function" && typeof m.resumeMainLoop === "function");
  if (m && supported) {
    if (paused) m.pauseMainLoop();
    else m.resumeMainLoop();
  }
  if (window.parent !== window) window.parent.postMessage({ type: "rworld:paused", paused, supported }, "*");
}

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
  currentGame = game;

  aspect = game.width / game.height;
  setState("loading");
  document.title = game.productName;
  document.getElementById("loading-name").textContent = game.productName;
  fit(game);
  window.addEventListener("resize", () => fit(game));

  // On a phone: the data file with ASTC textures when the game has one (Unity's own way to ship a
  // mobile variant: same engine, other data), and at most 1.5 device pixels per CSS pixel. Unity
  // otherwise renders at the full ratio (3 on an iPhone, nine times the pixels of 1), and every
  // render target, post-processing ones included, grows with it. 1.5 still draws these games above
  // their design resolution on a phone.
  root.dataset.profile = phone ? "phone" : "computer";
  const dataUrl = game.dir + (phone && game.phoneDataUrl ? game.phoneDataUrl : game.dataUrl);
  // A play grant from the portal (when it meters play time) goes with the engine file, the one
  // the games host checks before serving.
  const grant = params.get("grant");
  const frameworkUrl = game.dir + game.frameworkUrl + (grant ? "?grant=" + encodeURIComponent(grant) : "");
  const config = {
    arguments: [],
    dataUrl,
    frameworkUrl,
    codeUrl: game.dir + (phone && game.phoneCodeUrl ? game.phoneCodeUrl : game.codeUrl),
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

  if (game.frameworkFromBlob) frameworkFromOwnUrl(config.frameworkUrl);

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
      .then((instance) => {
        unity = instance;
        if (pauseWanted) setPaused(true);
        setState("ready");
        canvas.focus();
        watchHeap(instance, dataUrl);
      })
      .catch((message) => fail(message));
  };
  document.body.appendChild(script);
}

// Older Unity loaders download framework.js, wrap it in a Blob and run it from a blob: URL. Our CSP
// allows scripts only from this origin, so that script would be blocked. The bytes in the Blob are
// the file the loader just downloaded, so hand the loader the file's own URL instead: the browser
// runs the same framework.js from its HTTP cache, under the strict CSP. Only the first JavaScript
// Blob is redirected (the framework); everything else goes to the real createObjectURL.
function frameworkFromOwnUrl(frameworkUrl) {
  const real = URL.createObjectURL.bind(URL);
  const realRevoke = URL.revokeObjectURL.bind(URL);
  const own = new URL(frameworkUrl, location.href).href;
  let used = false;
  URL.createObjectURL = (obj) => {
    if (!used && obj instanceof Blob && obj.type === "application/javascript") {
      used = true;
      return own;
    }
    return real(obj);
  };
  URL.revokeObjectURL = (url) => (url === own ? undefined : realRevoke(url));
}

// The game's memory (the WebAssembly heap) in MB, on the page for tests; with ?debug=1 also on
// screen, with what the device supports, to diagnose a phone that still runs out of memory.
function watchHeap(instance, dataUrl) {
  let note = null;
  if (params.get("debug") === "1") {
    note = document.createElement("div");
    note.className = "debug";
    document.body.appendChild(note);
  }
  const gl = note ? document.createElement("canvas").getContext("webgl2") : null;
  const astc = gl ? Boolean(gl.getExtension("WEBGL_compressed_texture_astc")) : null;
  const update = () => {
    const heap = instance.Module && instance.Module.HEAPU8;
    if (!heap) return;
    root.dataset.heap = String(Math.round(heap.buffer.byteLength / 1048576));
    if (note) {
      note.textContent = `${root.dataset.profile} · heap ${root.dataset.heap} MB · ratio ${(canvas.width / canvas.clientWidth).toFixed(2)} · ASTC ${astc} · ${dataUrl.split("/").pop()}`;
    }
  };
  update();
  setInterval(update, 2000);
}

start();
