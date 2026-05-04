import type { Graph, GraphNode, ValidationResult } from '../types.js';
import { NodeRegistry } from './registry.js';

const PASSIVE_NODE_TYPES = new Set(['inputNode', 'secretNode', 'noteNode']);

export function validateGraph(
  graph: Graph,
  registry: NodeRegistry,
  toolName?: string,
): ValidationResult {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const inputNodes = graph.nodes.filter((node) => node.type === 'inputNode');

  if (inputNodes.length === 0) {
    throw new Error('Graph must contain at least one inputNode.');
  }

  const inputNode =
    (toolName
      ? inputNodes.find((node) => node.data.name === toolName)
      : inputNodes[0]) ?? null;

  if (!inputNode) {
    throw new Error(`Tool "${toolName}" was not found in the graph.`);
  }

  const reachableIds = getReachableIds(inputNode.id, graph, nodesById);
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const nodeId of reachableIds) {
    const node = nodesById.get(nodeId);

    if (!node) {
      throw new Error(`Node "${nodeId}" was referenced but not found.`);
    }

    if (!PASSIVE_NODE_TYPES.has(node.type) && !registry.has(node.type)) {
      throw new Error(`No handler registered for node type "${node.type}".`);
    }

    indegree.set(nodeId, 0);
    adjacency.set(nodeId, []);
  }

  for (const edge of graph.edges) {
    if (!nodesById.has(edge.source)) {
      throw new Error(`Edge source "${edge.source}" does not exist.`);
    }

    if (!nodesById.has(edge.target)) {
      throw new Error(`Edge target "${edge.target}" does not exist.`);
    }

    if (!reachableIds.has(edge.source) || !reachableIds.has(edge.target)) {
      continue;
    }

    adjacency.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
  }

  const queue = [...indegree.entries()]
    .filter(([, degree]) => degree === 0)
    .map(([nodeId]) => nodeId);
  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);

    for (const next of adjacency.get(current) ?? []) {
      const nextDegree = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, nextDegree);

      if (nextDegree === 0) {
        queue.push(next);
      }
    }
  }

  if (order.length !== reachableIds.size) {
    throw new Error('Reachable workflow graph contains a cycle.');
  }

  return {
    inputNodeId: inputNode.id,
    order,
  };
}

function getReachableIds(
  startId: string,
  graph: Graph,
  nodesById: Map<string, GraphNode>,
): Set<string> {
  const reachableIds = new Set<string>([startId]);
  const queue = [startId];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const edge of graph.edges) {
      if (edge.source !== current) {
        continue;
      }

      if (!nodesById.has(edge.target) || reachableIds.has(edge.target)) {
        continue;
      }

      reachableIds.add(edge.target);
      queue.push(edge.target);
    }
  }

  return reachableIds;
}
