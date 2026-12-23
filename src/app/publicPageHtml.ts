import { homePath, type LanguageCode } from '../i18n/languages.ts';

export interface PublicPage {
  path: string;
  title: string;
  description: string;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function replaceOnce(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern}`);
  return html.replace(pattern, (_, open: string, close: string) => open + value + close);
}

export function publicPageHtml(html: string, page: PublicPage): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  let out = replaceOnce(html, /(<title>)[^<]*(<\/title>)/, title);
  out = replaceOnce(out, /(<meta\s+name="description"\s+content=")[^"]*(")/, description);
  out = replaceOnce(out, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, title);
  return replaceOnce(out, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, description);
}

export function languageHomeHtml(
  html: string,
  home: { code: LanguageCode; title: string; description: string; shell: string }
): string {
  const url = `https://neocomdesk.com${homePath(home.code)}`;
  let out = publicPageHtml(html, { path: home.code, ...home });
  out = replaceOnce(out, /(<html lang=")[^"]*(")/, home.code);
  out = replaceOnce(
    out,
    /(<template id="landing-shell-template">)[\s\S]*?(<\/template>)/,
    home.shell
  );
  out = replaceOnce(out, /("url": )"[^"]*"(,)/, JSON.stringify(url));
  out = replaceOnce(
    out,
    /("description": )"[^"]*"(,)/,
    JSON.stringify(home.description).replace(/</g, '\\u003c')
  );
  return replaceOnce(out, /()(<\/head>)/, `<link rel="canonical" href="${url}" />`);
}
