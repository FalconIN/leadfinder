# LeadFinder

Find local businesses on Google Maps that have no website (or a weak one), and get AI-written "what they do" summaries + sales pitches — built for selling websites to local businesses.

## What it does

1. Search a location + radius + business type (e.g. "plumbers within 10mi of Austin, TX")
2. Pulls matching businesses from Google Places, including whether they have a website
3. For businesses with no site: AI writes a summary of what they do + a pitch angle
4. For businesses with a weak/outdated site: AI flags it and writes an upgrade pitch
5. Filter to your best leads and export to CSV

## Setup (local)

```
npm install
npm run dev
```

Open http://localhost:3000, click Settings, and add:
- **Google Maps API key** — needs "Places API" and "Geocoding API" enabled in Google Cloud Console
- **Anthropic API key** — from console.anthropic.com

Both keys are stored only in your browser (localStorage) and sent directly from your browser to this app's own API routes, which call Google/Anthropic on your behalf. Nothing is stored server-side.

## Deploy to Vercel

See DEPLOY.md for step-by-step instructions.
