import { ChildProcess, execFile, spawn } from 'child_process';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as net from 'net';
import * as path from 'path';
import * as readline from 'readline';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { promisify } from 'util';
import type { AiScannerState } from './types';
import { stopProcessAndWait } from './stopBackend';

const MODEL = 'qwen2.5vl:7b';
const RUNTIME_URL = 'https://github.com/ollama/ollama/releases/download/v0.40.21/ollama-windows-amd64.zip';
const RUNTIME_SHA256 = 'fa72024c5efea1161a595d09838e045f2a100feb8ab0c01f4d5b3c9d92c64130';
const RUNTIME_SIZE = 1742541101;
const ALLOWED_DOWNLOAD_HOSTS = new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const execFileAsync = promisify(execFile);

export async function freeLocalPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Unable to allocate a local scanner port.');
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return address.port;
}

function openDownload(url: string, signal: AbortSignal, redirects = 0): Promise<http.IncomingMessage> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname) || parsed.port || parsed.username || parsed.password) {
    return Promise.reject(new Error('The scanner runtime download redirected to an untrusted address.'));
  }
  if (redirects > 5) return Promise.reject(new Error('Too many scanner runtime download redirects.'));
  return new Promise((resolve, reject) => {
    const request = https.get(parsed, { headers: { 'User-Agent': 'Boat-Mechanic-Shop' }, signal }, response => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        openDownload(new URL(response.headers.location, parsed).toString(), signal, redirects + 1).then(resolve, reject);
      } else if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Runtime download failed (HTTP ${response.statusCode ?? 'unknown'}).`));
      } else {
        resolve(response);
      }
    });
    request.setTimeout(30000, () => request.destroy(new Error('Runtime download timed out.')));
    request.on('error', reject);
  });
}

async function downloadRuntime(filePath: string, progress: (percent: number) => void, signal: AbortSignal): Promise<void> {
  const response = await openDownload(RUNTIME_URL, signal);
  const length = Number(response.headers['content-length']);
  if (Number.isFinite(length) && length > 0 && length !== RUNTIME_SIZE) {
    response.destroy();
    throw new Error('The runtime download has an unexpected size.');
  }
  let downloaded = 0;
  const hash = createHash('sha256');
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      downloaded += chunk.length;
      if (downloaded > RUNTIME_SIZE) return callback(new Error('The runtime download exceeded the expected size.'));
      hash.update(chunk);
      progress(Math.floor(downloaded * 100 / RUNTIME_SIZE));
      callback(null, chunk);
    },
  });
  await pipeline(response, counter, fs.createWriteStream(filePath, { flags: 'w' }), { signal });
  if (downloaded !== RUNTIME_SIZE || hash.digest('hex') !== RUNTIME_SHA256) {
    throw new Error('The downloaded scanner runtime failed its integrity check.');
  }
}

async function hasVerifiedRuntimeArchive(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (stat.size !== RUNTIME_SIZE) return false;
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
    return hash.digest('hex') === RUNTIME_SHA256;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

function requestJson(port: number, endpoint: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: endpoint, timeout: 5000 }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Local scanner returned HTTP ${response.statusCode}.`));
        return;
      }
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        data += chunk;
        if (data.length > 1024 * 1024) response.destroy(new Error('Local scanner response is too large.'));
      });
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { reject(new Error('Local scanner returned invalid data.')); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('Local scanner did not respond.')));
    request.on('error', reject);
  });
}

export function pullModel(port: number, progress: (message: string, percent: number | null) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: '127.0.0.1', port, path: '/api/pull', method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      timeout: 600000, signal,
    }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Model download failed (HTTP ${response.statusCode}).`));
        return;
      }
      let succeeded = false;
      const layers = new Map<string, { completed: number; total: number }>();
      const lines = readline.createInterface({ input: response });
      void (async () => {
        try {
          for await (const line of lines) {
            const event: unknown = JSON.parse(line);
            if (!event || typeof event !== 'object') throw new Error('Invalid model download progress.');
            const value = event as { status?: unknown; error?: unknown; digest?: unknown; completed?: unknown; total?: unknown };
            if (typeof value.error === 'string') throw new Error(`Model download failed: ${value.error}`);
            if (typeof value.status !== 'string') throw new Error('Invalid model download progress.');
            if (value.status === 'success') succeeded = true;
            if (typeof value.digest === 'string' && typeof value.total === 'number' && value.total > 0 && typeof value.completed === 'number') {
              layers.set(value.digest, { completed: Math.max(0, Math.min(value.completed, value.total)), total: value.total });
            }
            const totals = Array.from(layers.values()).reduce((sum, item) => ({
              completed: sum.completed + item.completed, total: sum.total + item.total,
            }), { completed: 0, total: 0 });
            progress(value.status, totals.total ? Math.floor(totals.completed * 100 / totals.total) : null);
          }
          if (!succeeded) throw new Error('Model download ended before completion.');
          resolve();
        } catch (error) {
          request.destroy();
          reject(error);
        }
      })();
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('Model download timed out.')));
    request.on('error', reject);
    request.end(JSON.stringify({ model: MODEL, stream: true }));
  });
}

export class AiScanner {
  readonly url: string;
  private readonly runtimeDir: string;
  private readonly executable: string;
  private readonly modelDir: string;
  private child: ChildProcess | null = null;
  private readonly abortController = new AbortController();
  private setupTask: Promise<void> | null = null;
  private stopping = false;
  private state: AiScannerState = { phase: 'checking', message: 'Checking the local AI scanner...', progress: null };

  constructor(private readonly root: string, private readonly port: number, private readonly notify: (state: AiScannerState) => void) {
    this.url = `http://127.0.0.1:${port}`;
    this.runtimeDir = path.join(root, 'ollama-v0.40.21');
    this.executable = path.join(this.runtimeDir, 'ollama.exe');
    this.modelDir = path.join(root, 'models');
  }

  getState(): AiScannerState { return { ...this.state }; }

  private update(phase: AiScannerState['phase'], message: string, progress: number | null = null) {
    if (this.state.phase === phase && this.state.message === message && this.state.progress === progress) return;
    this.state = { phase, message, progress };
    this.notify(this.getState());
  }

  async checkInstalled(): Promise<void> {
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      this.update('unsupported', 'Automatic scanner setup currently supports Windows x64 only.');
      return;
    }
    if (!fs.existsSync(this.executable)) {
      this.update('missing', 'Set up the local AI scanner to scan supplier documents.');
      return;
    }
    try {
      await this.startServer();
      if (await this.hasModel()) this.update('ready', 'Local AI scanner is ready.');
      else this.update('missing', 'The scanner model is missing. Set up the local AI scanner.');
    } catch (error) {
      if (!this.stopping) this.update('error', error instanceof Error ? error.message : String(error));
    }
  }

  startSetup(): AiScannerState {
    if (this.setupTask || !['missing', 'error', 'ready'].includes(this.state.phase)) return this.getState();
    const restart = this.state.phase === 'ready';
    this.update('starting', 'Preparing local AI scanner setup...');
    this.setupTask = this.setup(restart).catch(error => {
      if (!this.stopping) this.update('error', error instanceof Error ? error.message : String(error));
    }).finally(() => { this.setupTask = null; });
    return this.getState();
  }

  private async setup(restart: boolean): Promise<void> {
    if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Automatic scanner setup currently supports Windows x64 only.');
    await fs.promises.mkdir(this.root, { recursive: true });
    await fs.promises.mkdir(this.modelDir, { recursive: true });
    if (restart && this.child) await stopProcessAndWait(this.child);
    if (!fs.existsSync(this.executable)) {
      const archive = path.join(this.root, 'ollama-download.zip');
      const staging = path.join(this.root, 'ollama-staging');
      await fs.promises.rm(staging, { recursive: true, force: true });
      try {
        this.update('downloading_runtime', 'Checking for a previously downloaded runtime...');
        if (!await hasVerifiedRuntimeArchive(archive)) {
          this.update('downloading_runtime', 'Downloading the local scanner runtime...', 0);
          await downloadRuntime(archive, percent => this.update('downloading_runtime', 'Downloading the local scanner runtime...', percent), this.abortController.signal);
        }
        this.update('installing_runtime', 'Installing the verified scanner runtime...');
        await fs.promises.mkdir(staging, { recursive: true });
        const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
        const command = `$ErrorActionPreference = 'Stop'; try { Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory(${quote(archive)}, ${quote(staging)}) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }`;
        const encoded = Buffer.from(command, 'utf16le').toString('base64');
        try {
          await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
            windowsHide: true, timeout: 600000, maxBuffer: 1024 * 1024,
            signal: this.abortController.signal,
          });
        } catch (error) {
          const stderr = typeof error === 'object' && error !== null && 'stderr' in error && typeof error.stderr === 'string'
            ? error.stderr.trim() : '';
          const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
          const details = stderr || `Extraction process failed${code ? ` (${code})` : ''}. Retry setup.`;
          throw new Error(`Unable to unpack the scanner runtime: ${details}`);
        }
        if (!fs.existsSync(path.join(staging, 'ollama.exe'))) throw new Error('The runtime archive did not contain Ollama.');
        await fs.promises.rename(staging, this.runtimeDir);
        await fs.promises.rm(archive, { force: true });
      } finally {
        await fs.promises.rm(staging, { recursive: true, force: true });
      }
    }
    this.update('starting', 'Starting the local scanner...');
    await this.startServer();
    if (!await this.hasModel()) {
      this.update('downloading_model', 'Downloading the invoice vision model...', null);
      await pullModel(this.port, (message, percent) => this.update('downloading_model', message, percent), this.abortController.signal);
    }
    if (!await this.hasModel()) throw new Error('The scanner model could not be verified after download.');
    this.update('ready', 'Local AI scanner is ready.');
  }

  private async startServer(): Promise<void> {
    if (this.stopping) throw new Error('Local AI scanner is shutting down.');
    if (this.child && this.child.exitCode === null) return;
    await fs.promises.mkdir(this.modelDir, { recursive: true });
    if (this.stopping) throw new Error('Local AI scanner is shutting down.');
    const child = spawn(this.executable, ['serve'], {
      cwd: this.runtimeDir,
      windowsHide: true,
      stdio: 'ignore',
      env: { ...process.env, OLLAMA_HOST: `127.0.0.1:${this.port}`, OLLAMA_MODELS: this.modelDir, OLLAMA_NO_CLOUD: '1' },
    });
    this.child = child;
    let spawnError: Error | null = null;
    child.on('error', error => {
      spawnError = error;
      if (this.child === child) this.child = null;
    });
    child.on('exit', () => {
      if (this.child === child) this.child = null;
      if (!this.stopping && !this.setupTask) this.update('error', 'The local scanner stopped. Select setup to restart it.');
    });
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (this.stopping) throw new Error('Local AI scanner is shutting down.');
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('The local scanner could not start. Please retry setup.');
      try {
        const { stdout } = await execFileAsync('netstat.exe', ['-ano', '-p', 'tcp'], {
          windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024,
        });
        const ownsPort = stdout.split(/\r?\n/).some(line => {
          const columns = line.trim().split(/\s+/);
          return columns[0] === 'TCP' && columns[1] === `127.0.0.1:${this.port}`
            && columns[2] === '0.0.0.0:0' && Number(columns[columns.length - 1]) === child.pid;
        });
        if (ownsPort) {
          await requestJson(this.port, '/api/version');
          if (child.exitCode === null && child.signalCode === null) return;
        }
      } catch {
        if (child.exitCode !== null || child.signalCode !== null) break;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    child.kill();
    throw new Error('The local scanner did not start in time. Please retry setup.');
  }

  private async hasModel(): Promise<boolean> {
    const value = await requestJson(this.port, '/api/tags');
    if (!value || typeof value !== 'object' || !('models' in value) || !Array.isArray(value.models)) {
      throw new Error('The local scanner returned an invalid model list.');
    }
    return value.models.some((model: unknown) =>
      typeof model === 'object' && model !== null && 'name' in model && model.name === MODEL
    );
  }

  stop(): void {
    this.stopping = true;
    this.abortController.abort();
    if (this.child) this.child.kill();
    this.child = null;
  }
}
