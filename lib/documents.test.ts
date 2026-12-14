import { describe, expect, it } from 'vitest';
import {
  cleanFileName,
  contentTypeFor,
  documentPath,
  documentProblem,
  formatBytes,
  MAX_DOCUMENT_BYTES,
} from './documents';

describe('contentTypeFor', () => {
  it('knows common office files whatever the case of the extension', () => {
    expect(contentTypeFor('Map.PDF')).toBe('application/pdf');
    expect(contentTypeFor('plan.xlsx')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(contentTypeFor('process.vsdx')).toBe('application/vnd.ms-visio.drawing');
  });
  it('refuses web pages, scripts and files with no extension', () => {
    expect(contentTypeFor('page.html')).toBeNull();
    expect(contentTypeFor('run.exe')).toBeNull();
    expect(contentTypeFor('notes')).toBeNull();
    expect(contentTypeFor('image.svg')).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('drops folders and control characters', () => {
    expect(cleanFileName('C:\\Users\\x\\Report.pdf')).toBe('Report.pdf');
    expect(cleanFileName('../a/b\u0007.pdf')).toBe('b.pdf');
  });
  it('shortens long names but keeps the extension', () => {
    const name = cleanFileName(`${'a'.repeat(300)}.docx`);
    expect(name).toHaveLength(255);
    expect(name.endsWith('.docx')).toBe(true);
  });
});

describe('documentProblem', () => {
  it('accepts a normal file', () => {
    expect(documentProblem('Notes.docx', 2048)).toBeNull();
  });
  it('explains what is wrong', () => {
    expect(documentProblem('x.html', 10)).toMatch(/can't be added/);
    expect(documentProblem('x.pdf', 0)).toMatch(/empty/);
    expect(documentProblem('x.pdf', MAX_DOCUMENT_BYTES + 1)).toMatch(/25 MB/);
    expect(documentProblem('x.pdf', MAX_DOCUMENT_BYTES)).toBeNull();
  });
});

describe('formatBytes', () => {
  it('reads naturally', () => {
    expect(formatBytes(840)).toBe('840 bytes');
    expect(formatBytes(12 * 1024)).toBe('12 KB');
    expect(formatBytes(3.4 * 1024 * 1024)).toBe('3.4 MB');
  });
});

describe('documentPath', () => {
  it('puts the tenant first so storage rules can check it', () => {
    expect(documentPath('t', 'p', 'f')).toBe('t/p/f');
  });
});
