import type { RoadItem } from '@/db/types';
/** Tokens live in this module only while the tab is open. They are never written to storage, backups or our server. */
const secrets = new Map<string, Record<string, string>>();
export const getSecret = (p: string) => secrets.get(p);
export const forget = (p: string) => { secrets.delete(p); };
export interface Tested { ok: boolean; message: string }
const fail = (e: unknown): Tested => ({ ok: false, message: e instanceof TypeError ? 'The browser could not reach the service. It may be blocked by your network.' : e instanceof Error ? e.message : 'The connection failed.' });
const gh = (cfg: Record<string, string>, path: string, init?: RequestInit) => fetch(`https://api.github.com/repos/${cfg.repo!.split('/').map(encodeURIComponent).join('/')}${path}`, { ...init, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${cfg.token}`, 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(15000) });
const linear = async (cfg: Record<string, string>, query: string, variables = {}) => {
  const r = await fetch('https://api.linear.app/graphql', { method: 'POST', headers: { 'content-type': 'application/json', authorization: cfg.token! }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(15000) });
  const j = (await r.json().catch(() => ({}))) as { data?: Record<string, unknown>; errors?: { message: string }[] };
  if (!r.ok || j.errors) throw new Error(j.errors?.[0]?.message ?? `Linear answered with status ${r.status}.`);
  return j.data!;
};
export async function testConnection(p: 'github' | 'linear', cfg: Record<string, string>): Promise<Tested> {
  try {
    if (p === 'github') {
      if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo ?? '')) return { ok: false, message: 'Write the repository as owner/name.' };
      const r = await gh(cfg, '');
      if (!r.ok) return { ok: false, message: r.status === 401 ? 'GitHub rejected this token.' : r.status === 404 ? 'That repository was not found, or the token cannot see it.' : `GitHub answered with status ${r.status}.` };
      const j = (await r.json()) as { full_name: string; has_issues: boolean };
      if (!j.has_issues) return { ok: false, message: 'Issues are switched off for this repository.' };
      secrets.set(p, cfg); return { ok: true, message: `Connected to ${j.full_name} for this session.` };
    }
    const d = (await linear(cfg, '{ teams(first: 50) { nodes { id key name } } }')) as { teams: { nodes: { id: string; key: string; name: string }[] } };
    const t = d.teams.nodes.find((x) => x.key.toLowerCase() === (cfg.team ?? '').toLowerCase()) ?? (cfg.team ? undefined : d.teams.nodes[0]);
    if (!t) return { ok: false, message: `No team with the key ${cfg.team}. Available: ${d.teams.nodes.map((x) => x.key).join(', ')}.` };
    secrets.set(p, { ...cfg, teamId: t.id }); return { ok: true, message: `Connected to ${t.name} for this session.` };
  } catch (e) { return fail(e); }
}
export const issueBody = (r: RoadItem) => [r.objective && `Objective: ${r.objective}`, r.keyResult && `Key result: ${r.keyResult}`, `Planned: ${new Date(r.start).toISOString().slice(0, 10)} to ${new Date(r.end).toISOString().slice(0, 10)}`, `Effort: ${r.effort} engineer-weeks`, `Risk: ${r.risk}`].filter(Boolean).join('\n');
export async function pushItems(p: 'github' | 'linear', items: RoadItem[], onStep: (n: number) => void): Promise<{ made: string[]; failed: string[] }> {
  const cfg = secrets.get(p); if (!cfg) throw new Error('Connect first.');
  const made: string[] = [], failed: string[] = [];
  for (const [i, r] of items.entries()) {
    try {
      if (p === 'github') { const x = await gh(cfg, '/issues', { method: 'POST', body: JSON.stringify({ title: r.title, body: issueBody(r) }) }); if (!x.ok) throw new Error(); made.push(((await x.json()) as { html_url: string }).html_url); }
      else { const d = (await linear(cfg, 'mutation($i: IssueCreateInput!) { issueCreate(input: $i) { success issue { url } } }', { i: { teamId: cfg.teamId, title: r.title, description: issueBody(r) } })) as { issueCreate: { issue: { url: string } } }; made.push(d.issueCreate.issue.url); }
    } catch { failed.push(r.title); }
    onStep(i + 1);
  }
  return { made, failed };
}
export const PROVIDERS: { name: string; group: string; now: string; needs: string }[] = [
  { name: 'Jira', group: 'Delivery', now: 'Export PRDs and roadmap items as a CSV that Jira’s importer reads.', needs: 'Direct sync needs an Atlassian OAuth app registered by whoever runs this site.' },
  { name: 'Notion', group: 'Documents', now: 'Export Markdown and import it in Notion under Import, Text and Markdown.', needs: 'Direct sync needs a Notion integration and a server-side secret.' },
  { name: 'Google Sheets', group: 'Documents', now: 'Download a sheet as CSV and import it. Exports open in Sheets.', needs: 'Live access needs a Google OAuth client.' },
  { name: 'Google Drive', group: 'Documents', now: 'Download a file and upload it here.', needs: 'Live access needs a Google OAuth client and Google’s review for wider use.' },
  { name: 'Microsoft OneDrive', group: 'Documents', now: 'Download a file and upload it here.', needs: 'Needs a Microsoft Entra app registration.' },
  { name: 'Slack', group: 'Messaging', now: 'Import a CSV or text export of a channel. Paste reports as Markdown.', needs: 'Posting needs a Slack app and a server-side token.' },
  { name: 'Microsoft Teams', group: 'Messaging', now: 'Share exported reports as files.', needs: 'Needs a Microsoft Entra app registration.' },
  { name: 'Zendesk', group: 'Customer data', now: 'Import a CSV of tickets.', needs: 'Live sync needs a Zendesk OAuth client.' },
  { name: 'Intercom', group: 'Customer data', now: 'Import a CSV of conversations.', needs: 'Live sync needs an Intercom app.' },
  { name: 'Salesforce', group: 'Customer data', now: 'Import a report exported as CSV.', needs: 'Needs a Salesforce connected app.' },
  { name: 'HubSpot', group: 'Customer data', now: 'Import a CSV export of tickets or deals.', needs: 'Needs a HubSpot app.' },
  { name: 'Mixpanel', group: 'Product data', now: 'Import a CSV report into Product Analytics.', needs: 'Live sync needs a service account and a server.' },
  { name: 'Amplitude', group: 'Product data', now: 'Import a CSV chart export into Product Analytics.', needs: 'Live sync needs API keys and a server.' },
  { name: 'PostHog', group: 'Product data', now: 'Import a CSV insight export into Product Analytics.', needs: 'Live sync needs a project API key and a server.' },
  { name: 'Figma', group: 'Documents', now: 'Add a Figma link as evidence on a decision.', needs: 'Reading files needs a Figma OAuth app.' },
];
