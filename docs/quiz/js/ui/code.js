/* Code has to be read whole on a phone. Every source line becomes a block, so a long line
 * folds under itself with a hanging indent instead of leaving the screen. */
export function foldCode(root) {
  for (const code of root.querySelectorAll('pre > code')) {
    const lines = [newLine()];
    const texts = [];
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);

    for (const text of texts) {
      text.data.split('\n').forEach((part, i) => {
        if (i) lines.push(newLine());
        const line = lines.at(-1);
        if (!line.textContent) {
          const indent = part.length - part.trimStart().length;
          part = part.slice(indent);
          line.style.setProperty('--indent', Number(line.style.getPropertyValue('--indent')) + indent);
        }
        if (part) line.append(withParents(text, part, code));
      });
    }
    code.replaceChildren(...lines);
  }
}

function newLine() {
  const line = document.createElement('span');
  line.className = 'code-line';
  line.style.setProperty('--indent', 0);
  return line;
}

/* a long call may fold after its opening bracket */
function withParents(text, part, code) {
  let node = document.createDocumentFragment();
  part.split(/(?<=\((?!\)))/).forEach((piece, i) => node.append(...(i ? [document.createElement('wbr'), piece] : [piece])));
  for (let parent = text.parentNode; parent !== code; parent = parent.parentNode) {
    const copy = parent.cloneNode(false);
    copy.append(node);
    node = copy;
  }
  return node;
}
