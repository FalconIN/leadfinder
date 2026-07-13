import { NextRequest, NextResponse } from "next/server";
import type { BriefRequestBody } from "@/lib/types";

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
          "Mozilla/5.0 (compatible; LeadFinderBot/1.0; +https://github.com/FalconIN/leadfinder)",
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
      textExcerpt: text.slice(0, 1500),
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
  name: "submit_brief",
  description: "Submit the finished website build brief.",
  input_schema: {
    type: "object" as const,
    properties: {
      brief: {
        type: "string",
        description:
          "The full brief as markdown, following exactly the section structure given in the instructions.",
      },
    },
    required: ["brief"],
  },
};

export async function POST(req: NextRequest) {
  try {
    const body: BriefRequestBody = await req.json();
    const { business, reviewsText, anthropicKey } = body;

    if (!anthropicKey) {
      return NextResponse.json(
        { error: "Missing Anthropic API key. Add it in Settings." },
        { status: 400 }
      );
    }
    if (!business?.name) {
      return NextResponse.json({ error: "Missing business info." }, { status: 400 });
    }

    const signals = business.website ? await fetchSiteSignals(business.website) : null;

    const context = {
      name: business.name,
      category: business.category,
      address: business.address,
      phone: business.phone,
      hasWebsite: !!business.website,
      website: business.website,
      existingSite: signals
        ? signals.fetched
          ? {
              https: signals.https,
              mobileFriendlyMetaTag: signals.hasViewportMeta,
              pageTitle: signals.title,
              metaDescription: signals.description,
              wordCount: signals.wordCount,
              textExcerpt: signals.textExcerpt,
            }
          : { fetchError: signals.error }
        : null,
      pastedReviews: reviewsText?.trim() || "(none provided)",
    };

    const prompt = `You are a freelance web designer's assistant. You've been given raw info about one local Auckland, NZ business (below) plus customer reviews the designer pasted in manually from Google Maps/Yelp/Facebook. Turn this into a ready-to-use website build brief.

Business + review data (JSON):
${JSON.stringify(context, null, 2)}

Write the brief in markdown with EXACTLY these sections, in this order:

## Business Overview
2-3 sentences: what this business does, who they serve, where they're located.

## Current Website Status
One line: no website / weak website (say why, e.g. not mobile-friendly, thin content) / decent existing website (say what's good). If reviews or the site mention things worth fixing, note them.

## What Customers Love (from reviews)
3-6 bullet points pulling out real, specific praise from the pasted reviews. If no reviews were pasted, write "No reviews provided — ask the client for a few Google review screenshots or quotes before the first draft."

## Direct Quotes for Testimonials
Pull 2-4 short, punchy verbatim quotes straight out of the pasted reviews that would work well as on-site testimonials, each attributed generically (e.g. "— Google review"). If no reviews were pasted, omit this section entirely.

## Suggested Site Structure
A short list of the pages/sections this site should have (e.g. Home, Services, About, Testimonials, Contact), tailored to this specific business type.

## Tone & Positioning
1-2 sentences on the voice/personality the copy should have, based on the business type and what reviews reveal about the customer experience.

## Prompt for Cursor / Claude Code
A single, ready-to-paste, self-contained prompt (fenced in a markdown code block) that a developer can hand directly to Cursor or Claude Code to build the actual site. It must include: the business name, category, location, contact info, the site structure from above, the tone, 2-3 real testimonial quotes if available, and a request for a clean single-page (or small multi-page) responsive marketing site. Do not mention any specific tech stack unless it's obviously implied — let the coding tool choose.

Call the submit_brief tool with the finished markdown as the "brief" field. Do not include anything outside the tool call.`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 3000,
        tools: [TOOL_SCHEMA],
        tool_choice: { type: "tool", name: "submit_brief" },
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

    return NextResponse.json({ brief: toolUse.input.brief as string });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
