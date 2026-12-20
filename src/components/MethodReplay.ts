import {
  ALL_TOPICS,
  type Card,
  type CardStatus,
  type CardView,
  cardViewsAt,
  ReplayInput,
  stepTarget,
  type Tally,
  tallyAt,
  TICK_MS,
  type Timeline,
  timelineOf,
  topicsOf
} from "#domain/Replay"
import { Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html, HtmlSubscription } from "effect/ui/html"

// The replay of the research run. The model holds where the replay is (`elapsed`, in replay milliseconds) and
// whether it plays. While it plays, a Subscription on the Effect clock sends a tick every TICK_MS, and each tick
// moves `elapsed` by TICK_MS times the speed. Every card and count is read from `elapsed` by the pure timeline,
// so the view is a function of the model and the data. The server runs no Subscriptions: it renders the final
// state, which is the model `init` returns, and the browser then starts from there.

const MOTION_QUERY = "(prefers-reduced-motion: reduce)"

export const MethodReplayMessage = UiSchema.TaggedEnum({
  ToggledPlayback: {},
  RestartedReplay: {},
  ChoseSpeed: { speed: Schema.Literals([1, 4]) },
  ChoseTopic: { topic: Schema.String },
  SteppedReplay: { direction: Schema.Literals(["next", "previous"]) },
  TickedClock: {},
  ChangedMotionPreference: { reduced: Schema.Boolean }
})

const Model = Schema.Struct({
  topic: Schema.String,
  elapsed: Schema.Number,
  playing: Schema.Boolean,
  speed: Schema.Literals([1, 4]),
  reducedMotion: Schema.Boolean
})
export type Model = typeof Model.Type

// The colours of each state, with the text on each background at least 4.5 to 1 (WCAG AA). Every state also has
// an icon and words, so colour is never the only signal.
export const replayTones: Readonly<Record<CardStatus, { readonly background: string; readonly text: string; readonly border: string }>> = {
  queued: { background: "#ffffff", text: "#111827", border: "#6b7280" },
  running: { background: "#ffffff", text: "#0a0094", border: "#0a0094" },
  retrying: { background: "#ffc836", text: "#111827", border: "#111827" },
  success: { background: "#0a0094", text: "#ffffff", border: "#0a0094" },
  retried: { background: "#fff1c2", text: "#111827", border: "#111827" },
  failure: { background: "#7f1d1d", text: "#ffffff", border: "#7f1d1d" }
}

export const statusLabelNames: Readonly<Record<CardStatus, string>> = {
  queued: "Queued",
  running: "Running",
  retrying: "Retrying",
  success: "Success",
  retried: "Retried",
  failure: "Failed"
}

// The WCAG contrast ratio of two colours written as #rrggbb.
export const contrastRatio = (a: string, b: string): number => {
  const luminance = (hex: string): number => {
    const channel = (value: number): number => {
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    const n = Number.parseInt(hex.slice(1), 16)
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

const attempts = (n: number): string => (n === 1 ? "1 attempt" : `${n} attempts`)

// A card's status in words: what the card says, and what a screen reader reads.
export const statusText = (view: CardView): string => {
  switch (view.status) {
    case "queued":
      return "Queued"
    case "running":
      return "Running"
    case "retrying":
      return `Retrying, attempt ${view.attempt} of ${view.card.attempts}`
    case "success":
      return "Success"
    case "retried":
      return `Retried after ${attempts(view.card.attempts)}`
    case "failure":
      return `Failed after ${attempts(view.card.attempts)}`
  }
}

// The topic the replay shows: the one asked for when it has runs, otherwise all of them.
const topicOf = (input: ReplayInput, topic: string): string => (topicsOf(input).includes(topic) ? topic : ALL_TOPICS)

const durationOf = (input: ReplayInput, topic: string): number => timelineOf(input, topic).durationMs

// The reducers. Each takes the Model and the data, and returns the next Model; they are pure, so a Story
// reads them without running anything.
const reduce = (model: Model, input: ReplayInput, message: typeof MethodReplayMessage.Type): Model => {
  const duration = durationOf(input, model.topic)
  switch (message._tag) {
    case "ToggledPlayback": {
      if (model.playing) return { ...model, playing: false }
      if (model.reducedMotion) return { ...model, elapsed: duration, playing: false }
      const from = model.elapsed >= duration ? 0 : model.elapsed
      return { ...model, elapsed: from, playing: duration > 0 }
    }
    case "RestartedReplay":
      return model.reducedMotion
        ? { ...model, elapsed: 0, playing: false }
        : { ...model, elapsed: 0, playing: duration > 0 }
    case "ChoseSpeed":
      return { ...model, speed: message.speed }
    case "ChoseTopic": {
      const topic = topicOf(input, message.topic)
      return { ...model, topic, elapsed: durationOf(input, topic), playing: false }
    }
    case "SteppedReplay":
      return {
        ...model,
        elapsed: stepTarget(timelineOf(input, model.topic), model.elapsed, message.direction),
        playing: false
      }
    case "TickedClock": {
      if (!model.playing) return model
      const elapsed = model.elapsed + TICK_MS * model.speed
      return elapsed >= duration ? { ...model, elapsed: duration, playing: false } : { ...model, elapsed }
    }
    case "ChangedMotionPreference":
      // Reduced motion ends a replay that is running, at its final state, and never starts one.
      if (message.reduced && model.playing) return { ...model, reducedMotion: true, elapsed: duration, playing: false }
      return { ...model, reducedMotion: message.reduced }
  }
}

// ---------------------------------------------------------------------------------------------------------
// The view
// ---------------------------------------------------------------------------------------------------------

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

// One icon: a 24-unit path set, drawn with the text colour and hidden from screen readers, since the words beside it say the same.
const Icon = <Msg>(h: Html.H<Msg>, paths: ReadonlyArray<string>) =>
  h.svg.class("replay-icon").attrs({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2.5",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true"
  }).children(...paths.map((d) => h.path.attr("d", d)))

const KIND_ICON: Readonly<Record<Card["kind"], ReadonlyArray<string>>> = {
  search: ["M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z", "M15.5 15.5L20 20"],
  fetch: ["M12 4v11", "M7 10l5 5 5-5", "M5 20h14"],
  parse: ["M9 4H7v6l-3 2 3 2v6h2", "M15 4h2v6l3 2-3 2v6h-2"],
  derive: ["M6 4v8a4 4 0 0 0 4 4h8", "M14 12l4 4-4 4"]
}

const STATUS_ICON: Readonly<Record<CardStatus, ReadonlyArray<string>>> = {
  queued: ["M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16"],
  running: ["M8 5v14l11-7z"],
  retrying: ["M4 12a8 8 0 0 1 14-5.3", "M20 12a8 8 0 0 1-14 5.3", "M18 3v4h-4", "M6 21v-4h4"],
  success: ["M5 12.5l4.5 4.5L19 7.5"],
  retried: ["M4 12a8 8 0 0 1 14-5.3", "M20 12a8 8 0 0 1-14 5.3", "M18 3v4h-4", "M6 21v-4h4"],
  failure: ["M6 6l12 12", "M18 6L6 18"]
}

const PLAY_ICON: ReadonlyArray<string> = ["M8 5v14l11-7z"]
const PAUSE_ICON: ReadonlyArray<string> = ["M9 5v14", "M15 5v14"]


// A card sits in its lane's row, at its slot: rows are the concurrency lanes, columns the order of start.
const CardItem = <Msg>(h: Html.H<Msg>, view: CardView) => {
  const { card, status } = view
  const tone = replayTones[status]
  const text = statusText(view)
  return h.li.key(card.id)
    .class(`replay-card is-${status}`)
    .attr("data-testid", card.id)
    .style({
      "--row": String(card.lane + 1),
      "--col": String(card.slot + 1),
      "--bg": tone.background,
      "--fg": tone.text,
      "--edge": tone.border,
      "--progress": `${Math.round(view.progress * 100)}%`
    })
    .children(
      Icon(h, KIND_ICON[card.kind]).class("replay-kind"),
      h.p.class("replay-card-label").children(card.label),
      card.host !== undefined && card.host !== "" && h.p.class("replay-card-host").children(card.host),
      card.reconstructed && h.p.class("replay-card-flag").children("Reconstructed time"),
      h.p.class("replay-card-status").children(Icon(h, STATUS_ICON[status]), h.span.children(text)),
      h.div.class("replay-card-progress").attr("aria-hidden", "true")
    )
}

const TallyItem = <Msg>(h: Html.H<Msg>, label: string, value: number) =>
  h.li.class("replay-tally").attr("data-testid", label).children(
    h.strong.children(String(value)),
    h.span.children(label)
  )

const tallyItems = <Msg>(h: Html.H<Msg>, tally: Tally) => [
  TallyItem(h, "Sources fetched", tally.sources),
  TallyItem(h, "Evidence captured", tally.evidence),
  TallyItem(h, "Claims", tally.claims),
  TallyItem(h, "Records", tally.records)
]

const topicLabel = (topic: string): string => (topic === ALL_TOPICS ? "All topics" : topic)

const statusLine = (model: Model, timeline: Timeline): string => {
  if (timeline.cards.length === 0) return "No research runs yet."
  const where = `${seconds(model.elapsed)} of ${seconds(timeline.durationMs)}`
  if (model.playing) return `Playing, ${where}`
  return model.elapsed >= timeline.durationMs ? "Finished" : `Paused at ${where}`
}

// The arrow keys step the replay only from inside it: a keydown reaches the section from any focused control in it,
// and a key pressed elsewhere on the page is not the replay's. P and R stay page-wide.
const stepForKey = (key: string): typeof MethodReplayMessage.Type | undefined =>
  key === "ArrowRight"
    ? MethodReplayMessage.SteppedReplay({ direction: "next" })
    : key === "ArrowLeft"
    ? MethodReplayMessage.SteppedReplay({ direction: "previous" })
    : undefined

// The replay: its tallies, its controls, and the cards in rows by lane, each row in order of start.
export const MethodReplay = Html.component({
  name: "MethodReplay",
  props: ReplayInput,
  model: Model,
  message: MethodReplayMessage
}).make({
  init: ($) => {
    // The first render is the final state, paused, so the server's HTML and the browser's first render agree.
    const timeline = timelineOf($.props, ALL_TOPICS)
    return { topic: ALL_TOPICS, elapsed: timeline.durationMs, playing: false, speed: 1, reducedMotion: false }
  },
  update: ($, message) => reduce($.model, $.props, message),
  subscriptions: ({ model }) => [
    HtmlSubscription.keySequences([
      { key: "p", message: MethodReplayMessage.ToggledPlayback() },
      { key: "r", message: MethodReplayMessage.RestartedReplay() }
    ]),
    model.playing &&
    Subscription.make("clock", Stream.tick(TICK_MS).pipe(Stream.as(MethodReplayMessage.TickedClock()))),
    HtmlSubscription.onMediaQuery(MOTION_QUERY, (reduced) => MethodReplayMessage.ChangedMotionPreference({ reduced }))
  ],
  view: (h, model) => {
    const input = h.props
    const topic = topicOf(input, model.topic)
    const timeline = timelineOf(input, topic)
    const views = cardViewsAt(timeline, model.elapsed)
    const tally = tallyAt(input, timeline, model.elapsed)
    const empty = timeline.cards.length === 0
    const atStart = model.elapsed <= 0
    const atEnd = model.elapsed >= timeline.durationMs
    return h.section.class("replay").attr("aria-labelledby", "replay-title")
      .on("keydown", ({ key }) => stepForKey(key))
      .children(
      h.h2.attr("id", "replay-title").children("The research run, replayed"),
      h.p.class("replay-lede").children(
        "Each card is one step of the run. Cards that overlap run in parallel lanes. A retry pulses and counts " +
          "its attempts. A failure stays failed, and the counts only include what the run captured."
      ),
      timeline.reconstructedSteps > 0 &&
      h.p.class("replay-note").children(
        `${timeline.reconstructedSteps} of ${timeline.cards.length} steps have reconstructed times. Those have no real ` +
          "times, so they are staggered by order; the others are drawn at their real times, to one scale."
      ),
      model.reducedMotion &&
      h.p.class("replay-note").children(
        "Reduced motion is on, so the replay jumps to its result. The step buttons walk through it."
      ),
      h.ul.class("replay-tallies").attr("aria-label", "Ledger counts").children(...tallyItems(h, tally)),
      h.div.class("replay-controls").children(
        h.button.attr("type", "button").disabled(empty)
          .on("click", MethodReplayMessage.ToggledPlayback())
          .children(Icon(h, model.playing ? PAUSE_ICON : PLAY_ICON), model.playing ? "Pause" : "Play"),
        h.button.attr("type", "button").disabled(empty)
          .on("click", MethodReplayMessage.RestartedReplay())
          .children("Restart"),
        h.button.attr("type", "button").disabled(empty || atStart)
          .on("click", MethodReplayMessage.SteppedReplay({ direction: "previous" }))
          .children("Previous step"),
        h.button.attr("type", "button").disabled(empty || atEnd)
          .on("click", MethodReplayMessage.SteppedReplay({ direction: "next" }))
          .children("Next step"),
        h.div.attr("role", "group").attr("aria-label", "Speed").children(
          h.button.attr("type", "button").attr("aria-pressed", `${model.speed === 1}`)
            .on("click", MethodReplayMessage.ChoseSpeed({ speed: 1 })).children("1x"),
          h.button.attr("type", "button").attr("aria-pressed", `${model.speed === 4}`)
            .on("click", MethodReplayMessage.ChoseSpeed({ speed: 4 })).children("4x")
        ),
        h.div.attr("role", "group").attr("aria-label", "Topic").children(
          ...topicsOf(input).map((name) =>
            h.button.key(name).attr("type", "button").attr("aria-pressed", `${name === topic}`)
              .on("click", MethodReplayMessage.ChoseTopic({ topic: name }))
              .children(topicLabel(name))
          )
        )
      ),
      h.p.class("replay-status").children(statusLine(model, timeline)),
      empty
        ? h.p.class("replay-empty").children("No research runs yet.")
        : h.div.class("replay-track").children(
          h.ol.class("replay-cards").attr("aria-label", "Steps of the research run")
            .style({ "--lanes": String(Math.max(1, timeline.lanes)) })
            .children(views.map((view) => CardItem(h, view)))
        )
    )
  }
})

// The replay's stylesheet, scoped to `.findings` like the rest of the findings theme. The state colours are
// the `replayTones` above. Motion is off under prefers-reduced-motion: no transitions, no pulse.
export const replayCss = `
.findings .replay { margin-top: 2rem; }
.findings .replay h2 { margin: 0 0 0.5rem; font-size: 1.5rem; color: var(--navy); }
.findings .replay-lede, .findings .replay-note, .findings .replay-status, .findings .replay-empty { margin: 0 0 0.75rem; }
.findings .replay-note { background: var(--white); border-left: 0.375rem solid var(--yellow); padding: 0.5rem 0.75rem; font-weight: 600; }
.findings .replay-tallies { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 0.75rem; list-style: none; margin: 1rem 0; padding: 0; }
.findings .replay-tally { background: var(--navy); color: var(--white); padding: 0.75rem 1rem; }
.findings .replay-tally strong { display: block; font-size: 2rem; font-weight: 700; }
.findings .replay-tally span { font-size: 0.875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
.findings .replay-controls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0 0 0.75rem; }
.findings .replay-controls button { display: inline-flex; align-items: center; gap: 0.375rem; min-height: 2.75rem; padding: 0.5rem 0.875rem; font: inherit; font-weight: 700; color: var(--ink); background: var(--white); border: 3px solid var(--ink); border-radius: 0; cursor: pointer; }
.findings .replay-controls button[aria-pressed="true"] { background: var(--navy); border-color: var(--navy); color: var(--white); }
.findings .replay-controls button:disabled { opacity: 0.5; cursor: default; }
.findings .replay-controls [role="group"] { display: inline-flex; gap: 0.25rem; }
.findings .replay-controls button:focus-visible, .findings .replay-card:focus-visible { outline: 0.25rem solid var(--yellow); outline-offset: 2px; }
.findings .replay-track { overflow-x: auto; background: var(--white); border: 3px solid var(--ink); padding: 0.75rem; }
.findings .replay-cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-rows: repeat(var(--lanes), auto); grid-auto-columns: 11.5rem; gap: 0.5rem; }
.findings .replay-card { grid-row: var(--row); grid-column: var(--col); position: relative; min-height: 5.5rem; box-sizing: border-box; overflow: hidden; margin: 0; padding: 0.4375rem 0.5rem 0.625rem; background: var(--bg); color: var(--fg); border: 3px solid var(--edge); transition: background-color 200ms ease, color 200ms ease; }
.findings .replay-card.is-queued { border-style: dashed; }
.findings .replay-card p { margin: 0; line-height: 1.2; }
.findings .replay-card-label { font-size: 0.8125rem; font-weight: 700; }
.findings .replay-card-host, .findings .replay-card-status { font-size: 0.75rem; font-weight: 600; }
.findings .replay-card-flag { font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
.findings .replay-card-status { display: flex; align-items: center; gap: 0.25rem; }
.findings .replay-card-progress { position: absolute; left: 0; bottom: 0; height: 0.375rem; width: var(--progress); background: currentColor; opacity: 0.6; }
.findings .replay-icon { width: 1rem; height: 1rem; flex: none; }
.findings .replay-kind { position: absolute; top: 0.375rem; right: 0.5rem; width: 1rem; height: 1rem; }
.findings .replay-card.is-retrying { animation: replay-pulse 900ms ease-in-out infinite; }
.findings .replay-card.is-running { box-shadow: 0 0 0 3px var(--yellow); }
.findings .replay-link { margin: 0 0 1rem; font-weight: 600; }
@keyframes replay-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 200, 54, 0.9); }
  50% { box-shadow: 0 0 0 0.6rem rgba(255, 200, 54, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .findings .replay-card { transition: none; }
  .findings .replay-card.is-retrying { animation: none; }
}
`
