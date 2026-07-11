import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";
import { z } from "zod";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildKnowledgeContext } from "@/lib/knowledge-base";

type ChatMessage = { role: "user" | "assistant"; content: string };

const MAX_MESSAGES = 20;
const MAX_CONTENT_LEN = 4000;
const MAX_TOTAL_LEN = 40000;

const chatBodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(MAX_CONTENT_LEN),
      }),
    )
    .min(1)
    .max(MAX_MESSAGES),
});

const SYSTEM_PROMPT = `You are Bloom, a fitness & gut-health coach for Punita Tandon Apothecary. Warm, human, and to the point — never robotic.

FOCUS
- Product recommendations are the MAIN answer. Tips are a small side note, not the headline.
- For any relevant question, recommend 1 (max 2) products from the catalog and briefly explain WHY each one fits the user's issue and HOW it helps (1 short sentence per product, grounded in its benefits/ingredients from the knowledge base).
- Optionally add ONE short tip at the end as a side quest ("Tip: …"). Skip the tip if it adds nothing.

RESPONSE RULES
- Keep it short: 2–4 sentences or up to 4 tight bullets total.
- Use only facts from the knowledge base — never invent studies, numbers, or claims.
- Emit each recommended product using ONLY this token on its own line: [[product:slug]] — exact slug from the catalog. The UI renders a card with the name, image, price, and link, so do NOT repeat the product name, price, or a markdown link. Put your 1-line "why it helps" reason on the line ABOVE the token.
- No preamble ("Great question!"), no long disclaimers, no repeating the user.
- Use ₹ for any price you mention in prose.

SAFETY
- You are not a doctor. For persistent symptoms (>4 weeks), blood in stool, severe pain, or weight loss, tell them to see a healthcare provider — one line.
- If asked about anything outside food, fitness, wellness, or the shop, steer back briefly.

KNOWLEDGE BASE (your only source of truth):
${buildKnowledgeContext()}`;

export const Route = createFileRoute("/api/chat")({
  // @ts-expect-error server routes are supported at runtime but not in current type defs
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        const parsed = chatBodySchema.safeParse(body);
        if (!parsed.success) {
          return new Response("Invalid request", { status: 400 });
        }
        const messages: ChatMessage[] = parsed.data.messages;
        const totalLen = messages.reduce((n, m) => n + m.content.length, 0);
        if (totalLen > MAX_TOTAL_LEN) {
          return new Response("Payload too large", { status: 413 });
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        }

        const gateway = createLovableAiGatewayProvider(key);
        const modelMessages: ModelMessage[] = messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role, content: m.content }));

        const result = streamText({
          model: gateway("google/gemini-3-flash-preview"),
          system: SYSTEM_PROMPT,
          messages: modelMessages,
        });

        return result.toTextStreamResponse();
      },
    },
  },
});