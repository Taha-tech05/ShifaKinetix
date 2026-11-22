// Test-only TypeScript loader. No LLM, network, or alternate gate implementation.
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(source, filename);
};
const { evaluate, BANKS } = require('../src/gate/evaluate.ts');
// Usage: node export-gate.cjs [region]. The shoulder cases keep their original file name.
const region = process.argv[2] || 'shoulder';
const file = region === 'shoulder' ? 'gate_test_cases.json' : `gate_test_cases_${region}.json`;
const { cases } = require(`../../shared/${file}`);
process.stdout.write(JSON.stringify(cases.map((item) => ({ caseId: item.caseId, output: evaluate(item.answers, BANKS[region]) }))));
