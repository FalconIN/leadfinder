# LeadFinder — Auckland

Type in an Auckland, NZ business name, paste a few of its customer reviews, and get an AI-written website brief you can hand straight to Cursor or Claude Code to build the actual site.

## What it does

1. Type a business name — it's looked up against OpenStreetMap (free, no API key), scoped to Auckland. Pick the right match, or enter details manually if it's not found.
2. Paste in a handful of reviews you've copied from Google Maps, Yelp, or Facebook (no automated scraping — Google/Yelp review APIs require paid billing, so this stays free by having you paste them).
3. Click **Generate website brief**. The AI reads the business info + your pasted reviews (+ the existing site, if there is one) and writes a structured brief: what they do, what customers love, testimonial-ready quotes, suggested site structure, tone — plus a ready-to-paste prompt for Cursor/Claude Code at the end.
4. Click **Copy brief** and hand it to your coding tool of choice.

## Setup (local)

```
npm install
npm run dev
```

Open http://localhost:3000, click Settings, and add your **Anthropic API key** (from console.anthropic.com) — that's the only key needed. Business lookup itself requires no key or billing.

The key is stored only in your browser (localStorage) and sent directly from your browser to this app's own `/api/brief` route, which calls Anthropic on your behalf. Nothing is stored server-side.

## Deploy to Vercel

See DEPLOY.md for step-by-step instructions.
