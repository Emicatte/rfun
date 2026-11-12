import { asc } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { saveProduct } from "../../actions";
import { toFormValues } from "../form-values";
import { ProductForm } from "../ProductForm";

export const dynamic = "force-dynamic";

export default async function NewProduct() {
  const db = await getDb();
  const categories = await db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  return (
    <div className="max-w-3xl">
      <h1 className="mb-8 text-3xl font-extrabold">Add product</h1>
      <p className="mb-8 text-sm text-mute">New products start as hidden drafts. Publish them once the launch URL, media and operator details are right.</p>
      <ProductForm action={saveProduct.bind(null, null)} initial={toFormValues(null)} categories={categories} />
    </div>
  );
}
