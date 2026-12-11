// Il testo delle notizie è HTML (contentEditable). Prima di reinserirlo da una
// bozza, un file o un link si tengono solo righe, grassetti e colori.
const ALLOWED = new Set(['DIV', 'P', 'BR', 'SPAN', 'B', 'I', 'U', 'STRONG', 'EM', 'FONT']);
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,20})$/i;
const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE', 'SVG', 'MATH']);

export function sanitizeHtml(html) {
  if (!html) return '';
  const source = new DOMParser().parseFromString(String(html), 'text/html');
  const target = document.createElement('div');

  const copy = (from, to) => {
    from.childNodes.forEach(node => {
      if (node.nodeType === 3) {
        to.appendChild(document.createTextNode(node.nodeValue));
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toUpperCase();
      if (DROP_WITH_CONTENT.has(tag)) return;
      if (!ALLOWED.has(tag)) { copy(node, to); return; }
      const element = document.createElement(tag);
      const color = node.style?.color;
      if (color && COLOR.test(color)) element.style.color = color;
      const attribute = node.getAttribute('color');
      if (tag === 'FONT' && attribute && COLOR.test(attribute)) element.setAttribute('color', attribute);
      copy(node, element);
      to.appendChild(element);
    });
  };

  copy(source.body, target);
  return target.innerHTML;
}
