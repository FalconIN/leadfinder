# Deploying to Vercel (manual, ~5 minutes)

## Option A: Vercel CLI (fastest)

1. Install the CLI: `npm i -g vercel`
2. From inside this project folder, run: `vercel`
3. Follow the prompts (log in, link/create a project, accept defaults — it auto-detects Next.js)
4. When it finishes, run `vercel --prod` to push it live
5. You'll get a URL like `https://leadfinder-yourname.vercel.app`

## Option B: GitHub + Vercel dashboard

1. Push this folder to a new GitHub repo:
   ```
   git init
   git add .
   git commit -m "LeadFinder"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/leadfinder.git
   git push -u origin main
   ```
2. Go to https://vercel.com/new
3. Import the GitHub repo
4. Leave all settings as default (Vercel auto-detects Next.js) and click Deploy
5. Wait ~1 minute for the build, then open the live URL

## After deploying

Open the live site, click the **Settings** (gear icon) button in the top right, and paste in:
- Your **Google Maps API key** (needs Places API + Geocoding API enabled)
- Your **Anthropic API key**

Both are saved only in your browser — no server-side setup or environment variables needed.

## Notes

- No environment variables to configure — this app is designed so you enter your API keys once in the Settings modal in the browser, and they're stored in localStorage.
- If you want a custom domain, add it under the Vercel project's Settings → Domains tab after deploying.
