import React, { useEffect, useState } from 'react'
import { format } from 'date-fns'
import Contact from '../components/Contact'
import "../styles/Archive.css"
import Carousel from '../components/Carousel'

function NewsItem({ item }) {
  const [open, setOpen] = useState(false)

  return (
    <li className="news-item">
      <time className="news-item__date" dateTime={item.date}>
        {format(new Date(`${item.date}T00:00`), 'MMMM d, yyyy')}
      </time>

      <article className="news-item__body">

        <h3 className="news-item__title">
          <a href={item.link} target="_blank" rel="noopener noreferrer">
            {item.title}
          </a>
        </h3>

        <p className="news-item__byline">By {item.author} ({item.source})</p>

        <p className={`news-item__summary ${open ? "is-open" : ""}`}>
          {item.summary}
        </p>

        <div className="news-item__actions">
          <button
            type="button"
            className="news-item__toggle"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
          >
            {open ? "Show less" : "Read more"}
          </button>

          <a
            className="news-item__link"
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
          >
            Full story on {item.source} ↗
          </a>
        </div>
      </article>
    </li>
  )
}



/** News and playlists come from the database; staff edit them at /admin/archive */
function Archive() {
  const [archive, setArchive] = useState({ news: [], playlists: [] })

  useEffect(() => {
    fetch('/api/archive')
      .then((r) => r.json())
      .then(setArchive)
      .catch(() => {})
  }, [])

  return (
    <div>
        <div className='archive-page'>
        <header className="archive-hero">
          <p className='archive-kicker'>Archive</p>
            <h1 className="archive-title">
            The Studio at Colby <span>ARCHIVE</span>
            </h1>
        </header>

        <section className="archive-section" aria-labelledby="news-heading">
            <div className="archive-label">
                <h2 id="news-heading">In the news</h2>
            </div>

            <ol className="news-list">
                {archive.news.map((item) => (
                <NewsItem key={item.id} item={item} />
                ))}
            </ol>
        </section>
               <Carousel />


        <section className="archive-section" aria-labelledby="tracks-heading">
        <div className="archive-label">
            <h2 id="tracks-heading">Featured tracks</h2>
        </div>

        <ul className="playlist-list">
            {archive.playlists.map((p) => (
            <li key={p.id} className="playlist">
                <div className="playlist__head">
                <h3 className="playlist__title">{p.title}</h3>
                <a
                    className="news-item__link"
                    href={p.link}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Open in Samply ↗
                </a>
                </div>

                <iframe
                className="playlist__frame"
                src={p.embed}
                title={`${p.title} playlist`}
                loading="lazy"
                allow="autoplay; clipboard-write"
                />
            </li>
            ))}
        </ul>
        </section>
        </div>
        <Contact />
    </div>
  )
}

export default Archive