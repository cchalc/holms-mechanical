---
title: "Marketing tools: one job each"
summary: "The AI marketing tools behind the 30-day kickstart: what each one is for, its free limits, whether it works in Canada, and the paid tools left out for now. Checked 2026-12-19."
date: 2026-12-19
tags: marketing, tools, ai, holms-mechanical
draft: false
---

# Marketing tools: one job each

**Rule for now: free tools only.** No paid plans, no paid credits, no ad spend. The kickstart runs
on the "free five" from Dave's ["marketing team of zero"](https://davecto.com/resources/marketing-team-of-zero)
roundup, plus two free accounts the shop already has or can open. Every limit below was checked on
the vendor's own page on **2026-12-19**. If a tool asks for a card, stop and ask the owner.

## The free five

| Tool | Its one job | Free limits | Works in Canada? | Watch out for |
| :--- | :--- | :--- | :--- | :--- |
| [Marketing Skills](https://github.com/coreyhaines31/marketingskills) | The **brain**. Drafts and checks every post, script and email against the shop's context file | Free (MIT licence) | n/a (runs in Claude Code) | 12 of its 53 skills are installed in this repo, pinned to one version |
| [Pomelli](https://blog.google/innovation-and-ai/models-and-research/google-labs/pomelli/) (Google Labs) | **Visuals**. Learns the brand from the website, then makes on-brand post images and short promo clips | Free, a few hundred generations | Yes | English only. It's an experiment that can change or disappear. Google warns it can alter colours or logos, so check every image |
| [Tesseract](https://tesseract.dev/tools/video-editor) | **Video**. Cuts a 60-second phone clip into a captioned 30-second Reel | The editor is free. Its AI edits cost credits, **so don't use them** | Not confirmed | It's a desktop app (Mac, Windows, Linux), so clips go to a computer first. **[check]** whether auto-captions count as an AI edit. If they do, type the captions on the timeline. Mirage's "Tesseract" is a different product |
| [HyperFrames](https://github.com/heygen-com/hyperframes) (HeyGen) | **One explainer.** Turns a written description into an animated video: a shop intro, or "how our inspection works" | Free, open source (Apache-2.0) | n/a (runs locally) | Needs Node.js 22 and FFmpeg, so it runs on the helper's computer. Make it once, in week 2 or 3. The licence doesn't cover stock music, fonts or footage |
| [Kit](https://kit.com/pricing) | **Retention**. Holds the email list and sends the monthly reminder | Free up to 10,000 subscribers | No limit found | The free plan has **no automations**, so the welcome checklist goes out as a weekly one-off email to new sign-ups. Don't upgrade |

## Free accounts that carry the posts

| Account | Its one job | Free limits | Watch out for |
| :--- | :--- | :--- | :--- |
| Google Business Profile | The **storefront** on Google Maps, where most local customers find a shop | Free | Fix the hours and facts first. Weekly posts and review replies keep it active |
| [Buffer](https://buffer.com/pricing) (free plan) | **Scheduling** to Google, Facebook and Instagram | 3 channels, 10 queued posts per channel | That's exactly three channels and about a week and a half of posts. Don't add a fourth channel, because that's the paid plan. Read Google's numbers in Google itself. Buffer isn't strictly needed: the same posts can be scheduled free in Meta Business Suite and Google |

**Total cost: $0**, apart from staff time.

## Not now: paid tools

These were on the original list. They stay out until the owner decides otherwise, and the free
core has to show results first.

| Tool | What it would do | Free stand-in for now |
| :--- | :--- | :--- |
| Spyglass | Competitor ad research | **[Meta Ad Library](https://www.facebook.com/ads/library/)** (free). Search the local shops and chains once a month and note their offers |
| Playad | Run paid local ads | None. Post organically, and repeat the post that drove calls |
| Frase | SEO content for "brake repair Delta" pages | The installed **seo-audit** and **copywriting** skills, working from the [blog audit](/blog-content-audit)'s fixes |
| VideoDatabase | Viral video hook research | The shop's own inspections are the hooks |
| Gojiberry | LinkedIn lead generation | One fleet post a month, posted by hand, and in-person visits around Tilbury |
| Kit Creator, Buffer Essentials, Tesseract credits | Upgrades of the free tools | Stay on the free plans |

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
