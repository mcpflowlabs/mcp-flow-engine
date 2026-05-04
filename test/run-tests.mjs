import assert from 'node:assert/strict';

import {
  McpEngine,
  NodeRegistry,
  getNestedValue,
  substituteVariables,
  transformHandler,
  validateGraph,
} from '../dist/index.js';

const tests = [
  [
    'substituteVariables resolves input, nested data, and secrets',
    async () => {
      const output = substituteVariables(
        'https://api.example.com/{{input.user.id}}?token={{secret.API_KEY}}&name={{profile.name}}',
        {
          user: { id: 42 },
          profile: { name: 'ada' },
        },
        { API_KEY: 'secret-key' },
      );

      assert.equal(
        output,
        'https://api.example.com/42?token=secret-key&name=ada',
      );
    },
  ],
  [
    'getNestedValue reads array and object paths',
    async () => {
      const value = getNestedValue(
        { current_condition: [{ weatherDesc: [{ value: 'Sunny' }] }] },
        'current_condition.0.weatherDesc.0.value',
      );

      assert.equal(value, 'Sunny');
    },
  ],
  [
    'validateGraph resolves the selected tool input and rejects cycles',
    async () => {
      const registry = new NodeRegistry();
      registry.register('transformNode', transformHandler);

      assert.throws(() => {
        validateGraph(
          {
            nodes: [
              { id: 'input-a', type: 'inputNode', data: { name: 'tool_a' } },
              { id: 'transform-a', type: 'transformNode', data: { expression: '' } },
            ],
            edges: [
              { id: 'e1', source: 'input-a', target: 'transform-a' },
              { id: 'e2', source: 'transform-a', target: 'input-a' },
            ],
          },
          registry,
          'tool_a',
        );
      }, /cycle/i);
    },
  ],
  [
    'engine executes an HTTP -> transform -> output workflow using frontend node types',
    async () => {
      const engine = new McpEngine();

      const result = await engine.execute({
        toolName: 'get_weather',
        graph: {
          nodes: [
            {
              id: 'input-1',
              type: 'inputNode',
              data: {
                name: 'get_weather',
                parameters: [{ name: 'city', type: 'string', required: true }],
              },
            },
            {
              id: 'http-1',
              type: 'httpNode',
              data: {
                method: 'GET',
                url: 'https://wttr.in/{{input.city}}?format=j1',
                headers: {},
              },
            },
            {
              id: 'transform-1',
              type: 'transformNode',
              data: {
                mappings: [
                  { from: 'current_condition.0.temp_C', to: 'temperature' },
                  { from: 'current_condition.0.weatherDesc.0.value', to: 'condition' },
                ],
              },
            },
            {
              id: 'output-1',
              type: 'outputNode',
              data: { outputType: 'text' },
            },
          ],
          edges: [
            { id: 'e1', source: 'input-1', target: 'http-1' },
            { id: 'e2', source: 'http-1', target: 'transform-1' },
            { id: 'e3', source: 'transform-1', target: 'output-1' },
          ],
        },
        input: { city: 'Pune' },
        fetch: async (url) => {
          assert.equal(url, 'https://wttr.in/Pune?format=j1');
          return new Response(
            JSON.stringify({
              current_condition: [
                {
                  temp_C: '31',
                  weatherDesc: [{ value: 'Sunny' }],
                },
              ],
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          );
        },
      });

      assert.deepEqual(result.data, {
        current_condition: [
          {
            temp_C: '31',
            weatherDesc: [{ value: 'Sunny' }],
          },
        ],
        temperature: '31',
        condition: 'Sunny',
      });
      assert.deepEqual(
        result._execution.nodes.map((node) => node.nodeId),
        ['http-1', 'transform-1', 'output-1'],
      );
    },
  ],
  [
    'engine supports secrets, boolean parameter coercion, and conditional branching',
    async () => {
      const engine = new McpEngine();

      const result = await engine.execute({
        toolName: 'lookup_user',
        graph: {
          nodes: [
            {
              id: 'input-1',
              type: 'inputNode',
              data: {
                name: 'lookup_user',
                parameters: [
                  { name: 'username', type: 'string', required: true },
                  { name: 'includePrivate', type: 'boolean', required: false },
                ],
              },
            },
            {
              id: 'secret-1',
              type: 'secretNode',
              data: { secretKey: 'TOKEN', secretValue: 'abc123' },
            },
            {
              id: 'http-1',
              type: 'httpNode',
              data: {
                method: 'GET',
                url: 'https://api.example.com/users/{{input.username}}',
                headers: {
                  Authorization: 'Bearer {{secret.TOKEN}}',
                  'X-Include-Private': '{{input.includePrivate}}',
                },
              },
            },
            {
              id: 'condition-1',
              type: 'conditionNode',
              data: {
                field: 'hireable',
                operator: 'equals',
                value: 'true',
              },
            },
            {
              id: 'output-true',
              type: 'outputNode',
              data: {
                outputType: 'widget',
                widgetTitle: 'Hireable User',
                widgetDescription: 'Candidate is open to work',
              },
            },
            {
              id: 'output-false',
              type: 'outputNode',
              data: { outputType: 'text' },
            },
            {
              id: 'note-1',
              type: 'noteNode',
              data: { noteText: 'UI-only note' },
            },
          ],
          edges: [
            { id: 'e1', source: 'input-1', target: 'http-1' },
            { id: 'e2', source: 'secret-1', target: 'http-1' },
            { id: 'e3', source: 'http-1', target: 'condition-1' },
            { id: 'e4', source: 'condition-1', sourceHandle: 'true', target: 'output-true' },
            { id: 'e5', source: 'condition-1', sourceHandle: 'false', target: 'output-false' },
          ],
        },
        input: { username: 'ada', includePrivate: 'true' },
        fetch: async (_url, init) => {
          const headers = init?.headers;
          assert.equal(headers.Authorization, 'Bearer abc123');
          assert.equal(headers['X-Include-Private'], 'true');

          return new Response(JSON.stringify({ hireable: true, login: 'ada' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        },
      });

      assert.equal(result.widget.title, 'Hireable User');
      assert.deepEqual(result.data, { hireable: true, login: 'ada' });
      assert.deepEqual(
        result._execution.nodes.map((node) => `${node.nodeId}:${node.status}`),
        [
          'http-1:success',
          'condition-1:success',
          'output-true:success',
        ],
      );
    },
  ],
];

let failures = 0;

for (const [name, run] of tests) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

if (failures > 0) {
  process.exitCode = 1;
} else {
  console.log(`All ${tests.length} tests passed.`);
}
