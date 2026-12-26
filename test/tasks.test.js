import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('Task API, persistence and error recovery', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'study-planner-'));
  const dataFile = path.join(dir, 'tasks.json');
  const seed = await readFile(new URL('../data/tasks.json', import.meta.url), 'utf8');
  await writeFile(dataFile, seed);
  let child;
  let base;
  async function start() {
    child = spawn(process.execPath, ['server.js'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, PORT: '0', DATA_FILE: dataFile, LOG_FILE: path.join(dir, 'requests.log') },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server startup timed out')), 10000);
      child.stdout.on('data', chunk => {
        output += chunk;
        const match = output.match(/http:\/\/localhost:(\d+)/);
        if (match) { clearTimeout(timer); resolve(match[0]); }
      });
      child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited: ' + code)); });
      child.stderr.on('data', () => {});
    });
  }
  async function stop() {
    if (child && child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  }
  async function request(url, method = 'GET', body) {
    const response = await fetch(base + '/api/tasks' + url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, body: text ? JSON.parse(text) : null };
  }
  try {
    await start();
    let result = await request('?subject=Algorithms&search=sort&sort=priority&order=desc&page=1&limit=2');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 1);
    assert.equal(result.body.pagination.totalItems, 1);
    const legacy = await fetch(base + '/api/tasks?subject=Algorithms', {
      headers: { Accept: 'application/vnd.study-planner.v1+json' }
    });
    assert.ok(Array.isArray(await legacy.json()));
    result = await request('?sort=title&order=desc&limit=100');
    assert.ok(result.body.data[0].title.localeCompare(result.body.data[1].title, undefined, { sensitivity: 'base' }) >= 0);
    result = await request('?search=nonexistent');
    assert.deepEqual(result.body.data, []);
    assert.equal(result.body.pagination.totalPages, 0);
    for (const query of ['?page=0', '?limit=101', '?sort=unknown', '?order=up', '?page=1&page=2']) {
      assert.equal((await request(query)).status, 400);
    }
    assert.equal((await request('', 'POST', '{')).status, 400);
    result = await request('', 'POST', { id: 'fake', title: '' });
    assert.equal(result.status, 400);
    assert.equal(result.body.error, 'Validation failed');
    assert.ok(result.body.details.some(detail => detail.field === 'id'));
    assert.equal((await request('/missing')).status, 404);
    assert.equal((await fetch(base + '/missing-route')).status, 404);
    result = await request('/1', 'POST', {});
    assert.equal(result.status, 405);
    assert.match(result.headers.get('allow'), /PATCH/);
    const task = { title: 'Test study task', subject: 'Testing', priority: 3, completed: false, dueDate: '2027-01-10' };
    result = await request('', 'POST', task);
    assert.equal(result.status, 201);
    const id = result.body.id;
    assert.equal((await request('', 'POST', task)).status, 409);
    assert.equal((await request('/' + id, 'PUT', { title: 'Incomplete' })).status, 400);
    assert.equal((await request('/' + id, 'PATCH', { id: 'other' })).status, 400);
    result = await request('/' + id, 'PUT', { ...task, priority: 5 });
    assert.equal(result.status, 200);
    assert.equal(result.body.priority, 5);
    result = await request('/' + id, 'PATCH', { completed: true });
    assert.equal(result.body.completed, true);
    await stop();
    await start();
    assert.equal((await request('/' + id)).body.completed, true);
    result = await request('/' + id, 'DELETE');
    assert.equal(result.status, 204);
    assert.equal(result.text, '');
    assert.equal((await request('/' + id)).status, 404);
    assert.equal((await request('/' + id, 'DELETE')).status, 404);
    await writeFile(dataFile, '{broken');
    result = await request('');
    assert.equal(result.status, 500);
    assert.ok(result.body.requestId);
    await writeFile(dataFile, seed);
    assert.equal((await request('')).status, 200);
  } finally {
    await stop();
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
