// The choose screen's stylesheet. Every rule sits under `.project .choose`, so it applies only inside the
// room's choose section. The room's own rules (cards, buttons, tags, the brand colours) come from theme.ts.
export const chooseCss = `
.project .choose { display: block; }
.project .choose-status { font-weight: 600; min-height: 1.5em; }
.project .choose-card { display: flex; flex-direction: column; gap: .55rem; }
.project .choose-tags { margin: 0; display: flex; flex-wrap: wrap; gap: .25rem; }
.project .choose-meta { font-size: .85rem; margin: 0; }
.project .choose-options { display: flex; flex-wrap: wrap; gap: .4rem; }
.project .choose-radio { font: inherit; font-weight: 600; font-size: .9rem; padding: .4rem .85rem; border: var(--line); border-radius: 999px; background: var(--white); color: var(--ink); cursor: pointer; }
.project .choose-radio[aria-checked="true"] { background: var(--navy); color: var(--white); }
.project .choose-clear { align-self: flex-start; font: inherit; font-size: .85rem; font-weight: 600; color: var(--navy); background: none; border: 0; padding: 0; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.project .choose-field { display: flex; flex-direction: column; gap: .25rem; }
.project .choose-field label { font-size: .85rem; font-weight: 600; }
.project .choose-field textarea { font: inherit; width: 100%; min-height: 3.2rem; padding: .45rem .55rem; border: var(--line); background: var(--white); color: var(--ink); resize: vertical; }
.project .choose-field p { font-size: .78rem; margin: 0; color: #374151; }
.project .choose-next p:last-child { margin-bottom: 0; }

.project .choose-summary { position: sticky; bottom: 0; z-index: 5; margin-top: 2rem; padding: .75rem 1rem; display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; justify-content: space-between; background: var(--white); border: var(--line); box-shadow: 4px 4px 0 var(--navy); }
.project .choose-pills { display: flex; flex-wrap: wrap; gap: .3rem; margin: 0; }
.project .choose-actions { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
.project .choose-actions .project-button { margin: 0; padding: .4rem .75rem; font-size: .9rem; box-shadow: 3px 3px 0 var(--navy); }

.project .choose-backdrop { position: fixed; inset: 0; background: rgba(17, 24, 39, .45); }
.project .choose-viewport { position: fixed; inset: 0; display: grid; place-items: center; padding: 1rem; z-index: 40; }
.project .choose-popup { width: min(30rem, 100%); background: var(--white); color: var(--ink); border: var(--line); box-shadow: 4px 4px 0 var(--navy); padding: 1.1rem 1.2rem; }
.project .choose-popup[data-starting-style], .project .choose-popup[data-ending-style] { opacity: 0; }
.project .choose-popup h2 { font-size: 1.15rem; }
.project .choose-dialog-actions { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; margin-top: 1rem; }
.project .choose-dialog-actions .project-button { margin: 0; }

.project .choose-toasts { position: fixed; inset: auto 1rem 1rem auto; margin: 0; padding: 0; border: 0; background: transparent; overflow: visible; z-index: 60; display: grid; gap: .5rem; width: min(24rem, calc(100% - 2rem)); }
.project .choose-toasts:not(:popover-open) { display: none; }
.project .choose-toast { background: var(--white); color: var(--ink); border: var(--line); box-shadow: 4px 4px 0 var(--navy); padding: .7rem .9rem; }
.project .choose-toast[data-type="error"] { background: #fde7e7; }
.project .choose-toast p { margin: .2rem 0 0; font-size: .9rem; }
`
