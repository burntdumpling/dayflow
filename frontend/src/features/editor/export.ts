/** Экспорт заметки в файл на стороне клиента. */

export function downloadFile(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (!(node instanceof HTMLElement)) return ''
  const inner = Array.from(node.childNodes).map(inline).join('')
  switch (node.tagName) {
    case 'STRONG': case 'B': return `**${inner}**`
    case 'EM': case 'I': return `*${inner}*`
    case 'S': case 'DEL': return `~~${inner}~~`
    case 'CODE': return `\`${inner}\``
    case 'A': return `[${inner}](${node.getAttribute('href') ?? ''})`
    case 'BR': return '\n'
    default: return inner
  }
}

function block(el: Element, indent = ''): string {
  switch (el.tagName) {
    case 'H1': return `# ${inline(el)}\n\n`
    case 'H2': return `## ${inline(el)}\n\n`
    case 'H3': return `### ${inline(el)}\n\n`
    case 'P': return `${inline(el)}\n\n`
    case 'BLOCKQUOTE': return `${Array.from(el.children).map((c) => block(c).trim()).join('\n').replace(/^/gm, '> ')}\n\n`
    case 'PRE': return `\`\`\`\n${el.textContent ?? ''}\n\`\`\`\n\n`
    case 'HR': return '---\n\n'
    case 'IMG': return `![](${el.getAttribute('src')?.startsWith('data:') ? 'image' : el.getAttribute('src')})\n\n`
    case 'UL': case 'OL': {
      const task = el.getAttribute('data-type') === 'taskList'
      const lines = Array.from(el.children).map((li, i) => {
        const marker = task ? `- [${li.getAttribute('data-checked') === 'true' ? 'x' : ' '}]` : el.tagName === 'OL' ? `${i + 1}.` : '-'
        const body = li.querySelector(':scope > div') ?? li
        const text = Array.from(body.children)
          .map((c) => (c.tagName === 'UL' || c.tagName === 'OL' ? `\n${block(c, `${indent}  `).trimEnd()}` : inline(c)))
          .join('')
        return `${indent}${marker} ${text || inline(body)}`
      })
      return `${lines.join('\n')}\n\n`
    }
    default: return `${inline(el)}\n\n`
  }
}

export function htmlToMarkdown(title: string, html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const body = Array.from(doc.body.children).map((el) => block(el)).join('')
  return `# ${title}\n\n${body}`.trim() + '\n'
}
