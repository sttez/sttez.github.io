const get = id => document.getElementById(id)
const scene = document.querySelector('.scene')
const photo = get('landscape')
for (let i = 0; i < 32; i++) {
  const star = document.createElement('i')
  star.className = 'spark'
  star.style.cssText = `left:${Math.random()*90}%;top:${Math.random()*34}%;width:${3+Math.random()*10}px;animation-delay:-${Math.random()*6}s`
  scene.append(star)
}

function clock() {
  const now = new Date()
  document.querySelector('time').textContent = now.toTimeString().slice(0,5)
  document.querySelector('small').textContent = now.toLocaleDateString('sv-SE').replaceAll('-', '.')
}
clock()
setInterval(clock, 1000)

function toggleView() {
  const hide = document.body.classList.toggle('quiet')
  const button = get('focus')
  button.title = hide ? '返回小站' : '只看风景'
  button.setAttribute('aria-label', button.title)
  button.querySelector('use').setAttribute('href', hide ? '#close' : '#view')
}
get('focus').onclick = toggleView
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('quiet')) toggleView()
})
let timer
get('cat').onclick = () => {
  const bubble = get('cat').firstElementChild
  bubble.textContent = '♥'
  bubble.animate([{opacity:0,transform:'translateY(15px)'},{opacity:1},{opacity:0,transform:'translateY(-25px)'}],1500)
  clearTimeout(timer)
  timer = setTimeout(() => bubble.textContent = '', 1490)
}

// Filtered noise with two overlapping swells. Audio starts only after a click.
let audio
function waves() {
  const ctx = new AudioContext()
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 8, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let n = 0; n < samples.length; n++) samples[n] = Math.random()*2-1
  for (const rate of [.105,.148]) {
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = 720
    const volume = ctx.createGain()
    volume.gain.value = .13
    const tide = ctx.createOscillator()
    tide.frequency.value = rate
    const depth = ctx.createGain()
    depth.gain.value = .105
    tide.connect(depth).connect(volume.gain)
    noise.connect(filter).connect(volume).connect(ctx.destination)
    tide.start()
    noise.start(0,rate*40)
  }
  return ctx
}
get('sound').onclick = async function () {
  if (!audio) audio = waves()
  if (this.getAttribute('aria-pressed') === 'true') await audio.suspend()
  else await audio.resume()
  this.setAttribute('aria-pressed', audio.state === 'running')
}

const stops = [
  ['晚霞港','今天的最后一班车，等你看完日落再开。'],
  ['初晴岛','把没想通的事，留给明早的自己。'],
  ['风铃町','风经过这里，替你按了一次保存。'],
  ['星屿湾','偶尔绕点路，才能捡到星星。'],
  ['猫尾岬','站长去晒太阳了，请自行检票。'],
  ['回声山','你写下的第一行代码，还在这里回响。']
]
const ticket = document.querySelector('dialog')
const canvas = ticket.querySelector('canvas')
const pen = canvas.getContext('2d')
const note = ticket.querySelector('input')
let stop = -1
let serial
function paint() {
  const [name, message] = stops[stop]
  pen.fillStyle = '#fff0d1'
  pen.fillRect(0,0,1080,630)
  pen.drawImage(photo,0,285,1672,480,0,0,1080,310)
  pen.fillStyle = '#281d40'
  pen.font = 'bold 52px "Microsoft YaHei", sans-serif'
  pen.fillText('海边小站   →   '+name,50,405)
  pen.font = 'bold 30px monospace'
  pen.fillText('NO. '+serial,785,400)
  pen.font = '34px "Microsoft YaHei", sans-serif'
  pen.fillText(note.value.trim() || message,50,483,980)
  pen.fillRect(50,525,980,2)
  pen.font = 'bold 26px monospace'
  pen.fillText('STTEZ   /   SUNSET EXPRESS',50,586)
  pen.fillText(new Date().toLocaleDateString('sv-SE'),847,586)
  get('save').href = canvas.toDataURL()
  canvas.setAttribute('aria-label','海边小站 到 '+name+'，'+(note.value.trim() || message))
}
function draw() {
  stop = (stop + 1 + Math.floor(Math.random()*(stops.length - (stop < 0 ? 0 : 1)))) % stops.length
  serial = Math.floor(100000 + Math.random()*900000)
  note.placeholder = stops[stop][1]
  paint()
}
get('draw').onclick = async () => {
  await photo.decode()
  draw()
  ticket.showModal()
}
note.oninput = paint
get('again').onclick = draw
get('dismiss').onclick = () => ticket.close()
