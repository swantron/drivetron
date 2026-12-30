import type { StateQuestion } from "@/states/types";

/** A state page's common questions, on the page and as FAQ structured data */
export function Questions({ items, className = "" }: { items: StateQuestion[]; className?: string }) {
  if (items.length === 0) return null;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <section className={className}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h2 className="text-2xl font-bold">Common questions</h2>
      <dl className="mt-4 space-y-5">
        {items.map(({ q, a }) => (
          <div key={q}>
            <dt className="font-semibold">{q}</dt>
            <dd className="mt-1 text-gray-700 dark:text-gray-300">{a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
