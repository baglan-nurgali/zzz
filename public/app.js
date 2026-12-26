const byId = id => document.getElementById(id);
const filters = byId('filters');
const form = byId('task-form');
const editor = byId('editor');
const details = byId('details');
const notice = byId('notice');
let page = 1;
let totalPages = 0;
let requestNumber = 0;
let editing = null;
let original = null;
let searchTimer;

function message(text, kind = '') {
  notice.textContent = text;
  notice.dataset.kind = kind;
  notice.hidden = !text;
}

async function api(path, options = {}) {
  const response = await fetch('/api/tasks' + path, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  if (response.status === 204) return null;
  const body = await response.json();
  if (!response.ok) {
    const fields = body.details?.map(detail => detail.field + ': ' + detail.message).join('; ');
    throw new Error(fields || body.message || body.error || 'Request failed');
  }
  return body;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function action(label, handler, className = 'secondary') {
  const button = element('button', label, className);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function renderTask(task) {
  const card = element('article', undefined, 'task' + (task.completed ? ' done' : ''));
  const info = element('div');
  info.append(element('h3', task.title));
  info.append(element('p', task.subject + ' · Priority ' + task.priority + '/5 · Due ' +
    task.dueDate + ' · ' + (task.completed ? 'Completed' : 'In progress'), 'meta'));
  const actions = element('div', undefined, 'actions');
  actions.append(
    action('Details', () => showDetails(task.id)),
    action('Edit', () => openEditor(task.id)),
    action('Delete', () => deleteTask(task), 'danger')
  );
  card.append(info, actions);
  return card;
}

async function loadTasks(success = '') {
  const current = ++requestNumber;
  const params = new URLSearchParams(new FormData(filters));
  for (const [key, value] of [...params]) if (!value.trim()) params.delete(key);
  params.set('page', String(page));
  message('Loading tasks…');
  byId('previous').disabled = true;
  byId('next').disabled = true;
  try {
    const result = await api('?' + params);
    if (current !== requestNumber) return;
    totalPages = result.pagination.totalPages;
    if (totalPages > 0 && page > totalPages) {
      page = totalPages;
      return loadTasks(success);
    }
    const list = byId('task-list');
    list.replaceChildren(...result.data.map(renderTask));
    byId('result-count').textContent = result.pagination.totalItems + ' tasks';
    byId('page-label').textContent = totalPages ? 'Page ' + page + ' of ' + totalPages : 'No pages';
    byId('previous').disabled = page <= 1;
    byId('next').disabled = page >= totalPages;
    message(result.data.length ? success : 'No matching tasks.', success && result.data.length ? 'success' : '');
  } catch (err) {
    if (current !== requestNumber) return;
    byId('task-list').replaceChildren();
    byId('result-count').textContent = '';
    byId('page-label').textContent = '';
    message(err.message, 'error');
  }
}

async function loadStats() {
  try {
    const stats = await api('/stats');
    byId('stat-total').textContent = stats.total;
    byId('stat-progress').textContent = stats.inProgress;
    byId('stat-completed').textContent = stats.completed;
    const select = filters.elements.subject;
    const selected = select.value;
    const options = [element('option', 'All subjects')];
    options[0].value = '';
    for (const subject of stats.subjects) {
      const option = element('option', subject);
      option.value = subject;
      options.push(option);
    }
    select.replaceChildren(...options);
    if (stats.subjects.includes(selected)) select.value = selected;
  } catch (err) {
    message('Could not load statistics: ' + err.message, 'error');
  }
}

async function showDetails(id) {
  try {
    const task = await api('/' + encodeURIComponent(id));
    const fields = byId('detail-fields');
    fields.replaceChildren();
    for (const [label, value] of Object.entries({
      Title: task.title, Subject: task.subject, Priority: task.priority,
      'Due date': task.dueDate, Status: task.completed ? 'Completed' : 'In progress', ID: task.id
    })) fields.append(element('dt', label), element('dd', String(value)));
    details.showModal();
  } catch (err) { message(err.message, 'error'); }
}

function formData() {
  const values = new FormData(form);
  return {
    title: values.get('title').trim(), subject: values.get('subject').trim(),
    priority: Number(values.get('priority')), dueDate: values.get('dueDate'),
    completed: values.has('completed')
  };
}

async function openEditor(id = null) {
  try {
    const task = id ? await api('/' + encodeURIComponent(id)) : null;
    editing = id;
    original = task;
    form.reset();
    if (task) {
      for (const field of ['title', 'subject', 'priority', 'dueDate']) form.elements[field].value = task[field];
      form.elements.completed.checked = task.completed;
    }
    byId('editor-title').textContent = task ? 'Edit task' : 'New task';
    byId('save-patch').hidden = !task;
    byId('form-error').hidden = true;
    editor.showModal();
  } catch (err) { message(err.message, 'error'); }
}

async function refresh(success) {
  await loadStats();
  await loadTasks(success);
}

async function save(partial) {
  if (!form.reportValidity()) return;
  const values = formData();
  const payload = partial ? Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key])) : values;
  if (partial && !Object.keys(payload).length) {
    byId('form-error').textContent = 'No changes to save.';
    byId('form-error').hidden = false;
    return;
  }
  try {
    await api(editing ? '/' + encodeURIComponent(editing) : '', {
      method: editing ? (partial ? 'PATCH' : 'PUT') : 'POST',
      body: JSON.stringify(payload)
    });
    editor.close();
    await refresh(editing ? 'Task updated.' : 'Task created.');
  } catch (err) {
    byId('form-error').textContent = err.message;
    byId('form-error').hidden = false;
  }
}

async function deleteTask(task) {
  if (!window.confirm('Delete "' + task.title + '"?')) return;
  try {
    await api('/' + encodeURIComponent(task.id), { method: 'DELETE' });
    await refresh('Task deleted.');
  } catch (err) { message(err.message, 'error'); }
}

byId('add-task').addEventListener('click', () => openEditor());
byId('close-editor').addEventListener('click', () => editor.close());
byId('close-details').addEventListener('click', () => details.close());
form.addEventListener('submit', event => { event.preventDefault(); save(false); });
byId('save-patch').addEventListener('click', () => save(true));
filters.addEventListener('submit', event => event.preventDefault());
filters.addEventListener('change', event => {
  if (event.target.name === 'search') return;
  page = 1;
  loadTasks();
});
filters.elements.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { page = 1; loadTasks(); }, 250);
});
filters.addEventListener('reset', () => {
  clearTimeout(searchTimer);
  setTimeout(() => { page = 1; loadTasks(); }, 0);
});
byId('previous').addEventListener('click', () => { if (page > 1) { page--; loadTasks(); } });
byId('next').addEventListener('click', () => { if (page < totalPages) { page++; loadTasks(); } });
refresh('');
