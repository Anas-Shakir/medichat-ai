import { invoke } from "./_app"

/** Single Hobby-safe function for all /api/* routes (Hono handles routing). */
export const config = { maxDuration: 60 }
export default (request: Request) => invoke(request)
