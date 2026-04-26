const SENSITIVE_KEY_PATTERN = /(password|token|authorization|secret)/i;
const REDACTED_VALUE = '[REDACTED]';

export function sanitizeLoggingData<T>(value: T): T {
  const visitedObjects = new WeakSet<object>();
  return sanitizeValue(value, visitedObjects) as T;
}

function sanitizeValue(value: unknown, visitedObjects: WeakSet<object>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, visitedObjects));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  if (visitedObjects.has(value)) {
    return '[Circular]';
  }
  visitedObjects.add(value);

  const record = value as Record<string, unknown>;
  const sanitizedRecord: Record<string, unknown> = {};

  for (const [key, currentValue] of Object.entries(record)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitizedRecord[key] = REDACTED_VALUE;
      continue;
    }

    sanitizedRecord[key] = sanitizeValue(currentValue, visitedObjects);
  }

  return sanitizedRecord;
}
