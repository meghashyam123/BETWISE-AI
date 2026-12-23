import { LinkButton } from '@/components/ui';
import { Page } from './parts';
export default function NotFound() { return <Page title="This page does not exist" sub="The address may be mistyped, or the page has moved."><div className="flex gap-3"><LinkButton variant="primary" to="/">Home</LinkButton><LinkButton to="/tools">Free tools</LinkButton><LinkButton to="/app">My workspace</LinkButton></div></Page>; }
