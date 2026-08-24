import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { submitFeedback } from "@/lib/feedback.functions";
import { useSession } from "@/lib/use-session";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Wellkynd — Gut Health Coaching & Support" },
      {
        name: "description",
        content: "Questions about gut health supplements, 1:1 coaching, or orders? Reach the Wellkynd team — we usually reply within one business day.",
      },
      { property: "og:title", content: "Contact Wellkynd — Gut Health Coaching & Support" },
      { property: "og:description", content: "Reach the Wellkynd team about products, coaching, or your order." },
      { property: "og:url", content: absoluteUrl("/contact") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/contact") }],
    scripts: [breadcrumbScript([{ name: "Contact", path: "/contact" }])],
  }),
  component: ContactPage,
});

const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(20).optional().nullable(),
  message: z.string().trim().min(1).max(2000),
});

function ContactPage() {
  const { user } = useSession();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const userEmail = user?.email ?? "";

  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Get in touch</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight md:text-5xl">
        We'd love to hear from you.
      </h1>
      <p className="mt-4 max-w-prose text-base text-muted-foreground">
        Have a question about a product, want to book a coaching session, or need help with an
        order? Send us a note.
      </p>

      <form
        className="mt-12 grid gap-6"
        onSubmit={async (e) => {
          e.preventDefault();
          const formEl = e.currentTarget;
          const form = new FormData(e.currentTarget);
          const result = contactSchema.safeParse({
            name: form.get("name"),
            email: form.get("email"),
            phone: form.get("phone"),
            message: form.get("message"),
          });
          if (!result.success) {
            setError(result.error.issues[0]?.message ?? "Please check the form.");
            return;
          }
          setError(null);
          setSubmitting(true);
          try {
            await submitFeedback({ data: result.data });
            setSent(true);
            formEl.reset();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not send. Please try again.");
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Your name" name="name" />
          <Field
            label="Email"
            name="email"
            type="email"
            defaultValue={userEmail}
            readOnly={!!userEmail}
          />
        </div>
        <Field
          label="Phone number"
          name="phone"
          type="tel"
          required={false}
          placeholder="Optional"
        />
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-accent">
            Message
          </label>
          <textarea
            name="message"
            rows={6}
            required
            maxLength={2000}
            className="w-full rounded-2xl bg-background px-4 py-3 text-sm ring-1 ring-border outline-none focus:ring-primary"
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {sent ? (
          <p className="text-sm text-primary">Thanks — we'll be in touch shortly.</p>
        ) : null}
        <div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)]"
          >
            {submitting ? "Sending…" : "Send message"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  readOnly,
  placeholder,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  readOnly?: boolean;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-accent">
        {label}
      </label>
      <input
        name={name}
        type={type}
        required={required ?? !readOnly}
        readOnly={readOnly}
        defaultValue={defaultValue}
        placeholder={placeholder}
        maxLength={255}
        className={`w-full rounded-full bg-background px-5 py-3 text-sm ring-1 ring-border outline-none focus:ring-primary ${
          readOnly ? "cursor-not-allowed text-muted-foreground" : ""
        }`}
      />
    </div>
  );
}
