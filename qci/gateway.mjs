import { createServer } from 'node:http';
import { QCI_MAX_REPORT_JSON_BYTES } from '../lib/qci/schema.ts';
import { protections } from './protections.mjs';
import { statuses } from './routes.mjs';
import { StoreError } from './store/policy.mjs';

export { founderRoutes, participantRoutes, technicalRoutes } from './routes.mjs';

const json = 'application/json';
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

// One authority per listener. No filesystem lookup from a URL, query, proxy, redirect,
// cookie authentication, request logging, error echo, raw-error retention or CORS.
export async function listen(assets, routes, preview = null) {
  const server = createServer({
    maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000,
    connectionsCheckingInterval: 1000, keepAliveTimeout: 2000,
  }, async (req, res) => {
    const send = (status, value = {}, type = json) => {
      const headers = { ...protections, 'Content-Type': type };
      if (status >= 400) headers.Connection = 'close';
      if (status === 200 && preview?.financialPolicy && req.url === '/') {
        headers['Content-Security-Policy'] = preview.financialPolicy;
      }
      if (status === 200 && preview?.bridgePolicy && req.url === '/bridge') {
        // Only this one loopback document is embeddable. The HTTP ancestor
        // pin replaces DENY on this response alone. No wildcards or CORS.
        delete headers['X-Frame-Options'];
        headers['Content-Security-Policy'] = preview.bridgePolicy;
      }
      res.writeHead(status, headers);
      res.end(type === json ? JSON.stringify(value) : value);
    };
    try {
      const headers = req.headers;
      if (headers.host !== host || Object.values(req.headersDistinct).some(v => v.length !== 1) ||
          headers['transfer-encoding'] !== undefined || headers['content-encoding'] !== undefined ||
          headers.expect !== undefined) return send(400);
      if (preview?.bridgePolicy) {
        if (!preview.enabled()) return send(503);
        if (headers.cookie || headers.referer || headers.authorization) return send(403);
      }
      const asset = assets.get(req.url);
      if (asset && req.method === 'GET' && !headers['content-length']) return send(200, ...asset);
      const route = routes.get(req.url);
      if (!route) return send(404);
      if (req.method !== 'POST') return send(405);
      if (headers.origin !== 'http://' + host ||
          (headers['sec-fetch-site'] !== undefined && headers['sec-fetch-site'] !== 'same-origin')) return send(403);
      if (!route.allowed()) return send(429);
      if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers['content-type'])) return send(415);
      const size = Number(headers['content-length']);
      if (!Number.isSafeInteger(size) || size <= 0) return send(400);
      if (size > QCI_MAX_REPORT_JSON_BYTES) return send(413);
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > size) return send(413);
        chunks.push(chunk);
      }
      if (length !== size || !req.complete) return send(400);
      let raw;
      try { raw = utf8.decode(Buffer.concat(chunks)); } catch { return send(400); }
      // Re-check kill switches and authorization after any asynchronous body read.
      send(...route.run(raw, headers));
    } catch (error) {
      if (!res.headersSent && !res.destroyed) {
        send(error instanceof StoreError ? statuses.get(error.code) ?? 503 : 503);
      }
    }
  });
  server.maxHeadersCount = 0; // Byte limit above. Never silently discard duplicate headers.
  server.maxConnections = 48;
  server.on('clientError', (_, socket) => socket.destroy());
  server.on('checkContinue', (_, res) => res.writeHead(417, { ...protections, Connection: 'close' }).end());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const host = '127.0.0.1:' + server.address().port;
  return {
    origin: 'http://' + host,
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }),
  };
}
