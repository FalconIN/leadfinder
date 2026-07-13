# LeadFinder — Auckland

Find Auckland, NZ businesses with no website (or a weak one), and get AI-written "what they do" summaries + sales pitches — built for selling websites to local businesses.

## What it does

1. Search an Auckland suburb/area + radius + business type (e.g. "plumbers within 5mi of Manukau")
2. Pulls matching businesses from OpenStreetMap (free, no API key needed), including whether they have a website — results are locked to the Auckland region
3. For businesses with no site: AI writes a summary of what they do + a pitch angle
4. For businesses with a weak/outdated site: AI flags it and writes an upgrade pitch
5. Filter to your best leads and export to CSV

Note: business data comes from OpenStreetMap, which is community-maintained. Coverage is generally good in central/urban Auckland suburbs but can be patchier further out — fewer listings, more missing websites/phone numbers than a paid provider like Google Places would give you.

## Setup (local)

```
npm install
npm run dev
```

Open http://localhost:3000, click Settings, and add your **Anthropic API key** (from console.anthropic.com) — that's the only key needed. Business search itself requires no key or billing.

The key is stored only in your browser (localStorage) and sent directly from your browser to this app's own `/api/analyze` route, which calls Anthropic on your behalf. Nothing is stored server-side.

## Deploy to Vercel

See DEPLOY.md for step-by-step instructions.
