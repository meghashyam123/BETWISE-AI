import { prerender } from 'react-dom/static';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import { Root } from '@/root';
import { SITE } from '@/routes';
import { ROUTES } from '@/site/routes';
export { ROUTES };
const routes = [{ element: <Root />, children: [SITE] }];
export async function render(path: string) {
  const h = createStaticHandler(routes);
  const c = await h.query(new Request(`http://localhost${path}`));
  if (c instanceof Response) throw new Error(`Unexpected response for ${path}`);
  // Waits for lazy pages. An unlimited chunk size keeps everything in place, so no inline scripts are needed.
  const { prelude } = await prerender(<StaticRouterProvider router={createStaticRouter(h.dataRoutes, c)} context={c} hydrate={false} />, { progressiveChunkSize: Infinity });
  return new Response(prelude).text();
}
