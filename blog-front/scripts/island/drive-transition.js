// Playwright CLI. Exercise the outgoing and incoming HUD on the same live canvas.
// prettier-ignore
async page=>{
  const btn=name=>page.getByRole('button',{name})
  const start=btn(/出发，环岛兜风/)
  const back=btn(/结束驾驶/)
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const active=(selector,id)=>page.locator(selector).evaluate((el,id)=>el.getAnimations().some(a=>a.id===id),id)
  const settled=()=>page.waitForFunction(()=>!document.getAnimations().some(a=>a.id.startsWith('island-'))&&!document.querySelector('[data-switching]'),null,{timeout:3500})
  const errors=[]
  const report=e=>errors.push(e.message)
  page.on('pageerror',report)
  try{
    for (const [width,height,reduced] of [[1440,900,false],[390,844,false],[390,844,true]]){
      await page.setViewportSize({width,height})
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
      await page.goto('http://127.0.0.1:4173/')
      await btn(/跳过开场/).click()
      await start.waitFor()
      await settled()
      const scene=await page.locator('.drift__canvas').elementHandle()
      for(const toDrive of [true,false]){
        await (toDrive?start:back).click()
        if(!reduced){
          check(await active(toDrive?'.drift__welcome':'.drift__dashboard','island-exit'),'No exit')
          check(await page.locator('.drift__destinations').evaluate(el=>el.inert),'Departing pins still clickable')
        }
        await (toDrive?back:start).waitFor()
        const selectors=toDrive?['.drift__speed','.drift__dashboard-actions',width===390?'.drift__touch':'.drift__journey']:['.drift__title-line:first-child','.drift__welcome .drift__primary']
        for(const selector of [...selectors,'.drift__map','.drift__clock']){
          check((await active(selector,'island-entrance'))!==reduced,'Incorrect motion for '+selector)
        }
        await settled()
        check(await scene.evaluate(c=>c.isConnected&&!document.querySelector('.drift [inert],.navRoot[inert]')),'Canvas replaced or input locked')
        const radius=await scene.evaluate(c=>{
          const {position,focus}=JSON.parse(c.dataset.camera)
          return Math.hypot(...position.map((v,i)=>v-focus[i]))
        })
        check(toDrive?radius<30:radius>100,'Camera missed target '+radius)
      }
      if(!reduced){
        await btn(/打开岛屿地图/).click()
        await btn(/开始驾驶/).click()
        await back.click()
        await start.waitFor()
        await settled()
        check(await start.isEnabled(),'Cannot restart after fast return')
      }
    }
    check(!errors.length,errors.join('\n'))
  }finally{
    page.off('pageerror',report)
    await page.emulateMedia({reducedMotion:'no-preference'})
  }
}
