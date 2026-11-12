import { asc } from "drizzle-orm";
import Link from "next/link";
import { getDb, schema } from "@/server/db";
import { quickUpdate } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminProducts() {
  const db = await getDb();
  const rows = await db.select().from(schema.products).orderBy(asc(schema.products.featuredRank), asc(schema.products.name));
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold">Products</h1>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">
          Add product
        </Link>
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-mute">
            <tr>
              <th className="py-2 pr-4 font-medium">Product</th>
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 pr-4 font-medium">Visibility</th>
              <th className="py-2 pr-4 font-medium">Featured</th>
              <th className="py-2 pr-4 font-medium">Launch</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10 border-y border-white/10">
            {rows.map((p) => (
              <tr key={p.id} data-testid={`admin-row-${p.slug}`}>
                <td className="py-3 pr-4">
                  <span className="font-semibold">{p.name}</span>
                  <span className="block text-xs text-mute">/{p.slug}</span>
                </td>
                <td className="py-3 pr-4">
                  <form action={quickUpdate} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="status" />
                    <select name="value" defaultValue={p.status} className="field h-9 w-36 py-0" aria-label={`Status of ${p.name}`}>
                      <option value="active">Live</option>
                      <option value="coming_soon">Coming soon</option>
                      <option value="disabled">Disabled</option>
                    </select>
                    <button className="btn btn-ghost btn-sm h-9" type="submit">
                      Set
                    </button>
                  </form>
                </td>
                <td className="py-3 pr-4">
                  <form action={quickUpdate}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="publication" />
                    <input type="hidden" name="value" value={p.publication === "published" ? "draft" : "published"} />
                    <button className="btn btn-ghost btn-sm h-9" type="submit" data-testid={`toggle-publication-${p.slug}`}>
                      {p.publication === "published" ? "Published · unpublish" : "Draft · publish"}
                    </button>
                  </form>
                </td>
                <td className="py-3 pr-4">
                  <form action={quickUpdate}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="featured" />
                    <input type="hidden" name="value" value={String(!p.featured)} />
                    <button className="btn btn-ghost btn-sm h-9" type="submit">
                      {p.featured ? `Yes (#${p.featuredRank}) · remove` : "No · feature"}
                    </button>
                  </form>
                </td>
                <td className="max-w-[14rem] truncate py-3 pr-4 text-mute">
                  {p.launchMode} · {p.launchUrl}
                </td>
                <td className="py-3 text-right">
                  <Link href={`/admin/products/${p.id}`} className="btn btn-quiet text-sm">
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
