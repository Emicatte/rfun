import Link from "next/link";
import { requireAdmin } from "@/server/auth/current";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="shell pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <nav aria-label="Admin" className="flex flex-wrap gap-2">
          {[
            ["/admin", "Overview"],
            ["/admin/products", "Products"],
            ["/admin/categories", "Categories"],
            ["/admin/audit", "Audit log"],
          ].map(([href, label]) => (
            <Link key={href} href={href!} className="chip">
              {label}
            </Link>
          ))}
        </nav>
        <span className="text-sm text-mute">Signed in as {admin.email}</span>
      </div>
      <div className="pt-8">{children}</div>
    </div>
  );
}
