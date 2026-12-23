const CODE = /(`+)(?:(?!\n\s*\n)[\s\S])*?\1/g;
const IMAGE = /<img\s[^>]*?\bsrc=["']([^"']+)["'][^>]*>|!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g;

export function bodyImages(body) {
  return [...body.replace(CODE, '').matchAll(IMAGE)].map((match) => match[1] ?? match[2]);
}

export function brokenImages(sent, stored) {
  const kept = new Set(bodyImages(stored));
  return [...new Set(bodyImages(sent))].filter((url) => !kept.has(url));
}
