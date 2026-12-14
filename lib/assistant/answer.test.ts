import { describe, expect, it } from 'vitest';
import { isRecordPath, pathsIn, segments, toBlocks } from './answer';

const ENG = '/engagements/5a3b1e30-0000-4000-8000-000000000001';
const ORG = '/organisations/5a3b1e10-0000-4000-8000-000000000001';

describe('assistant answers', () => {
  it('recognises CRM record paths only', () => {
    expect(isRecordPath(ENG)).toBe(true);
    expect(isRecordPath(`${ENG}/programme`)).toBe(true);
    expect(isRecordPath('/reports/this-week')).toBe(true);
    expect(isRecordPath('/pipeline/5a3b1e00-0000-4000-8000-000000000001')).toBe(true);
    expect(isRecordPath('/books/5a3b1e00-0000-4000-8000-000000000001')).toBe(true);
    expect(isRecordPath('https://evil.example/engagements/x')).toBe(false);
    expect(isRecordPath('/settings')).toBe(false);
    expect(isRecordPath('javascript:alert(1)')).toBe(false);
  });

  it('collects the links a tool returned', () => {
    const seen = pathsIn(
      JSON.stringify([{ name: 'A', link: ENG }, { link: '/settings' }, { client_link: ORG }]),
    );
    expect([...seen]).toEqual([ENG, ORG]);
  });

  it('keeps a link only if the tools returned it', () => {
    const seen = new Set([ENG]);
    expect(segments(`See [Shop-floor review](${ENG}) and [Ashcombe](${ORG}).`, seen)).toEqual([
      { text: 'See ' },
      { text: 'Shop-floor review', href: ENG },
      { text: ' and ' },
      { text: 'Ashcombe' },
      { text: '.' },
    ]);
  });

  it('never links outside the CRM', () => {
    const seen = new Set(['https://evil.example']);
    expect(segments('[click](https://evil.example)', seen)).toEqual([{ text: 'click' }]);
  });

  it('splits paragraphs, bullets and headings, dropping bold markers', () => {
    const blocks = toBlocks(
      `## This week\nTwo things:\n\n- **First** item\n- Second [x](${ENG})`,
      new Set([ENG]),
    );
    expect(blocks).toEqual([
      { kind: 'heading', segments: [{ text: 'This week' }] },
      { kind: 'paragraph', segments: [{ text: 'Two things:' }] },
      {
        kind: 'list',
        items: [[{ text: 'First item' }], [{ text: 'Second ' }, { text: 'x', href: ENG }]],
      },
    ]);
  });
});
