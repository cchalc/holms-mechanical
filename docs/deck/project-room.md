# Holm's Mechanical: the Project room (client deck)

## Design

Source for the client deck. Regenerate the deck from this file (tellr, or any slide tool) with
the rules below. Slide text is short; the speaker notes carry the detail and the sources.

- **Palette:** navy `#0a0094` (title bars, headings), yellow `#ffc836` (rules, highlights, one
  accent per slide), white `#ffffff` (slide background), ink `#111827` (body text), light grey
  `#f2f2f2` (cards and panels). Supporting tints: mid `#b3b0e4`, pale `#e6e5f7`.
- **Type:** Poppins for everything, with a geometric sans fallback (Montserrat, Arial, Helvetica).
  Titles 40 pt bold, body 20 pt regular, notes 14 pt.
- **Style:** heavy-duty utility. Navy title bar across the top with a yellow rule under it. Cards
  with 2 px ink borders and a hard 4 px navy offset shadow. High contrast; no gradients.
- **Imagery:** no stock photos of mechanics or smiling staff. Use the shop's own photos only when
  the owner supplies them. Otherwise use plain shapes and the five-lane icon set.
- **Branding:** this deck is for Holm's Mechanical. No Databricks or other vendor branding.
- **Voice:** straight-talking, neighbourly, proof first. No em dashes. Do not use "premium" alone.
  Never "cheap" or "best in town". Unconfirmed facts appear as questions, never as statements.

## Slide 1: Holm's Mechanical: the Project room

On slide:
- Keep moving. See everything.
- Where the shop is, what we found, and what we need from you
- Prepared 2026-12-20

Speaker notes:
Thank you for the time. This deck covers one page of work: the research we did on the shop, the
first 30 days of marketing, the automation options ranked by value, and the Project room where
you can follow all of it. Nothing here is decided tonight. The last two slides are the questions
only you can answer and the next 30 days.

## Slide 2: Where the shop is today

On slide:
- Independent NAPA AUTOPRO shop in Delta, BC, on the Tilbury side
- 14 bays, 10 hoists, about 8 technicians
- 15+ courtesy cars and free valet pickup within 30 km (conditions apply)
- Photo and video inspection reports sent before any work is approved
- 4.7 stars on Google from 113 reviews

Speaker notes:
This is the baseline, taken from the shop's website and Google Business Profile on 2026-12-19.
The website and the listings disagree on two facts: opening time (7:00 on the site, 7:30 on
Google) and the warranty terms (24 months or 40,000 km on one page, 36 months or 60,000 km on
another). We have not published either. Those are on the questions slide. The loaner fleet and the
photo and video inspections are the strongest facts we have, and most of the plan builds on them.

## Slide 3: What we researched

On slide:
- Seven research pages and a summary to start from
- 70 public sources behind the industry report, with the quotes kept on file
- 16 keyword blog posts and 210 near-duplicate city pages audited on the website
- Social channels checked: Instagram quiet since August 2025, no video
- Four customer types from the voice-of-customer work

Speaker notes:
We used public sources only: the shop's website, Google listings, competitor sites, the local
industry, and customer reviews. Individual names are left out of every page. The industry report
is the longest page and has the evidence store (sources, quotes and claims) behind it. The
blog and SEO audit found 16 keyword posts and 210 near-duplicate city pages. Those city pages are
a search risk, and the plan proposes replacing them with four to six real local hubs. The social
audit found the proof content (inspection video, loaner fleet) is not shown anywhere.

## Slide 4: What we found: walk-in customers and fleets

On slide:
- Drivers link independents with price and dealers with expertise. The shop's job is to prove it
- No Delta competitor advertises a loaner fleet. Reviews mention the courtesy car most
- Five customer groups, each with one worry and one message
- Fleet is the least-contested growth lane: 300+ businesses in Tilbury, and CVIP inspections run on 6 and 12 month cycles
- 53 fleet prospects found so far; 36 are trucking, so fit must weigh the vehicles the shop serves

Speaker notes:
The walk-in groups are families and long-time customers in Ladner, Tsawwassen and North Delta
(worry: being upsold; message: here's what we found, and here's what can wait); commuters and
Tilbury workers (worry: losing their ride; message: drop it on your way in, a courtesy car is
waiting); fleets and trades (worry: downtime and chasing invoices); RV, diesel and hard-to-serve
owners (worry: being turned away; message: yes, we'll take it on); and newcomers to BC (worry:
the out-of-province inspection and its bill). The newcomer process still needs your confirmation.
On fleets, the research says dealers still take about 62% of Canadian service revenue while
visits are moving to independents. The fleet count comes from the fleet universe page, built from
public sources. Trucking dominates it, so the fit score has to weigh the vehicles the shop serves,
not only the number of firms.

## Slide 5: The marketing kickstart

On slide:
- Outcome: more booked jobs in 30 days, without hiring a marketer
- Window: 2027-01-04 to 2027-02-03, with the review on 2027-02-03
- One number: booked jobs per week
- Five free tools, one job each. Nothing paid
- About three hours a week, shared across the team

Speaker notes:
The four steps are brain (keep every draft on-brand and true), get found (three Google Business
Profile posts a week, scheduled ahead), show the work (three short Reels a week from real
inspections, plus one explainer in the month), and keep them (one monthly email to customers who
opted in). Every post waits for your approval on Friday. The baseline is the same four numbers for
the 30 days before launch, from 2026-12-05 to 2027-01-03. The bar for "it moved" is for you to set
before launch. A sensible starting point is 10% more booked jobs than January 2026, or five more
new-customer jobs in the window. Free tools only. If a tool asks for a card, we stop and ask.

## Slide 6: Automation roadmap: what to build first

On slide:
- Tier 0, the gate: shop-data foundation. Find the management system, schedule an export, record odometer on every repair order
- Tier 1, do first: CVSE inspection calendar, due-soon service board, declined-work pipeline, supplier invoice margin check
- Tier 2, next: fleet portal, tire changeover forecast, tire storage tracker, price alerts, warranty recovery (confirm first)
- Tier 3, later: contracts, cost per km, failure patterns, approval times, review themes
- Not building: custom reminders (your current software may already do it), machine learning failure prediction without telematics

Speaker notes:
Each use case was scored on value to the shop (money back, repeat work, desk time saved) and on
whether the data already exists. High value with low feasibility goes to "later", not dropped.
The finding that gates everything: online booking runs on TireConnect, which has webhooks but no
bulk export. The system that holds repair orders, invoices and declined work is not visible from
the website. Until we know which system that is and how to get a scheduled export from it, Tier 1
cannot be built on real data. Capturing odometer readings on each repair order is a free process
change, and it unlocks three of the use cases.

## Slide 7: How we worked

On slide:
- Every decision recorded as it was made: goal, options, the choice, what we did, what happened
- 7 goals and 22 decisions recorded so far, including the ideas we turned down
- AI agents worked in parallel, one short branch per task, each change checked before it merged
- GitHub issues are the record; one map issue per effort
- A Fizzy board shows the same issues as cards. If they disagree, GitHub wins

Speaker notes:
The decisions page is generated from the decision record, so it shows the options we rejected and
why, not only what we chose. You can see one rejected example on the Decisions screen: a paid
marketing tier, turned down while the free core is proven. The Fizzy board is one way for
collaborators to see the work; it mirrors GitHub one way and never writes back. Issues are where
comments belong, so they are not lost.

## Slide 8: The Project room: five screens

On slide:
- Story: the whole effort on one page, with the numbers that matter
- Timeline: what happened and when, filtered by workstream
- Workstreams: five lanes (research, marketing, operations, platform, collaboration)
- Decisions: each goal, the options weighed, what was chosen or turned down
- Choose: mark each initiative Proceed, Not now or Discuss, and add a note

Speaker notes:
Where to start. If you are new to the work, read Story, then Workstreams. To check progress, use
Timeline. To understand a choice, open Decisions and look at the options that were turned down.
When you are ready to answer, use Choose. Your choices stay in your browser and can be exported as a file or
shared as a link. Nothing is sent to anyone until you send it. The Choose screen also has a
"Report a technical problem" link for anything that is broken on the site, which opens a GitHub
issue. Please do not put private details in it.

## Slide 9: What we need from you

On slide:
- Which warranty terms are right: 24 months / 40,000 km, or 36 / 60? Which vehicles qualify?
- Opening time: 7:00 or 7:30? Unit number on the listings: #6 or #7?
- Is 1979 the founding year? It appears only on LinkedIn.
- Which shop-management and inspection software do you use? Does it do digital approval, text-to-pay and online booking?
- Which system holds repair orders, and can it export on a schedule?
- Are you a CVSE Designated Inspection Facility for both CVIP and out-of-province inspections?
- What did the change of ownership change, and how should long-time customers hear about it?
- Would you publish prices (oil service, tire changeover, diagnostic fee)? Which ones?

Speaker notes:
These are the questions only the shop can answer, and the plan waits on them. Warranty terms,
hours, unit number and founding year are unconfirmed, so nothing is published until you confirm.
The full list also covers: what the 8 low-star Google reviews say (the biggest gap in the customer
picture); current car count, average repair order, approval rate and October and April
utilization, which are the baselines for every recommendation; how many customers store tires and
how many fleet accounts there are; whether customers have consented to email, and whether there is
an existing list; whether you will name technicians on social media, and who can film; and
whether NAPA AUTOPRO provides co-op marketing assets. Prices are the owner's decision alone. No
price goes out until you set it.

## Slide 10: Next 30 days

On slide:
- Dec 28 to Jan 3: set up. Baseline numbers, matching facts on Google, Buffer, Kit and Pomelli
- Jan 4 to 10: first three posts and a first Reel. Review ask starts after every job
- Jan 11 to 24: steady rhythm. First monthly email in week three
- Jan 25 to 31: four weeks of Monday numbers gathered
- Feb 3: review against the baseline. Keep going, change the mix, or stop

Speaker notes:
This week: you answer the questions on the previous slide, and you choose which initiatives to
proceed with, pause, or discuss. The first drafts go to you on Friday for approval, and nothing
posts without it. Every Monday, the owner or a manager records the calls from Google, the
booking-form requests and the booked jobs. On 2027-02-03 we compare the result with the baseline
and the bar you set. If the number moved, we keep the routine and do more of what worked. If it
did not, we check that the review ask and the posting rhythm actually happened, fix the weakest
step, and run another free 30 days.

## Slide 11: Thank you

On slide:
- Keep moving. See everything.
- Next step: your answers to the questions, and your choices in the Project room
- Questions and changes: tell us directly, or comment on the GitHub issue for the work

Speaker notes:
Close with the two asks: the questions on slide nine, and a first pass at the Choose screen.
Nothing is final until you approve it. The project stays public, so nothing private goes into the
Project room or the deck. Customer details, supplier prices and credentials stay out.
