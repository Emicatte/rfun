// Pre-compresses Unity build files with Brotli (byte-identical after the browser decodes them).
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
for (const f of process.argv.slice(2)) {
  const src = readFileSync(f);
  const out = brotliCompressSync(src, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: src.length } });
  writeFileSync(f + ".br", out);
  unlinkSync(f);
  console.log(f, src.length, "→", out.length);
}
