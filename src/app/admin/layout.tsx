import { requireAdmin } from "@/server/auth/current";
import { AdminNav } from "./AdminNav";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="page pb-[var(--section-y)] pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <p className="eyebrow w-full">Administration · catalog operations</p>
        <AdminNav />
        <span className="text-body-sm text-ink-2">Signed in as {admin.email}</span>
      </div>
      <div className="pt-8">{children}</div>
    </div>
  );
}
