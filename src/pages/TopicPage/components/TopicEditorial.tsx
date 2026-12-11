// Редакционный текст о жанре — замена старой склейки editorialNote подборок.
// Plain text, без HTML.
interface TopicEditorialProps {
  editorial?: { title: string; paragraphs: string[] };
}

export function TopicEditorial({ editorial }: TopicEditorialProps) {
  if (!editorial) return null;

  return (
    <section className="mb-12 max-w-3xl">
      <h2 className="text-xl font-bold text-(--ink-0) mb-4">{editorial.title}</h2>
      {editorial.paragraphs.map((paragraph, i) => (
        <p key={i} className="text-base text-(--ink-1) leading-relaxed mb-3">
          {paragraph}
        </p>
      ))}
    </section>
  );
}
