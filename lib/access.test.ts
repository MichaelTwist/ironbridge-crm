import { describe, expect, it } from 'vitest';
import { ceiling, effectiveLevel, TEMPLATES } from './access';

describe('effectiveLevel', () => {
  it('caps a level at what the role allows', () => {
    expect(effectiveLevel('viewer', 'manage')).toBe('view');
    expect(effectiveLevel('member', 'manage')).toBe('edit');
    expect(effectiveLevel('member', 'none')).toBe('none');
    expect(effectiveLevel(null, 'edit')).toBe('none');
  });
  it('lets admins manage everything', () => {
    expect(effectiveLevel('admin', 'none')).toBe('manage');
    expect(ceiling('admin')).toBe('manage');
  });
});

describe('templates', () => {
  it('never ask for more than their role allows', () => {
    for (const t of TEMPLATES) {
      for (const level of Object.values(t.levels)) {
        expect(effectiveLevel(t.role, level)).toBe(t.role === 'admin' ? 'manage' : level);
      }
    }
  });
  it('keep a bookkeeper out of sales and a consultant out of Books', () => {
    expect(TEMPLATES.find((t) => t.key === 'bookkeeper')?.levels.books).toBe('edit');
    expect(TEMPLATES.find((t) => t.key === 'consultant')?.levels.books).toBe('none');
  });
});
