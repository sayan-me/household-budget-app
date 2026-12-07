#!/usr/bin/env node
// A stand-in for Supabase so two browser windows can pair and sync on one
// laptop without any account. Same rules as src/sync/transport.ts MemoryServer:
// two members per household, rows ordered by a server sequence. It stores only
// what the phones send: ids, timestamps and ciphertext. Memory only; nothing
// is written to disk.
//
//   node scripts/sync-mock-server.mjs            # port 8787
//   EXPO_PUBLIC_SYNC_MOCK_URL=http://localhost:8787 npx expo start --web
import http from 'node:http';

const port = Number(process.env.PORT ?? 8787);
const rows = new Map();
const members = new Map();
let seq = 0;

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'cross-origin-resource-policy': 'cross-origin',
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method === 'POST' && url.pathname === '/join') {
      const { householdId, memberId } = await readJson(req);
      const set = members.get(householdId) ?? new Set();
      if (!set.has(memberId) && set.size >= 2) return send(res, 200, { result: 'full' });
      set.add(memberId);
      members.set(householdId, set);
      return send(res, 200, { result: 'ok' });
    }
    if (req.method === 'GET' && url.pathname === '/members') {
      return send(res, 200, { count: members.get(url.searchParams.get('household'))?.size ?? 0 });
    }
    if (req.method === 'POST' && url.pathname === '/items') {
      const body = await readJson(req);
      // Same rule as the Supabase unique index: one live row per slot.
      const held = new Map();
      for (const r of rows.values()) if (r.slot && !r.deleted) held.set(`${r.householdId}|${r.slot}`, r.id);
      for (const r of body.rows ?? []) {
        const k = `${r.householdId}|${r.slot}`;
        if (r.deleted) {
          if (held.get(k) === r.id) held.delete(k);
          continue;
        }
        if (!r.slot) continue;
        if (held.has(k) && held.get(k) !== r.id) return send(res, 409, { error: 'slot_taken', slot: r.slot });
        held.set(k, r.id);
      }
      for (const row of body.rows ?? []) rows.set(row.id, { ...row, seq: ++seq });
      return send(res, 200, { ok: true });
    }
    if (req.method === 'GET' && url.pathname === '/items') {
      const household = url.searchParams.get('household');
      const after = Number(url.searchParams.get('cursor') || 0);
      const out = [...rows.values()].filter((r) => r.householdId === household && r.seq > after).sort((a, b) => a.seq - b.seq);
      return send(res, 200, {
        rows: out.map(({ seq: _s, ...r }) => r),
        cursor: out.length ? String(out[out.length - 1].seq) : url.searchParams.get('cursor') || null,
      });
    }
    // For browser tests: proof the server only holds ciphertext.
    if (req.method === 'GET' && url.pathname === '/debug/rows') return send(res, 200, [...rows.values()]);
    send(res, 404, { error: 'not found' });
  } catch (error) {
    send(res, 400, { error: String(error) });
  }
});

server.listen(port, () => console.log(`Sync mock server on http://localhost:${port}`));
