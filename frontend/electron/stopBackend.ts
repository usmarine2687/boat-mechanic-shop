import type { ChildProcess } from 'child_process';

export function stopProcessAndWait(child: ChildProcess, timeoutMs = 10000): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
    };
    const onExit = () => { cleanup(); resolve(); };
    const onError = (error: Error) => { cleanup(); reject(error); };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('The process did not stop in time.'));
    }, timeoutMs);
    child.once('exit', onExit);
    child.once('error', onError);
    try {
      if (!child.kill()) {
        cleanup();
        reject(new Error('Unable to stop the process.'));
      }
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
