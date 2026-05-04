import type { NodeHandler } from '../types.js';

export const outputHandler: NodeHandler = {
  async execute(node, context, utils) {
    const outputType =
      typeof node.data.outputType === 'string' ? node.data.outputType : 'text';

    utils.log(`Output generated as ${outputType}.`);

    if (outputType === 'widget') {
      const fieldCount =
        context.currentState && typeof context.currentState === 'object'
          ? Object.keys(context.currentState as Record<string, unknown>).length
          : 1;

      return {
        kind: 'output',
        result: context.currentState,
        response: {
          data: context.currentState,
          widget: {
            type: 'generic',
            title:
              typeof node.data.widgetTitle === 'string' && node.data.widgetTitle
                ? node.data.widgetTitle
                : 'Execution Result',
            description:
              typeof node.data.widgetDescription === 'string' &&
              node.data.widgetDescription
                ? node.data.widgetDescription
                : `Returned ${fieldCount} field(s).`,
            timestamp: new Date().toISOString(),
          },
        },
      };
    }

    return {
      kind: 'output',
      result: context.currentState,
      response: {
        data: context.currentState,
      },
    };
  },
};
