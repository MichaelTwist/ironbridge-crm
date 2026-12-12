import { cookies } from 'next/headers';
import { setTheme } from '@/app/theme-actions';
import { parseTheme, THEME_COOKIE, THEME_LABEL, THEMES } from '@/lib/theme';

/** Light, Dark or Auto (follows the device). Plain form buttons, so it works without JavaScript. */
export async function ThemeSwitch() {
  const current = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <form action={setTheme} aria-label="Screen colours">
      <div
        role="group"
        aria-label="Screen colours"
        className="inline-flex rounded-full border border-line p-0.5 text-xs"
      >
        {THEMES.map((t) => (
          <button
            key={t}
            type="submit"
            name="theme"
            value={t}
            aria-pressed={t === current}
            className={`min-h-9 rounded-full px-3 ${
              t === current
                ? 'bg-network font-semibold text-on-accent'
                : 'text-muted hover:text-charcoal'
            }`}
          >
            {THEME_LABEL[t]}
          </button>
        ))}
      </div>
    </form>
  );
}
