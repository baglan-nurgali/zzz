import { randomUUID } from 'node:crypto';
import { AppError } from '../middleware/errors.js';
import * as repository from '../repositories/tasks.repository.js';

const normalize = value => value.trim().toLocaleLowerCase();
const clean = task => ({
  ...task,
  ...(typeof task.title === 'string' ? { title: task.title.trim() } : {}),
  ...(typeof task.subject === 'string' ? { subject: task.subject.trim() } : {})
});

function locate(tasks, id) {
  const index = tasks.findIndex(task => String(task.id) === String(id));
  if (index < 0) throw new AppError(404, 'Not Found', `Task with ID ${id} does not exist`);
  return index;
}

function checkConflict(tasks, candidate) {
  if (!candidate.completed && tasks.some(task => task.id !== candidate.id && !task.completed &&
    normalize(task.title) === normalize(candidate.title) && normalize(task.subject) === normalize(candidate.subject))) {
    throw new AppError(409, 'Conflict', 'An unfinished task with this title and subject already exists');
  }
}

export async function listTasks(query) {
  let tasks = await repository.findAll();
  if (query.subject?.trim()) tasks = tasks.filter(task => normalize(task.subject) === normalize(query.subject));
  if (query.search?.trim()) {
    const term = normalize(query.search);
    tasks = tasks.filter(task => [task.title, task.subject].some(value => normalize(value).includes(term)));
  }
  const sort = query.sort || 'dueDate';
  const direction = query.order === 'desc' ? -1 : 1;
  tasks.sort((a, b) => {
    const x = a[sort], y = b[sort];
    const comparison = typeof x === 'string' ? x.localeCompare(y, undefined, { sensitivity: 'base' }) : Number(x) - Number(y);
    return direction * comparison || String(a.id).localeCompare(String(b.id));
  });
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 10);
  const totalItems = tasks.length;
  return {
    data: tasks.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) }
  };
}

export async function getTask(id) {
  const tasks = await repository.findAll();
  return tasks[locate(tasks, id)];
}

export async function createTask(data) {
  return repository.updateCollection(tasks => {
    let id;
    do { id = randomUUID(); } while (tasks.some(task => String(task.id) === id));
    const task = clean({ ...data, id });
    checkConflict(tasks, task);
    tasks.push(task);
    return task;
  });
}

export async function updateTask(id, data, partial) {
  return repository.updateCollection(tasks => {
    const index = locate(tasks, id);
    const task = clean({ ...(partial ? tasks[index] : {}), ...data, id: tasks[index].id });
    checkConflict(tasks, task);
    tasks[index] = task;
    return task;
  });
}

export async function deleteTask(id) {
  return repository.updateCollection(tasks => {
    tasks.splice(locate(tasks, id), 1);
  });
}

export async function taskStats() {
  const tasks = await repository.findAll();
  const completed = tasks.filter(task => task.completed).length;
  return {
    total: tasks.length,
    completed,
    inProgress: tasks.length - completed,
    subjects: [...new Set(tasks.map(task => task.subject))].sort((a, b) => a.localeCompare(b))
  };
}
