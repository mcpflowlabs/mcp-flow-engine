export interface NodeParameter {
  name: string;
  type: string;
  required?: boolean;
  defaultValue?: unknown;
  description?: string;
}

export interface TransformMapping {
  from: string;
  to: string;
}

export interface GraphNodeData {
  [key: string]: unknown;

  name?: string;
  description?: string;
  parameters?: NodeParameter[];

  outputType?: string;
  widgetTitle?: string;
  widgetDescription?: string;

  method?: string;
  url?: string;
  headers?: Record<string, unknown>;
  body?: string;

  mappings?: TransformMapping[];
  expression?: string;

  field?: string;
  operator?: string;
  value?: string | number | boolean;

  secretKey?: string;
  secretValue?: string;

  noteText?: string;
}

export interface GraphNode {
  id: string;
  type: string;
  data: GraphNodeData;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ExecutionLog {
  nodeId: string;
  message: string;
  timestamp: string;
}

export interface ExecutionNodeResult {
  nodeId: string;
  type: string;
  status: 'success' | 'error' | 'skipped';
  duration: number;
  error?: string;
}

export interface WorkflowExecutionResponse {
  data?: unknown;
  error?: string;
  widget?: {
    type: string;
    title: string;
    description: string;
    timestamp: string;
  };
  _execution?: {
    nodes: ExecutionNodeResult[];
  };
}

export interface ExecutionContext {
  workflowId: string;
  graph: Graph;
  input: Record<string, unknown>;
  toolName?: string;
  selectedInputNodeId: string;
  currentState: unknown;
  secrets: Record<string, string>;
  nodeResults: Record<string, unknown>;
  logs: ExecutionLog[];
}

export interface NodeExecutionUtils {
  fetch: typeof fetch;
  log: (message: string) => void;
  getNestedValue: (value: unknown, path: string) => unknown;
  substituteVariables: (value: string) => string;
  runTransformExpression: (expression: string, state: unknown) => unknown;
}

export type NodeHandlerResult =
  | { kind: 'state'; state: unknown; result?: unknown }
  | { kind: 'branch'; branch: boolean; result?: unknown }
  | { kind: 'output'; response: WorkflowExecutionResponse; result?: unknown };

export interface NodeHandler {
  execute: (
    node: GraphNode,
    context: ExecutionContext,
    utils: NodeExecutionUtils,
  ) => Promise<NodeHandlerResult>;
}

export interface ExecutionOptions {
  graph: Graph;
  input?: Record<string, unknown>;
  toolName?: string;
  workflowId?: string;
  fetch?: typeof fetch;
}

export interface ValidationResult {
  inputNodeId: string;
  order: string[];
}
