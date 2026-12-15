import { cpSync, rmSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(process.cwd())
const target = resolve(root, "api/_server")

rmSync(target, { recursive: true, force: true })
cpSync(resolve(root, "server"), target, { recursive: true })