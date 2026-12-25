#!/usr/bin/env node
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/paths.mjs';
import {
  labelsIn,
  parseViewerAnswers,
  toGuideEntries,
  viewerAnswerProblems,
} from './lib/viewerAnswers.mjs';

const DIR = 'docs/features';
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

const answers = readdirSync(path.join(ROOT, DIR))
  .filter((name) => name.endsWith('.md') && name !== 'README.md')
  .sort()
  .flatMap((name) => parseViewerAnswers(read(`${DIR}/${name}`), `${DIR}/${name}`));

const problems = viewerAnswerProblems(
  answers,
  labelsIn(JSON.parse(read('src/i18n/locales/en.json')))
);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const out = process.argv[2];
if (out) writeFileSync(out, `${JSON.stringify({ entries: toGuideEntries(answers) }, null, 1)}\n`);
console.log(`${answers.length} viewer answers${out ? ` written to ${out}` : ' are valid'}.`);
