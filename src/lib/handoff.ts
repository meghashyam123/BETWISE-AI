/** Passes work from the public pages into a workspace without putting it in a URL that could be shared or logged. */
const K = 'betwise.draft';
const safe = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
export const putDraft = (s: string) => { safe(() => sessionStorage.setItem(K, s)); };
export const peekDraft = () => safe(() => sessionStorage.getItem(K));
export const clearDraft = () => { safe(() => sessionStorage.removeItem(K)); };
