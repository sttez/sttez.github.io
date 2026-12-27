const get = id => document.getElementById(id)
const body = get('body')
const preview = get('preview')
const auth = get('auth')
let unsafeContent = false
const fields = ['title','category','slug','tags','body']
const md = window.markdownit('commonmark', {html:true}).enable(['table','strikethrough'])
const repo = 'sttez/sttez.github.io'
const apiRoot = 'https://api.github.com/repos/' + repo
const media = new Map()
const tags = new Set()
let token = ''
let publishing = false
let published = false
let noticeTimeout
let database
let draftTimer
let autoName = 'note-' + crypto.randomUUID().slice(0,8)

function message(text, persist=false, link='') {
  const box = get('notice')
  clearTimeout(noticeTimeout)
  box.textContent = text
  if (link) {
    const a = document.createElement('a')
    a.href = link
    a.textContent = ' 查看部署 ↗'
    a.target = '_blank'
    a.rel = 'noopener'
    const dismiss = document.createElement('button')
    dismiss.textContent='×'
    dismiss.onclick=()=>box.hidden=true
    box.append(a,dismiss)
  }
  box.hidden = false
  if (!persist) noticeTimeout = setTimeout(()=>box.hidden=true,4800)
}
function theme(dark) {
  document.documentElement.dataset.theme = dark?'dark':'light'
  get('theme').textContent = dark?'☀':'☾'
}
try { theme(JSON.parse(localStorage.getItem('seaside.dark')) ?? matchMedia('(prefers-color-scheme: dark)').matches) } catch { theme(false) }
get('theme').onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'dark'
  theme(dark)
  try {localStorage.setItem('seaside.dark',JSON.stringify(dark))} catch {}
}
const narrow = matchMedia('(max-width:760px)')
const compact = matchMedia('(max-width:1060px)')
function view(mode) {
  get('panes').dataset.view = mode
  document.querySelectorAll('.switch [data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===mode))
}
view(narrow.matches?'write':'both')
narrow.onchange = () => view(narrow.matches?'write':'both')
document.querySelectorAll('.switch [data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view))
function tips(show) {
  get('tips').hidden = !show
  get('showTips').setAttribute('aria-expanded',show)
}
tips(!compact.matches)
compact.onchange = () => tips(!compact.matches)
get('showTips').onclick = () => tips(get('tips').hidden)
get('hideTips').onclick = () => tips(false)
window.addEventListener('keydown', e=>{ if (e.key==='Escape' && !auth.open) tips(false) })

// Store only article fields and local image files. The access token never enters the draft.
function draftStore() {
  if (!database) database = new Promise((resolve,reject)=>{
    const req = indexedDB.open('sttez-writer',1)
    req.onupgradeneeded = () => req.result.createObjectStore('drafts')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return database
}
async function persist() {
  clearTimeout(draftTimer)
  try {
    const db = await draftStore()
    const tx = db.transaction('drafts','readwrite')
    const store = tx.objectStore('drafts')
    if (published) store.delete('current')
    else store.put({
      values:fields.map(id=>get(id).value), tags:[...tags],autoName,
      files:[...media].filter(([path])=>body.value.includes(path)).map(([path,item])=>[path,item.file])
    },'current')
    await new Promise((resolve,reject)=>{
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    if (!published) get('saved').textContent='草稿已存本机'
    return true
  } catch {
    get('saved').textContent='未保存'
    message('本地存储不可用，请及时导出文章。')
    return false
  }
}
get('back').onclick = async event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (publishing) return message('正在发布，请在提交完成后返回。')
  if (!published && (tags.size || fields.some(id=>id!=='category' && get(id).value))) {
    if (!await persist() && !confirm('草稿保存失败，仍要离开编辑器吗？')) return
  }
  const fromSite = document.referrer && new URL(document.referrer).origin === location.origin
  if (fromSite && history.length > 1) history.back()
  else location.replace(get('back').href)
}
async function restore() {
  try {
    const db = await draftStore()
    const req = db.transaction('drafts').objectStore('drafts').get('current')
    req.onsuccess = () => {
      const d = req.result
      if (!d || fields.some(id=>id!=='category' && get(id).value)) return
      d.values.forEach((v,i)=>get(fields[i]).value=v)
      d.tags.forEach(t=>tags.add(t))
      autoName=d.autoName
      for (const [path,file] of d.files) media.set(path,{file,url:URL.createObjectURL(file)})
      drawTags()
      render()
      get('saved').textContent='已恢复本地草稿'
    }
  } catch { message('当前浏览器无法保存本地草稿。') }
}
function changed() {
  published=false
  get('saved').textContent='正在保存…'
  get('notice').hidden=true
  clearTimeout(draftTimer)
  draftTimer=setTimeout(persist,380)
  render()
}
document.addEventListener('visibilitychange',()=>{ if (document.hidden && !published) persist() })
window.addEventListener('pagehide',()=>{ if (!published) persist() })
fields.forEach(id=>get(id).addEventListener('input',changed))

function drawTags() {
  get('chips').replaceChildren()
  for (const tag of tags) {
    const b=document.createElement('button')
    b.textContent='# '+tag+' ×'
    b.onclick=()=>{tags.delete(tag);drawTags();changed()}
    get('chips').append(b)
  }
}
function addTags() {
  if (!get('tags').value.trim()) return
  get('tags').value.split(/[,，]/).map(t=>t.trim()).filter(Boolean).forEach(t=>tags.add(t))
  get('tags').value=''
  drawTags()
  changed()
}
get('tags').onkeydown=e=>{if (!e.isComposing && ['Enter',',','，'].includes(e.key)) {e.preventDefault();addTags()}}
get('tags').onchange=addTags
fetch('data/articles.json',{cache:'no-cache'}).then(r=>r.json()).then(notes=>{
  for (const t of new Set(notes.flatMap(n=>n.tags))) get('existing').append(new Option(t,t))
}).catch(()=>{})

function activeImages() {
  return [...media].filter(([path])=>body.value.includes(path))
}
function showUploads() {
  const images=activeImages()
  const ready=images.filter(([,m])=>m.sha).length
  get('uploads').textContent = images.length ? (token ? '图片 '+ready+'/'+images.length+' 已上传' : images.length+' 张图片待上传') : ''
}
function render() {
  const content = body.value.trim()
  const fragment = DOMPurify.sanitize(md.render(content), {
    ALLOWED_TAGS:'p br hr h1 h2 h3 h4 h5 h6 ol ul li pre code blockquote em i b strong del s sup sub kbd img video source audio a details summary table thead tbody tr th td div span mark figure figcaption'.split(' '),
    ALLOWED_ATTR:'href src alt title controls preload poster type open start colspan rowspan'.split(' '),
    ALLOW_DATA_ATTR:false, RETURN_DOM_FRAGMENT:true
  })
  unsafeContent = DOMPurify.removed.some(({element,attribute}) =>
    (element && /^(SCRIPT|IFRAME|OBJECT|EMBED|STYLE|FORM|BASE|LINK|META|SVG|MATH)$/i.test(element.nodeName)) ||
    (attribute && /^(on|style$|srcdoc$|href$|src$)/i.test(attribute.name)))
  const h1 = fragment.querySelector('h1')
  const title = get('title').value.trim() || h1?.textContent
  h1?.remove()
  for (const image of fragment.querySelectorAll('img')) {
    const local=media.get(image.getAttribute('src'))
    if (local) image.src=local.url
  }
  const heading=document.createElement('h1')
  heading.textContent=title || '实时预览'
  const help=document.createElement('p')
  help.className='placeholder'
  help.textContent='输入正文或点击写作提示，即可在这里查看效果。'
  preview.replaceChildren(heading,content?fragment:help)
  get('count').textContent=(content.match(/[\u3400-\u9fff]|[\w]+/g)||[]).length+' 字'
  showUploads()
}
preview.onclick=e=>{if (e.target.closest('a')) e.preventDefault()}
function insert(example,placeholder='',block=false) {
  if (publishing) return
  if (get('panes').dataset.view==='read') view('write')
  if (compact.matches) tips(false)
  body.focus()
  const start=body.selectionStart
  const selected=body.value.slice(start,body.selectionEnd)
  const prefix=block && start && !body.value.slice(0,start).endsWith('\n\n')?'\n\n':''
  const text=placeholder && selected?example.replace(placeholder,()=>selected):example
  body.setRangeText(prefix+text+(block?'\n\n':''),start,body.selectionEnd,'end')
  if (placeholder && !selected && text.includes(placeholder)) {
    const offset=start+prefix.length+text.indexOf(placeholder)
    body.setSelectionRange(offset,offset+placeholder.length)
  }
  changed()
}
const snippets=[
  ['二级标题','## 小节标题','小节标题','标题会自动进入文章目录。','H2'],
  ['加粗','**重点内容**','重点内容','','B'],
  ['引用','> 一句话说明原因','一句话说明原因','','❞'],
  ['链接','[链接文字](https://example.com)','链接文字','站内文章可写相对路径，如 writing-guide.md。','链接'],
  ['图片','![图片说明](/station/sunset.png)','图片说明','粘贴、拖入或点击工具栏中的「图片」上传。'],
  ['视频直链','<video controls preload="none" src="https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"></video>','','替换 src 中的 MP4 地址。分享页请用普通链接。','视频'],
  ['代码块','```python\nprint("Hello")\n```','print("Hello")','把 python 换成 js、sh 等语言。','</>'],
  ['行内代码','`变量名`','变量名'],
  ['列表','- 第一点\n- 第二点','第一点'],
  ['表格','| 项目 | 结果 |\n| --- | --- |\n| 测试 | 通过 |','项目'],
  ['折叠内容','<details>\n<summary>展开查看</summary>\n\n补充说明\n\n</details>','补充说明'],
  ['分隔线','---']
]
function tool(label,title,action) {
  const button=document.createElement('button')
  button.textContent=label
  button.title=title
  button.onclick=action
  get('tools').append(button)
}
for (const [label,text,part,hint,shortcut] of snippets) {
  const button=document.createElement('button')
  button.textContent=label
  const code=document.createElement('code')
  code.textContent=label==='视频直链'?'<video controls src="视频地址"></video>':text
  button.append(code)
  if (hint) {
    const help=document.createElement('small')
    help.textContent=hint
    button.append(help)
  }
  button.onclick=()=>insert(text,part,!['行内代码','加粗','链接'].includes(label))
  get('snippets').append(button)
  if (shortcut) tool(shortcut,label,button.onclick)
  if (label==='图片') tool('图片','选择图片',()=>get('file').click())
}

async function api(path, data, method=data?'POST':'GET') {
  if (!token) throw Error('请先连接 GitHub。')
  let response
  try {
    response=await fetch(apiRoot+path,{
      method,redirect:'error',cache:'no-store',credentials:'omit',
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
      body:data?JSON.stringify(data):undefined,
      signal:AbortSignal.timeout(60000)
    })
  } catch { throw Error('无法确认 GitHub 响应，请检查网络和仓库提交记录后重试。') }
  if (!response.ok) {
    const reasons={401:'令牌无效或已过期，请重新连接。',403:'请检查令牌的 Contents 写入权限和 API 额度。',404:'仓库或分支不可访问，请检查仓库授权。',409:'仓库有新变更，请重试。',422:'提交被拒绝，请检查分支规则或刷新后重试。'}
    throw Error('GitHub '+response.status+' · '+(reasons[response.status]||'请求失败，请稍后重试。'))
  }
  return response.json()
}
function upload(item) {
  if (item.pending) return item.pending
  item.pending=(async()=>{
    const bytes=new Uint8Array(await item.file.arrayBuffer())
    let raw=''
    for (let i=0;i<bytes.length;i+=16384) raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
    const blob=await api('/git/blobs',{content:btoa(raw),encoding:'base64'})
    item.sha=blob.sha
    showUploads()
    return blob.sha
  })().finally(()=>{item.pending=null})
  return item.pending
}
function enqueue(files) {
  if (publishing) return
  const formats={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp','image/avif':'avif'}
  for (const file of files) {
    const ext=formats[file.type]
    if (!ext || !file.size || file.size>8*1024*1024) {
      message('请选择 8 MB 以内的 PNG、JPG、GIF、WebP 或 AVIF 图片。')
      continue
    }
    const path='/assets/images/'+crypto.randomUUID()+'.'+ext
    const item={file,url:URL.createObjectURL(file)}
    media.set(path,item)
    insert('![图片说明]('+path+')','',true)
    if (token) upload(item).catch(e=>message(e.message+' 图片已保存在本地，发布时会重试。'))
  }
}
get('file').onchange=e=>{enqueue(e.target.files);e.target.value=''}
body.onpaste=e=>{
  const images=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'))
  if(images.length) {e.preventDefault();enqueue(images)}
}
body.ondragover=e=>{e.preventDefault();body.classList.add('drag')}
body.ondragleave=()=>body.classList.remove('drag')
body.ondrop=e=>{body.classList.remove('drag');if(e.dataTransfer.files.length){e.preventDefault();enqueue(e.dataTransfer.files)}}

let publishAfterLogin=false
function connect(andPublish) {
  publishAfterLogin=andPublish
  get('authorize').textContent=andPublish?'连接并发布':'连接'
  get('authStatus').textContent=''
  auth.showModal()
  get('token').focus()
}
get('connect').onclick=()=>{
  if (!token) return connect(false)
  token=''
  get('connect').textContent='连接 GitHub'
  showUploads()
  message('已断开 GitHub 连接。')
}
get('cancel').onclick=()=>auth.close()
auth.onclose=()=>{get('token').value=''}
get('login').onsubmit=async e=>{
  e.preventDefault()
  if (get('authorize').disabled) return
  const input=get('token').value.trim()
  if (!input.startsWith('github_pat_')) {
    get('authStatus').textContent='请输入 GitHub 细粒度令牌。'
    return
  }
  token=input
  get('token').value=''
  get('authorize').disabled=true
  get('authStatus').textContent='正在验证仓库权限…'
  try {
    const info=await api('')
    if (!info.permissions?.push) throw Error('当前账号没有此仓库的写入权限。')
    if (!auth.open) {token='';return}
    auth.close()
    get('connect').textContent='断开 GitHub'
    if (publishAfterLogin) await publish()
    else {
      message('已连接 GitHub，关闭或刷新页面后需要重新连接。')
      for (const [,item] of activeImages()) if (!item.sha) upload(item).catch(e=>message(e.message))
    }
  } catch(error) {
    token=''
    get('authStatus').textContent=error.message
  } finally {get('authorize').disabled=false}
}
function documentData() {
  addTags()
  const title=get('title').value.trim()
  const slug=get('slug').value.trim().replace(/\.md$/i,'') || autoName
  if (!title || !body.value.trim()) throw Error('请填写文章标题和正文。')
  if (slug.length>140 || !slug.split('/').every(s=>/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,70}$/u.test(s)) || /^readme$/i.test(slug.split('/').pop())) {
    throw Error('文件名请用汉字、字母、数字、短横线或下划线，可用 / 创建子目录，不能使用 README。')
  }
  const path=get('category').value+'/'+slug+'.md'
  const meta=['---','title: '+JSON.stringify(title)]
  if (tags.size) meta.push('tags: '+JSON.stringify([...tags]))
  const text=meta.join('\n')+'\n---\n\n'+body.value.trim()+'\n'
  return {title,path,text}
}
get('download').onclick=()=>{
  try {
    const {path,text}=documentData()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
    a.download=path.split('/').pop()
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    if (activeImages().length) message('已导出 Markdown 文件，图片需随文章发布后才能通过链接访问。')
  } catch(e){message(e.message)}
}
get('reset').onclick=()=>{
  if (!published && (body.value||get('title').value||tags.size||get('tags').value||get('slug').value) && !confirm('清空当前草稿和未发布的图片，开始新文章？')) return
  for (const item of media.values()) URL.revokeObjectURL(item.url)
  media.clear()
  tags.clear()
  fields.forEach(id=>get(id).value=id==='category'?'practices':'')
  autoName='note-'+crypto.randomUUID().slice(0,8)
  drawTags()
  changed()
  get('notice').hidden=true
  get('title').focus()
}

async function publish() {
  if (publishing) return
  try {
    const {title,path,text}=documentData()
    if (unsafeContent) throw Error('正文包含被预览过滤的脚本、嵌入内容或属性，请移除后再发布。')
    if (!token) return connect(true)
    if (text.includes(token)) throw Error('正文中包含当前令牌，已停止发布。')
    publishing=true
    get('workspace').inert=true
    get('connect').disabled=get('publish').disabled=true
    message('正在检查仓库和文件名…',true)
    const ref=await api('/git/ref/heads/master')
    const parent=ref.object.sha
    const base=(await api('/git/commits/'+parent)).tree.sha
    const files=await api('/git/trees/'+base+'?recursive=1')
    if (files.truncated) throw Error('无法完整检查仓库文件，已停止发布。')
    const images=activeImages()
    const names=new Set([path,...images.map(([key])=>key.slice(1))].map(s=>s.toLowerCase()))
    if (files.tree.some(f=>names.has(f.path.toLowerCase()))) throw Error('已有同名文件，请修改文件名后再发布。未覆盖原文件。')
    message('正在上传正文和图片…',true)
    const tree=[{path,mode:'100644',type:'blob',content:text}]
    for (const [key,item] of images) {
      const sha=item.sha || await upload(item)
      tree.push({path:key.slice(1),mode:'100644',type:'blob',sha})
    }
    const created=await api('/git/trees',{base_tree:base,tree})
    const commit=await api('/git/commits',{message:'docs: '+title,tree:created.sha,parents:[parent]})
    await api('/git/refs/heads/master',{sha:commit.sha,force:false},'PATCH')
    published=true
    await persist()
    get('saved').textContent='已提交 '+commit.sha.slice(0,7)
    message('已提交 '+path+'，等待 GitHub Actions 部署。',true,'https://github.com/'+repo+'/actions')
  } catch(error) { message(error.message) }
  finally {
    publishing=false
    get('workspace').inert=false
    get('connect').disabled=get('publish').disabled=false
  }
}
get('publish').onclick=publish
restore()
render()
