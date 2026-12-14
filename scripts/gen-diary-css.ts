// Writes app/diary-grid.css from lib/diary-grid.ts. Run: node scripts/gen-diary-css.ts
import { writeFileSync } from 'node:fs';
import { diaryGridCss } from '../lib/diary-grid.ts';

writeFileSync(new URL('../app/diary-grid.css', import.meta.url), diaryGridCss());
