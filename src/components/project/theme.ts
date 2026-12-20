// The Project room's stylesheet. Every rule sits under `.project`, the root the room's frame draws, so
// nothing leaks into the rest of the site (and the findings theme stays scoped to `.findings`).
// Brand: navy #0a0094 band with a yellow rule, ink #111827 type, 2px ink borders, and a hard 4px navy
// shadow on cards. Poppins with system fallbacks; no web font is loaded.
//
// Conventions for the section views (TimelineView, WorkstreamsView, DecisionsView, ChoiceSheetView):
//   .project-card      a bordered card with the hard shadow
//   .project-grid      a responsive grid of cards
//   .project-eyebrow   small upper-case label above a heading
//   .project-lede      a one-line introduction, wider measure
//   .project-meter     a labelled bar: .label, .value and .track > .fill (set width inline)
//   .project-button    a call to action; .is-primary for the yellow one
//   .project-tag       a small pill; a state uses aria-pressed, aria-selected, aria-checked, data-open or
//                      aria-current, and the rule for that state is already written here
// Views must not render an h1: the frame draws the one h1 of the page.
export const projectCss = `
.project { --navy: #0a0094; --yellow: #ffc836; --ink: #111827; --grey: #f2f2f2; --white: #ffffff;
  --mid: #b3b0e4; --pale: #e6e5f7; --line: 2px solid var(--ink);
  font-family: Poppins, "Segoe UI", Helvetica, Arial, sans-serif; color: var(--ink); background: var(--grey);
  line-height: 1.5; min-height: 60vh; }
.project *, .project *::before, .project *::after { box-sizing: border-box; }
.project h2 { font-size: 1.3rem; color: var(--navy); margin: 0 0 .6rem; line-height: 1.3; }
.project h3 { font-size: 1.05rem; margin: 0 0 .4rem; line-height: 1.3; }
.project p { margin: 0 0 .75rem; }
.project a { color: var(--navy); font-weight: 600; }
.project :focus-visible { outline: 3px solid var(--yellow); outline-offset: 2px; box-shadow: 0 0 0 5px var(--navy); }

.project-band { background: var(--navy); color: var(--white); padding: 1.6rem 1.25rem 1.25rem; border-bottom: .5rem solid var(--yellow); }
.project-band-inner { max-width: 1100px; margin: 0 auto; }
.project-band .project-eyebrow { color: var(--yellow); }
.project-band h1 { margin: 0 0 .5rem; font-size: 2rem; font-weight: 700; line-height: 1.2; }
.project-asof { font-size: .85rem; opacity: .9; margin: 0; }

.project-subnav { background: var(--white); border-bottom: var(--line); }
.project-subnav ul { display: flex; flex-wrap: wrap; gap: .25rem; margin: 0 auto; padding: 0 1.25rem; list-style: none; max-width: 1100px; }
.project-subnav a { display: block; padding: .75rem .9rem; color: var(--navy); text-decoration: none; border-bottom: 4px solid transparent; white-space: nowrap; }
.project-subnav a:hover { background: var(--grey); }
.project-subnav a[aria-current="page"], .project-subnav a[data-active] { border-bottom-color: var(--yellow); background: var(--grey); text-decoration: underline; text-underline-offset: 4px; }

.project-main { max-width: 1100px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
.project-eyebrow { font-size: .78rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #374151; margin: 0 0 .25rem; }
.project-lede { font-size: 1.05rem; max-width: 62ch; margin: 0 0 1.25rem; }
.project section + section { margin-top: 2rem; }

.project-grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.project-card { background: var(--white); border: var(--line); box-shadow: 4px 4px 0 var(--navy); padding: 1rem 1.1rem; color: var(--ink); text-decoration: none; display: block; }
a.project-card:hover { background: var(--pale); }
.project-kpi-value { font-size: 1.9rem; font-weight: 700; color: var(--navy); line-height: 1.1; margin: 0; }
.project-kpi-label { font-size: .85rem; font-weight: 600; margin: 0 0 .35rem; }
.project-kpi-note { font-size: .8rem; color: #374151; margin: .35rem 0 0; }

.project-meter .label { font-size: .85rem; font-weight: 600; }
.project-meter .value { font-size: .85rem; margin-left: .4rem; }
.project-meter .track { height: .7rem; border: var(--line); background: var(--white); margin-top: .35rem; }
.project-meter .fill { height: 100%; background: var(--navy); }

.project-button { display: inline-block; padding: .6rem 1.1rem; border: var(--line); box-shadow: 4px 4px 0 var(--navy); background: var(--white); color: var(--navy); font-weight: 700; text-decoration: none; margin: 0 .75rem .75rem 0; }
.project-button.is-primary { background: var(--yellow); color: var(--ink); }
.project-button:hover { transform: translate(-1px, -1px); }

.project-tag { display: inline-block; padding: .1rem .55rem; border: var(--line); border-radius: 999px; font-size: .78rem; font-weight: 600; background: var(--white); margin: 0 .3rem .3rem 0; }
.project-tag[aria-pressed="true"], .project-tag[aria-selected="true"], .project-tag[aria-checked="true"], .project-tag[data-open] { background: var(--navy); color: var(--white); }
.project-tag[aria-current="page"] { border-color: var(--navy); background: var(--pale); text-decoration: underline; text-underline-offset: 3px; box-shadow: inset 0 -.3rem 0 var(--yellow); }

.project-list { list-style: none; margin: 0; padding: 0; }

/* The site chrome above the room (Layout's header and page list). It is styled only while a room page is
   mounted: the selector needs the room inside the site, so it stops applying the moment the room is gone.
   The links stay in the DOM and in the accessibility tree; only their presentation changes. */
.site:has(.project) { --navy: #0a0094; --yellow: #ffc836; --ink: #111827; --white: #ffffff; --line: 2px solid #111827; }
.site:has(.project) > .site-header { background: var(--white); color: var(--ink); border-bottom: var(--line); padding: .5rem 1.25rem; font-family: Poppins, "Segoe UI", Helvetica, Arial, sans-serif; }
.site:has(.project) > .site-header .site-title { display: inline-block; color: var(--navy); font-weight: 700; text-decoration: none; margin-right: 1rem; font-size: .95rem; }
.site:has(.project) > .site-header .nav-list { display: flex; flex-wrap: wrap; gap: .15rem .7rem; list-style: none; margin: .35rem 0 0; padding: 0; }
.site:has(.project) > .site-header .nav-list li { margin: 0; }
.site:has(.project) > .site-header .nav-list a { color: var(--navy); font-size: .78rem; font-weight: 600; text-decoration: none; padding: .1rem .15rem; }
.site:has(.project) > .site-header .nav-list a:hover { text-decoration: underline; }
.site:has(.project) > .site-header a:focus-visible { outline: 3px solid var(--yellow); outline-offset: 2px; box-shadow: 0 0 0 5px var(--navy); }
.project-list li { border-bottom: 1px solid var(--mid); padding: .55rem 0; }
.project-list li:last-child { border-bottom: 0; }
`
