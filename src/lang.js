export function setMixedLanguageText(element, text) {
  if (!element) return;
  const value = String(text);
  element.replaceChildren();
  const han = /[\u3400-\u9fff]+/g;
  let lastIndex = 0;
  for (const match of value.matchAll(han)) {
    if (match.index > lastIndex) element.append(document.createTextNode(value.slice(lastIndex, match.index)));
    const span = document.createElement('span');
    span.lang = 'zh-Hans';
    span.textContent = match[0];
    element.append(span);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < value.length) element.append(document.createTextNode(value.slice(lastIndex)));
}
