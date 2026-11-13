// Makes a copy of a Unity WebAssembly module whose heap starts at a given size, for phones.
//
// Why: Unity builds start with a small heap (here 32 MB) and grow it while the game loads. Each
// growth needs a new, larger block of memory and, on iOS Safari, a copy of the old one, so at the
// moment of growing the page briefly holds both. Pizza Panic grows to about 500 MB when Start loads
// its kitchen scene; on an iPhone that peak goes over the memory Safari allows a page, and Safari
// silently reloads it. Unity's own advice for mobile browsers is to set the initial heap to the
// game's typical usage (Player Settings > Web > Initial Memory Size). We cannot rebuild the game,
// so this writes that same setting into the module's memory section; the code is untouched and
// the heap can still grow past it if a game ever needs more.
//
// Usage: node games-host/tools/presize-heap.mjs <in.wasm[.br]> <out.wasm[.br]> <initial MB>
import { readFileSync, writeFileSync } from "node:fs";
import zlib from "node:zlib";

const [input, output, mbArg] = process.argv.slice(2);
const mb = Number(mbArg);
if (!input || !output || !Number.isInteger(mb) || mb < 16 || mb > 2048) {
  console.error("usage: presize-heap.mjs <in.wasm[.br]> <out.wasm[.br]> <initial MB, 16-2048>");
  process.exit(2);
}

let wasm = readFileSync(input);
if (input.endsWith(".br")) wasm = zlib.brotliDecompressSync(wasm);
if (wasm.readUInt32BE(0) !== 0x0061736d) throw new Error("not a WebAssembly module");

function readLeb(buf, pos) {
  let value = 0;
  let shift = 0;
  let byte;
  do {
    byte = buf[pos++];
    value += (byte & 0x7f) * 2 ** shift;
    shift += 7;
  } while (byte & 0x80);
  return { value, pos };
}
function leb(value) {
  const out = [];
  do {
    let byte = value % 128;
    value = Math.floor(value / 128);
    if (value > 0) byte |= 0x80;
    out.push(byte);
  } while (value > 0);
  return Buffer.from(out);
}

const pages = (mb * 1024 * 1024) / 65536;
const parts = [wasm.subarray(0, 8)];
let pos = 8;
let patched = false;
while (pos < wasm.length) {
  const id = wasm[pos];
  const size = readLeb(wasm, pos + 1);
  const start = size.pos;
  const end = start + size.value;
  if (id === 5) {
    // Memory section: count, then for each memory: flags, initial pages, [maximum pages].
    let p = start;
    const count = readLeb(wasm, p);
    p = count.pos;
    if (count.value !== 1) throw new Error(`expected one memory, found ${count.value}`);
    const flags = readLeb(wasm, p);
    p = flags.pos;
    const initial = readLeb(wasm, p);
    p = initial.pos;
    let max = null;
    if (flags.value & 1) {
      const m = readLeb(wasm, p);
      max = m.value;
      p = m.pos;
    }
    if (p !== end) throw new Error("unexpected memory section layout");
    if (max !== null && pages > max) throw new Error(`initial ${mb} MB is above the module's maximum`);
    const body = Buffer.concat([leb(1), leb(flags.value), leb(pages), ...(max !== null ? [leb(max)] : [])]);
    parts.push(Buffer.from([5]), leb(body.length), body);
    console.log(`memory: initial ${(initial.value * 64) / 1024} MB -> ${mb} MB (maximum ${max === null ? "none" : (max * 64) / 1024 + " MB"})`);
    patched = true;
  } else {
    parts.push(wasm.subarray(pos, end));
  }
  pos = end;
}
if (!patched) throw new Error("this module imports its memory; set the size in the loader instead");

let out = Buffer.concat(parts);
if (!WebAssembly.validate(out)) throw new Error("patched module does not validate");
if (output.endsWith(".br")) {
  out = zlib.brotliCompressSync(out, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_LGWIN]: 24,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: out.length,
    },
  });
}
writeFileSync(output, out);
console.log(`wrote ${output} (${(out.length / 1048576).toFixed(1)} MB)`);
