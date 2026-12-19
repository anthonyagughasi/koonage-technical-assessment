import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { load as loadYaml } from 'js-yaml';
import { env } from './config/env';
import apiV1Router from './routes';
import { apiRateLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

function renderApiDocsHtml(specJson: string): string {
  // Self-contained API reference page (zero external CDN dependency)
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Koonage ServiceDesk — API Documentation</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #faf7f2; color: #14162e; line-height: 1.5; }
    header { background: #14162e; color: #faf7f2; padding: 28px 32px; border-bottom: 1px solid #262a59; }
    header h1 { margin: 0 0 6px; font-size: 22px; font-weight: 700; }
    header p { margin: 0; color: #ddd6fe; font-size: 14px; }
    .container { max-width: 1080px; margin: 0 auto; padding: 28px 24px 64px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 24px; }
    .toolbar a { color: #6d28d9; text-decoration: none; font-size: 14px; font-weight: 600; }
    .toolbar a:hover { text-decoration: underline; }
    .search { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; min-width: 260px; background: #fff; }
    .tag-group { margin-bottom: 28px; }
    .tag-group h2 { font-size: 17px; margin: 0 0 12px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
    .op { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 10px; overflow: hidden; }
    .op summary { list-style: none; cursor: pointer; padding: 12px 16px; display: flex; align-items: center; gap: 12px; font-size: 14px; }
    .op summary::-webkit-details-marker { display: none; }
    .method { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 4px; min-width: 64px; text-align: center; }
    .GET { background: #dbeafe; color: #1e40af; }
    .POST { background: #dcfce7; color: #166534; }
    .PATCH { background: #fef3c7; color: #92400e; }
    .DELETE { background: #fee2e2; color: #991b1b; }
    .path { font-family: ui-monospace, monospace; font-weight: 600; color: #0f172a; }
    .sum { color: #475569; margin-left: auto; font-size: 13px; }
    .op-body { padding: 14px 16px 16px; border-top: 1px solid #f1f5f9; background: #fafcff; font-size: 13px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 12px; margin: 8px 0 0; }
    .meta { color: #475569; margin-bottom: 8px; }
    .try-btn { margin-top: 10px; background: #b6f042; color: #14162e; border: 0; border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .try-btn:hover { background: #9ee024; }
  </style>
</head>
<body>
  <header>
    <h1>Koonage ServiceDesk — REST API Reference</h1>
    <p id="api-desc">OpenAPI 3.0 interactive documentation</p>
  </header>
  <div class="container">
    <div class="toolbar">
      <input id="filter" class="search" type="search" placeholder="Filter endpoints by path or summary..." />
      <div style="display:flex;gap:16px;">
        <a href="/api/openapi.yaml" target="_blank" rel="noopener">Download openapi.yaml</a>
        <a href="/api/openapi.json" target="_blank" rel="noopener">View JSON Spec</a>
        <a href="/">Back to App</a>
      </div>
    </div>
    <div id="endpoints"></div>
  </div>
  <script type="application/json" id="openapi-data">${specJson.replace(/</g, '\\u003c')}</script>
  <script>
    const spec = JSON.parse(document.getElementById('openapi-data').textContent);
    document.getElementById('api-desc').textContent = (spec.info?.title || 'API') + ' v' + (spec.info?.version || '1.0.0') + ' — ' + (spec.info?.description || '');
    const container = document.getElementById('endpoints');
    const filterInput = document.getElementById('filter');

    function el(tag, attrs, text) {
      const node = document.createElement(tag);
      if (attrs) Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function render(query) {
      container.replaceChildren();
      const q = (query || '').toLowerCase();
      const groups = new Map();
      Object.entries(spec.paths || {}).forEach(([p, methods]) => {
        Object.entries(methods).forEach(([m, op]) => {
          const upper = m.toUpperCase();
          if (!['GET','POST','PATCH','PUT','DELETE'].includes(upper)) return;
          const hay = (upper + ' ' + p + ' ' + (op.summary || '') + ' ' + (op.description || '')).toLowerCase();
          if (q && !hay.includes(q)) return;
          const tag = (op.tags && op.tags[0]) || 'General';
          if (!groups.has(tag)) groups.set(tag, []);
          groups.get(tag).push({ method: upper, path: p, op });
        });
      });

      groups.forEach((items, tag) => {
        const section = el('section', { class: 'tag-group' });
        section.appendChild(el('h2', null, tag));
        items.forEach(({ method, path, op }) => {
          const details = el('details', { class: 'op' });
          const summary = el('summary');
          summary.appendChild(el('span', { class: 'method ' + method }, method));
          summary.appendChild(el('span', { class: 'path' }, path));
          summary.appendChild(el('span', { class: 'sum' }, op.summary || ''));
          details.appendChild(summary);

          const body = el('div', { class: 'op-body' });
          if (op.description) body.appendChild(el('div', { class: 'meta' }, op.description));
          const authReq = op.security && op.security.length > 0 ? 'Required (Session Cookie or Bearer Token)' : 'Public';
          body.appendChild(el('div', { class: 'meta' }, 'Authentication: ' + authReq));
          if (op.responses) {
            body.appendChild(el('div', { class: 'meta' }, 'Responses: ' + Object.entries(op.responses).map(([c, r]) => c + ' ' + (r.description || '')).join(' · ')));
          }
          if (op.requestBody?.content?.['application/json']?.example) {
            body.appendChild(el('div', { class: 'meta' }, 'Example Request Body:'));
            body.appendChild(el('pre', null, JSON.stringify(op.requestBody.content['application/json'].example, null, 2)));
          }
          if (method === 'GET' && !path.includes('{')) {
            const btn = el('button', { class: 'try-btn', type: 'button' }, 'Send GET Request');
            const out = el('pre', { style: 'display:none;' });
            btn.addEventListener('click', async () => {
              out.style.display = 'block';
              out.textContent = 'Loading...';
              try {
                const res = await fetch(path, { credentials: 'include' });
                const text = await res.text();
                try { out.textContent = 'HTTP ' + res.status + '\\n' + JSON.stringify(JSON.parse(text), null, 2); }
                catch { out.textContent = 'HTTP ' + res.status + '\\n' + text; }
              } catch (e) { out.textContent = String(e); }
            });
            body.appendChild(btn);
            body.appendChild(out);
          }
          details.appendChild(body);
          section.appendChild(details);
        });
        container.appendChild(section);
      });
    }

    filterInput.addEventListener('input', (e) => render(e.target.value));
    render('');
  </script>
</body>
</html>`;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers configured to allow AI Studio iframe preview cleanly
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      frameguard: false,
    })
  );

  // Explicit CORS policy (never wildcard with credentials)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) return callback(null, true);
        try {
          const host = new URL(origin).host;
          if (
            !env.isProd ||
            host.startsWith('localhost') ||
            host.startsWith('127.0.0.1') ||
            host.endsWith('.run.app') ||
            host.endsWith('.vercel.app')
          ) {
            return callback(null, true);
          }
        } catch {
          return callback(null, false);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // OpenAPI documentation endpoints
  const openApiPath = path.resolve(process.cwd(), 'docs', 'openapi.yaml');
  app.get('/api/openapi.yaml', (_req, res) => {
    if (!fs.existsSync(openApiPath)) {
      res.status(404).send('OpenAPI specification not found.');
      return;
    }
    res.type('application/yaml').send(fs.readFileSync(openApiPath, 'utf8'));
  });

  app.get('/api/openapi.json', (_req, res) => {
    if (!fs.existsSync(openApiPath)) {
      res.status(404).json({ success: false, message: 'OpenAPI specification not found.' });
      return;
    }
    const parsed = loadYaml(fs.readFileSync(openApiPath, 'utf8'));
    res.json(parsed);
  });

  app.get('/api/docs', (_req, res) => {
    if (!fs.existsSync(openApiPath)) {
      res.status(404).send('OpenAPI specification not found.');
      return;
    }
    const parsed = loadYaml(fs.readFileSync(openApiPath, 'utf8'));
    res.type('html').send(renderApiDocsHtml(JSON.stringify(parsed)));
  });

  // Rate-limited versioned REST API
  app.use('/api/v1', apiRateLimiter, apiV1Router);

  // Unknown API routes return consistent JSON 404
  app.use('/api', notFoundHandler);

  // Global error handler for API requests
  app.use(errorHandler);

  return app;
}
