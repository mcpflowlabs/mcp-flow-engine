import type { NodeHandler } from '../types.js';

export const conditionHandler: NodeHandler = {
  async execute(node, context, utils) {
    const field = typeof node.data.field === 'string' ? node.data.field : '';
    const operator =
      typeof node.data.operator === 'string' ? node.data.operator : 'equals';
    const comparisonValue = node.data.value;
    const fieldValue = utils.getNestedValue(context.currentState, field);

    const branch = evaluateCondition(fieldValue, operator, comparisonValue);
    utils.log(`Condition evaluated to ${branch}.`);

    return {
      kind: 'branch',
      branch,
      result: branch,
    };
  },
};

function evaluateCondition(
  fieldValue: unknown,
  operator: string,
  comparisonValue: unknown,
): boolean {
  switch (operator) {
    case 'equals':
      return String(fieldValue) === String(comparisonValue);
    case 'not_equals':
      return String(fieldValue) !== String(comparisonValue);
    case 'contains':
      return String(fieldValue).includes(String(comparisonValue ?? ''));
    case 'gt':
      return Number(fieldValue) > Number(comparisonValue);
    case 'lt':
      return Number(fieldValue) < Number(comparisonValue);
    case 'gte':
      return Number(fieldValue) >= Number(comparisonValue);
    case 'lte':
      return Number(fieldValue) <= Number(comparisonValue);
    case 'exists':
      return fieldValue !== undefined && fieldValue !== null;
    case 'not_exists':
      return fieldValue === undefined || fieldValue === null;
    default:
      return true;
  }
}
