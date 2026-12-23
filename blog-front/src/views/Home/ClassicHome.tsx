import { useEffect, useRef, useState } from 'react'
import type { Route } from '../../types/route'
import ArticleCard from './ClassicCard'
import './home-page.css'
import { useArticles } from '../../components/Article/useArticles'
import { ArticleListStatus } from '../../components/Article/ArticleList'
import HomeSidebar from './HomeSidebar'
import coverVideo from '../../assets/videos/bg_main.mp4'

export default function ClassicHome({ onNavigate }: { onNavigate: (next: Route) => void }) {
  const results = useArticles({}, 20)
  const { articles } = results
  const [paused, setPaused] = useState(false)
  const swipe = useRef<number | null>(null)
  const swiped = useRef(false)
  const [slide, setSlide] = useState(0)
  const topArticles = articles.slice(0, 4)
  const listArticles = articles.length > 4 ? articles.slice(4) : articles
  const count = topArticles.length

  useEffect(() => {
    if (count < 2 || paused || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (!document.hidden) setSlide((s) => (s + 1) % count)
    }, 5200)
    return () => window.clearInterval(id)
  }, [count, paused])

  return (
    <div className="homeRoot">
      <main className="homeMain">
        {topArticles.length > 0 && (
          <section className="homeTop" aria-label="置顶文章">
            <div className="homeTopHead">
              <h1 className="homeH1">博客首页</h1>
            </div>

            <div
              className="homeCarousel"
              role="region"
              aria-roledescription="carousel"
              aria-label="置顶文章轮播"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
              onTouchStart={(e) => {
                swipe.current = e.touches[0].clientX
                swiped.current = false
              }}
              onTouchEnd={(e) => {
                if (swipe.current === null) return
                const dx = swipe.current - e.changedTouches[0].clientX
                swipe.current = null
                if (Math.abs(dx) > 45) {
                  swiped.current = true
                  setSlide((s) => (s + Math.sign(dx) + count) % count)
                }
              }}
            >
              <div className="homeCarouselViewport">
                {topArticles.some((a) => !a.cover) && (
                  <video
                    className="classicCover"
                    src={coverVideo}
                    aria-hidden="true"
                    muted
                    loop
                    playsInline
                    autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches}
                  />
                )}
                <div
                  className="homeCarouselTrack"
                  style={{ transform: `translate3d(-${slide * 100}%, 0, 0)` }}
                >
                  {topArticles.map((x, i) => (
                    <article
                      key={x.id}
                      className="homeSlide"
                      aria-roledescription="slide"
                      aria-label={x.title}
                      aria-hidden={i === slide ? 'false' : 'true'}
                      onClick={() => {
                        if (!swiped.current) onNavigate({ name: 'article', params: { id: x.id } })
                        swiped.current = false
                      }}
                      onMouseDown={() => {
                        swiped.current = false
                      }}
                      tabIndex={i === slide ? 0 : -1}
                      role="button"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onNavigate({ name: 'article', params: { id: x.id } })
                        }
                      }}
                    >
                      <div
                        className="homeSlideBg"
                        aria-hidden="true"
                        style={{ backgroundImage: x.cover ? `url(${x.cover})` : undefined }}
                      />
                      <div className="homeSlideOverlay" aria-hidden="true" />
                      <div className="homeSlideContent">
                        <h2 className="homeSlideTitle">{x.title}</h2>
                        <p className="homeSlideSummary">{x.summary}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div className="homeCarouselControls">
                <div className="homeDots" role="group" aria-label="轮播分页">
                  {topArticles.map((x, i) => (
                    <button
                      key={x.id}
                      className={i === slide ? 'homeDot homeDotActive' : 'homeDot'}
                      type="button"
                      aria-label={`切换到第 ${i + 1} 张`}
                      aria-pressed={i === slide ? 'true' : 'false'}
                      onClick={() => setSlide(i)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="homeBody">
          <div className="homeContent">
            <div className="homeList">
              {listArticles.map((x) => (
                <ArticleCard
                  key={x.id}
                  article={x}
                  onClick={() => onNavigate({ name: 'article', params: { id: x.id } })}
                />
              ))}
            </div>
            <ArticleListStatus results={results} empty="还没有发布文章。" />
          </div>
          <HomeSidebar onNavigate={onNavigate} />
        </section>
      </main>
    </div>
  )
}
