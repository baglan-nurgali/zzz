import * as tasks from '../services/tasks.service.js';

export async function list(req, res) {
  if (req.get('Accept') === 'application/vnd.study-planner.v1+json') {
    const result = await tasks.listTasks({ limit: '100', ...req.query });
    return res.status(200).json(result.data);
  }
  const result = await tasks.listTasks(req.query);
  return res.status(200).json(result);
}

export async function details(req, res) {
  return res.status(200).json(await tasks.getTask(req.params.id));
}

export async function create(req, res) {
  return res.status(201).json(await tasks.createTask(req.body));
}

export async function replace(req, res) {
  return res.status(200).json(await tasks.updateTask(req.params.id, req.body, false));
}

export async function patch(req, res) {
  return res.status(200).json(await tasks.updateTask(req.params.id, req.body, true));
}

export async function remove(req, res) {
  await tasks.deleteTask(req.params.id);
  return res.status(204).end();
}

export async function stats(req, res) {
  return res.status(200).json(await tasks.taskStats());
}
