import Link from 'next/link';
import { RagBadge } from '@/components/charts';
import { RivetAvatar } from '@/components/RivetAvatar';
import { ButtonLink, linkClass } from '@/components/ui';
import type { Digest } from '@/lib/morning-digest';

const WORD = { red: 'Act now', amber: 'Busy', green: 'Clear' } as const;

/** Rivet's morning digest at the top of Home: the same summary as the 7am email. */
export function MorningDigest({ digest }: { digest: Digest }) {
  const shown = digest.sections.filter((s) => s.key !== 'diary');
  return (
    <section
      aria-labelledby="digest-title"
      className="mb-6 rounded-panel border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <RivetAvatar size={40} />
          <div>
            <p className="text-sm text-muted">Rivet&apos;s morning digest</p>
            <h2 id="digest-title" className="font-display text-lg font-semibold">
              {digest.headline}
            </h2>
          </div>
        </div>
        <RagBadge rag={digest.rag}>{WORD[digest.rag]}</RagBadge>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {shown.map((s) => (
          <div key={s.key}>
            <h3 className="text-sm font-semibold">{s.title}</h3>
            {s.lines.length === 0 ? (
              <p className="text-sm text-muted">{s.empty}</p>
            ) : (
              <ul className="mt-1 space-y-1 text-sm">
                {s.lines.slice(0, 6).map((l, n) => (
                  <li key={n} className={l.late ? 'text-iron' : undefined}>
                    {l.link ? (
                      <Link
                        className={l.late ? 'underline-offset-4 hover:underline' : linkClass}
                        href={l.link}
                      >
                        {l.text}
                      </Link>
                    ) : (
                      l.text
                    )}
                  </li>
                ))}
                {s.lines.length > 6 && (
                  <li className="text-muted">and {s.lines.length - 6} more</li>
                )}
              </ul>
            )}
          </div>
        ))}
      </div>
      {digest.rivetPrompt && (
        <div className="mt-4">
          <ButtonLink href={`/ask?q=${encodeURIComponent(digest.rivetPrompt)}`}>
            Ask Rivet to draft the chasers
          </ButtonLink>
        </div>
      )}
    </section>
  );
}
