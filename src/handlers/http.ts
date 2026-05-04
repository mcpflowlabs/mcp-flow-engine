import type { NodeHandler } from '../types.js';

export const httpHandler: NodeHandler = {
  async execute(node, _context, utils) {
    const method = String(node.data.method ?? 'GET').toUpperCase();
    const url = node.data.url;

    if (typeof url !== 'string' || url.length === 0) {
      throw new Error(`HTTP node "${node.id}" requires a string url.`);
    }

    const requestInit: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const rawHeaders = node.data.headers;
    if (rawHeaders && typeof rawHeaders === 'object') {
      for (const [key, value] of Object.entries(rawHeaders)) {
        (requestInit.headers as Record<string, string>)[key] = utils.substituteVariables(
          String(value),
        );
      }
    }

    if (method !== 'GET' && typeof node.data.body === 'string' && node.data.body.length > 0) {
      requestInit.body = utils.substituteVariables(node.data.body);
    }

    const processedUrl = utils.substituteVariables(url);
    const response = await utils.fetch(processedUrl, requestInit);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    utils.log(`HTTP ${method} ${processedUrl} -> ${response.status}`);

    return {
      kind: 'state',
      state: body,
      result: body,
    };
  },
};
