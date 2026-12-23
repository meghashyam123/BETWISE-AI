/** Every brand string lives here so the product can be renamed in one place. */
export const BRAND = {
  name: 'Betwise AI',
  short: 'Betwise',
  tagline: 'Make better product decisions before you build.',
  secondary: 'Turn customer signals into confident product decisions.',
  headline: 'Stop guessing what to build next.',
  contactEmail: (import.meta.env?.VITE_CONTACT_EMAIL as string | undefined) || '',
  repoUrl: (import.meta.env?.VITE_REPO_URL as string | undefined) || '',
};
export const HASH_ROUTER = import.meta.env?.VITE_ROUTER === 'hash';
/** Static previews have no Worker behind them, so every /api call is skipped. */
export const HAS_BACKEND = import.meta.env?.VITE_NO_BACKEND !== '1';
