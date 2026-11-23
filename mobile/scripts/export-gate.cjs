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
const { evaluate, evaluateRegion, BANKS } = require('../src/gate/evaluate.ts');
const { evaluateSessionGate } = require('../src/gate/sessionAdapter.ts');
// Usage: node export-gate.cjs [region]            the gate on a region's case file
//        node export-gate.cjs --session <region>   the SESSION gate on the same cases (no app evidence: must equal the gate)
//        node export-gate.cjs --unsupported <json> regions that must fail closed, e.g. ["hand","constructor",null]
if (process.argv[2] === '--unsupported') {
  const { cases: shoulder } = require('../../shared/gate_test_cases.json');
  const answers = shoulder.find((item) => item.caseId === 'routine_low_risk').answers; // a perfectly SAFE shoulder case
  const out = JSON.parse(process.argv[3]).map((r) => ({ region: r, gate: evaluateRegion(answers, r), session: evaluateSessionGate(answers, r) }));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}
const sessionMode = process.argv[2] === '--session';
const region = (sessionMode ? process.argv[3] : process.argv[2]) || 'shoulder';
const file = region === 'shoulder' ? 'gate_test_cases.json' : `gate_test_cases_${region}.json`;
const { cases } = require(`../../shared/${file}`);
process.stdout.write(JSON.stringify(cases.map((item) => ({ caseId: item.caseId,
  output: sessionMode ? evaluateSessionGate(item.answers, region) : evaluate(item.answers, BANKS[region]) }))));
