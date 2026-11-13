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
        <h1 className="text-h2">Products</h1>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">
          Add product
        </Link>
      </div>
      <div className="card mt-6 overflow-x-auto px-5 py-2">
        <table className="table-plain min-w-[760px]">
          <thead className="text-ink-2">
            <tr>
              <th>Product</th>
              <th>Status</th>
              <th>Visibility</th>
              <th>Featured</th>
              <th>Launch</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} data-testid={`admin-row-${p.slug}`}>
                <td>
                  <span className="font-semibold">{p.name}</span>
                  <span className="block text-caption text-ink-2">/{p.slug}</span>
                </td>
                <td>
                  <form action={quickUpdate} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="status" />
                    <select name="value" defaultValue={p.status} className="field w-36" aria-label={`Status of ${p.name}`}>
                      <option value="active">Live</option>
                      <option value="coming_soon">Coming soon</option>
                      <option value="disabled">Disabled</option>
                    </select>
                    <button className="btn btn-secondary btn-sm" type="submit">
                      Set
                    </button>
                  </form>
                </td>
                <td>
                  <form action={quickUpdate}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="publication" />
                    <input type="hidden" name="value" value={p.publication === "published" ? "draft" : "published"} />
                    <button className="btn btn-secondary btn-sm" type="submit" data-testid={`toggle-publication-${p.slug}`}>
                      {p.publication === "published" ? "Published · unpublish" : "Draft · publish"}
                    </button>
                  </form>
                </td>
                <td>
                  <form action={quickUpdate}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="field" value="featured" />
                    <input type="hidden" name="value" value={String(!p.featured)} />
                    <button className="btn btn-secondary btn-sm" type="submit">
                      {p.featured ? `Yes (#${p.featuredRank}) · remove` : "No · feature"}
                    </button>
                  </form>
                </td>
                <td className="max-w-[14rem] truncate py-3 pr-4 text-ink-2">
                  {p.launchMode} · {p.launchUrl}
                </td>
                <td className="text-right">
                  <Link href={`/admin/products/${p.id}`} className="btn btn-text text-body-sm">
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
