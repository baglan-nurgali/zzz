const fields = ['title', 'subject', 'priority', 'completed', 'dueDate'];
const sortFields = ['title', 'subject', 'priority', 'completed', 'dueDate'];

function fail(res, details) {
  return res.status(400).json({ error: 'Validation failed', details, requestId: res.req.requestId });
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTask(mode) {
  return (req, res, next) => {
    const body = req.body;
    const details = [];
    const add = (field, message) => details.push({ field, message });
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return fail(res, [{ field: 'body', message: 'A JSON object is required' }]);
    }
    for (const key of Object.keys(body)) {
      if (key === 'id') add(key, 'ID cannot be supplied or changed');
      else if (!fields.includes(key)) add(key, 'Unknown field');
    }
    if (mode === 'patch' && Object.keys(body).length === 0) add('body', 'At least one field is required');
    for (const field of fields) {
      if (!Object.hasOwn(body, field)) {
        if (mode !== 'patch') add(field, 'Field is required');
        continue;
      }
      const value = body[field];
      if (field === 'title' && (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 200)) {
        add(field, 'Title must contain 2 to 200 characters');
      }
      if (field === 'subject' && (typeof value !== 'string' || !value.trim() || value.trim().length > 100)) {
        add(field, 'Subject must contain 1 to 100 characters');
      }
      if (field === 'priority' && (!Number.isInteger(value) || value < 1 || value > 5)) {
        add(field, 'Priority must be an integer between 1 and 5');
      }
      if (field === 'completed' && typeof value !== 'boolean') add(field, 'Completed must be a boolean');
      if (field === 'dueDate' && !validDate(value)) add(field, 'Due date must be a valid YYYY-MM-DD date');
    }
    if (details.length) return fail(res, details);
    next();
  };
}

export function validateTaskQuery(req, res, next) {
  const query = req.query;
  const details = [];
  const allowed = ['subject', 'search', 'sort', 'order', 'page', 'limit'];
  const add = (field, message) => details.push({ field, message });
  for (const [key, value] of Object.entries(query)) {
    if (!allowed.includes(key)) add(key, 'Unknown query parameter');
    else if (typeof value !== 'string') add(key, 'Provide a single value');
  }
  if (query.sort !== undefined && !sortFields.includes(query.sort)) add('sort', 'Unsupported sort field');
  if (query.order !== undefined && !['asc', 'desc'].includes(query.order)) add('order', 'Use asc or desc');
  for (const field of ['page', 'limit']) {
    const value = query[field];
    if (value !== undefined && (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) ||
      !Number.isSafeInteger(Number(value)) || (field === 'limit' && Number(value) > 100))) {
      add(field, field === 'limit' ? 'Limit must be an integer from 1 to 100' : 'Page must be a positive integer');
    }
  }
  if (details.length) return fail(res, details);
  next();
}
