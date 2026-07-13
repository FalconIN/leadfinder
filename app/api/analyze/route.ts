import { NextRequest, NextResponse } from "next/server";
import type { AnalyzeRequestBody, Business } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const ANTHROPIC_MODEL = "claude-sonnet-5";

interface SiteSignals {
  fetched: boolean;
  https: boolean;
  hasViewportMeta: boolean;
  title: string | null;
  description: string | null;
  textExcerpt: string;
  wordCount: number;
  error?: string;
}

async function fetchSiteSignals(rawUrl: string): Promise<SiteSignals> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; LeadFinderBot/1.0; +https://example.com/bot)",
      },
    });
    clearTimeout(timeout);

    const finalUrl = res.url || rawUrl;
    const https = finalUrl.startsWith("https://");
    const html = await res.text();

    const hasViewportMeta = /<meta[^>]+name=["']viewport["']/i.test(html);
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const descMatch = html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i
    );

    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      fetched: true,
      https,
      hasViewportMeta,
      title: titleMatch ? titleMatch[1].trim().slice(0, 200) : null,
      description: descMatch ? descMatch[1].trim().slice(0, 300) : null,
      textExcerpt: text.slice(0, 1200),
      wordCount: text.split(/\s+/).filter(Boolean).length,
    };
  } catch (err: unknown) {
    return {
      fetched: false,
      https: rawUrl.startsWith("https://"),
      hasViewportMeta: false,
      title: null,
      description: null,
      textExcerpt: "",
      wordCount: 0,
      error: err instanceof Error ? err.message : "fetch failed",
    };
  }
}

const TOOL_SCHEMA = {
  name: "submit_analysis",
  description: "Submit the analysis results for a batch of businesses.",
  input_schema: {
    type: "object" as const,
    properties: {
      results: {
        type: "array",
        items: {
          type: "object",
          properties: {
            placeId: { type: "string" },
            websiteStatus: {
              type: "string",
              enum: ["none", "weak", "good"],
            },
            summary: {
              type: "string",
              description:
                "1-2 sentence plain-English description of what this business does, based on its name/category/site content.",
            },
            pitch: {
              type: "string",
              description:
                "1-2 sentence sales angle for why this business needs a new/upgraded website. Empty string if websiteStatus is 'good'.",
            },
          },
          required: ["placeId", "websiteStatus", "summary", "pitch"],
        },
      },
    },
    required: ["results"],
  },
};

async function callClaude(
  batch: { business: Business; signals: SiteSignals | null }[],
  anthropicKey: string
) {
  const items = batch.map(({ business, signals }) => {
    const base = {
      placeId: business.placeId,
      name: business.name,
      category: business.category,
      rating: business.rating,
      ratingCount: business.ratingCount,
      hasWebsite: !!business.website,
    };
    if (!business.website) return { ...base, website: null };
    if (!signals || !signals.fetched) {
      return {
        ...base,
        website: business.website,
        fetchError: signals?.error || "could not fetch site",
      };
    }
    return {
      ...base,
      website: business.website,
      https: signals.https,
      mobileFriendlyMetaTag: signals.hasViewportMeta,
      pageTitle: signals.title,
      metaDescription: signals.description,
      wordCount: signals.wordCount,
      textExcerpt: signals.textExcerpt,
    };
  });

  const prompt = `You are helping a freelance web designer qualify sales leads. For each business below, decide:

1. "summary": a 1-2 sentence plain-English description of what the business does.
2. "websiteStatus":
   - "none" if hasWebsite is false
   - "weak" if it has a website but it looks outdated or low-quality (e.g. no mobile viewport meta tag, very little text/content, missing title or meta description, fetch error, looks like a stub/placeholder page)
   - "good" if the website looks modern, mobile-friendly, and reasonably complete
3. "pitch": a short, concrete 1-2 sentence sales angle for why this business should hire the designer for a new or upgraded website. Leave "pitch" as an empty string if websiteStatus is "good".

Businesses (JSON):
${JSON.stringify(items, null, 2)}

Call the submit_analysis tool with your results, in the same order, one entry per business (match by placeId).`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 4096,
      tools: [TOOL_SCHEMA],
      tool_choice: { type: "tool", name: "submit_analysis" },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const toolUse = (data.content || []).find(
    (c: { type: string }) => c.type === "tool_use"
  );
  if (!toolUse) throw new Error("No tool_use block in Claude response");
  return toolUse.input.results as {
    placeId: string;
    websiteStatus: "none" | "weak" | "good";
    summary: string;
    pitch: string;
  }[];
}

export async function POST(req: NextRequest) {
  try {
    const body: AnalyzeRequestBody = await req.json();
    const { businesses, anthropicKey } = body;

    if (!anthropicKey) {
      return NextResponse.json(
        { error: "Missing Anthropic API key. Add it in Settings." },
        { status: 400 }
      );
    }
    if (!businesses || !businesses.length) {
      return NextResponse.json({ results: [] });
    }

    // Fetch website signals in parallel for businesses that have a site
    const signalsList = await Promise.all(
      businesses.map((b) => (b.website ? fetchSiteSignals(b.website) : Promise.resolve(null)))
    );

    const batch = businesses.map((business, i) => ({
      business,
      signals: signalsList[i],
    }));

    const results = await callClaude(batch, anthropicKey);

    return NextResponse.json({ results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
