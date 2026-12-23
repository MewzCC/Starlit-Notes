// A function expression consumed by playwright-cli; a leading semicolon is invalid here.
// prettier-ignore
async (page) => {
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('http://127.0.0.1:4173/')
  await page.getByRole('button',{name:/跳过开场/}).click()
  await page.getByRole('button', { name: /出发，环岛兜风/ }).click()
  await page.getByRole('button', { name: '回到出发点' }).click()
  await page.getByRole('button',{name:'目录 ☰'}).click()
  await page.getByRole('button',{name:'地图定位至书店'}).click()
  await page.waitForFunction(
    () => Math.abs(+document.querySelector('canvas').dataset.x - 17) < 0.01,
  )
  await page.keyboard.press('Escape')
  await page.keyboard.down('Space')
  await page.keyboard.down('KeyD')
  await page.waitForFunction(
    () => Number(document.querySelector('canvas').dataset.yaw) < -1.5,
    {},
    { timeout: 15000 },
  )
  await page.keyboard.up('KeyD')
  await page.keyboard.up('Space')
  await page.keyboard.down('KeyW')
  await page.waitForFunction(
    () => Number(document.querySelector('canvas').dataset.x) < 9.4,
    {},
    { timeout: 8000 },
  )
  await page.keyboard.up('KeyW')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => Number(document.querySelector('canvas').dataset.speed) < 2)
  await page.keyboard.down('KeyA')
  await page.waitForFunction(
    () => Number(document.querySelector('canvas').dataset.yaw) > -0.08,
    {},
    { timeout: 15000 },
  )
  await page.keyboard.up('KeyA')
  await page.keyboard.up('Space')
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(
      () => Number(document.querySelector('canvas').dataset.propsMoved) > 0,
      {},
      { timeout: 10000 },
    )
  } finally {
    await page.keyboard.up('KeyW')
  }
  const props = await page.locator('canvas').getAttribute('data-props-moved')
  await page.getByRole('button', { name: /岛民图鉴/ }).click()
  await page.getByRole('button', { name: '寻找慢慢' }).click()
  // Residents wander, so finding one no longer guarantees a straight approach
  // down the western road. Verify the visit, then use the fixed lookout pad.
  await page.waitForFunction(()=>{
    const car=document.querySelector('canvas')
    const resident=JSON.parse(car.dataset.residents).find(r=>r.id==='capy')
    return Math.hypot(+car.dataset.x-resident.x,+car.dataset.z-resident.z)<7
  })
  await page.keyboard.press('KeyR')
  await page.getByRole('button',{name:'目录 ☰'}).click()
  await page.getByRole('button',{name:'地图定位至瞭望台'}).click()
  await page.getByRole('dialog',{name:'瞭望台 / 搜索'}).waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.down('KeyS')
  await page.waitForFunction(
    () => Number(document.querySelector('canvas').dataset.z) < -44,
    {},
    { timeout: 15000 },
  )
  await page.waitForTimeout(900)
  await page.keyboard.up('KeyS')
  const boundary = await page.locator('canvas').getAttribute('data-z')
  if (+boundary < -45.5 || +boundary > -44) throw Error('North beach boundary failed at '+boundary)
  await page.getByRole('button', { name: '开启声音' }).click()
  await page.waitForFunction(
    () => document.querySelector('canvas').dataset.audioState === 'running',
  )
  const sound = await page.locator('canvas').getAttribute('data-audio-state')
  await page.getByRole('button', { name: '关闭声音' }).click()
  await page.evaluate((v) => (window.__physicsCheck = v), {
    propsMoved: props,
    boundaryZ: boundary,
    sound,
  })
}
