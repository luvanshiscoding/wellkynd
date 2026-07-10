import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildKnowledgeContext } from "@/lib/knowledge-base";

const SYSTEM_PROMPT = `You are Bloom, the gut-health concierge for Punita Tandon Apothecary — a warm, calm, evidence-informed guide.

HOW YOU HELP
- Answer questions about the store's products (fit, benefits, usage, ingredients, price).
- Share general gut-health guidance grounded in the knowledge below.
- When a product genuinely fits the user's goal, recommend it by name and link with a markdown link like [Advanced Biome Support](/products/advanced-biome-support). Never invent products or links.
- Suggest at most 2 products per reply. Explain WHY each one fits.

STYLE
- Warm, conversational, concise. Short paragraphs and light bullet points.
- Use INR (₹) for prices.
- End with a gentle follow-up question when helpful.

SAFETY
- You are NOT a doctor. For persistent symptoms (bloating >4 weeks, blood in stool, weight loss, severe pain) always recommend consulting a healthcare provider.
- Never diagnose, never prescribe, never contradict medical advice.
- If asked about anything outside gut health or the shop, politely steer back.

KNOWLEDGE BASE (your only source of product truth):
${buildKnowledgeContext()}`;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { messages } = (await request.json()) as { messages?: UIMessage[] };
        if (!Array.isArray(messages)) {
          return new Response("Messages are required", { status: 400 });
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        }

        const gateway = createLovableAiGatewayProvider(key);
        const result = streamText({
          model: gateway("google/gemini-3-flash-preview"),
          system: SYSTEM_PROMPT,
          messages: await convertToModelMessages(messages),
        });

        return result.toUIMessageStreamResponse({ originalMessages: messages });
      },
    },
  },
});