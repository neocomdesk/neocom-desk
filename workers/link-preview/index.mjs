import { handleRequest } from './linkPreview.mjs';

export default {
  fetch(request, env, ctx) {
    ctx.passThroughOnException();
    return handleRequest(request, fetch, { cache: caches.default });
  },
};
