import Link from 'next/link';
import { linkClass } from '@/components/ui';
import { toBlocks, type Segment } from '@/lib/assistant/answer';

function Line({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((s, i) =>
        'href' in s ? (
          <Link key={i} className={linkClass} href={s.href}>
            {s.text}
          </Link>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

/** An assistant reply: plain text, with links only to records the assistant actually read. */
export function AssistantAnswer({ answer, links }: { answer: string; links: string[] }) {
  const blocks = toBlocks(answer, new Set(links.map((l) => l.toLowerCase())));
  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.map((b, i) =>
        b.kind === 'heading' ? (
          <h3 key={i} className="font-display font-semibold">
            <Line segments={b.segments} />
          </h3>
        ) : b.kind === 'list' ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.items.map((item, j) => (
              <li key={j}>
                <Line segments={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Line segments={b.segments} />
          </p>
        ),
      )}
    </div>
  );
}
