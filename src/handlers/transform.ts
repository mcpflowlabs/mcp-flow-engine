import type { NodeHandler } from '../types.js';

export const transformHandler: NodeHandler = {
  async execute(node, context, utils) {
    const mappings = Array.isArray(node.data.mappings) ? node.data.mappings : [];
    const expression =
      typeof node.data.expression === 'string' ? node.data.expression : '';

    let result = cloneState(context.currentState);

    if (mappings.length > 0) {
      const mapped: Record<string, unknown> = {};

      for (const mapping of mappings) {
        if (!mapping || typeof mapping !== 'object') {
          continue;
        }

        const from = 'from' in mapping ? String(mapping.from ?? '') : '';
        const to = 'to' in mapping ? String(mapping.to ?? '') : '';

        if (from && to) {
          mapped[to] = utils.getNestedValue(context.currentState, from);
        }
      }

      result = {
        ...asRecord(result),
        ...mapped,
      };
    }

    if (expression) {
      try {
        const transformed = utils.runTransformExpression(expression, result);

        if (transformed !== undefined) {
          result = transformed;
        }
      } catch (error) {
        utils.log(
          `Transform expression failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    utils.log('Transform completed.');

    return {
      kind: 'state',
      state: result,
      result,
    };
  },
};

function cloneState(value: unknown): unknown {
  if (Array.isArray(value)) {
    return [...value];
  }

  if (value && typeof value === 'object') {
    return { ...(value as Record<string, unknown>) };
  }

  return value;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
