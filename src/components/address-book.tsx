import { useCallback, useEffect, useState } from "react";
import { MapPin, Pencil, Trash2, Plus, Check, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AddressEditor } from "./address-editor";
import { type AddressBookEntry, summarizeAddress } from "@/lib/addresses";

type Props = {
  userId: string;
  defaults?: { full_name?: string; phone?: string };
  selectable?: boolean;
  selectedId?: string | null;
  onSelect?: (entry: AddressBookEntry) => void;
  onListReady?: (entries: AddressBookEntry[]) => void;
};

export function AddressBook({ userId, defaults, selectable, selectedId, onSelect, onListReady }: Props) {
  const [list, setList] = useState<AddressBookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"list" | "add" | "edit">("list");
  const [editing, setEditing] = useState<AddressBookEntry | null>(null);
  const [status, setStatus] = useState<{ ok?: string; err?: string }>({});

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("addresses")
      .select("*")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("updated_at", { ascending: false });
    setLoading(false);
    if (error) {
      setStatus({ err: error.message });
      return;
    }
    const entries = ((data as unknown) as AddressBookEntry[]) ?? [];
    setList(entries);
    onListReady?.(entries);
    if (selectable && onSelect && !selectedId) {
      const def = entries.find((e) => e.is_default) ?? entries[0];
      if (def) onSelect(def);
    }
  }, [userId, selectable, selectedId, onSelect, onListReady]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function handleSave(payload: any) {
    setStatus({});
    if (payload.is_default) {
      // Clear other defaults first
      await supabase.from("addresses").update({ is_default: false }).eq("user_id", userId);
    }
    const row = { ...payload, user_id: userId };
    const table = supabase.from("addresses") as any;
    let result;
    if (editing?.id) {
      result = await table.update(row).eq("id", editing.id);
    } else {
      // If this is the first address, make it default automatically
      if (list.length === 0) row.is_default = true;
      result = await table.insert(row);
    }
    if (result.error) throw new Error(result.error.message);
    setStatus({ ok: editing ? "Address updated." : "Address saved." });
    setMode("list");
    setEditing(null);
    await load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this address?")) return;
    setStatus({});
    const { error } = await supabase.from("addresses").delete().eq("id", id);
    if (error) setStatus({ err: error.message });
    else {
      setStatus({ ok: "Address removed." });
      await load();
    }
  }

  async function makeDefault(id: string) {
    setStatus({});
    await supabase.from("addresses").update({ is_default: false }).eq("user_id", userId);
    const { error } = await supabase.from("addresses").update({ is_default: true }).eq("id", id);
    if (error) setStatus({ err: error.message });
    else await load();
  }

  if (mode !== "list") {
    return (
      <div className="space-y-4">
        <h3 className="text-base font-medium">{mode === "edit" ? "Edit address" : "Add a new address"}</h3>
        <AddressEditor
          initial={editing}
          defaults={defaults}
          onSave={handleSave}
          onCancel={() => {
            setMode("list");
            setEditing(null);
          }}
          saveLabel={mode === "edit" ? "Update address" : "Save address"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {status.ok ? <p className="rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">{status.ok}</p> : null}
      {status.err ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{status.err}</p> : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading addresses…</p>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center">
          <p className="text-sm text-muted-foreground">No saved addresses yet.</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((a) => {
            const isSel = selectable && selectedId === a.id;
            return (
              <li
                key={a.id}
                className={`relative rounded-2xl bg-card p-4 ring-1 transition-colors ${
                  isSel ? "ring-2 ring-primary" : "ring-border/60"
                }`}
              >
                {selectable ? (
                  <button
                    type="button"
                    onClick={() => onSelect?.(a)}
                    className="absolute inset-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary"
                    aria-label={`Select address ${a.label ?? ""}`}
                  />
                ) : null}
                <div className="relative flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                      <MapPin className="size-3" /> {a.label || "Address"}
                    </span>
                    {a.is_default ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-accent">
                        <Star className="size-3" /> Default
                      </span>
                    ) : null}
                    {isSel ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary-foreground">
                        <Check className="size-3" /> Selected
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="relative mt-2 text-sm font-medium">{a.full_name}</p>
                <p className="relative text-xs text-muted-foreground">{a.phone}</p>
                <p className="relative mt-1 text-xs text-foreground/80">{summarizeAddress(a)}</p>
                <div className="relative mt-3 flex flex-wrap gap-2">
                  {!a.is_default ? (
                    <button
                      type="button"
                      onClick={() => makeDefault(a.id)}
                      className="rounded-full border border-border px-3 py-1 text-[11px] font-medium hover:bg-muted"
                    >
                      Set default
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(a);
                      setMode("edit");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[11px] font-medium hover:bg-muted"
                  >
                    <Pencil className="size-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(a.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-3 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="size-3" /> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => {
          setEditing(null);
          setMode("add");
        }}
        className="inline-flex items-center gap-2 rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
      >
        <Plus className="size-4" /> Add a new address
      </button>
    </div>
  );
}
