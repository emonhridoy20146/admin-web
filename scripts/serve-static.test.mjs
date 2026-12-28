// @vitest-environment node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

let dir;
let server;
let port;

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });

// http.get, not fetch: the raw path must reach the server as written
const status = (rawPath) =>
  new Promise((resolve, reject) => {
    http
      .get({ host: 'localhost', port, path: rawPath }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
      .on('error', reject);
  });

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serve-static-'));
  fs.mkdirSync(path.join(dir, 'out'));
  fs.writeFileSync(path.join(dir, 'out/index.html'), '<html></html>');
  fs.writeFileSync(path.join(dir, 'out/404.html'), '<html></html>');
  port = await freePort();
  server = spawn(process.execPath, [path.resolve('scripts/serve-static.mjs'), String(port)], { cwd: dir });
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('exit', () => reject(new Error('server did not start')));
  });
});

afterAll(() => {
  server?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

it('answers 400 to a malformed URL and keeps serving', async () => {
  expect(await status('/%')).toBe(400);
  expect(await status('/customers/%E0%A4%A/')).toBe(400);
  expect(await status('/')).toBe(200);
  expect(await status('/nope')).toBe(404);
});
