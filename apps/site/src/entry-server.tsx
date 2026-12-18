import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { App } from './App';
import {
  NOT_FOUND_META,
  PUBLIC_ROUTES,
  findRouteMeta,
  renderSeoHeadTags,
} from './seo/metadata';

export { PUBLIC_ROUTES, NOT_FOUND_META };

export function renderRoute(pathname: string): {
  appHtml: string;
  headHtml: string;
} {
  const meta = findRouteMeta(pathname);
  const appHtml = renderToString(
    <StrictMode>
      <StaticRouter location={pathname}>
        <App />
      </StaticRouter>
    </StrictMode>,
  );
  return {
    appHtml,
    headHtml: renderSeoHeadTags(meta),
  };
}
