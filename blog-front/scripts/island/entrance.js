// Playwright CLI. Inspect real entrance animations before and after skipping the flight.
// prettier-ignore
async(page)=>{
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const entrance=()=>page.evaluate(()=>document.getAnimations().filter(a=>a.id==='island-entrance').length)
  try{
    for(const [width,height,reduced] of [[1440,900,false],[390,844,false],[390,844,true]]){
      await page.setViewportSize({width,height})
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
      await page.goto('http://127.0.0.1:4173/')
      await page.getByRole('button',{name:/跳过开场/}).click()
      await page.locator('.drift__welcome').waitFor({state:'attached'})
      if (reduced) {
        check(await entrance()===0,'Motion enabled with reduced motion preference')
        continue
      }
      const timing=await page.evaluate(()=>{
        const delays=selector=>Array.from(document.querySelectorAll(selector),node=>{
          const a=node.getAnimations().find(m=>m.id==='island-entrance')
          return a?.effect.getTiming().delay ?? -1
        })
        return {
          title:delays('.drift__title-line'), pins:delays('.drift__destinations button'),
          nav:delays('.navMenuItem'), map:delays('.drift__map')[0], tools:delays('.drift__tools')[0],
          clock:delays('.drift__clock')[0], start:delays('.drift__welcome .drift__primary')[0],
        }
      })
      for (const group of [timing.title,timing.pins,timing.nav]){
        check(group.length>1&&group.every((d,i)=>d>=0&&(!i||d>group[i-1])),'Missing stagger '+JSON.stringify(timing))
      }
      check(timing.tools>0&&timing.clock>timing.tools&&timing.start>timing.title[1]&&timing.map>timing.start,'Unexpected reveal order')
      await page.waitForFunction(()=>!document.getAnimations().some(a=>a.id==='island-entrance'),null,{timeout:2500})
      const map=page.locator('.drift__map')
      const box=await map.boundingBox()
      if(width===390)check(Math.abs(box.x+box.width/2-width/2)<1,'Map lost mobile centring')
      await page.getByRole('button',{name:/切换到(白天|夜晚)/}).click()
      check(await entrance()===0,'Theme change replayed the entrance')
      await page.getByRole('button',{name:'打开岛屿地图'}).click()
      await page.getByRole('dialog').waitFor({timeout:3000})
      await page.keyboard.press('Escape')
    }
  } finally {
    await page.emulateMedia({reducedMotion:'no-preference'})
  }
}
