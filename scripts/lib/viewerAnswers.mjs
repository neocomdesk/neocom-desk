export const SECTION = '## What viewers ask';
export const SITE = 'https://neocomdesk.com';
const MAX_WORDS = 62;
const FIELDS = {
  'Answer id': 'id',
  Page: 'page',
  Login: 'login',
  'Also asked as': 'ask',
  Why: 'why',
};

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const plain = (text) => text.replace(/\*\*(.+?)\*\*/g, '$1');
const boldNames = (text) => [...text.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1]);

function sectionOf(markdown) {
  const start = markdown.search(/^## What viewers ask$/m);
  if (start < 0) return '';
  const body = markdown.slice(start + SECTION.length);
  const end = body.search(/^## /m);
  return end < 0 ? body : body.slice(0, end);
}

export function parseViewerAnswers(markdown, file) {
  return sectionOf(markdown)
    .split(/^### /m)
    .slice(1)
    .map((block) => {
      const [heading, ...rest] = block.split('\n');
      const [prose, ...bullets] = rest.join('\n').split(/^- /m);
      const fields = {};
      const unknown = [];
      for (const bullet of bullets) {
        const [, name, value] = /^([^:]+):\s*([\s\S]*)$/.exec(bullet) ?? [];
        if (FIELDS[name]) fields[FIELDS[name]] = oneLine(value).replace(/^`(.*)`$/, '$1');
        else unknown.push(oneLine(bullet));
      }
      return {
        ...fields,
        unknown,
        file,
        question: heading.trim(),
        answer: oneLine(prose),
        ask: (fields.ask ?? '')
          .split(',')
          .map((phrase) => phrase.trim())
          .filter(Boolean),
      };
    });
}

export function viewerAnswerProblems(answers, labels) {
  const problems = [];
  const seen = new Set();
  for (const a of answers) {
    const report = (text) => problems.push(`${a.file}: "${a.question}" ${text}`);
    if (!a.id) report('has no Answer id');
    else if (seen.has(a.id)) report(`repeats the answer id ${a.id}`);
    seen.add(a.id);
    if (!a.answer) report('has no answer');
    if (!a.page?.startsWith('/')) report('needs a Page that starts with /');
    if (!['needed', 'not needed'].includes(a.login)) report('needs Login: needed or not needed');
    if (!a.ask.length) report('needs an "Also asked as" list');
    for (const bullet of a.unknown) report(`has a line that is not a known field: ${bullet}`);
    const words = plain(a.answer).split(' ').length;
    if (words > MAX_WORDS) report(`is ${words} words; the most is ${MAX_WORDS}`);
    for (const name of boldNames(`${a.answer} ${a.why ?? ''}`)) {
      if (!labels.has(name)) report(`names **${name}**, which is not text in the app`);
    }
  }
  return problems;
}

export function toGuideEntries(answers) {
  return answers.map(({ id, question, answer, page, login, ask, why }) => ({
    id,
    question,
    answer: plain(answer),
    url: `${SITE}${page}`,
    opens_logged_out: login === 'not needed',
    ask,
    ...(why && { why: plain(why) }),
  }));
}

export function labelsIn(locale) {
  if (typeof locale === 'string') return new Set([locale]);
  return new Set(Object.values(locale).flatMap((value) => [...labelsIn(value)]));
}
