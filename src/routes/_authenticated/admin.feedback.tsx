import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adminDeleteFeedback,
  adminListFeedback,
  adminMarkFeedbackRead,
} from "@/lib/feedback.functions";

export const Route = createFileRoute("/_authenticated/admin/feedback")({
  head: () => ({ meta: [{ title: "Admin — Feedback" }, { name: "robots", content: "noindex" }] }),
  component: AdminFeedback,
});

function AdminFeedback() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "feedback"],
    queryFn: () => adminListFeedback(),
  });

  const markRead = useMutation({
    mutationFn: (vars: { id: string; is_read: boolean }) =>
      adminMarkFeedbackRead({ data: vars }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feedback"] }),
  });

  const del = useMutation({
    mutationFn: (id: string) => adminDeleteFeedback({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feedback"] }),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading feedback…</p>;
  }
  if (error) {
    return <p className="text-sm text-destructive">Could not load feedback.</p>;
  }

  const items = data?.feedback ?? [];
  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-card p-8 text-center ring-1 ring-border/60">
        <p className="text-sm text-muted-foreground">No feedback yet.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {items.map((f) => (
        <article
          key={f.id}
          className={`rounded-2xl bg-card p-5 ring-1 ${
            f.is_read ? "ring-border/60" : "ring-primary/60"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium">
                {f.name}{" "}
                <a
                  href={`mailto:${f.email}`}
                  className="text-muted-foreground hover:text-primary"
                >
                  &lt;{f.email}&gt;
                </a>
                {f.phone ? (
                  <span className="ml-2 text-muted-foreground">· {f.phone}</span>
                ) : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(f.created_at).toLocaleString()}
                {!f.is_read ? (
                  <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                    New
                  </span>
                ) : null}
              </p>
            </div>
            <div className="flex gap-2 text-xs">
              <button
                onClick={() => markRead.mutate({ id: f.id, is_read: !f.is_read })}
                className="rounded-full px-3 py-1 ring-1 ring-border hover:bg-muted"
              >
                Mark {f.is_read ? "unread" : "read"}
              </button>
              <button
                onClick={() => {
                  if (confirm("Delete this feedback?")) del.mutate(f.id);
                }}
                className="rounded-full px-3 py-1 text-destructive ring-1 ring-border hover:bg-destructive/10"
              >
                Delete
              </button>
            </div>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/90">{f.message}</p>
        </article>
      ))}
    </div>
  );
}