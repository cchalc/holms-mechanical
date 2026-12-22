// The site theme: Holm's Mechanical's brand (content/brand-profile.md) on the frame every page shares and on
// the content articles. Navy #0a0094 and yellow #ffc836, ink #111827 on light grey #f2f2f2, Poppins with
// system fallbacks (no font is fetched), 2px ink borders and hard navy shadows: heavy-duty and high-contrast.
//
// Every rule is scoped to the frame (`.site`, `.site-header`), the article directly under main (the home,
// content and not-found pages), or the body. The findings and Project room views style their own pages under
// `.findings` and `.project`, and nothing here reaches into them.
const navy = "#0a0094"
const yellow = "#ffc836"
const ink = "#111827"
const grey = "#f2f2f2"
const muted = "#374151"
const rule = "#d1d5db"
const pale = "#e6e5f7"
const font = `Poppins, "Segoe UI", Helvetica, Arial, sans-serif`

const article = ".site > main > article"

export const siteCss = `
body { margin: 0; background: ${grey}; }
.site { min-height: 100vh; background: ${grey}; color: ${ink}; font-family: ${font}; }

/* The header: a navy band with a yellow rule, the wordmark, the three main links and the page index. */
.site-header { background: ${navy}; color: #ffffff; border-bottom: 6px solid ${yellow}; line-height: 1.5; }
.site-header .site-header-inner { max-width: 72rem; margin: 0 auto; padding: .9rem 1.25rem; display: flex; flex-wrap: wrap; align-items: flex-start; gap: .75rem 2rem; }
.site-header .site-title { display: inline-flex; flex-direction: column; color: #ffffff; text-decoration: none; line-height: 1.1; }
.site-header .site-brand { font-weight: 800; font-size: 1.1rem; letter-spacing: .08em; text-transform: uppercase; }
.site-header .site-name { color: ${yellow}; font-size: .8rem; font-weight: 600; letter-spacing: .04em; }
.site-header nav { flex: 1 1 24rem; padding-top: .15rem; }
.site-header .nav-list { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; gap: .4rem 1.5rem; }
.site-header .nav-list > li { margin: 0; }
.site-header .nav-list > li > a { color: #ffffff; font-weight: 700; text-decoration: none; padding: .3rem 0; border-bottom: 3px solid transparent; }
.site-header .nav-list > li > a:hover { border-bottom-color: ${yellow}; }
.site-header a:focus-visible, .site-header summary:focus-visible { outline: 3px solid ${yellow}; outline-offset: 3px; }
.site-header .nav-all { margin-left: auto; }
.site-header .nav-all:has(details[open]) { flex-basis: 100%; margin-left: 0; }
.site-header .site-index > summary { display: inline-block; cursor: pointer; list-style: none; background: ${yellow}; color: ${ink}; font-weight: 700; padding: .35rem .85rem; border: 2px solid ${ink}; box-shadow: 3px 3px 0 ${ink}; }
.site-header .site-index > summary::-webkit-details-marker { display: none; }
.site-header .site-index > summary::after { content: " \\25BE" / ""; }
.site-header .site-index[open] > summary::after { content: " \\25B4" / ""; }
.site-header .site-index-list { list-style: none; margin: .9rem 0 .25rem; padding: 1rem 1.25rem; background: #ffffff; border: 2px solid ${ink}; box-shadow: 4px 4px 0 ${yellow}; columns: 3 16rem; column-gap: 2rem; }
.site-header .site-index-list > li { break-inside: avoid; margin: 0; padding: .3rem 0; border-bottom: 1px solid ${rule}; }
.site-header .site-index-list a { color: ${navy}; font-size: .92rem; font-weight: 600; text-decoration: none; }
.site-header .site-index-list a:hover { text-decoration: underline; }
.site-header .site-index-list a:focus-visible { outline: 3px solid ${navy}; outline-offset: 2px; box-shadow: 0 0 0 5px ${yellow}; }

/* Content pages: a white card with an ink border and a hard navy shadow, set for reading. */
${article} { box-sizing: border-box; max-width: 52rem; margin: 2.5rem auto 4rem; padding: 2.5rem 2.75rem; background: #ffffff; border: 2px solid ${ink}; box-shadow: 6px 6px 0 ${navy}; font-size: 1.02rem; line-height: 1.65; }
${article}:has(.listing) { max-width: 68rem; }
${article} h1 { color: ${navy}; font-size: clamp(1.8rem, 3.5vw, 2.6rem); line-height: 1.15; font-weight: 800; margin: 0 0 .9rem; }
${article} > p.summary { color: ${muted}; font-size: 1.15rem; border-left: 6px solid ${yellow}; padding-left: 1rem; margin: 0 0 2rem; }
${article} h2 { color: ${navy}; font-size: 1.45rem; line-height: 1.25; margin: 2.25rem 0 .75rem; padding-bottom: .35rem; border-bottom: 3px solid ${yellow}; }
${article} h3 { color: ${ink}; font-size: 1.15rem; margin: 1.75rem 0 .5rem; }
${article} h4 { color: ${ink}; font-size: 1rem; margin: 1.5rem 0 .4rem; }
${article} p { margin: 0 0 1rem; }
${article} a { color: ${navy}; font-weight: 600; text-decoration-thickness: 2px; text-underline-offset: 3px; }
${article} a:hover { background: #fff8e0; }
${article} a:focus-visible { outline: 3px solid ${navy}; outline-offset: 2px; box-shadow: 0 0 0 5px ${yellow}; }
${article} ul, ${article} ol { padding-left: 1.4rem; margin: 0 0 1rem; }
${article} li { margin: .3rem 0; }
${article} strong { color: ${ink}; }
${article} table { display: block; overflow-x: auto; width: 100%; border-collapse: collapse; margin: 1.25rem 0 1.5rem; font-size: .92rem; }
${article} th { background: ${navy}; color: #ffffff; text-align: left; padding: .55rem .7rem; font-weight: 700; }
${article} td { padding: .5rem .7rem; border-bottom: 1px solid ${rule}; vertical-align: top; }
${article} tr:nth-child(even) td { background: #f7f7fb; }
${article} blockquote { margin: 1.25rem 0; padding: .75rem 1rem; background: ${pale}; border-left: 6px solid ${navy}; }
${article} blockquote p { margin: 0; }
${article} code { background: ${pale}; padding: .1rem .35rem; font-size: .9em; }
${article} pre { background: ${ink}; color: #ffffff; padding: 1rem; overflow-x: auto; }
${article} pre code { background: none; padding: 0; color: inherit; }
${article} hr { border: 0; border-top: 2px solid ${rule}; margin: 2rem 0; }
${article} img { max-width: 100%; height: auto; }
/* A diagram (an SVG under /diagrams/, see scripts/diagrams.mjs) sits in the brand frame, edge to edge in the article. */
${article} img[src*="/diagrams/"] { display: block; width: 100%; box-sizing: border-box; background: #ffffff; border: 2px solid ${ink}; box-shadow: 4px 4px 0 ${navy}; margin: 1.25rem 0 .75rem; }

/* The home page's list of pages, as cards. */
${article} .page-list { list-style: none; padding: 0; margin: 1rem 0 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1.1rem; }
${article} .page-list > li { margin: 0; background: ${grey}; border: 2px solid ${ink}; box-shadow: 4px 4px 0 ${navy}; padding: 1rem 1.1rem; }
${article} .page-list > li > a { text-decoration: none; font-size: 1.02rem; line-height: 1.3; }
${article} .page-list > li > a:hover { text-decoration: underline; background: none; }
${article} .page-list .summary { color: ${muted}; font-size: .88rem; line-height: 1.45; margin: .45rem 0 0; }

@media (max-width: 40rem) {
  ${article} { margin: 1.25rem .75rem 2.5rem; padding: 1.5rem 1.25rem; box-shadow: 4px 4px 0 ${navy}; }
  .site-header .nav-all { margin-left: 0; }
}
`
