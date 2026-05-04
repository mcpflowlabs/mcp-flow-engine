import { Runner } from './core/runner.js';
import { NodeRegistry } from './core/registry.js';
import { conditionHandler } from './handlers/condition.js';
import { httpHandler } from './handlers/http.js';
import { outputHandler } from './handlers/output.js';
import { transformHandler } from './handlers/transform.js';
import type { ExecutionOptions, NodeHandler, WorkflowExecutionResponse } from './types.js';

export class McpEngine {
  private readonly registry = new NodeRegistry();
  private readonly runner = new Runner(this.registry);

  constructor() {
    this.registerHandler('httpNode', httpHandler);
    this.registerHandler('transformNode', transformHandler);
    this.registerHandler('conditionNode', conditionHandler);
    this.registerHandler('outputNode', outputHandler);
  }

  registerHandler(type: string, handler: NodeHandler): this {
    this.registry.register(type, handler);
    return this;
  }

  execute(options: ExecutionOptions): Promise<WorkflowExecutionResponse> {
    return this.runner.execute(options);
  }
}
