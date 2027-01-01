import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = readdirSync(root, { recursive: true }).filter(p => p.endsWith('-local.json'));
assert.equal(files.length, 14, 'Deben estar adaptados los 14 ejercicios del curso');
const workflows = new Map();
for (const file of files) {
  const workflow = JSON.parse(readFileSync(resolve(root, file), 'utf8'));
  workflows.set(file.split(/[\\/]/).at(-1), workflow);
  assert.equal(workflow.active, false, file);
  assert.deepEqual(workflow.pinData, {}, file);
  const names = new Set(workflow.nodes.map(n => n.name));
  assert.equal(names.size, workflow.nodes.length, file);
  for (const [from, outputs] of Object.entries(workflow.connections)) {
    assert(names.has(from), `${file}: origen ${from}`);
    for (const groups of Object.values(outputs)) for (const group of groups) {
      for (const edge of group) assert(names.has(edge.node), `${file}: destino ${edge.node}`);
    }
  }
  for (const node of workflow.nodes) {
    assert(!node.credentials, `${file}: credencial ajena`);
    assert(!/lmChatOpenAi|lmChatGoogleGemini|\.openAi$|\.evaluation/.test(node.type), file);
    assert(!/api\.openai\.com|queue\.fal\.run|generativelanguage\.googleapis|r2\.dev/.test(JSON.stringify(node.parameters)), file);
    if (node.type.endsWith('.code') || node.type.endsWith('.toolCode')) {
      new Function(node.parameters.jsCode);
    }
    const expressions = JSON.stringify(node.parameters);
    for (const match of expressions.matchAll(/\$\(['"]([^'"]+)['"]\)/g)) {
      assert(names.has(match[1]), `${file}: expresión rota ${match[1]}`);
    }
  }
}

function run(file, name, globals = {}) {
  const node = workflows.get(file).nodes.find(n => n.name === name);
  const bindings = { require: createRequire(import.meta.url), ...globals };
  return new Function(...Object.keys(bindings), node.parameters.jsCode)(...Object.values(bindings));
}
const prices = { query: JSON.stringify({ closes: [100, null, 110] }) };
const result = JSON.parse(run('financial_analyst_agent-local.json', 'run_finance_analysis', prices));
assert.equal(result.return_pct, 10);
assert.throws(() => run('financial_analyst_agent-local.json', 'run_finance_analysis', { query: '{"closes":[0,4]}' }));
assert.throws(() => run('financial_analyst_agent-local.json', 'run_finance_analysis', { query: '{"closes":[100,"110"]}' }));
const urls = run('competitor-monitoring-local.json', 'Normalizar enlaces', {
  $input: { all: () => [{ json: { urls: ['/post', '/post#heading', 'mailto:a@b.com', 'https://example.org.evil.test/post'] } }] },
  $: () => ({ item: { json: { source_url: 'https://example.org/blog/' } } }),
});
assert.deepEqual(urls.map(x => x.json.normalized_url), ['https://example.org/post']);
const empty = run('competitor-monitoring-local.json', 'Normalizar enlaces', {
  $input: { all: () => [{ json: { urls: [] } }] },
  $: () => ({ item: { json: { source_url: 'https://example.org/blog/' } } }),
});
assert.equal(empty[0].json.normalized_url, null);
const metric = run('evaluation-local.json', 'Medir resultado', {
  $input: { all: () => [{ json: { output: { category: 'funny' } } }, { json: { output: { category: 'unfunny' } } }] },
  $: () => ({ all: () => [{ json: { expected: 'funny' } }, { json: { expected: 'funny' } }] }),
});
assert.equal(metric[0].json.accuracy, 0.5);
console.log(`OK: ${files.length} flujos; conexiones, expresiones, dependencias y casos de lógica.`);
