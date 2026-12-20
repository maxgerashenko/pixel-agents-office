/**
 * Reads the sections of a prototypeRAG issue body (the layout of its issue template and
 * scripts/issue_lint.py): `## Name` headings first, then the old `**Name:** value` line.
 */

export interface IssueBodySections {
  beforeAfter: string;
  doneWhen: string;
  blockedBy: string;
  decisionNeeded: string;
  scope: string;
  verify: string;
}

export interface DecisionOption {
  label: string;
  recommended: boolean;
  ticked: boolean;
}

export interface DecisionQuestion {
  question: string;
  options: DecisionOption[];
}

/** The decision section's headings: the current one first, the old one still read. */
const DECISION_SECTION_NAMES = ['Open questions', 'Decision needed'];

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** The text of one section ('' when absent): the `## Name` block, else the `**Name:**` line. */
function readSection(body: string, name: string): string {
  const escaped = escapeForRegExp(name);
  const heading = new RegExp(
    `^## ${escaped}[ \\t]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`,
    'im',
  ).exec(body);
  if (heading) return heading[1].trim();
  const line = new RegExp(`^\\*\\*${escaped}:\\*\\*[ \\t]*(.*)$`, 'im').exec(body);
  return line ? line[1].trim() : '';
}

/** Pure: the six sections the card shows; '' for a missing section or a missing body. */
export function sectionsOfIssueBody(body: string | undefined | null): IssueBodySections {
  const text = body ?? '';
  return {
    beforeAfter: readSection(text, 'Before / After'),
    doneWhen: readSection(text, 'Done when'),
    blockedBy: readSection(text, 'Blocked by'),
    decisionNeeded:
      DECISION_SECTION_NAMES.map((name) => readSection(text, name)).find(Boolean) ?? '',
    scope: readSection(text, 'Scope'),
    verify: readSection(text, 'Verify'),
  };
}

/** Pure: the questions of a `## Open questions` (or old `## Decision needed`) section, same rules as scripts/decision_tick.py. */
export function decisionsOfSection(sectionText: string): DecisionQuestion[] {
  const questions: DecisionQuestion[] = [];
  for (const rawLine of sectionText.split('\n')) {
    const line = rawLine.trim();
    const bold = /^\*\*(.+?)\*\*$/.exec(line);
    const box = /^- \[([ xX])\][ \t]*(.*)$/.exec(line);
    if (bold) questions.push({ question: bold[1], options: [] });
    else if (box && questions.length > 0) {
      questions[questions.length - 1].options.push({
        label: box[2],
        recommended: /recommended/i.test(box[2]),
        ticked: box[1] !== ' ',
      });
    }
  }
  return questions.filter((question) => question.options.length > 0);
}

/**
 * Pure: the body with option `optionIndex` of question `questionIndex` ticked and that
 * question's other boxes unticked (same question numbering as `decisionsOfSection`).
 * null when the body has no decision section or the indexes do not exist.
 */
export function tickDecisionOption(
  body: string,
  questionIndex: number,
  optionIndex: number,
): string | null {
  const names = DECISION_SECTION_NAMES.map(escapeForRegExp).join('|');
  const sectionNames = new RegExp(`^## (?:${names})[ \\t]*$`, 'im');
  const wanted = DECISION_SECTION_NAMES.find((name) => readSection(body, name));
  const heading = wanted
    ? new RegExp(`^## ${escapeForRegExp(wanted)}[ \\t]*$`, 'im').exec(body)
    : sectionNames.exec(body);
  if (!heading) return null;
  const lines = body.split('\n');
  let line = body.slice(0, heading.index).split('\n').length; // first line after the heading
  const questions: number[][] = [];
  for (; line < lines.length && !/^## /.test(lines[line]); line++) {
    const text = lines[line].trim();
    if (/^\*\*(.+?)\*\*$/.test(text)) questions.push([]);
    else if (/^- \[[ xX]\]/.test(text) && questions.length > 0)
      questions[questions.length - 1].push(line);
  }
  const boxes = questions.filter((question) => question.length > 0)[questionIndex];
  if (!boxes || optionIndex < 0 || optionIndex >= boxes.length) return null;
  boxes.forEach((lineIndex, index) => {
    lines[lineIndex] = lines[lineIndex].replace(
      /^(\s*- )\[[ xX]\]/,
      index === optionIndex ? '$1[x]' : '$1[ ]',
    );
  });
  return lines.join('\n');
}

/** One line of plain text: no line breaks, no bold markers, single spaces. */
function oneLine(text: string): string {
  return text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Pure: the body with a new answered question in its decision section: `question` in bold, one
 * box per option, `chosenIndex` ticked. The section is created when the issue has none; a bare
 * `none` is replaced; hidden marker lines and questions already there are kept. When a question
 * with the same text is already there, its box is ticked instead of adding it twice. null when
 * the indexes or texts are unusable.
 */
export function withAnsweredQuestion(
  body: string,
  question: string,
  options: string[],
  chosenIndex: number,
): string | null {
  const title = oneLine(question);
  const lines = options.map(oneLine);
  if (!title || lines.length < 2 || lines.some((line) => !line)) return null;
  if (!Number.isInteger(chosenIndex) || chosenIndex < 0 || chosenIndex >= lines.length) return null;
  const block = [
    `**${title}**`,
    ...lines.map((line, index) => `- [${index === chosenIndex ? 'x' : ' '}] ${line}`),
  ].join('\n');

  const names = DECISION_SECTION_NAMES.map(escapeForRegExp).join('|');
  const section = new RegExp(
    `^(## (?:${names})[ \\t]*\\n)([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`,
    'im',
  ).exec(body);
  if (!section) return `${body.trimEnd()}\n\n## ${DECISION_SECTION_NAMES[0]}\n${block}\n`;

  const existing = decisionsOfSection(section[2]);
  const sameQuestion = existing.findIndex((q) => q.question === title);
  if (sameQuestion >= 0 && existing[sameQuestion].options.length === lines.length)
    return tickDecisionOption(body, sameQuestion, chosenIndex);

  const kept = section[2]
    .split('\n')
    .filter((line) => existing.length > 0 || /^<!--.*-->$/.test(line.trim()))
    .join('\n')
    .trim();
  const content = kept ? `${kept}\n\n${block}` : block;
  const after = body.slice(section.index + section[0].length);
  return `${body.slice(0, section.index)}${section[1]}${content}\n${after ? `\n${after}` : ''}`;
}
