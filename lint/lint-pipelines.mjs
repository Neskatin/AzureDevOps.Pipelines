// =============================================================================
// Script: lint-pipelines.mjs
//
// Purpose:
//   Finds errors in the Azure DevOps templates under src/ without Azure DevOps.
//
// Checks:
//   - YAML syntax and duplicate keys
//   - Azure Pipelines schema: keys, value types, task names, and task inputs
//   - Parameters: used but not declared, or declared but not used
//   - ShellCheck on all inline Bash scripts
//
// Usage:
//   pnpm run lint:pipelines
//   node lint/lint-pipelines.mjs path/to/template.yml
// =============================================================================

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import languageService from 'azure-pipelines-language-service';
import pipelineParser from 'azure-pipelines-language-service/lib/parser/yamlParser.js';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { isMap, isScalar, LineCounter, parseDocument, visit } from 'yaml';

const ROOT = resolve(import.meta.dirname, '..');

// Renovate updates each version together with its checksum (see renovate.json5).
const SHELLCHECK = {
  'linux.x86_64': { version: 'v0.12.0', sha256: '11b3672390576d2dc9d7172d52d51a90f917100b07e0f840a1a96bcc6bc9294e' },
  'linux.aarch64': { version: 'v0.12.0', sha256: '67c620344c90f87fe229844d537bc45499c9e6bb93efeb136d0ccf05b6f51aed' },
  'darwin.x86_64': { version: 'v0.12.0', sha256: '5d7d970bb3b1f4bbc085bb832931732628969873df9e13678cd0204ab540fc65' },
  'darwin.aarch64': { version: 'v0.12.0', sha256: 'c014f7e5f766d68c9ce6f2cd322f8c2b7e531dc7ad7f008b30ec76b6d606a307' },
};

// ------------------------------------------------------------
// Azure Pipelines schema
// ------------------------------------------------------------

// service-schema.json lists these tasks but lacks their inputs, so it rejects
// valid steps. Inputs are from github.com/microsoft/azure-pipelines-tasks.
const MISSING_TASKS = {
  'UseNode@1': {
    inputs: {
      versionSource: 'string',
      version: 'string',
      versionFilePath: 'string',
      checkLatest: 'boolean',
      force32bit: 'boolean',
      nodejsMirror: 'string',
      retryCountOnDownloadFails: 'string',
      delayBetweenRetries: 'string',
    },
    required: [],
  },
  'PublishCodeCoverageResults@2': {
    inputs: {
      summaryFileLocation: 'string',
      pathToSources: 'string',
      failIfCoverageEmpty: 'boolean',
      publishHtmlReport: 'boolean',
    },
    required: ['summaryFileLocation'],
  },
};

function loadSchema() {
  const schema = JSON.parse(readFileSync(join(import.meta.dirname, 'service-schema.json'), 'utf8'));
  for (const [task, { inputs, required }] of Object.entries(MISSING_TASKS)) {
    const pattern = `^${task}$`;
    if (schema.definitions.task.anyOf.some((entry) => entry.properties?.task?.pattern === pattern)) continue;
    schema.definitions.task.anyOf.push({
      properties: {
        task: { ignoreCase: 'value', pattern },
        inputs: {
          properties: Object.fromEntries(Object.entries(inputs).map(([k, type]) => [k, { type, ignoreCase: 'key' }])),
          additionalProperties: false,
          required,
        },
      },
      firstProperty: ['task'],
      required: required.length ? ['task', 'inputs'] : ['task'],
    });
  }
  return schema;
}

const service = languageService.getLanguageService(async () => '{}', []);
service.configure({
  validate: true,
  schemas: [{ uri: 'file:///service-schema.json', fileMatch: ['*'], schema: loadSchema() }],
});

async function checkSchema(file, text) {
  const document = TextDocument.create(pathToFileURL(resolve(file)).href, 'azure-pipelines', 1, text);
  const lines = text.split('\n');

  // The language service writes debug output to console.log
  const log = console.log;
  console.log = () => {};
  try {
    const problems = await service.doValidation(document, pipelineParser.parse(text));
    return problems
      .map(({ range, message }) => ({ line: range.start.line + 1, message }))
      // A name such as job_build${{ parameters.suffix }} is only known in Azure DevOps
      .filter((p) => !(p.message.includes('does not match the pattern') && lines[p.line - 1].includes('${{')));
  } finally {
    console.log = log;
  }
}

// ------------------------------------------------------------
// Parameters
// ------------------------------------------------------------
function checkParameters(document, text, lineOf) {
  const parameters = document.get('parameters');
  const declared = new Map();
  if (isMap(parameters)) {
    for (const { key } of parameters.items) declared.set(key.value, lineOf(key.range[0]));
  } else {
    for (const item of parameters?.items ?? []) declared.set(item.get('name'), lineOf(item.range[0]));
  }

  const problems = [];
  const used = new Set();
  // Blank out comment lines, keeping offsets
  const code = text.replace(/^[ \t]*#.*$/gm, (comment) => ' '.repeat(comment.length));
  for (const expression of code.matchAll(/\$\{\{.*?\}\}/gs)) {
    for (const match of expression[0].matchAll(/\bparameters(?:\.([A-Za-z_]\w*)|\[\s*'([^']+)'\s*\])/g)) {
      const name = match[1] ?? match[2];
      used.add(name);
      if (!declared.has(name)) {
        problems.push({ line: lineOf(expression.index + match.index), message: `Parameter '${name}' is not declared` });
      }
    }
  }
  for (const [name, line] of declared) {
    if (!used.has(name)) problems.push({ line, message: `Parameter '${name}' is never used` });
  }
  return problems;
}

// ------------------------------------------------------------
// ShellCheck
// ------------------------------------------------------------
async function installShellCheck() {
  const os = { linux: 'linux', darwin: 'darwin' }[process.platform];
  const arch = { x64: 'x86_64', arm64: 'aarch64' }[process.arch];
  const release = SHELLCHECK[`${os}.${arch}`];
  if (!release) throw new Error(`No ShellCheck download for ${process.platform} ${process.arch}`);
  const { version, sha256: expected } = release;

  const cache = join(ROOT, 'node_modules', '.cache', 'shellcheck');
  const binary = join(cache, `shellcheck-${version}`, 'shellcheck');
  if (existsSync(binary)) return binary;

  const name = `shellcheck-${version}.${os}.${arch}.tar.gz`;
  const url = `https://github.com/koalaman/shellcheck/releases/download/${version}/${name}`;
  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`ShellCheck download failed: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== expected) throw new Error(`ShellCheck checksum mismatch: expected ${expected}, got ${actual}`);

  mkdirSync(cache, { recursive: true });
  writeFileSync(join(cache, name), archive);
  execFileSync('tar', ['-xzf', join(cache, name), '-C', cache]);
  return binary;
}

function checkBash(document, lineOf, shellcheck, scriptPath) {
  const problems = [];
  visit(document, {
    Pair(_, { key, value }) {
      if (!['bash', 'inlineScript'].includes(key?.value) || !isScalar(value)) return;

      // Azure DevOps replaces ${{ expressions }} and $(Dotted.Macros) before Bash runs.
      // Swap them for same-length words so that line numbers stay correct.
      const script = String(value.value)
        .replace(/\$\{\{.*?\}\}/gs, (match) => match.replace(/[^\n]/g, 'X'))
        .replace(/\$\(\w+(?:\.\w+)+\)/g, (match) => 'X'.repeat(match.length));

      // SC2153 (possible misspelling): variables come from the step's env block
      writeFileSync(scriptPath, script);
      const args = ['--shell=bash', '--severity=info', '--exclude=SC2153', '--format=json', scriptPath];
      const result = spawnSync(shellcheck, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      if (result.error) throw result.error;
      if (result.status > 1) throw new Error(`ShellCheck failed: ${result.stderr}`);

      // Block scalars (|, >) start on the line after the key
      const start = lineOf(value.range[0]) - (value.type.startsWith('BLOCK') ? 0 : 1);
      for (const { line, code, message } of JSON.parse(result.stdout)) {
        problems.push({ line: start + line, message: `${message} [SC${code}]` });
      }
    },
  });
  return problems;
}

// ------------------------------------------------------------
// Main
// ------------------------------------------------------------
const files = process.argv.length > 2 ? process.argv.slice(2) : globSync('src/**/*.{yml,yaml}', { cwd: ROOT }).sort();
if (files.length === 0) throw new Error('No templates found');

const shellcheck = await installShellCheck();
const scriptDirectory = mkdtempSync(join(tmpdir(), 'azure-pipelines-lint-'));
const scriptPath = join(scriptDirectory, 'step.bash');
let count = 0;
try {
  for (const file of files) {
    const text = readFileSync(process.argv.length > 2 ? file : join(ROOT, file), 'utf8');
    const lineCounter = new LineCounter();
    const document = parseDocument(text, { lineCounter });
    const lineOf = (offset) => lineCounter.linePos(offset).line;

    const problems = document.errors.map(({ pos, message }) => ({
      line: lineOf(pos[0]),
      message: message.split('\n')[0],
    }));
    // The other checks need a valid document
    if (problems.length === 0) {
      problems.push(
        ...(await checkSchema(file, text)),
        ...checkParameters(document, text, lineOf),
        ...checkBash(document, lineOf, shellcheck, scriptPath),
      );
    }

    count += problems.length;
    for (const { line, message } of problems.sort((a, b) => a.line - b.line)) console.log(`${file}:${line} ${message}`);
  }
} finally {
  rmSync(scriptDirectory, { recursive: true, force: true });
}

console.log(
  count ? `\n${count} problem(s) in ${files.length} templates` : `${files.length} templates checked, no problems`,
);
process.exitCode = count ? 1 : 0;
