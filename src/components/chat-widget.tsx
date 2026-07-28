import { MessageCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "@tanstack/react-router";
import { products, formatINR } from "@/lib/products";

const productBySlug = new Map(products.map((p) => [p.slug, p]));

function ProductCard({ slug, onNavigate }: { slug: string; onNavigate: () => void }) {
  const p = productBySlug.get(slug);
  if (!p) return null;
  return (
    <Link
      to="/products/$slug"
      params={{ slug: p.slug }}
      onClick={onNavigate}
      className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-background p-2 shadow-sm transition hover:border-primary/40 hover:shadow-md"
    >
      <img
        src={p.image}
        alt={p.name}
        className="size-14 shrink-0 rounded-lg object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{p.name}</p>
        <p className="truncate text-xs text-muted-foreground">{p.tagline}</p>
        <p className="text-xs font-medium text-primary">{formatINR(p.price)}</p>
      </div>
    </Link>
  );
}

function renderAssistantContent(text: string, onNavigate: () => void) {
  const parts = text.split(/(\[\[(?:product:)?[a-z0-9-]+\]\])/gi);
  return parts.map((part, i) => {
    const match = /^\[\[(?:product:)?([a-z0-9-]+)\]\]$/i.exec(part);
    if (match) {
      const slug = match[1].toLowerCase();
      if (productBySlug.has(slug)) {
        return <ProductCard key={i} slug={slug} onNavigate={onNavigate} />;
      }
      return null;
    }
    if (!part.trim()) return null;
    return (
      <div
        key={i}
        className="prose prose-sm max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0 prose-a:text-primary prose-a:font-medium"
      >
        <ReactMarkdown
          components={{
            a: ({ href, children }) => {
              if (href?.startsWith("/")) {
                return (
                  <Link to={href} onClick={onNavigate}>
                    {children}
                  </Link>
                );
              }
              return (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              );
            },
          }}
        >
          {part}
        </ReactMarkdown>
      </div>
    );
  });
}

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "I bloat after meals — what helps?",
  "Which product is best for daily immunity?",
  "How do probiotics and prebiotics differ?",
];

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi, I'm Kynd 🌿 — your everyday wellness coach. Ask me about food habits, routines, or product picks for digestion, skin, energy and sleep.",
};

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isLoading]);

  async function sendMessage(text: string) {
    if (!text.trim() || isLoading) return;
    setError(null);
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text.trim(),
    };
    const history = [...messages, userMsg];
    const assistantId = crypto.randomUUID();
    setMessages([...history, { id: assistantId, role: "assistant", content: "" }]);
    setIsLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((cur) =>
          cur.map((m) => (m.id === assistantId ? { ...m, content: acc } : m)),
        );
      }
    } catch (err) {
      console.error(err);
      setError("Sorry, something went wrong. Please try again.");
      setMessages((cur) => cur.filter((m) => m.id !== assistantId));
    } finally {
      setIsLoading(false);
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage(input);
    setInput("");
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group fixed bottom-6 right-6 z-50 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-black/5 transition-transform hover:scale-105"
          aria-label="Open chat with Bloom"
        >
          <MessageCircle className="size-6" />
          <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-md group-hover:inline-block">
            Ask Bloom
          </span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[560px] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
          <header className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                <MessageCircle className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">Kynd</p>
                <p className="text-xs font-medium text-foreground/75">Everyday wellness coach</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close chat"
            >
              <X className="size-4" />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
            <div className="space-y-3">
              {messages.map((m) => {
                const text = m.content;
                if (!text) return null;
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground"
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap">{text}</p>
                      ) : (
                        <div className="space-y-1">
                          {renderAssistantContent(text, () => setOpen(false))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-muted px-3.5 py-2.5">
                    <div className="flex gap-1">
                      <span className="size-1.5 animate-bounce rounded-full bg-foreground/50 [animation-delay:-0.3s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-foreground/50 [animation-delay:-0.15s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-foreground/50" />
                    </div>
                  </div>
                </div>
              )}
              {error && (
                <div className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  Sorry, something went wrong. Please try again.
                </div>
              )}
            </div>

            {messages.length <= 1 && !isLoading && (
              <div className="mt-4 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground/80 hover:bg-muted"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-border bg-background px-3 py-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about food habits or health…"
              className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm outline-none focus:border-primary"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="size-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}