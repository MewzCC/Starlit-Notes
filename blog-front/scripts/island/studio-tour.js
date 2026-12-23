// Playwright CLI. Use real controls to exercise the environment and photo modes.
// prettier-ignore
async (page) => {
  const errors=[]
  const log=m=>{if(m.type()==='error'&&/WebGL|shader|THREE|GL_INVALID/i.test(m.text()))errors.push(m.text())}
  const error=e=>errors.push(e.message)
  page.on('console',log)
  page.on('pageerror',error)
  const btn=name=>page.getByRole('button',{name,exact:true})
  const shot=()=>page.locator('.photoMode h2').textContent()
  const read=()=>page.locator('.drift__canvas').evaluate(c=>({
    camera:JSON.parse(c.dataset.camera), light:JSON.parse(c.dataset.lighting),
    env:JSON.parse(c.dataset.environment), hour:+c.dataset.hour,
    people:JSON.parse(c.dataset.residents),
  }))
  const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const changeTime=async(name,h)=>{
    await btn(name).click()
    await page.waitForFunction(hour=>Math.abs(+document.querySelector('.drift__canvas').dataset.hour-hour)<.001,h)
    await page.waitForTimeout(300)
    return read()
  }
  try{
    await page.setViewportSize({width:1366,height:820})
    await page.goto('http://127.0.0.1:4173/')
    await page.getByRole('button',{name:/跳过开场/}).click()
    await btn('调节时间和海风').click()
    const sunrise=await changeTime('清晨',6.5)
    const sunset=await changeTime('日落',17.75)
    const dark=await changeTime('夜色',22)
    const noon=await changeTime('正午',12)
    check(sunrise.light.sunVector[0]>0&&sunset.light.sunVector[0]<0,'Sun does not cross the island')
    check(dark.light.moon>1&&dark.light.headlights>1&&noon.light.moon<.01&&noon.light.shadows>=1024,'Lighting')
    const wind=page.getByRole('slider',{name:'海风强度'})
    await wind.fill('0')
    await page.waitForFunction(()=>JSON.parse(document.querySelector('.drift__canvas').dataset.environment).windForce===0)
    const calm=await read()
    await page.waitForTimeout(470)
    check((await read()).env.turbine===calm.env.turbine,'Windmill should stop')
    await wind.fill('2')
    await page.waitForTimeout(500)
    const gust=await read()
    check(gust.env.windForce>1.5&&gust.env.turbine!==calm.env.turbine,'Windmill should turn')
    await wind.fill('1')
    await btn('海岛取景').click()
    const names=new Set()
    for(let i=0;i<9;i++){
      if(i)await btn('下一个机位').click()
      await page.waitForTimeout(1650)
      const name=await shot(), {camera,env}=await read()
      check(!names.has(name)&&camera.position.every(Number.isFinite)&&camera.position[1]>0,name)
      names.add(name)
      if(name==='海豚湾'){
        const heights=[env.podHeight]
        for(let j=0;j<16;j++){await page.waitForTimeout(210);heights.push((await read()).env.podHeight)}
        check(env.dolphins===3&&Math.max(...heights)>1&&Math.min(...heights)<-1,'Dolphin leap')
      }
    }
    check(await shot()==='环岛旅行车','Last camera is not the van')
    const initial=(await read()).camera
    await page.mouse.move(719,360)
    await page.mouse.down()
    await page.mouse.move(546,311,{steps:10})
    await page.mouse.up()
    await page.waitForTimeout(550)
    const turned=(await read()).camera
    check(dist(initial.position,turned.position)>1,'Orbit failed')
    await page.mouse.wheel(0,-381)
    await page.waitForTimeout(600)
    const zoomed=(await read()).camera
    check(dist(zoomed.position,zoomed.focus)<dist(turned.position,turned.focus)-.1,'Zoom failed')
    await page.getByRole('slider',{name:'取景时间'}).fill('1340')
    await page.waitForFunction(()=>document.querySelector('.photoMode time')?.textContent==='22:20')
    const [photo]=await Promise.all([page.waitForEvent('download',{timeout:8000}),btn('保存无界面照片').click()])
    check(photo.suggestedFilename()==='Starlit-Notes-环岛旅行车-2220.png'&&!await photo.failure(),'PNG export failed')
    await page.keyboard.press('h')
    await btn('显示取景工具').waitFor()
    await page.keyboard.press('h')
    await btn('跟拍岛民').click()
    const actors=new Set()
    for(let i=0;i<9;i++){
      if(i)await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(1650)
      const name=await shot(), {camera,people}=await read()
      const actor=people.find(p=>p.name===name)
      check(actor&&camera.follow===actor.id&&!actors.has(name),'Follow '+name)
      check(Math.hypot(actor.x-camera.focus[0],actor.z-camera.focus[2])<2,'Tracking drift '+name)
      actors.add(name)
    }
    await btn('切换到风景').click()
    check(await shot()==='全岛鸟瞰','Back to landscape')
    await page.keyboard.press('Escape')
    await btn('打开取景器').click()
    await btn('退出取景').click()
    await page.getByRole('button',{name:/出发，环岛兜风/}).click()
    await page.keyboard.press('p')
    await btn('退出取景').waitFor()
    check(await shot()==='环岛旅行车','P from drive mode')
    await page.keyboard.press('Escape')
    await page.keyboard.down('w')
    try{await page.waitForFunction(()=>+document.querySelector('.drift__canvas').dataset.speed>1,null,{timeout:3300})}
    finally{await page.keyboard.up('w')}
    await btn('自动昼夜循环').click()
    check(!errors.length,errors.join('\n'))
    return {scenes:[...names],residents:[...actors],filename:photo.suggestedFilename()}
  }finally{
    page.off('console',log)
    page.off('pageerror',error)
  }
}
