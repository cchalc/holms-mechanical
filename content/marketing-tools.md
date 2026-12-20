---
title: "Marketing tools: one job each"
summary: "The AI marketing tools behind the 30-day kickstart: what each one is for, what it costs, whether it works in Canada, and which ones wait for phase 2 or are skipped. Prices checked 2026-12-19."
date: 2026-12-19
tags: marketing, tools, ai, holms-mechanical
draft: false
---

# Marketing tools: one job each

The starting list came from Dave's ["marketing team of zero"](https://davecto.com/resources/marketing-team-of-zero)
roundup. Its advice for a local service business is Pomelli first, then Buffer, then Tesseract
for phone video, with one number reviewed at 30 days. Every price and limit below was re-checked
on the vendor's own page on **2026-12-19**. Prices are in US dollars unless stated. Check them
again before paying for anything.

## Phase 1: the free core

| Tool | Its one job | Cost | Works in Canada? | Watch out for |
| :--- | :--- | :--- | :--- | :--- |
| [Marketing Skills](https://github.com/coreyhaines31/marketingskills) | The **brain**. Drafts and checks every post, script and email against the shop's context file | Free (MIT licence) | n/a (runs in Claude Code) | 12 of its 53 skills are installed in this repo, pinned to one version |
| Google Business Profile | The **storefront** on Google Maps, where most local customers find a shop | Free | Yes | Fix the hours and facts first. Weekly posts and review replies keep it active |
| [Pomelli](https://blog.google/innovation-and-ai/models-and-research/google-labs/pomelli/) (Google Labs) | **Visuals**. Learns the brand from the website, then makes on-brand post images and short promo clips | Free (a few hundred generations) | Yes | English only. It's an experiment that can change or disappear. Google warns it can alter colours or logos, so check every image |
| [Buffer](https://buffer.com/pricing) | **Scheduling** to Google Business Profile, Facebook and Instagram | Free: 3 channels, 10 queued posts per channel | No limit found | The free plan fits exactly 3 channels. Analytics for Google aren't on the free plan, so read them in Google itself |
| [Tesseract](https://tesseract.dev/tools/video-editor) | **Video**. Cuts a 60-second phone clip into a captioned 30-second Reel | Editing is free. AI edits use paid credits | Not confirmed | It's a desktop app (Mac, Windows, Linux), not a phone app, so clips go to a computer first. A different product, Mirage's "Tesseract", is not this one |
| [Kit](https://kit.com/pricing) | **Retention**. Holds the email list and sends the monthly reminder | Free up to 10,000 subscribers | No limit found | The free plan sends one-off emails (broadcasts) but has **no automated sequences**. That's fine for one monthly email. Automations start at $33/month |

**Phase 1 costs $0**, apart from staff time and any AI-edit credits in Tesseract.

**Kept for one job only:** [HyperFrames](https://github.com/heygen-com/hyperframes) (HeyGen,
open source, Apache-2.0) turns a written description into an animated video. Use it once, for a
shop intro or a "how our inspection works" explainer. It needs Node.js 22 and FFmpeg, so it's a
job for the helper's computer, not the shop's. The licence doesn't cover stock music, fonts or
footage.

## Phase 2: only if booked jobs moved by 2027-02-03

Add **one at a time**, aimed at whatever worked in phase 1, and give each one its own 30-day
number.

| Tool | Its one job | Cost (checked 2026-12-19) | When it earns a place |
| :--- | :--- | :--- | :--- |
| [Spyglass](https://spyglass.so/pricing) | See what competing shops and chains advertise on Meta, TikTok and YouTube | $10 the first month, then $20/month (from search results; the pricing page didn't load) | Before running any ads, to avoid copying the chains' offers |
| [Playad](https://playad.ai/pricing) | Run small local Meta and Google ads to the offer that already works organically | From $39/month, **plus ad spend** | When one post or Reel clearly drove calls, and the owner sets a monthly ad budget |
| [Frase](https://frase.io/pricing) | Write and update local service pages ("brake repair Delta") for search and AI answers | $69/month, or $55/month billed yearly | After the [blog audit](/blog-content-audit)'s fixes. The 210 near-duplicate city pages come out first |

## Skipped

| Tool | Why not |
| :--- | :--- |
| [Gojiberry](https://help.gojiberry.ai/en/articles/12960396-gojiberry-pricing-explained) | LinkedIn lead generation for B2B sales. The fleet lane is real (see the [research summary](/research-summary)), but at this size, outreach to fleet managers in Tilbury works better in person and by email, at no cost. The $99/month is per seat |
| [VideoDatabase](https://videodatabase.io/pricing) | Hook research for viral video, $79/month with no free plan. The shop's hooks are its own inspections, and a free look at what local shops post covers the rest |

## How the tools connect

1. The **helper** opens Claude Code in this repo. The marketing skills read
   `.agents/product-marketing.md` and the [brand brief](/brand-brief), then draft the week's posts,
   captions and email.
2. **Pomelli** turns each post into an on-brand image. The helper checks the logo and colours.
3. A **technician** films three clips on a phone. The helper cuts them in **Tesseract**, adding
   captions and blurring plates.
4. The **owner** approves the drafts on Friday.
5. **Buffer** schedules the approved posts and Reels to Google, Facebook and Instagram for the next
   week.
6. **Kit** sends the monthly email to customers who opted in at the counter.
7. Every Monday, the owner records the numbers in the [plan](/marketing-plan).

## Privacy and consent

- **Video:** film with the customer's OK. Blur licence plates and faces, and keep names, addresses
  and invoice amounts off camera.
- **Email:** Canada's anti-spam law (CASL) needs express consent before the shop sends marketing
  email. See the sign-up card in the [first-week drafts](/first-week-drafts). Keep a record of
  each consent (who, when, how), and include the shop's mailing address and a working unsubscribe
  link in every email. Kit adds the unsubscribe link. Check the details against the
  [CRTC's CASL guidance](https://crtc.gc.ca/eng/com500/guide.htm) before the first send.
- **Reviews:** quote them short and verbatim, credited as "Google review", with no names.
