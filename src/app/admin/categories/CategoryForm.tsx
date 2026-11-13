"use client";

import { useActionState } from "react";
import { saveCategory } from "../actions";

export function CategoryForm() {
  const [state, action, pending] = useActionState(saveCategory, {});
  return (
    <form action={action} className="grid h-fit gap-4 rounded-[var(--radius-lg)] border border-line p-6">
      <h2 className="text-h4">Add or update</h2>
      <p className="-mt-2 text-caption text-ink-2">Saving an existing slug updates it.</p>
      {[
        ["slug", "Slug"],
        ["name", "Name"],
        ["description", "Description"],
        ["sortOrder", "Order"],
      ].map(([n, l]) => (
        <label key={n} className="block text-body-sm">
          {l}
          <input name={n} className="field mt-1" defaultValue={n === "sortOrder" ? "100" : ""} />
        </label>
      ))}
      <button className="btn btn-primary btn-sm" disabled={pending}>
        Save category
      </button>
      {state.error && <p className="text-body-sm text-danger">{state.error}</p>}
      {state.ok && <p className="text-body-sm text-success">Saved.</p>}
    </form>
  );
}
