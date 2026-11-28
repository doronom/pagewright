import { test, expect } from '@playwright/test';
import { validateFlowNodes, type FlowGraph } from '../src/lib/flows';
import fs from 'node:fs';

// Unit tests for the build-time node check FlowWalkthrough runs on its data. No browser or build needed.
const flow = (steps: FlowGraph['steps']): FlowGraph => ({
  id: 'demo',
  nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  edges: [['a', 'b']],
  steps,
});

test('steps with known ids in node and also pass', () => {
  expect(() => validateFlowNodes('set', [flow([{ node: 'a' }, { node: 'b', also: ['a', 'c'] }])])).not.toThrow();
});

test('an unknown id in also fails the build check', () => {
  expect(() => validateFlowNodes('set', [flow([{ node: 'a' }, { node: 'b', also: ['c', 'missing'] }])])).toThrow(
    'FlowWalkthrough "set/demo": step 2 references unknown node "missing" in also',
  );
});

test('an unknown node still fails the build check', () => {
  expect(() => validateFlowNodes('set', [flow([{ node: 'missing' }])])).toThrow(
    'FlowWalkthrough "set/demo": step 1 references unknown node "missing"',
  );
});

test('series part 5 walkthrough data passes', () => {
  const ciFlows = JSON.parse(fs.readFileSync(new URL('../src/data/flows/ci-job-flows.json', import.meta.url), 'utf8'));
  expect(() => validateFlowNodes(ciFlows.id, ciFlows.flows)).not.toThrow();
});
