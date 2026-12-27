// Defer large payloads until their view opens. Failed requests can be retried.
const requests = new Map()
function loadData(path) {
  if (!requests.has(path)) {
    const request = fetch(path, {cache:'no-cache'}).then(response => {
      if (!response.ok) throw Error('无法加载 '+path)
      return response.json()
    }).catch(error => {
      requests.delete(path)
      throw error
    })
    requests.set(path,request)
  }
  return requests.get(path)
}
let navigation = 0
function loadError(error) {
  console.error(error)
  main.innerHTML = '<p>加载失败，请检查网络。</p><button id="retry">重试</button>'
  $('#retry').onclick = render
}

const $ = selector => document.querySelector(selector)
const main = $('#main')
const query = $('#query')
const progress = $('progress')
const categories = {languages:'编程语言', frameworks:'框架与工具', 'cs-fundamentals':'计算机基础', practices:'开发实践', tools:'工具与资源'}
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const url = path => '#' + path.split('/').map(encodeURIComponent).join('/')
const read = key => {
  try { return JSON.parse(localStorage.getItem('seaside.' + key)) } catch { return null }
}
function save(key, value) {
  try { localStorage.setItem('seaside.' + key, JSON.stringify(value)) } catch { /* session only */ }
}
let notes = []
let current = null
let activePath = ''
const favorites = new Set(read('stars') || [])
const positions = read('positions') || {}
const labels = new Map()

function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  $('#theme').textContent = dark ? '☀' : '☾'
  $('#theme').title = dark ? '切换到浅色' : '切换到深色'
}
theme(read('dark') ?? matchMedia('(prefers-color-scheme: dark)').matches)
$('#theme').onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'dark'
  theme(dark)
  save('dark', dark)
}
function menu(open) {
  document.body.classList.toggle('open', open)
  $('#menu').setAttribute('aria-expanded', open)
}
$('#menu').onclick = () => menu(!document.body.classList.contains('open'))
$('#shade').onclick = () => menu(false)
$('#side').onclick = e => { if (e.target.closest('a')) menu(false) }
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') menu(false)
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && e.target !== query && !e.target.isContentEditable) {
    e.preventDefault()
    if (matchMedia('(max-width: 840px)').matches) menu(true)
    query.focus()
    query.select()
  }
})

function directory(prefix, label, depth = 0) {
  const items = notes.filter(n => n.path.startsWith(prefix))
  const subdirs = new Set()
  const links = []
  for (const note of items) {
    const rest = note.path.slice(prefix.length)
    if (rest.includes('/')) subdirs.add(rest.split('/')[0])
    else links.push(`<a href="${url(note.path)}">${esc(note.title)}</a>`)
  }
  return `<details ${items.length && (activePath.startsWith(prefix) || (!depth && items.length <= 4)) ? 'open' : ''}>
    <summary><a href="${url(prefix)}">${esc(label)}</a><small>${items.length}</small></summary>
    <div>${[...subdirs].sort().map(d => directory(prefix + d + '/', d, depth+1)).join('')}${links.join('')}</div>
  </details>`
}
function tag(label, count) {
  return `<a href="#/tag/${encodeURIComponent(label)}">${esc(label)}${count ? ' · '+count : ''}</a>`
}
function sidebar() {
  $('#tree').innerHTML = Object.entries(categories).map(([dir, label]) => directory('/'+dir+'/',label)).join('')
  $('#tags').innerHTML = [...labels].sort((a,b) => b[1]-a[1]).map(([label,count]) => tag(label,count)).join('')
  document.querySelectorAll('#side a').forEach(link => {
    if (decodeURIComponent(link.hash.slice(1)) === activePath) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  })
}
function favoriteButton(n) {
  const on = favorites.has(n.path)
  return `<button class="star" data-path="${esc(n.path)}" aria-pressed="${on}" aria-label="${on?'取消收藏':'收藏'}" title="${on?'取消收藏':'收藏'}">${on?'★':'☆'}</button>`
}
function meta(n) {
  return `<div class="meta">${esc(n.category)} · ${n.updated!==n.date?"更新于 ":""}${esc(n.updated)} · ${n.wordCount.toLocaleString()} 字 · ${n.readingTime} 分钟</div>`
}
function list(items, term = '') {
  return items.map(n => {
    const at = term ? n.text.toLowerCase().indexOf(term) : -1
    const snippet = at < 0 ? esc(n.description) :
      (at > 30 ? '…' : '') + esc(n.text.slice(Math.max(0, at-30),at)) + '<mark>'+esc(n.text.slice(at,at+term.length))+'</mark>'+esc(n.text.slice(at+term.length,at+term.length+54))+'…'
    return `<section class="entry">
      ${n.cover ? `<img class="cover" src="${esc(n.cover)}" loading="lazy" alt="">` : ''}
      ${favoriteButton(n)}
      <h3><a href="${url(n.path)}">${esc(n.title)}</a></h3>
      ${meta(n)}
      <p>${snippet}</p>
      <div class="tags">${n.tags.map(t=>tag(t)).join('')}</div>
    </section>`
  }).join('') || '<p class="empty">这里还没有笔记。</p>'
}
function home() {
  const last = notes.find(n => n.path === read('last'))
  const stats = [[notes.length,'篇笔记'],[labels.size,'个标签'],[notes.reduce((v,n)=>v+n.wordCount,0),'字'],[notes.reduce((v,n)=>v+n.readingTime,0),'分钟阅读']]
  main.innerHTML = `<section class="hero"><small>STTEZ　/　FIELD NOTES</small><h1>海边知识库</h1></section>
    ${$('#badges').innerHTML}
    <div class="stats">${stats.map(([count,unit])=>`<div><b>${count.toLocaleString()}</b> ${unit}</div>`).join('')}</div>
    ${last ? `<a class="resume" href="${url(last.path)}">继续阅读 · ${esc(last.title)}　${Math.round((positions[last.path]||0)*100)}% →</a>` : ''}
    <div class="section-title"><h2>最近更新</h2><a href="#/timeline">时间线 →</a></div>
    ${list(notes)}
    ${$('#writer').innerHTML}`
}
function timeline() {
  let month = ''
  main.innerHTML = '<h1>时间线</h1>' + [...notes].sort((a,b)=>b.date.localeCompare(a.date)).map(n=>{
    const next = n.date.slice(0,7)
    const title = month === next ? '' : '<h2>'+next+'</h2>'
    month = next
    return title + `<a class="moment" href="${url(n.path)}"><time>${n.date.slice(5)}</time>${esc(n.title)}</a>`
  }).join('')
}
async function search() {
  const page = navigation
  try {
    if (notes.some(note=>note.text===undefined)) {
      main.innerHTML='<h1>全文搜索</h1><p>正在加载全文索引…</p>'
      const index = await loadData('data/search.json')
      if (page !== navigation) return
      for (const note of notes) note.text = index[note.path] || ''
    }
  } catch (error) {
    if (page === navigation) loadError(error)
    return
  }
  const term = query.value.trim().toLowerCase()
  const matches = notes.filter(n => [n.title,n.text,n.description,n.category,...n.tags].some(s=>s.toLowerCase().includes(term)))
  main.innerHTML = `<h1>全文搜索</h1><p>“${esc(query.value)}” 找到 ${matches.length} 篇笔记</p>` + list(matches,term)
}
query.oninput = () => {
  if (!query.value && activePath === '/search') location.hash = '/'
  else if (activePath !== '/search') location.hash = '/search'
  else search()
}
query.onkeydown = e => { if (e.key === 'Enter') { menu(false); main.focus() } }

function article(n, id) {
  current = n
  save('last',n.path)
  const i = notes.indexOf(n)
  function neighbor(label, item) {
    return item ? `<a href="${url(item.path)}"><small>${label}</small>${esc(item.title)}</a>` : ''
  }
  main.innerHTML = `<div class="article-layout"><div>
    <a class="back" href="#/">← 全部笔记</a>
    <div class="article-heading">${favoriteButton(n)}<h1>${esc(n.title)}</h1>${meta(n)}
      <div class="tags">${n.tags.map(t=>tag(t)).join('')}</div>
    </div>
    <article>${n.html}</article>
    <nav class="neighbors">${neighbor('上一篇',notes[i-1])}${neighbor('下一篇',notes[i+1]) || '<a href="#/">返回全部笔记 →</a>'}</nav>
  </div><details class="toc" open><summary>文章目录</summary><nav></nav></details></div>`
  const headings = [...document.querySelectorAll('article :is(h2,h3,h4,h5,h6)[id]')]
  $('.toc nav').innerHTML = headings.map(h=>`<a class="${h.localName}" href="${url(n.path)}?id=${encodeURIComponent(h.id)}">${esc(h.textContent)}</a>`).join('')
  $('.toc').hidden = !headings.length
  if (matchMedia('(max-width:1100px)').matches) $('.toc').open = false
  document.querySelectorAll('article pre > code').forEach(code => {
    const bar = document.createElement('div')
    bar.className = 'codebar'
    bar.textContent = code.className.replace('language-', '') || 'text'
    const button = document.createElement('button')
    button.textContent = '复制'
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.textContent)
        button.textContent = '已复制'
      } catch {
        const range = document.createRange()
        range.selectNodeContents(code)
        getSelection().removeAllRanges()
        getSelection().addRange(range)
        button.textContent = '已选中，请手动复制'
      }
      setTimeout(()=>button.textContent='复制',1800)
    }
    bar.append(button)
    code.parentElement.before(bar)
  })
  const saved = positions[n.path] || 0
  const restore = () => {
    if (current !== n) return
    if (id) document.getElementById(id)?.scrollIntoView()
    else scrollTo(0, saved * Math.max(0, document.documentElement.scrollHeight-innerHeight))
    track()
  }
  const pending = [...document.querySelectorAll('article img')].filter(img=>!img.complete && img.loading !== 'lazy')
  if (pending.length && (saved || id)) {
    Promise.allSettled(pending.map(img=>img.decode())).then(restore)
  } else restore()
}
let saveTimer
function track() {
  if (!current) return
  const height = document.documentElement.scrollHeight - innerHeight
  progress.value = height <= 0 ? 1 : scrollY / height
  positions[current.path] = progress.value
  clearTimeout(saveTimer)
  saveTimer = setTimeout(()=>save('positions',positions),200)
  const links = [...document.querySelectorAll('.toc a')]
  let active
  for (const link of links) {
    const target = document.getElementById(decodeURIComponent(link.hash.split('?id=')[1]))
    if (target && target.getBoundingClientRect().top <= 110) active = link
  }
  links.forEach(link=>link.classList.toggle('selected', link === active))
}
window.addEventListener('scroll',track,{passive:true})
window.addEventListener('pagehide',()=>save('positions',positions))
main.onclick = e => {
  const button = e.target.closest('button.star')
  if (!button) return
  const path = button.dataset.path
  if (favorites.has(path)) favorites.delete(path)
  else favorites.add(path)
  save('stars',[...favorites])
  if (activePath === '/favorites') render()
  else button.outerHTML = favoriteButton(notes.find(n=>n.path===path))
}
async function render() {
  const page = ++navigation
  const [raw, params] = location.hash.slice(1).split('?')
  try { activePath = decodeURIComponent(raw || '/') } catch { activePath = '/' }
  const id = new URLSearchParams(params).get('id')
  if (activePath !== '/search') query.value = ''
  if (current?.path === activePath && id && document.getElementById(id)) {
    document.getElementById(id).scrollIntoView()
    return
  }
  current = null
  progress.hidden = true
  scrollTo(0,0)
  sidebar()
  const n = notes.find(note=>note.path===activePath)
  if (n) {
    if (n.html === undefined) {
      main.textContent='正在打开文章…'
      try {
        const data = await loadData(n.bodyUrl)
        if (page !== navigation) return
        n.html = data.html
      } catch (error) {
        if (page === navigation) loadError(error)
        return
      }
    }
    progress.hidden = false
    article(n,id)
  } else if (activePath === '/') home()
  else if (activePath === '/timeline') timeline()
  else if (activePath === '/search') search()
  else if (activePath === '/favorites') {
    main.innerHTML = '<h1>我的收藏</h1><p>收藏保存在当前浏览器里。</p>'+list(notes.filter(n=>favorites.has(n.path)))
  } else if (activePath === '/graph') {
    main.innerHTML = '<h1>知识图谱</h1><p>选择标签查看相关笔记，点击笔记开始阅读。</p><div id="graph"></div>'
    try {
      const [{renderGraph}, links] = await Promise.all([import('./graph.js'),loadData('data/graph.json')])
      if (page !== navigation) return
      renderGraph($('#graph'),notes.map(n=>({...n,links:links[n.path] || []})))
    } catch (error) {
      if (page === navigation) loadError(error)
      return
    }
  } else if (activePath.startsWith('/tag/')) {
    const label = activePath.slice(5)
    main.innerHTML = '<h1># '+esc(label)+'</h1>'+list(notes.filter(n=>n.tags.includes(label)))
  } else if (activePath.endsWith('/') && Object.hasOwn(categories,activePath.split('/')[1])) {
    const [,dir,...sub] = activePath.split('/')
    main.innerHTML = '<h1>'+esc([categories[dir],...sub.filter(Boolean)].join(' / '))+'</h1>'+list(notes.filter(n=>n.path.startsWith(activePath)))
  } else {
    main.innerHTML = '<h1>没有找到这篇笔记</h1><a href="#/">返回全部笔记 →</a>'
  }
  document.title = main.querySelector('h1').textContent+' · STTEZ'
}
history.scrollRestoration = 'manual'
async function start() {
  const response = await fetch('data/articles.json',{cache:'no-cache'})
  if (!response.ok) throw new Error('索引加载失败')
  notes = await response.json()
  notes.sort((a,b)=>b.updated.localeCompare(a.updated))
  notes.forEach(n=>n.tags.forEach(t=>labels.set(t,1+(labels.get(t)||0))))
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#/search') menu(false)
    render()
  })
  render()
}
start().catch(error=>{
  console.error(error)
  main.innerHTML = '<p>暂时无法打开笔记，请刷新重试。</p><a href="./">返回海边小站</a>'
})
