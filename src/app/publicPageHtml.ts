import type { LanguageCode } from '../i18n/languages.ts';

interface PageText {
  title: string;
  description: string;
}

export interface PublicPage extends PageText {
  path: string;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function replaceOnce(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern}`);
  return html.replace(pattern, (_, open: string, close: string) => open + value + close);
}

export function publicPageHtml(html: string, page: PageText): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  let out = replaceOnce(html, /(<title>)[^<]*(<\/title>)/, title);
  out = replaceOnce(out, /(<meta\s+name="description"\s+content=")[^"]*(")/, description);
  out = replaceOnce(out, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, title);
  return replaceOnce(out, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, description);
}

export function languageHomeHtml(
  html: string,
  home: PageText & { code: LanguageCode; url: string; shell: string }
): string {
  let out = publicPageHtml(html, home);
  out = replaceOnce(out, /(<html lang=")[^"]*(")/, home.code);
  out = replaceOnce(
    out,
    /(<template id="landing-shell-template">)[\s\S]*?(<\/template>)/,
    home.shell
  );
  const jsonLd = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
  const data = {
    ...JSON.parse(jsonLd.exec(out)![2]),
    url: home.url,
    description: home.description,
  };
  out = out.replace(
    jsonLd,
    (_, open, _body, close) => open + JSON.stringify(data).replace(/</g, '\\u003c') + close
  );
  return out.replace('</head>', () => `<link rel="canonical" href="${home.url}" /></head>`);
}
