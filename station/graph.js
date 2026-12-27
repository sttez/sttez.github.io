function svgElement(name, attributes = {}, content = '') {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value)
  }
  element.textContent = content
  return element
}

export function renderGraph(container, articles) {
  container.classList.add('station-graph')
  container.replaceChildren()
  if (!articles.length) {
    container.textContent = '收录笔记后，标签和笔记之间的联系会出现在这里。'
    return
  }

  const tags = [...new Set(articles.flatMap(article => article.tags || []))]
  const diagram = svgElement('svg', { 'aria-label': '笔记关系图谱' })
  const status = document.createElement('div')
  status.className = 'graph-status'
  status.setAttribute('aria-live', 'polite')
  container.append(diagram, status)

  let selected
  let nodes = []
  let edges = []

  function focus(tag) {
    selected = tag
    const matches = articles.filter(article => !tag || article.tags?.includes(tag))
    status.textContent = tag
      ? '#' + tag + ' · ' + matches.length + ' 篇笔记 · 再次点击标签取消聚焦'
      : articles.length + ' 篇笔记 · ' + tags.length + ' 个标签' + (tags.length ? ' · 点击标签聚焦' : '')
    for (const node of nodes) {
      const active = node.article ? matches.includes(node.article) : node.tag === tag
      node.element.classList.toggle('dim', Boolean(tag) && !active)
      if (!node.article) node.element.setAttribute('aria-pressed', active)
    }
    for (const edge of edges) {
      edge.element.classList.toggle('dim', Boolean(tag) && edge.tag !== tag)
    }
  }

  function draw(width) {
    diagram.replaceChildren()
    nodes = []
    edges = []
    const columns = Math.max(1, Math.floor(width / 208))
    const tagColumns = Math.max(1, Math.floor(width / 142))
    const single = articles.length === 1
    const topCount = single ? Math.ceil(tags.length / 2) : tags.length
    const topRows = Math.ceil(topCount / tagColumns)
    const bottomRows = Math.ceil((tags.length - topCount) / tagColumns)
    const noteRows = Math.ceil(articles.length / columns)
    const noteTop = 24 + topRows * 58 + (topRows ? 36 : 0)
    const noteEnd = noteTop + noteRows * 104
    const height = noteEnd + bottomRows * 58 + (bottomRows ? 36 : 0) + 14
    diagram.setAttribute('viewBox', '0 0 ' + width + ' ' + height)

    function position(index, count, perRow, start, step) {
      const row = Math.floor(index / perRow)
      const size = Math.min(perRow, count - row * perRow)
      return { x: width * (index % perRow + 0.5) / size, y: start + row * step }
    }

    const notes = articles.map((article, index) => ({
      ...position(index, articles.length, columns, noteTop + 42, 104),
      article
    }))
    const labels = tags.map((tag, index) => ({
      ...(index < topCount
        ? position(index, topCount, tagColumns, 49, 58)
        : position(index - topCount, tags.length - topCount, tagColumns, noteEnd + 55, 58)),
      tag
    }))

    function connect(from, to, type) {
      const middle = (from.y + to.y) / 2
      const path = from.y === to.y
        ? 'M' + from.x + ' ' + from.y + ' Q' + (from.x + to.x) / 2 + ' ' + (from.y - 112) + ' ' + to.x + ' ' + to.y
        : 'M' + from.x + ' ' + from.y + ' C' + from.x + ' ' + middle + ' ' + to.x + ' ' + middle + ' ' + to.x + ' ' + to.y
      const element = svgElement('path', { d: path, class: type })
      diagram.append(element)
      edges.push({ element, tag: from.tag })
    }

    const byPath = new Map(notes.map(note => [note.article.path, note]))
    const categories = new Map()
    for (const note of notes) {
      const { category, links = [] } = note.article
      if (categories.has(category)) connect(categories.get(category), note, 'category')
      if (category) categories.set(category, note)
      for (const link of links) {
        const target = byPath.get(link)
        if (target && target !== note) connect(note, target, 'reference')
      }
      for (const label of labels) {
        if (note.article.tags?.includes(label.tag)) connect(label, note, 'tag-line')
      }
    }

    for (const node of [...notes, ...labels]) {
      const { article, tag, x, y } = node
      const name = article ? article.title : '#' + tag
      const boxWidth = article ? Math.min(single ? 310 : 194, width - 16) : Math.min(128, width - 16)
      const boxHeight = article ? 78 : 42
      const element = svgElement(article ? 'a' : 'g', {
        transform: 'translate(' + x + ' ' + y + ')',
        class: article ? 'note' : 'tag',
        'aria-label': name
      })
      if (article) {
        element.setAttribute('href', '#' + article.path)
      } else {
        element.setAttribute('role', 'button')
        element.setAttribute('tabindex', '0')
        element.onclick = () => focus(selected === tag ? undefined : tag)
        element.onkeydown = event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            element.onclick()
          }
        }
      }
      element.append(
        svgElement('title', {}, name),
        svgElement('rect', { x: -boxWidth / 2, y: -boxHeight / 2, width: boxWidth, height: boxHeight, rx: article ? 15 : 21 })
      )
      if (article) element.append(svgElement('text', { y: -13, class: 'category-name' }, article.category || '笔记'))
      const title = svgElement('text', { y: article ? 12 : 0 }, name)
      element.append(title)
      diagram.append(element)
      const characters = [...name]
      while (title.getComputedTextLength() > boxWidth - 24 && characters.length > 1) {
        characters.pop()
        title.textContent = characters.join('') + '…'
      }
      nodes.push({ ...node, element })
    }
    focus(selected)
  }

  let previousWidth
  const observer = new ResizeObserver(([entry]) => {
    if (!diagram.isConnected) return observer.disconnect()
    const width = Math.floor(entry.contentRect.width)
    if (width > 0 && width !== previousWidth) {
      previousWidth = width
      draw(width)
    }
  })
  observer.observe(container)
}
