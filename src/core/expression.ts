export function runTransformExpression(expression: string, state: unknown): unknown {
  const evaluator = new Function(
    'data',
    `"use strict"; ${expression}`,
  ) as (data: unknown) => unknown;

  return evaluator(state);
}
