import Link from "next/link";

const TOURS = [
  { label: "expressjs/express", href: "/tour/expressjs/express" },
  { label: "fastapi/fastapi", href: "/tour/fastapi/fastapi" },
  { label: "pallets/flask", href: "/tour/pallets/flask" },
  { label: "RepoTour itself", href: "/tour/local/self" },
];

export function ReadyTours() {
  return (
    <nav aria-label="Ready-made tours">
      <p className="mb-3 text-sm text-tertiary">Ready-made tours open instantly</p>
      <ul className="flex flex-wrap gap-2">
        {TOURS.map((tour) => (
          <li key={tour.href}>
            <Link
              href={tour.href}
              className="flex min-h-11 items-center rounded-full bg-raised px-4 text-sm text-muted shadow-[inset_0_0_0_1px_var(--color-border)] hover:text-accent sm:min-h-9"
            >
              {tour.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
