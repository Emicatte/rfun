import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/server/db";
import { saveProduct } from "../../actions";
import { toFormValues } from "../form-values";
import { ProductForm } from "../ProductForm";

export const dynamic = "force-dynamic";

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const [product] = await db.select().from(schema.products).where(eq(schema.products.id, id)).limit(1);
  if (!product) notFound();
  const categories = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  const { saved } = await searchParams;
  return (
    <div className="max-w-3xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold">Edit {product.name}</h1>
        <Link href={`/games/${product.slug}`} className="btn btn-quiet text-sm">
          View public page
        </Link>
      </div>
      {saved && (
        <p role="status" className="mb-6 rounded-xl border border-volt/40 bg-volt/10 px-4 py-3 text-sm text-volt">
          Saved.
        </p>
      )}
      <ProductForm key={product.updatedAt.toISOString()} action={saveProduct.bind(null, product.id)} initial={toFormValues(product)} categories={categories} />
    </div>
  );
}
