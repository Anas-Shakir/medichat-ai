import { invoke } from "../_app"

export const config = { maxDuration: 60 }
export default (request: Request) => invoke(request)
