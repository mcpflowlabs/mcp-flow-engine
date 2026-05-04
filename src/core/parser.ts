export function getNestedValue(value: unknown, path: string): unknown {
  if (!path) {
    return value;
  }

  const normalizedPath = path.replace(/\[(\d+)\]/g, '.$1');
  const segments = normalizedPath.split('.').map((segment) => segment.trim()).filter(Boolean);

  return segments.reduce<unknown>((current, segment) => {
    if (Array.isArray(current)) {
      const index = Number(segment);
      return Number.isInteger(index) ? current[index] : undefined;
    }

    if (current && typeof current === 'object') {
      return (current as Record<string, unknown>)[segment];
    }

    return undefined;
  }, value);
}

export function substituteVariables(
  text: string,
  state: unknown,
  secrets: Record<string, string>,
): string {
  if (!text) {
    return text;
  }

  return text
    .replace(/\{\{secret\.(.*?)\}\}/g, (match: string, key: string) => {
      return secrets[key.trim()] ?? match;
    })
    .replace(/\{\{input\.(.*?)\}\}/g, (match: string, path: string) => {
      const value = getNestedValue(state, path.trim());
      return stringifySubstitution(value, secrets[path.trim()] ?? match);
    })
    .replace(/\{\{(.*?)\}\}/g, (match: string, rawPath: string) => {
      const cleanPath = rawPath.trim().replace(/^input\./, '');
      const value = getNestedValue(state, cleanPath);

      if (value !== undefined) {
        return stringifySubstitution(value, match);
      }

      if (secrets[cleanPath] !== undefined) {
        return secrets[cleanPath];
      }

      return match;
    });
}

function stringifySubstitution(value: unknown, fallback: string): string {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value === 'string') {
    return value;
  }

  return JSON.stringify(value);
}
