// Verify real map stops, chapter identity, car position, and no page navigation.
// prettier-ignore
async (page) => {
  const stops=[
    ['广场','首页','home',-7,0,'.stampCollection'],
    ['书店','文章','notes',17,17,'.shelfRoot'],
    ['车库','创作实验','work',17,-17,'.modelPlates'],
    ['风车','分类','category',-7,-18,'.topicAtlas'],
    ['集市','标签','tag',40,13,'.tagStall'],
    ['营地','归档','archive',-12,35,'.archiveRoot'],
    ['邮局','留言','guestbook',-17,17,'.letterForm'],
    ['灯塔','关于我','about',-17,-17,'.islandPassport'],
    ['瞭望台','搜索','search',18,-36,'.bookSearch'],
  ]
  const home='http://127.0.0.1:4173/'
  const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'})
  await page.setViewportSize({width:1440,height:900})
  await page.goto(home)
  await btn(/跳过开场/).click()
  await btn(/出发，环岛兜风/).click()
  const car=page.locator('canvas.drift__canvas')
  await car.evaluate(c=>{window.__journalCar=c;window.__journalHistory=history.length})
  const record=()=>car.evaluate(c=>[+c.dataset.x,+c.dataset.z,+c.dataset.yaw])
  const environment=await car.evaluate(c=>JSON.parse(c.dataset.environment))
  if(environment.landmarkCount!==9)throw Error('Expected nine physical landmarks, saw '+environment.landmarkCount)
  const results=[]
  const book=page.locator('.islandBook')
  for(const [name,label,id,x,z,content] of stops){
    await btn('目录 ☰').click()
    await btn('地图定位至'+name).click()
    await page.getByRole('dialog',{name:name+' / '+label}).waitFor({timeout:5000})
    await page.waitForTimeout(770)
    const [px,pz]=await record()
    if(Math.hypot(px-x,pz-z)>.02)throw Error('Incorrect pad: '+name+' '+px+','+pz)
    if(['work','category','guestbook'].includes(id))await page.screenshot({path:'output/playwright/postcard-'+id+'.png'})
    await btn('翻开'+label+'明信片').click()
    await book.evaluate(root=>{
      if(root.dataset.origin!=='postcard')throw Error('Lost the arrival postcard')
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
      const binding=root.querySelector('.islandBook__binding')
      const animation=binding.getAnimations().find(a=>a.animationName==='ticket-land')
      if(!animation)throw Error('Missing postcard transition')
      const first=animation.effect.getKeyframes()[0]
      const matrix=new window.DOMMatrix(first.transform)
      const sx=Math.hypot(matrix.a,matrix.b),sy=Math.hypot(matrix.c,matrix.d)
      if(Math.abs(sx-sy)>0.001||sx===0)throw Error('Postcard stretches the illustration')
      if(!first.clipPath?.startsWith('inset('))throw Error('Book was not revealed from the card')
    })
    await book.locator(content).waitFor({timeout:5000})
    if(await book.getAttribute('data-station')!==id)throw Error('Wrong station: '+id)
    if(page.url()!==home||!await car.evaluate(c=>c===window.__journalCar&&history.length===window.__journalHistory))throw Error('Scene changed on '+name)
    await page.waitForTimeout(800)
    await btn('合上手记，返回小岛').click()
    await book.waitFor({state:'detached'})
    await page.waitForTimeout(900)
    const [rx,rz]=await record()
    const delta=Math.hypot(px-rx,pz-rz)
    if(delta>.3||await page.getByRole('dialog').count())throw Error('Car displaced or reader reopened at '+name+': '+delta)
    await page.locator('.drift__passing[data-station="'+id+'"]').waitFor({timeout:3000})
    results.push([name,delta.toFixed(2)])
  }
  await btn('首页').click()
  await book.locator('.stampCollection').waitFor()
  if(await book.locator('.stampCollection [data-visited=true]').count()!==9)throw Error('Missing stamps')
  await page.waitForTimeout(900)
  await page.screenshot({path:'output/playwright/island-stamps.png'})
  await btn(/回到全岛鸟瞰/).click()
  await btn(/出发，环岛兜风/).waitFor()
  return results
}
