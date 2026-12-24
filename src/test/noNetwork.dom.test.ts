import { expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mswServer } from './msw';

const server = mswServer();
const FILE = 'https://data.neocomdesk.com/kills/latest/1.json';

it('refuses a .json address msw has no handler for, which msw itself would let through', async () => {
  await expect(fetch(FILE)).rejects.toThrow('Tests may not use the network');
});

it('still answers from a handler', async () => {
  server.use(http.get(FILE, () => HttpResponse.json({ kills: [] })));
  await expect((await fetch(FILE)).json()).resolves.toEqual({ kills: [] });
});
