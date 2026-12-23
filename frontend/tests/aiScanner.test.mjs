import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';

const temp = await mkdtemp(path.join(os.tmpdir(), 'boat-ai-scanner-'));
const source = await readFile(new URL('../electron/aiScanner.ts', import.meta.url), 'utf8');
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText;
const modulePath = path.join(temp, 'aiScanner.cjs');
await writeFile(modulePath, output);
const stopSource = await readFile(new URL('../electron/stopBackend.ts', import.meta.url), 'utf8');
const stopPath = path.join(temp, 'stopBackend.js');
await writeFile(stopPath, ts.transpileModule(stopSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText);
const { AiScanner, freeLocalPort, pullModel } = createRequire(import.meta.url)(modulePath);
const { stopProcessAndWait } = createRequire(import.meta.url)(stopPath);
const archiveSource = await readFile(new URL('../electron/archiveDocument.ts', import.meta.url), 'utf8');
const archivePath = path.join(temp, 'archiveDocument.cjs');
await writeFile(archivePath, ts.transpileModule(archiveSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText);
const { archiveDocument } = createRequire(import.meta.url)(archivePath);
after(async () => rm(temp, { recursive: true, force: true }));

async function withServer(handler, action) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await action(server.address().port); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('stopping the backend waits until its listening port is released', async () => {
  const port = await freeLocalPort();
  const child = spawn(process.execPath, ['-e',
    `require('http').createServer().listen(${port}, '127.0.0.1', () => console.log('ready'))`,
  ]);
  try {
    await once(child.stdout, 'data');
    await stopProcessAndWait(child);
    const server = createServer();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
    await new Promise(resolve => server.close(resolve));
    await stopProcessAndWait(child);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});

test('a ready scanner can be explicitly restarted', async () => {
  if (process.platform !== 'win32' || process.arch !== 'x64') return;
  const scanner = new AiScanner(path.join(temp, 'restart'), 12345, () => {});
  await mkdir(path.join(temp, 'restart', 'ollama-v0.40.21'), { recursive: true });
  await writeFile(path.join(temp, 'restart', 'ollama-v0.40.21', 'ollama.exe'), '');
  const child = spawn(process.execPath, ['-e', "console.log('ready'); setInterval(() => {}, 1000)"]);
  await once(child.stdout, 'data');
  scanner.child = child;
  scanner.state = { phase: 'ready', message: 'Ready', progress: null };
  let restarted = false;
  scanner.startServer = async () => { restarted = child.exitCode !== null || child.signalCode !== null; };
  scanner.hasModel = async () => true;
  try {
    assert.equal(scanner.startSetup().phase, 'starting');
    await scanner.setupTask;
    assert.equal(restarted, true);
    assert.equal(scanner.getState().phase, 'ready');
  } finally {
    scanner.stop();
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});

test('model pull streams progress and requires a success event', async () => {
  await withServer((request, response) => {
    let payload = '';
    request.on('data', chunk => { payload += chunk; });
    request.on('end', () => {
      assert.equal(request.url, '/api/pull');
      assert.equal(JSON.parse(payload).model, 'qwen2.5vl:7b');
      response.writeHead(200, { 'content-type': 'application/x-ndjson' });
      response.write('{"status":"pulling","digest":"a","total":10,"completed":5}\n');
      response.end('{"status":"success"}\n');
    });
  }, async port => {
    const progress = [];
    await pullModel(port, (message, percent) => progress.push([message, percent]));
    assert.deepEqual(progress[0], ['pulling', 50]);
    assert.equal(progress.at(-1)[0], 'success');
  });
});

test('model pull surfaces interrupted and reported failures', async () => {
  for (const body of ['{"status":"pulling"}\n', '{"error":"disk full"}\n', 'not json\n']) {
    await withServer((_request, response) => response.end(body), async port => {
      await assert.rejects(pullModel(port, () => {}));
    });
  }
});

test('model pull stops when setup is cancelled', async () => {
  const controller = new AbortController();
  await withServer((_request, response) => {
    response.write('{"status":"pulling"}\n');
  }, async port => {
    const pulling = pullModel(port, () => controller.abort(), controller.signal);
    await assert.rejects(pulling);
  });
});

test('missing runtime is reported without starting or downloading anything', async () => {
  if (process.platform !== 'win32' || process.arch !== 'x64') return;
  const updates = [];
  const scanner = new AiScanner(path.join(temp, 'missing'), await freeLocalPort(), state => updates.push(state));
  await scanner.checkInstalled();
  assert.equal(scanner.getState().phase, 'missing');
  assert.equal(updates.at(-1).progress, null);
  scanner.stop();
});

test('archive preserves existing files and refuses changed originals', async () => {
  const folder = path.join(temp, 'watch');
  await mkdir(path.join(folder, 'Processed'), { recursive: true });
  const source = path.join(folder, 'invoice.pdf');
  await writeFile(source, 'original');
  await writeFile(path.join(folder, 'Processed', 'invoice.pdf'), 'existing');
  const original = await stat(source);
  const version = `${source}:${original.size}:${original.mtimeMs}`;
  const archived = await archiveDocument(source, 'invoice.pdf', version);
  assert.equal(path.basename(archived), 'invoice (1).pdf');
  assert.equal(await readFile(archived, 'utf8'), 'original');
  assert.equal(await readFile(path.join(folder, 'Processed', 'invoice.pdf'), 'utf8'), 'existing');
  await writeFile(source, 'changed document');
  await assert.rejects(archiveDocument(source, 'invoice.pdf', version), /changed/);
});
