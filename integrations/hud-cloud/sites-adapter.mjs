import {handle} from './worker.mjs';

// Deploy only behind the registered Site's owner-private platform access policy.
// Sites verifies browser/MCP identity and service access before invoking this code.
export function createSitesHandler(hudHTML, quotaJS = '') {
  return async (request, env) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/hud/ingest') return handle(request, env);
    const identity = request.headers.get('oai-authenticated-user-id');
    if (!identity || identity.length > 200) {
      return Response.json({error: 'site_identity_required'}, {status: 401, headers: {'Cache-Control': 'no-store'}});
    }
    // Saved tool reports and their project associations live only in native
    // Cloudflare D1. The legacy Site must not attempt this separate ledger.
    if(url.pathname==='/api/hud/tools/python'||url.pathname.startsWith('/api/hud/tools/python/')||url.pathname.startsWith('/api/hud/tools/python-file/')||url.pathname.startsWith('/api/hud/projects/website-preview/')||url.pathname.startsWith('/api/hud/tools/terminal-preview/')||url.pathname.startsWith('/api/hud/tools/original-audio-preview/')||url.pathname.startsWith('/api/hud/tools/original-audio-file/')||url.pathname==='/api/hud/tools/voice'||url.pathname.startsWith('/api/hud/tools/voice/')||url.pathname.startsWith('/api/hud/tools/voice-preview/')||url.pathname.startsWith('/api/hud/tools/voice-file/')||url.pathname.startsWith('/api/hud/tools/terminal-file/')||url.pathname==='/api/hud/tools/terminal-summary'||url.pathname==='/api/hud/tools/terminal'||url.pathname.startsWith('/api/hud/tools/terminal/')||url.pathname==='/api/hud/ideas/archive'||(url.pathname==='/api/hud/ideas'&&url.searchParams.get('view')==='archived')||url.pathname==='/api/hud/owner/documents'||url.pathname.startsWith('/api/hud/owner/document/')||url.pathname==='/api/hud/projects/reports'||url.pathname==='/api/hud/projects/documents'||url.pathname==='/api/hud/projects/revision'||url.pathname==='/api/hud/tools/reports'||url.pathname.startsWith('/api/hud/tools/report/')){
      return Response.json({error:'cloudflare_only'},{status:404,headers:{'Cache-Control':'no-store'}});
    }
    // The existing quota board is an owner-private static module, not a credential
    // or a new HUD. Never publish it without the same platform viewer identity.
    if (url.pathname === '/hud-quota.js') {
      if (request.method !== 'GET') return Response.json({error: 'method_not_allowed'}, {status: 405});
      if (!quotaJS) return Response.json({error: 'not_found'}, {status: 404});
      return new Response(quotaJS, {headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
      }});
    }
    // Viewing uses the platform identity; writer bearer credentials stay separate.
    // The internal per-request reader capability never reaches browser or storage.
    const internalReader = crypto.randomUUID() + crypto.randomUUID();
    const headers = new Headers(request.headers);
    headers.set('Authorization', 'Bearer ' + internalReader);
    if (url.pathname === '/login') return Response.redirect(url.origin + '/', 303);
    const authenticated = new Request(request, {headers});
    const ASSETS = {fetch: async assetRequest => {
      const pathname = new URL(assetRequest.url).pathname;
      if (pathname !== '/' && pathname !== '/index.html') return new Response('Not found', {status: 404});
      return new Response(hudHTML, {headers: {'Content-Type': 'text/html; charset=utf-8'}});
    }};
    return handle(authenticated, {...env, HUD_READER_TOKEN: internalReader, ASSETS});
  };
}
