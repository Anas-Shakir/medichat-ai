import esbuild from "esbuild"
import { mkdirSync, rmSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(process.cwd())
const apiDir = resolve(root, "api")
const outFile = resolve(apiDir, "handler.js")

mkdirSync(apiDir, { recursive: true })
rmSync(outFile, { force: true })

await esbuild.build({
  entryPoints: [resolve(root, "server/vercel-entry.ts")],
  outfile: outFile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  logLevel: "info",
})

console.log("Bundled API -> api/handler.js")