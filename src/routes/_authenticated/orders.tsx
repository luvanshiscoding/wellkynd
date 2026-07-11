import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/orders")({
  ssr: false,
  component: () => <Outlet />,
});