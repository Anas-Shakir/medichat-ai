import { invoke } from "../_app"

export const config = { maxDuration: 30 }
export default (request: Request) => invoke(request)
