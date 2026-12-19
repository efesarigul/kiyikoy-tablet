(() => {
  'use strict'
  const el = id => document.getElementById(id)
  const deck = el('kumanda'), stick = el('cubuk'), thumb = stick.querySelector('i')
  const canvas = el('oyun'), full = el('tam'), aim = el('nisan'), fire = el('ates')
  const leftFire = el('solAtes'), look = el('bak'), root = document.documentElement
  const FIRE = 1<<6, AIM = 1<<7
  let touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /iPad|iPhone|Android|Macintosh/.test(navigator.userAgent))
  let mode = -1, current = -1, pending = 0, dx = 0, dy = 0
  let aiming = false, canAim = false, showTarget = false, nextShot = 0
  let lastFrame = 0, carryX = 0, carryY = 0, firing = false
  const contacts = new Map()
  const defaults = {serbest:100,hassas:100,otomatik:true,cift:true}
  const pref = {...defaults}
  const storage = 'kiyikoy-kumanda-v3'
  try {
    const saved = JSON.parse(localStorage.getItem(storage))
    for (const name of Object.keys(pref)) {
      if (typeof saved?.[name] === typeof defaults[name]) pref[name] = saved[name]
    }
  } catch {}
  function settings() {
    for (const name of Object.keys(defaults)) {
      const control = el(name)
      if (control.type==='range') {
        control.value = pref[name]
        pref[name] = Number(control.value)
        control.previousElementSibling.value = '%'+pref[name]
      } else control.checked = pref[name]
    }
    aim.dataset.auto = String(pref.otomatik)
    try { localStorage.setItem(storage, JSON.stringify(pref)) } catch {}
  }
  settings()
  el('secenekler').oninput = e=>{
    const control = e.target
    if (!(control.id in defaults)) return
    pref[control.id] = control.type==='range' ? Number(control.value) : control.checked
    settings()
  }
  el('varsayilan').onclick = ()=>{Object.assign(pref,defaults);settings()}
  el('ayar').onclick = ()=>el('secenekler').showModal()
  el('tamam').onclick = ()=>el('secenekler').close()
  el('anladim').onclick = ()=>el('kurulum').close()
  for (const dialog of document.querySelectorAll('dialog')) dialog.onclose=()=>canvas.focus()

  document.body.classList.toggle('dokunmatik',touch)
  for(let i = 0; i < 9; ++i) {
    const item = document.createElement('button')
    item.dataset.bit = i + 20
    item.ariaLabel = 'Eşya ' + (i+1)
    el('esya').append(item)
  }

  // Tam ekran isteği doğrudan oyuncunun dokunuşundan yapılmalı.
  const nativeFull = ()=>document.fullscreenElement || document.webkitFullscreenElement
  // Ana ekrandan açılan uygulamada saat ve pil çubuğu kalabilir. Bu yüzden
  // standalone tam ekran sayılmaz, orada da tam ekran istenir.
  const standalone = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches
  const alreadyFull = !standalone && matchMedia('(display-mode: fullscreen)').matches && !nativeFull()
  let triedFull = false, fullBlocked = false
  function fullLabel() {
    const active = !!nativeFull()
    const label = active ? 'Tam ekrandan çık' : 'Tam ekran'
    full.setAttribute('aria-label',label)
    full.setAttribute('aria-pressed',String(active))
    full.querySelector('span').textContent = label
    full.querySelector('path').setAttribute('d',active ?
      'M9 3V9H3 M21 9H15V3 M15 21V15H21 M3 15H9V21' :
      'M3 9V3H9 M15 3h6v6M21 15v6h-6M9 21H3v-6')
  }
  async function fullscreen(manual) {
    triedFull = true
    try {
      if (nativeFull()) {
        if (manual) await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      } else if (root.requestFullscreen && document.fullscreenEnabled !== false) {
        await root.requestFullscreen({navigationUI:'hide'})
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen()
      } else throw Error('Tam ekran desteklenmiyor')
    } catch {
      if (standalone) full.hidden = fullBlocked = true
      else if (manual) el('kurulum').showModal()
    }
    fullLabel()
  }
  document.addEventListener('fullscreenchange',fullLabel)
  document.addEventListener('webkitfullscreenchange',fullLabel)
  full.onclick = ()=>fullscreen(true)
  canvas.addEventListener('pointerup',e=>{
    if (touch && e.pointerType==='touch' && mode===0 && !alreadyFull && !triedFull && !nativeFull()) fullscreen(false)
  },true)

  function setAim(active) {
    aiming = canAim && active
    aim.setAttribute('aria-pressed',String(aiming))
    deck.classList.toggle('kilit',aiming)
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
    pending = dx = dy = carryX = carryY = lastFrame = nextShot = 0
    firing = false
    deck.classList.remove('atesli')
    setAim(false)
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
    const target = e.target.closest('button[data-bit],#cubuk,#bak')
    if(!target || e.button !== 0) return
    e.preventDefault()
    if (target===stick && [...contacts.values()].some(p => p.target===stick)) return
    target.setPointerCapture(e.pointerId)
    const p = {target,x:e.clientX,y:e.clientY,mask:0,
      look:target===look || target===fire || (target===aim && canAim)}
    contacts.set(e.pointerId,p)
    if(target === stick) moveStick(p,e)
    else if(target === look) {
      if(mode === 4) pending |= 1 << 5
    } else if(target===aim && canAim) {
      setAim(!aiming)
    } else {
      p.mask = 1 << Number(target.dataset.bit)
      pending |= p.mask
      target.classList.add('aktif')
      if (p.mask===FIRE && (current&8) && pref.otomatik) pending |= AIM
      if (p.mask===FIRE) nextShot = performance.now()+150
      if (target===el('ozel') || target===el('kullan') || target===el('kac') || target.parentElement===el('esya')) setAim(false)
    }
  })
  deck.addEventListener('pointermove',e=>{
    const p = contacts.get(e.pointerId)
    if(!p) return
    if(p.target === stick) moveStick(p,e)
    else if(p.look && mode!==4) {
      // Sağ tetik ya da nişan sürükleniyorsa o parmak öncelikli. Sol tetik sabit.
      const x = e.clientX-p.x, y = p.y-e.clientY
      p.x = e.clientX
      p.y = e.clientY
      if(p.target===look && [...contacts.values()].some(other=>other.look && other.target!==look && other.dragging)) return
      if(p.target!==look && !p.dragging) {
        p.distance = (p.distance||0)+Math.hypot(x,y)
        if (p.distance < 2.5) return
        p.dragging = true
      }
      dx += x
      dy += y
    }
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    deck.addEventListener(name,e=>release(e.pointerId))
  window.addEventListener('blur',reset)
  window.addEventListener('resize',reset)
  document.addEventListener('visibilitychange',reset)
  window.addEventListener('contextmenu',e=>e.preventDefault())
  window.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
  window.addEventListener('touchmove',e=>{
    if(!e.target.closest('dialog')) e.preventDefault()
  },{passive:false})

  function sync(state) {
    const next = state & 7
    if(mode !== next) reset()
    else if ((state^current)&(8|16|32|128)) {
      for(const [id,p] of contacts) if(p.target!==stick && p.target!==look) release(id)
      pending &= ~(FIRE | AIM | 1<<17 | 1<<18)
      setAim(false)
    }
    mode = next
    current = state
    const land = mode===1, boat = mode===2, scope = mode===3, reading = mode===4, panel = mode===5
    const ranged = !!(state&8), flame = !!(state&16), flare = !!(state&32)
    canAim = land && (ranged || flare)
    showTarget = canAim || boat
    deck.dataset.mode = mode
    deck.classList.toggle('silah',canAim)
    deck.classList.toggle('uzak',showTarget || scope)
    deck.hidden = !touch || mode===0 || mode===6
    const inGame = touch && (land || boat || scope)
    const toolbar = inGame ? el('araclar') : el('sayfa')
    if(full.parentElement!==toolbar) toolbar.append(full)
    full.hidden = alreadyFull || fullBlocked || (!inGame && mode!==0) || !el('kapak').hidden
    el('ayar').hidden = !touch || mode!==0 || !el('kapak').hidden
    el('bak').hidden = panel
    el('araclar').hidden = !inGame
    for(const control of el('araclar').querySelectorAll('[data-bit]'))
      control.hidden = scope || (control.id==='harita' && !boat && !(state&64))
    el('defter').textContent = boat ? 'Deniz' : 'Defter'
    stick.hidden = !(land || boat || scope)
    el('esya').hidden = !land || !!(state&128)
    el('kapat').hidden = !(reading || panel)
    el('ileri').hidden = !reading
    el('aksiyon').hidden = !(land || boat || scope)
    for(const id of ['kac','zipla','agir','nisan']) el(id).hidden = !land
    el('kullan').innerHTML = boat ? 'Yanaş' : scope ? 'Çık' : 'Kullan <small>E</small>'
    el('kullan').dataset.bit = scope ? 15 : 5
    fire.querySelector('span').textContent = boat ? 'Top' : scope ? 'Odakla' : canAim ? 'Ateş' : 'Vur'
    fire.dataset.bit = land && !canAim ? 17 : 6
    aim.querySelector('span').textContent = canAim ? 'Nişan' : 'Kalkan'
    aim.dataset.bit = canAim ? 7 : 18
    leftFire.hidden = !showTarget || !pref.cift
    el('arpacik').hidden = !canAim
    el('ozel').hidden = !land || !(flame || flare)
    el('ozel').textContent = flare ? 'Kılıf' : 'Doldur'
    el('ozel').dataset.bit = flare ? 15 : 16
  }

  // Bir tam ekran sürükleme serbest bakışta 345 dereceye karşılık gelir.
  // Unity yakın planda hızı ayrıca %38 düşürür. Dürbünün giriş katsayısı farklıdır.
  function camera(now,ads) {
    const dt = Math.max(1,Math.min(100,now-lastFrame))
    lastFrame = now
    const precision = ads || mode===3
    const gain = (precision ? pref.hassas : pref.serbest)/100
    const yaw = mode===3 ? 1030 : precision ? 1310 : 2300
    const pitch = mode===3 ? 570 : precision ? 630 : 820
    // Hareket mesafesi kare hızına bağlı değildir. Küçük titreşimleri tek kareye yumuşat.
    const alpha = 1-Math.exp(-dt/(precision ? 16 : 10))
    const x = dx * gain * yaw/innerWidth + carryX
    const y = dy * gain * pitch/innerHeight + carryY
    carryX = dx ? x*(1-alpha) : 0
    carryY = dy ? y*(1-alpha) : 0
    window.kiyi.x = x-carryX
    window.kiyi.y = y-carryY
    dx = dy = 0
  }
  window.kiyi = {
    down:0,x:0,y:0,
    read(state) {
      if(current !== state) sync(state)
      if (!touch) return -1
      const now = performance.now()
      let held = 0
      for(const p of contacts.values()) held |= p.mask
      const shooting = !!((held|pending)&FIRE)
      const ads = aiming || (shooting && canAim && pref.otomatik)
      // Fişek tabancasında sağ tık kalkanı kaldırır. Sadece bakış hızını azalt.
      if(ads && (state&8)) held |= AIM
      // Tekne ve fişek tabancası sadece basış anını okur. Tekrar hızını oyun belirler.
      if ((held&FIRE) && (mode===2 || (state&32)) && now>=nextShot) {
        pending |= FIRE
        nextShot = now+120
      }
      if(firing !== shooting) {
        firing = shooting
        deck.classList.toggle('atesli',shooting)
      }
      camera(now,ads)
      this.down = pending
      pending = 0
      return held
    },
    ready() { current = -1; canvas.focus() }
  }
})()
