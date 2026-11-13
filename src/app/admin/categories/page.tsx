import { asc } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { deleteCategory } from "../actions";
import { CategoryForm } from "./CategoryForm";

export const dynamic = "force-dynamic";

export default async function AdminCategories() {
  const db = await getDb();
  const [cats, products] = await Promise.all([
    db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder)),
    db.select({ categories: schema.products.categories }).from(schema.products),
  ]);
  const used = new Map<string, number>();
  for (const p of products) for (const c of p.categories) used.set(c, (used.get(c) ?? 0) + 1);
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <h1 className="text-h2">Categories</h1>
        <p className="mt-2 text-body-sm text-ink-2">Empty categories are hidden from the public site automatically.</p>
        <div className="card mt-6 overflow-x-auto px-5 py-2">
<table className="table-plain">
          <tbody>
            {cats.map((c) => (
              <tr key={c.slug}>
                <td >
                  <span className="font-semibold">{c.name}</span> <span className="text-ink-2">/{c.slug}</span>
                  <span className="block text-caption text-ink-2">{c.description}</span>
                </td>
                <td className="text-ink-2">#{c.sortOrder}</td>
                <td className="text-ink-2">{used.get(c.slug) ?? 0} products</td>
                <td className="text-right">
                  {(used.get(c.slug) ?? 0) === 0 && (
                    <form action={deleteCategory}>
                      <input type="hidden" name="slug" value={c.slug} />
                      <button type="submit" className="btn btn-text text-body-sm text-danger">
                        Delete
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
</div>
      </div>
      <CategoryForm />
    </div>
  );
}
