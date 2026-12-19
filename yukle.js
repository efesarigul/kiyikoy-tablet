(() => {
  const el = id => document.getElementById(id)
  const progress = document.querySelector('progress')
  let total = 0, bytes = 0
  const urls = []
  function update(value,text) {
    progress.value = value
    el('durum').textContent = text
  }
  async function get(path) {
    const response = await fetch(path)
    if (!response.ok) throw new Error('Dosya indirilemedi ('+response.status+'). İnternet bağlantını kontrol et.')
    return response
  }
  async function unpack(asset,type) {
    const chunks = []
    for(const path of asset.parts) {
      const reader = (await get(path)).body.getReader()
      for(;;) {
        const {done,value} = await reader.read()
        if(done) break
        chunks.push(value)
        bytes += value.byteLength
        update(80*bytes/total, 'Oyun indiriliyor · '+Math.floor(bytes/1e6)+' / '+Math.ceil(total/1e6)+' MB')
      }
    }
    const stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'))
    chunks.length = 0
    const file = await new Response(stream,{headers:{'Content-Type':type}}).blob()
    const url = URL.createObjectURL(file)
    urls.push(url)
    return url
  }
  async function start() {
    if(!window.WebAssembly || !window.DecompressionStream || !window.WebGL2RenderingContext)
      throw new Error('Bu cihazda güncel bir Safari veya Chrome tarayıcısı ve WebGL 2 gerekiyor.')
    const manifest = await (await get('oyun.json')).json()
    total = manifest.data.size + manifest.code.size
    const loader = document.createElement('script')
    loader.src = 'unity.loader.js'
    const ready = new Promise((resolve,reject)=>{
      loader.onload = resolve
      loader.onerror = ()=>reject(new Error('Oyun yükleyicisi indirilemedi.'))
    })
    document.head.append(loader)
    const [dataUrl,codeUrl] = await Promise.all([unpack(manifest.data,'application/octet-stream'),
      unpack(manifest.code,'application/wasm'),ready])
    update(80,'Kıyıköy hazırlanıyor…')
    const config = {
      dataUrl,codeUrl,frameworkUrl:'unity.framework.js',streamingAssetsUrl:'StreamingAssets',
      companyName:'Kiyikoy',productName:'Son Fener',productVersion:'1.0',
      devicePixelRatio:Math.min(devicePixelRatio,Math.max(.65,1280/Math.max(innerWidth,innerHeight)),1.5),
      showBanner:(msg,level)=>{if(level==='error') fail(new Error(msg));else console.warn(msg)}
    }
    await createUnityInstance(el('oyun'),config,p=>update(80+p*20,'Kıyıköy hazırlanıyor…'))
    for (const url of urls) URL.revokeObjectURL(url)
    el('kapak').hidden = true
    window.kiyi.ready()
  }
  function fail(e) {
    console.error(e)
    el('kapak').hidden = false
    el('tekrar').hidden = false
    el('tekrar').onclick = ()=>location.reload()
    el('kumanda').hidden = true
    el('tam').hidden = true
    progress.hidden = true
    el('durum').textContent = e?.message?.length < 135 ? e.message :
      'Oyun başlatılamadı. Diğer sekmeleri kapatıp yeniden dene.'
  }
  start().catch(fail)
})()
