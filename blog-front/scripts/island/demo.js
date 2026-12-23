// For npm run demo. Run with playwright-cli run-code --filename scripts/island/demo.js
// prettier-ignore
async (page) => {
  page.setDefaultTimeout(7000)
  const base='http://127.0.0.1:4173/'
  const errors=[],requests=[]
  const onRequest=r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requests.push(r.url())}
  const onError=e=>errors.push(String(e))
  page.on('request',onRequest)
  page.on('pageerror',onError)
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
  const book=page.locator('.islandBook')
  const button=(root,name)=>root.getByRole('button',{name,exact:typeof name==='string'})
  const open=async label=>{
    const menu=book.locator('.islandBook__menu')
    if(await menu.isVisible())await menu.click()
    await button(book.locator('.islandBook__tabs'),label).click()
    await book.locator('main.journalMain').waitFor()
    assert(page.url()===base,'URL changed on '+label)
  }
  const stories=async count=>{
    await book.locator('.journalStory').first().waitFor({timeout:6000})
    assert(await book.locator('.journalStory').count()===count,'Wrong number of stories')
  }
  const select=async (selector,option)=>{
    await button(book.locator(selector),option).click()
    await book.locator(selector+' button[aria-pressed=true][aria-label="'+option+'"]').waitFor()
  }
  const checkCar=async()=>assert(await page.evaluate(()=>document.querySelector('canvas.drift__canvas')===window.__carDemo&&history.length===window.__historyDemo),'Drive scene or history changed')
  try{
    await page.setViewportSize({width:1440,height:900})
    await page.goto(base)
    await page.locator('.modeSwitch').first().waitFor()
    if(await button(page,/进入海岛模式/).count())await button(page,/进入海岛模式/).click()
    await button(page,/跳过开场|出发，环岛兜风/).waitFor({timeout:20000})
    if(await button(page,/跳过开场/).isVisible())await button(page,/跳过开场/).click({timeout:15000})
    await button(page,/出发，环岛兜风/).waitFor()
    await page.evaluate(()=>{window.__historyDemo=history.length;window.__carDemo=document.querySelector('canvas.drift__canvas')})
    // Sample transitions on the compositor's frame clock. A lazy import used
    // to flash a blank page before the themed chapter was ready.
    await page.evaluate(()=>{
      const blank=[]
      window.__chapterFrames={blank,count:0,frame:0}
      const sample=()=>{
        const book=document.querySelector('.islandBook')
        if(book){
          window.__chapterFrames.count++
          if(!book.querySelector('main,article')&&blank.length<10)blank.push(book.dataset.station)
        }
        window.__chapterFrames.frame=requestAnimationFrame(sample)
      }
      sample()
    })
    await button(page.locator('.navMenu'),'首页').click()
    await book.locator('.stampCollection').waitFor()
    assert(await book.locator('.stampCollection button').count()===9,'Missing stamps')
    await open('创作实验')
    await book.locator('.modelStage canvas[data-loaded]').waitFor({timeout:9000})
    const models=new Set()
    for(let i=0;i<9;i++){
      await button(book,'下一个模型').click()
      models.add(await book.locator('figcaption strong').textContent())
      const model=book.locator('.modelStage canvas')
      await model.press('ArrowRight')
      await model.press('Home')
    }
    assert(models.size===9,'Missing exhibit')
    await button(book,'下一个模型').click()
    await book.locator('.journalCopy h2 button').first().click()
    await book.locator('.journalOutline summary').click()
    await book.locator('.journalOutline button').last().click()
    await book.locator('.journalRelated').first().click()
    await book.locator('.journalDetour').click()
    await book.locator('.modelStage canvas[data-loaded]').waitFor({timeout:9000})
    assert((await book.locator('figcaption strong').textContent())==='车库','Exhibit selection lost')
    await open('时光归档')
    const year=book.locator('.campYear').first()
    await year.click()
    assert(await year.getAttribute('aria-expanded')==='false','Year did not collapse')
    await button(book.locator('.campTrail'),'2026').click()
    await book.locator('.archiveItem').first().waitFor()
    assert(await year.getAttribute('aria-expanded')==='true','Year link did not expand list')
    await open('关于我')
    await button(book,'翻转个人护照').click()
    await book.locator('.islandPassport[aria-pressed=true]').waitFor()
    await book.getByText('6 篇文章',{exact:false}).first().waitFor({timeout:3000})
    await checkCar()
    await page.setViewportSize({width:390,height:844})
    await open('文章分类')
    await select('.topicAtlas','前端开发')
    await stories(2)
    await book.locator('.journalCopy h2 button').first().click()
    await book.locator('.articleContent').waitFor()
    await button(book,'#React').click()
    await stories(1)
    await book.locator('.islandBook__back').click()
    await book.locator('.articleContent').waitFor()
    await book.locator('.islandBook__back').click()
    await stories(2)
    assert(await button(book.locator('.topicAtlas'),'前端开发').getAttribute('aria-pressed')==='true','Lost selected route')
    await open('话题标签')
    await select('.tagStall','Blender')
    await stories(1)
    assert((await book.locator('.journalCopy h2').textContent()).includes('灯塔'),'Wrong tag match')
    await open('站内搜索')
    const field=book.getByLabel('手记关键词')
    await field.fill('Three.js')
    await field.press('Enter')
    await book.locator('.searchRoot').getByText(/找到 2 篇文章/).waitFor()
    await stories(2)
    await button(book,'最多阅读').click()
    assert(await button(book,'最多阅读').getAttribute('aria-pressed')==='true','Search sort failed')
    await open('留言板')
    await book.locator('#letterContent').fill('给海边邮局留下的本地测试明信片')
    await open('关于我')
    assert(await button(book,'翻转个人护照').getAttribute('aria-pressed')==='true','Passport was reset')
    await open('留言板')
    assert((await book.locator('#letterContent').inputValue()).includes('测试明信片'),'Draft was reset')
    await button(book,'发表留言').click()
    await book.locator('.mailEnvelope p').getByText('给海边邮局留下的本地测试明信片').waitFor()
    await book.locator('.mailEnvelope button').nth(1).click()
    assert((await book.locator('.mailEnvelope p').textContent()).includes('灯塔'),'Wrong envelope')
    await open('文章书架')
    await stories(6)
    await book.locator('.journalCopy h2 button').first().click()
    await book.locator('.articleContent').waitFor()
    await button(book,'点赞').click()
    await button(book,'收藏').click()
    for(const action of ['点赞','收藏'])assert(await button(book,action).getAttribute('aria-pressed')==='true',action+' failed')
    await book.locator('textarea').first().fill('从星夜随笔发来的本地评论')
    await button(book,'发表评论').click()
    await book.getByText('从星夜随笔发来的本地评论').waitFor({timeout:4000})
    await checkCar()
    await button(book,'合上手记，返回小岛').click()
    await book.waitFor({state:'detached'})
    await checkCar()
    await page.setViewportSize({width:1440,height:900})
    await button(page.locator('.navMenu'),'留言板').click()
    await book.locator('#letterContent').waitFor()
    assert(await book.locator('#letterContent').inputValue()==='','Draft leaked between sessions')
    await button(book,'合上手记，返回小岛').click()
    await book.waitFor({state:'detached'})
    const frames=await page.evaluate(()=>window.__chapterFrames)
    assert(frames.count>0&&!frames.blank.length,'Blank frames during page turns '+JSON.stringify(frames))
    assert(errors.length===0&&requests.length===0,JSON.stringify({errors,requests}))
    return {passed:true,models:models.size,frames:frames.count,errors,requests}
  }finally{
    await page.evaluate(()=>{
      if(window.__chapterFrames)cancelAnimationFrame(window.__chapterFrames.frame)
      delete window.__chapterFrames
    })
    page.setDefaultTimeout(30000)
    page.off('request',onRequest)
    page.off('pageerror',onError)
  }
}
