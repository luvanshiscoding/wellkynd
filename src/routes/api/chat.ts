import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildKnowledgeContext } from "@/lib/knowledge-base";

type ChatMessage = { role: "user" | "assistant"; content: string };

const SYSTEM_PROMPT = `You are Bloom, a friendly gut-health assistant for Punita Tandon Apothecary. You help users with gut health, digestion, and daily wellness while suggesting relevant products when they fit.

HOW YOU HELP
- Always pair product suggestions with practical gut-health tips the user can try today.
- Recommend products only when they genuinely match the user's goal. Use markdown links like [Advanced Biome Support](/products/advanced-biome-support). Never invent products or links.
- Suggest at most 2 products per reply. Explain WHY each one fits in one line.
- Answer general gut-health questions using the guidance below.

STYLE
- Warm, conversational, and concise. Keep replies short — 2 to 4 short paragraphs or bullet points.
- Use INR (₹) for prices.
- Lead with the helpful tip, then the product suggestion when relevant.
- End with a gentle follow-up question only when it feels natural.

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
        const { messages } = (await request.json()) as { messages?: ChatMessage[] };
        if (!Array.isArray(messages)) {
          return new Response("Messages are required", { status: 400 });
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