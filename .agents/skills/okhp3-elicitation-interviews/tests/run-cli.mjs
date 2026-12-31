import { Worker } from 'node:worker_threads';

/** Runs a script as its command line does, in a thread of its own and without starting a program. */
export function runCli(script, ...argv) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(script, { argv, stdout: true, stderr: true });
    const output = { stdout: '', stderr: '' };
    for (const name of ['stdout', 'stderr']) worker[name].setEncoding('utf8').on('data', (text) => { output[name] += text; });
    const closed = Promise.all([worker.stdout, worker.stderr].map((stream) => new Promise((done) => { stream.on('end', done); })));
    worker.on('error', reject);
    worker.on('exit', (status) => closed.then(() => resolve({ status, ...output })));
  });
}
