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
        <h1 className="text-3xl font-extrabold">Categories</h1>
        <p className="mt-2 text-sm text-mute">Empty categories are hidden from the public site automatically.</p>
        <table className="mt-6 w-full text-left text-sm">
          <tbody className="divide-y divide-white/10 border-y border-white/10">
            {cats.map((c) => (
              <tr key={c.slug}>
                <td className="py-3 pr-4">
                  <span className="font-semibold">{c.name}</span> <span className="text-mute">/{c.slug}</span>
                  <span className="block text-xs text-faint">{c.description}</span>
                </td>
                <td className="py-3 pr-4 text-mute">#{c.sortOrder}</td>
                <td className="py-3 pr-4 text-mute">{used.get(c.slug) ?? 0} products</td>
                <td className="py-3 text-right">
                  {(used.get(c.slug) ?? 0) === 0 && (
                    <form action={deleteCategory}>
                      <input type="hidden" name="slug" value={c.slug} />
                      <button type="submit" className="btn btn-quiet text-sm text-danger">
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
      <CategoryForm />
    </div>
  );
}
