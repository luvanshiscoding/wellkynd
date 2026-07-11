import { createFileRoute, redirect } from "@tanstack/react-router";

// Discoverable admin login URL — forwards to /auth with a next hop back to /admin.
export const Route = createFileRoute("/admin/login")({
  beforeLoad: () => {
    throw redirect({ to: "/auth", search: { next: "/admin" } });
  },
  component: () => null,
});