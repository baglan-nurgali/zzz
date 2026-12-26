import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = process.env.DATA_FILE || fileURLToPath(new URL('../data/tasks.json', import.meta.url));
let pending = Promise.resolve();

async function read() {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (!Array.isArray(data)) throw new Error('Task storage must contain an array');
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

export async function findAll() {
  await pending;
  return read();
}

// Serialize read-modify-write operations within this server process.
export function updateCollection(change) {
  const operation = pending.then(async () => {
    const tasks = await read();
    const result = await change(tasks);
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = file + '.tmp';
    await writeFile(temporary, JSON.stringify(tasks, null, 2) + '\n', 'utf8');
    await rename(temporary, file);
    return result;
  });
  pending = operation.catch(() => {});
  return operation;
}
