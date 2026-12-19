(() => {
  'use strict'
  const el = id => document.getElementById(id)
  const deck = el('kumanda'), stick = el('cubuk'), thumb = stick.querySelector('i')
  const canvas = el('oyun'), full = el('tam')
  let touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /iPad|iPhone|Android|Macintosh/.test(navigator.userAgent))
  let mode = -1, current = -1, pending = 0, dx = 0, dy = 0
  const contacts = new Map()
  document.body.classList.toggle('dokunmatik',touch)
  for(let i = 0; i < 9; ++i) {
    const item = document.createElement('button')
    item.dataset.bit = i + 20
    item.ariaLabel = 'Eşya ' + (i+1)
    el('esya').append(item)
  }

  function release(id) {
    const p = contacts.get(id)
    if (!p) return
    contacts.delete(id)
    if (p.target === stick) {
      thumb.style.transform = ''
      stick.classList.remove('kos')
    }
    if (![...contacts.values()].some(c => c.target === p.target))
      p.target.classList.remove('aktif')
  }
  function reset() {
    for (const id of contacts.keys()) release(id)
    pending = dx = dy = 0
  }
  function moveStick(p,e) {
    const box = stick.getBoundingClientRect()
    const x = e.clientX - box.left - box.width/2, y = e.clientY - box.top - box.height/2
    const length = Math.hypot(x,y)
    const scale = Math.min(1, box.width * .33 / Math.max(1,length))
    thumb.style.transform = 'translate('+x*scale+'px,'+y*scale+'px)'
    let mask = 0
    if(length > box.width*.075) {
      if(y < -.38*length) mask |= 1
      if(y > .38*length) mask |= 2
      if(x < -.38*length) mask |= 4
      if(x > .38*length) mask |= 8
      if(length > box.width*.31) mask |= 16
    }
    stick.classList.toggle('kos',!!(mask&16))
    p.mask = mask
  }
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType === 'touch' && !touch) {
      touch = true
      document.body.classList.add('dokunmatik')
      current = -1
      if(document.pointerLockElement) document.exitPointerLock()
    }
  },true)
  deck.addEventListener('pointerdown',e=>{
    const target = e.target.closest('button,#cubuk,#bak')
    if(!target || e.button !== 0) return
    e.preventDefault()
    if ((target === stick || target === el('bak')) && [...contacts.values()].some(p => p.target === target)) return
    target.setPointerCapture(e.pointerId)
    const p = {target,x:e.clientX,y:e.clientY,mask:0}
    contacts.set(e.pointerId,p)
    if(target === stick) moveStick(p,e)
    else if(target === el('bak')) {
      if(mode === 4) pending |= 1 << 5
    } else {
      p.mask = 1 << Number(target.dataset.bit)
      pending |= p.mask
      target.classList.add('aktif')
    }
  })
  deck.addEventListener('pointermove',e=>{
    const p = contacts.get(e.pointerId)
    if(!p) return
    if(p.target === stick) moveStick(p,e)
    else if(mode !== 4 && (p.target === el('bak') || [el('ates'),el('nisan')].includes(p.target))) {
      const scale = 1380/innerWidth
      dx += (e.clientX-p.x)*scale
      dy += (p.y-e.clientY)*scale
      p.x = e.clientX
      p.y = e.clientY
    }
  })
  for (const name of ['pointerup','pointercancel','lostpointercapture'])
    deck.addEventListener(name,e=>release(e.pointerId))
  window.addEventListener('blur', reset)
  window.addEventListener('resize',reset)
  document.addEventListener('visibilitychange',reset)
  window.addEventListener('contextmenu',e=>e.preventDefault())
  window.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
  window.addEventListener('touchmove',e=>e.preventDefault(),{passive:false})
  full.addEventListener('click',async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { full.hidden = true }
  })

  function sync(state) {
    const next = state & 7
    if(mode !== next) reset()
    mode = next
    current = state
    const land = mode===1, boat = mode===2, scope = mode===3, reading = mode===4, panel = mode===5
    const ranged = !!(state&8), flame = !!(state&16), flare = !!(state&32)
    deck.dataset.mode = mode
    deck.hidden = !touch || mode===0 || mode===6
    full.hidden = mode!==0 || !document.fullscreenEnabled || !el('kapak').hidden
    el('bak').hidden = panel
    el('araclar').hidden = !(land || boat)
    el('defter').textContent = boat ? 'Deniz' : 'Defter'
    el('harita').hidden = !boat && !(state&64)
    stick.hidden = !(land || boat || scope)
    el('esya').hidden = !land || !!(state&128)
    el('kapat').hidden = !(reading || panel)
    el('ileri').hidden = !reading
    el('aksiyon').hidden = !(land || boat || scope)
    for(const id of ['kac','zipla','agir','nisan']) el(id).hidden = !land
    el('kullan').innerHTML = boat ? 'Yanaş' : scope ? 'Çık' : 'Kullan <small>E</small>'
    el('kullan').dataset.bit = scope ? 15 : 5
    el('ates').textContent = boat ? 'Top' : scope ? 'Odakla' : ranged || flare ? 'Ateş' : 'Vur'
    el('ates').dataset.bit = land && !ranged && !flare ? 17 : 6
    el('nisan').textContent = ranged ? 'Nişan' : 'Kalkan'
    el('nisan').dataset.bit = ranged ? 7 : 18
    el('ozel').hidden = !land || !(flame || flare)
    el('ozel').textContent = flare ? 'Kılıf' : 'Doldur'
    el('ozel').dataset.bit = flare ? 15 : 16
  }

  // Girişler tek kareden kısa dokunuşları da yakalar. Her parmak ayrı izlenir.
  window.kiyi = {
    down:0,x:0,y:0,
    read(state) {
      if(current !== state) sync(state)
      if (!touch) return -1
      this.x = dx; this.y = dy; this.down = pending
      dx = dy = pending = 0
      let held = 0
      for(const p of contacts.values()) held |= p.mask
      return held
    },
    ready() { current = -1; canvas.focus() }
  }
})()
