// Playwright CLI. Check the actual flight, including the old 64% cut.
// prettier-ignore
async(page)=>{
  const errors=[], results=[]
  const onError=e=>errors.push(e.message)
  const onLog=m=>{if(/shader error|webgl.*invalid|program not valid/i.test(m.text()))errors.push(m.text())}
  page.on('console',onLog)
  page.on('pageerror',onError)
  try{
    for(const [width,height] of [[1440,1000],[390,844]]){
      await page.setViewportSize({width,height})
      await page.emulateMedia({reducedMotion:'no-preference'})
      await page.goto('http://127.0.0.1:4173/')
      await page.waitForFunction(()=>document.querySelector('.drift__canvas')?.dataset.camera)
      const stats=await page.locator('.drift__canvas').evaluate(async c=>{
        const layers=[],intervals=[]
        let prev=0, closest=1, maxOffset=0, calls=Infinity
        const start=globalThis.performance.now()
        while(+c.dataset.intro<1){
          const now=await new Promise(done=>requestAnimationFrame(done))
          if(!c.isConnected||now-start>42000)throw Error('Flight interrupted')
          const {cloudLayer,drawCalls,intro,islandVisible,islandCenter,cloudClearing,cloudRendering}=c.dataset
          if(+intro<=.53 && (islandVisible!=='false'||+drawCalls>=100))throw Error('Island visible above the clouds')
          if(+intro>=.6 && islandVisible!=='true')throw Error('Island missing under the clouds')
          if(layers.at(-1)!==cloudLayer)layers.push(cloudLayer)
          if(+intro<=.4&&cloudRendering!=='false')throw Error('Mist in orbit')
          if(+intro>.42&&+intro<.95){
            intervals.push(now-prev)
            if(+intro>.61)calls=Math.min(calls,+drawCalls)
            const [x,y]=JSON.parse(islandCenter)
            maxOffset=Math.max(maxOffset,Math.abs(x),Math.abs(y))
            if(cloudLayer==='inside')closest=Math.min(closest,Math.abs(+intro-.55))
          }
          const t=Math.max(0,Math.min(1,(+intro-.72)/.28))
          if(Math.abs(+cloudClearing-t*t*(3-2*t))>1e-5)throw Error('Clearing curve changed')
          prev=now
        }
        const requests=globalThis.performance.getEntriesByType('resource').filter(r=>r.startTime>=start&&/\.(glb|wasm)(\?|$)/.test(r.name)).length
        return {layers,requests,calls,closest,maxOffset,slowest:Math.round(Math.max(...intervals))}
      })
      if(stats.layers.join()!=='above,inside,below'||stats.requests||stats.calls<100||stats.closest>.04||stats.maxOffset>.55)throw Error(JSON.stringify(stats))
      results.push({width,...stats})
    }
    if(errors.length)throw Error(errors.join('\n'))
    await page.evaluate(r=>window.__cloudArrivalChecks=r,results)
    return results
  }finally{
    page.off('console',onLog)
    page.off('pageerror',onError)
  }
}
