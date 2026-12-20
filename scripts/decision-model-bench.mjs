#!/usr/bin/env node
/**
 * Compares local models on the decision card's real prompt: speed and whether the answer is usable.
 *
 *   npm run package   (the script imports the server's own prompt and parser from the sources via tsx)
 *   npx tsx scripts/decision-model-bench.mjs --repo <dir with the skill and gh access> --issue <n> [--model <id> ...]
 *
 * With no --model it tries every chat model the local server lists. Prints one JSON report.
 */
import { execFileSync } from 'node:child_process';

import {
  decisionModelConfig,
  decisionPrompt,
  parseDecision,
  readDecisionSkill,
} from '../server/src/decisionOptions.ts';
import { sectionsOfIssueBody } from '../server/src/issueBodySections.ts';

const args = process.argv.slice(2);
const all = (flag) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]] : []));
const repo = all('--repo')[0] ?? process.cwd();
const issues = all('--issue');
const { baseUrl } = decisionModelConfig();

let models = all('--model');
if (models.length === 0) {
  const listed = await (await fetch(`${baseUrl}/models`)).json();
  models = listed.data.map((m) => m.id).filter((id) => !/embed/i.test(id));
}

const skill = readDecisionSkill([repo]);
const report = { baseUrl, skillFound: skill !== undefined, runs: [] };

for (const number of issues) {
  const issue = JSON.parse(
    execFileSync('gh', ['issue', 'view', number, '--json', 'number,title,labels,body'], {
      cwd: repo,
      encoding: 'utf8',
    }),
  );
  const sections = sectionsOfIssueBody(issue.body);
  const { system, user } = decisionPrompt(
    {
      number: issue.number,
      title: issue.title,
      labels: issue.labels.map((l) => l.name),
      beforeAfter: sections.beforeAfter,
      doneWhen: sections.doneWhen,
      blockedBy: sections.blockedBy,
      scope: sections.scope,
    },
    skill,
  );
  for (const model of models) {
    const started = Date.now();
    const run = { issue: issue.number, title: issue.title, model };
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(600_000),
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      const data = await response.json();
      run.seconds = Math.round((Date.now() - started) / 100) / 10;
      run.status = response.status;
      run.completionTokens = data.usage?.completion_tokens;
      const reply = data.choices?.[0]?.message?.content ?? '';
      run.decision = parseDecision(reply);
      run.usable = run.decision !== null;
      if (!run.usable) run.rawReply = reply.slice(0, 1500);
    } catch (err) {
      run.seconds = Math.round((Date.now() - started) / 100) / 10;
      run.usable = false;
      run.error = String(err);
    }
    report.runs.push(run);
    console.error(`#${run.issue} ${model}: ${run.seconds}s usable=${run.usable}`);
  }
}
console.log(JSON.stringify(report, null, 2));
