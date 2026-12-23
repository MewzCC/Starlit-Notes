// A function expression consumed by playwright-cli; a leading semicolon is invalid here.
// prettier-ignore
async (page) => {
  const profile = {
    id: 'test-profile',
    name: 'Starlit Notes',
    avatar: '',
    bio: '写代码，也收集生活里的小小惊喜。',
    stats: { articles: 6, tags: 3, categories: 2 },
  }
  const articles = Array.from({ length: 6 }, (_, i) => ({
    id: String(i + 1),
    title: '岛屿测试文章 ' + (i + 1),
    summary: '真实 API 结构的隔离测试数据',
    cover: '',
    publishDate: '2026-10-13',
    views: 5,
    likes: 2,
    comments: 0,
    tags: ['技术'],
    author: profile,
    content: '# 岛屿测试正文',
  }))
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    const data =
      path === '/api/articles'
        ? { list: articles, total: 6 }
        : path.endsWith('/comments')
          ? []
          : path.startsWith('/api/articles/')
            ? { ...articles[0], favorites: 0, isLiked: false, isFavorited: false }
            : path.endsWith('/profile')
              ? profile
              : path.endsWith('/settings')
                ? { enableGuestbook: true, enableSocials: true, enableUserEdit: false }
                : []
    await route.fulfill({ json: { code: 200, data, message: 'ok' } })
  })
  const home = 'http://127.0.0.1:4173/'
  const assert=(check,reason)=>{if(!check)throw new Error(reason)}
  const btn=name=>page.getByRole('button',{name,exact:typeof name==='string'})
  const book=page.locator('.islandBook')
  const car=page.locator('canvas.drift__canvas')
  const size=async(width,height)=>page.setViewportSize({width,height})
  const state=()=>car.evaluate(c=>[c.dataset.x,c.dataset.z,c.dataset.yaw,document.querySelector('.drift__map-caption')?.textContent])
  const checkHere=async()=>{
    assert(page.url()===home,'Reading changed the URL')
    assert(await car.evaluate(c=>c===window.__parkedCar && history.length===window.__startLength),'Island canvas or history changed')
  }
  const closeBook=async()=>{
    await btn('合上手记，返回小岛').click()
    await book.waitFor({state:'detached',timeout:3500})
  }

  await size(1440,900)
  await page.goto(home)
  await page.locator('.navRoot').waitFor()
  if(await btn(/进入海岛模式/).count())await btn(/进入海岛模式/).click()
  await btn(/跳过开场|出发，环岛兜风/).waitFor({timeout:20000})
  if(await btn(/跳过开场/).isVisible())await btn(/跳过开场/).click({timeout:15000})
  await btn(/出发，环岛兜风/).click()
  await car.evaluate(c=>{window.__parkedCar=c;window.__startLength=history.length})
  await btn('暂停驾驶').click()
  // Let the paused frame publish its final physics sample before pressing W.
  await page.waitForTimeout(300)
  const before=await state()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(400)
  await page.keyboard.up('KeyW')
  assert(JSON.stringify(before)===JSON.stringify(await state()),'Car moved while paused')
  await btn(/继续旅程/).click()
  await btn('目录 ☰').click()
  await btn('地图定位至书店').click()
  await page.waitForFunction(()=>Math.abs(+document.querySelector('.drift__canvas').dataset.x-17)<.01)
  await btn('翻开文章明信片').click()
  await book.locator('.journalStory').first().waitFor()
  await page.waitForTimeout(300)
  const parked=await state()
  await checkHere()
  const scroll=book.locator('.islandBook__scroll')
  await scroll.evaluate(e=>{e.scrollTop=390})
  const scrollPosition=await scroll.evaluate(e=>e.scrollTop)
  await book.locator('.journalCopy h2 button').nth(3).click()
  await book.locator('.articleContent h2,.articleContent h1').first().waitFor()
  await checkHere()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(350)
  await page.keyboard.up('KeyW')
  assert(JSON.stringify(parked)===JSON.stringify(await state()),'Car moved under reader')
  await btn('返回').click()
  await book.locator('.journalStory').first().waitFor()
  await page.waitForTimeout(830)
  assert(await book.locator('.islandBook__leaf').evaluate(el=>getComputedStyle(el).display==='none'||getComputedStyle(el).opacity==='0'),'Page turn covers text after Back')
  const restored=await scroll.evaluate(e=>e.scrollTop)
  assert(Math.abs(scrollPosition-restored)<2,'Lost reading position '+scrollPosition+' -> '+restored)
  await closeBook()
  await checkHere()
  await page.waitForTimeout(340)
  assert(JSON.stringify(parked)===JSON.stringify(await state()),'Parking lost after closing')
  const entries=[
    ['首页','home','.plazaPage'],['文章','notes','.shelfRoot'],['创作','work','.modelPlates'],
    ['分类','category','.topicAtlas'],['标签','tag','.tagStall'],['归档','archive','.archiveRoot'],
    ['留言板','guestbook','.letterForm'],['关于','about','.islandPassport']
  ]
  const tested=[]
  for(const [name,id,selector] of entries){
    await page.locator('.navMenu').getByRole('button',{name,exact:true}).click()
    await book.locator(selector).waitFor()
    assert(await book.getAttribute('data-station')===id,'Wrong chapter for '+name)
    await checkHere()
    await closeBook()
    tested.push(name)
  }
  await page.keyboard.press('KeyE')
  await page.getByRole('dialog',{name:'书店 / 文章'}).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.drift__passing button').click()
  await book.locator('.shelfRoot').waitFor()
  await page.keyboard.press('Escape')
  await book.waitFor({state:'detached'})
  await checkHere()
  await btn(/进入经典博客/).click()
  await page.locator('.homeTop').waitFor()
  assert(!await car.count(),'Driving engine remained in the classic blog')
  await page.reload()
  await page.locator('.homeTop').waitFor()
  await page.locator('.homeSlide').first().click()
  await page.waitForURL('**/?page=article&id=*')
  await page.locator('.articlePageRoot').waitFor()
  assert(await book.count()===0,'Classic article appeared in the island book')
  await page.goBack()
  await page.locator('.homeTop').waitFor()
  await btn(/进入海岛模式/).click()
  await btn(/出发，环岛兜风/).waitFor()
  assert(page.url()===home,'Switch did not return home')
  await page.unroute('**/api/**')
  return {tested,parked,restored,classic:true,url:page.url()}
}
