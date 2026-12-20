// Types for serve-static.mjs, the static server the Pages build check runs against.
import type { Server } from "node:http"

export function createSiteServer(options: { readonly dist: string; readonly base: string }): Server
