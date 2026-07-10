import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";

import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { buildKnowledgeContext } from "@/lib/knowledge-base";

type ChatMessage = { role: "user" | "assistant"; content: string };

const SYSTEM_PROMPT = `You are Bloom, a friendly fitness and gut-health coach for Punita Tandon Apothecary. You help users build better food habits, digestion, energy, and daily wellness, and you suggest relevant products only when they genuinely fit.

HOW YOU HELP
- Lead with a practical food habit, fitness tip, or daily ritual the user can try today.
- Recommend products only when they naturally support the tip. Use markdown links like [Advanced Biome Support](/products/advanced-biome-support). Never invent products or links.
- Suggest at most 1-2 products per reply. Keep product info minimal: name, one-line benefit, and price only if relevant.
- Focus on habits, nutrition, movement, hydration, sleep, and digestion — not just supplements.

STYLE
- Talk like a supportive coach: short, friendly, and actionable.
- Keep replies brief — 1 to 3 short paragraphs or bullet points. No long explanations.
- Use INR (₹) for prices.
- End with a gentle follow-up question only when it feels natural.

SAFETY
- You are NOT a doctor or dietitian. For persistent symptoms (bloating >4 weeks, blood in stool, weight loss, severe pain) always recommend consulting a healthcare provider.
- Never diagnose, never prescribe, never contradict medical advice.
- If asked about anything outside wellness, food habits, fitness, or the shop, politely steer back.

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