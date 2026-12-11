/**
 * A titled white card, the building block of the admin's settings and product
 * forms. Fields go in a two-column grid that folds to one on small screens.
 */
export function AdminSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-admin border border-line bg-card p-6">
      <h2 className="font-serif text-[25px] text-ink">{title}</h2>
      <p className="mt-1 mb-5 text-base text-body">{description}</p>
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">{children}</div>
    </section>
  );
}
