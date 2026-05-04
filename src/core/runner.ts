import { runTransformExpression } from './expression.js';
import { getNestedValue, substituteVariables } from './parser.js';
import { NodeRegistry } from './registry.js';
import { validateGraph } from './validator.js';
import type {
  ExecutionContext,
  ExecutionNodeResult,
  ExecutionOptions,
  GraphEdge,
  GraphNode,
  NodeHandler,
  WorkflowExecutionResponse,
} from '../types.js';

const PASSIVE_NODE_TYPES = new Set(['inputNode', 'secretNode', 'noteNode']);

export class Runner {
  constructor(private readonly registry: NodeRegistry) {}

  async execute(options: ExecutionOptions): Promise<WorkflowExecutionResponse> {
    const validation = validateGraph(options.graph, this.registry, options.toolName);
    const fetchImpl = options.fetch ?? globalThis.fetch;

    if (!fetchImpl) {
      throw new Error('A fetch implementation is required to execute http nodes.');
    }

    const context: ExecutionContext = {
      workflowId: options.workflowId ?? 'workflow',
      graph: options.graph,
      input: coerceInput(options.graph.nodes, validation.inputNodeId, options.input ?? {}),
      ...(options.toolName ? { toolName: options.toolName } : {}),
      selectedInputNodeId: validation.inputNodeId,
      currentState: {},
      secrets: collectSecrets(options.graph.nodes),
      nodeResults: {},
      logs: [],
    };

    context.currentState = { ...context.input };

    const nodesById = new Map(options.graph.nodes.map((node) => [node.id, node]));
    const executionResults: ExecutionNodeResult[] = [];

    for (const nodeId of validation.order) {
      if (nodeId === validation.inputNodeId) {
        continue;
      }

      const node = nodesById.get(nodeId);

      if (!node) {
        throw new Error(`Node "${nodeId}" was not found during execution.`);
      }

      if (PASSIVE_NODE_TYPES.has(node.type)) {
        continue;
      }

      if (!shouldExecuteNode(node, options.graph.edges, nodesById, context)) {
        executionResults.push({
          nodeId: node.id,
          type: node.type,
          status: 'skipped',
          duration: 0,
        });
        continue;
      }

      const handler = getHandler(this.registry, node.type);
      const start = Date.now();

      const log = (message: string): void => {
        context.logs.push({
          nodeId: node.id,
          message,
          timestamp: new Date().toISOString(),
        });
      };

      try {
        const result = await handler.execute(node, context, {
          fetch: fetchImpl,
          log,
          getNestedValue,
          substituteVariables: (value: string) =>
            substituteVariables(value, context.currentState, context.secrets),
          runTransformExpression,
        });

        executionResults.push({
          nodeId: node.id,
          type: node.type,
          status: 'success',
          duration: Date.now() - start,
        });

        switch (result.kind) {
          case 'state':
            context.currentState = result.state;
            context.nodeResults[node.id] = result.result ?? result.state;
            break;
          case 'branch':
            context.nodeResults[node.id] = result.result ?? result.branch;
            break;
          case 'output':
            context.nodeResults[node.id] = result.result ?? result.response.data;
            return withExecution(result.response, executionResults);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        executionResults.push({
          nodeId: node.id,
          type: node.type,
          status: 'error',
          duration: Date.now() - start,
          error: message,
        });

        return withExecution(
          {
            error: `Node ${node.type} (${node.id}) failed: ${message}`,
          },
          executionResults,
        );
      }
    }

    return withExecution({ data: context.currentState }, executionResults);
  }
}

function collectSecrets(nodes: GraphNode[]): Record<string, string> {
  const secrets: Record<string, string> = {};

  for (const node of nodes) {
    if (node.type !== 'secretNode') {
      continue;
    }

    const key = typeof node.data.secretKey === 'string' ? node.data.secretKey : '';
    const value = typeof node.data.secretValue === 'string' ? node.data.secretValue : '';

    if (key && value) {
      secrets[key] = value;
    }
  }

  return secrets;
}

function coerceInput(
  nodes: GraphNode[],
  inputNodeId: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const selectedInputNode = nodes.find((node) => node.id === inputNodeId);
  const parameters = selectedInputNode?.data.parameters ?? [];
  const coerced = { ...input };

  for (const parameter of parameters) {
    const value = coerced[parameter.name];

    if (value === undefined) {
      continue;
    }

    if (parameter.type === 'number') {
      coerced[parameter.name] = Number(value);
    } else if (parameter.type === 'boolean') {
      coerced[parameter.name] = value === true || value === 'true';
    }
  }

  return coerced;
}

function shouldExecuteNode(
  node: GraphNode,
  edges: GraphEdge[],
  nodesById: Map<string, GraphNode>,
  context: ExecutionContext,
): boolean {
  const incomingEdges = edges.filter((edge) => edge.target === node.id);
  const controlEdges = incomingEdges.filter((edge) => {
    if (edge.source === context.selectedInputNodeId) {
      return true;
    }

    const sourceType = nodesById.get(edge.source)?.type;
    return sourceType !== 'secretNode' && sourceType !== 'noteNode';
  });

  if (controlEdges.length === 0) {
    return true;
  }

  return controlEdges.some((edge) => {
    if (edge.source === context.selectedInputNodeId) {
      return true;
    }

    const sourceNode = nodesById.get(edge.source);

    if (!sourceNode || !(edge.source in context.nodeResults)) {
      return false;
    }

    if (sourceNode.type !== 'conditionNode') {
      return true;
    }

    const branch = Boolean(context.nodeResults[edge.source]) ? 'true' : 'false';
    return (edge.sourceHandle ?? 'true') === branch;
  });
}

function getHandler(registry: NodeRegistry, type: string): NodeHandler {
  const handler = registry.get(type);

  if (!handler) {
    throw new Error(`No handler registered for node type "${type}".`);
  }

  return handler;
}

function withExecution(
  response: WorkflowExecutionResponse,
  executionResults: ExecutionNodeResult[],
): WorkflowExecutionResponse {
  return {
    ...response,
    _execution: {
      nodes: executionResults,
    },
  };
}
