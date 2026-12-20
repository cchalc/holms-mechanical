// Types for check-pages.mjs, the build check on the Pages artifact.
export function isLocalUrl(url: string): boolean
export function attributesOf(tag: string): Map<string, string>
export function urlsIn(html: string): ReadonlyArray<string>
export function canonicalsIn(html: string): ReadonlyArray<string>
export function problemsIn(dist: string, base: string): ReadonlyArray<string>
