import React, { useState } from 'react'
import {NavLink} from 'react-router-dom'
import MusicCarousel from '../components/MusicCarousel'
import Contact from '../components/Contact'
import supervisor from '../assets/supervisor.webp'
import Carousel from '../components/Carousel'
import '../styles/About.css'

const FACTS = [
  { label: 'Where', value: 'Gordon Center, basement' },
  { label: 'SESSION LENGTH', value: '2–4 hours' },
  { label: 'Run by', value: 'Colby Student engineers' },
  { label: 'Join Us for Mix Club', value: 'Mondays, 4:45' },
]

const STEPS = [
  {
    title: 'Bring your music',
    body: 'Whether you\'re a beginner or an experienced musician, think about what you want to create. It can be an EP, albulm or a recorded rehersal',
  },
  {
    title: 'Fill out our booking form',
    body: 'Visit our booking page to select a time slot and provide details about your project. Our team will review your request and confirm your session.',
  },
  {
    title: 'Create your tracks',
    body: 'Your engineer runs the board and mixes your audio. We\'ll help you capture your ideas and make them sound their best.',
  },
]

const ENGINEERS = [
  { name: 'Rafi Aronson',
    year: '2027',
    bio: 'Hey, my name is Rafi, I’m a senior and the VP of the Recording studio! Im experienced using Logic as my software of choice, but I am also comfortable with Pro Tools, FL, and Ableton. I am a producer first and foremost, but have studio experience with songwriting, vocal performance, instrumental recording, and sound design. My personal music is rooted in my foundation as a jazz pianist and hip hop producer, but I am fairly interdisciplinary in my approach to song creation. I love collaboration and want to help any student musician out in getting their works finished!',
  }, 
  { name: 'Anna Nelson',
    year: '2029',
    bio: 'I’m a sophomore double majoring in Environmental Science and Music. I love bossa nova, jazz, indie pop and alternative music. My favorite artists are Laufey, FINNEAS, and Clairo. I also play piano, guitar, and saxophone.',
  },
  { name: 'Henry Olson',
    year: '2027',
    bio: 'I am a senior at Colby College (Class of 2027) majoring in Computer Science with minors in Music and Mathematics. As one of the first students to use Colby’s recording studio, I have been an active member of the studio community since my sophomore year, spending countless hours recording, producing, and developing my skills as a musician and audio engineer. Now serving as president of the recording studio, I hope to foster a welcoming, collaborative environment where students of all musical backgrounds can explore their creativity, build technical skills, and bring their musical ideas to life. Outside the studio, I enjoy songwriting, composing, and playing a variety of instruments.',
  },
  { name: 'Sharvil Bijumalla',
    year: '2028',
    bio: 'I\'ve worked as a studio manager at Colby since my first year, engineering and producing sessions across singer-songwriter, house, and rock. I\'m comfortable in any genre, and my favorite artists are Daft Punk, Soundgarden, and Tyler, the Creator. I\'m also available for session work on guitar and bass. Whether you need live tracking, sample chopping, or mixing, I\'m happy to jump in.',
  },
  { name: 'Miles Romm',
    year: '2029',
    bio: 'Hi I’m miles Romm I’m class of 2029, I’m a singer/songwriter who plays guitar both acoustic and electric! Mainly I write music! Check out my Spotify at miles Romm! Check out my instagram milesrommmusic!',
  },
  { name: 'Zoe Paley',
    year: '2028',
    bio: 'I\'m a junior, and my music taste falls somewhere between Steely Dan, Adrianne Lenker and Better Oblivion Community Center. I\'m drawn to folk, folk-pop, rock and indie, so you\'re as likely to catch me with a stripped-back acoustic record as with a polished \'70s rock groove.',
  }, 
  
]

const SOFTWARE = [
  { name: 'Pro Tools' },
  { name: 'Ableton' },
  { name: 'Logic' },
]

function EngineerCarousel({ engineers }) {
  const [i, setI] = useState(0)
  const [dir, setDir] = useState('next')
  const n = engineers.length
  const e = engineers[i]

  const go = (step) => {
    setDir(step > 0 ? 'next' : 'prev')
    setI((i + step + n) % n) // wraps around = infinite
  }

  return (
    <div className="ap-carousel">
      <button type="button" className="ap-carousel__btn" onClick={() => go(-1)} aria-label="Previous engineer">←</button>

      {/* hidden copies of every card share one grid cell, so the visible card is always as tall as the longest bio */}
      <div className="ap-engineer-stage">
        {engineers.map((x, j) => j !== i && (
          <div key={x.name} className="ap-engineer ap-engineer--ghost" aria-hidden="true">
            <h3>{x.name}</h3>
            <p className="ap-engineer__year">Class of {x.year}</p>
            <p>{x.bio}</p>
          </div>
        ))}
        <div key={i} className={`ap-engineer ap-engineer--${dir}`}>
          <h3>{e.name}</h3>
          <p className="ap-engineer__year">Class of {e.year}</p>
          <p>{e.bio}</p>
        </div>
      </div>

      <button type="button" className="ap-carousel__btn" onClick={() => go(1)} aria-label="Next engineer">→</button>
    </div>
  )
}


function About() {
  return (
    <div className="about-page-wrapper">
    <main className="about-page">
      {/* ---------- Hero ---------- */}
      <header className="ap-hero">
        <p className='ap-kicker'>About us</p>
        <h1 className="ap-title">
          WELCOME to <span>the studio at colby</span>
        </h1>


        <dl className="ap-facts">
          {FACTS.map((f) => (
            <div key={f.label} className="ap-fact">
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      {/* ---------- 01 The space ---------- */}
      <section className="ap-section">
        <div className="ap-label">
          <h2>The space</h2>
        </div>
        <div className="ap-body">
          <p className="ap-dropcap">
            The Gordon Center opened in late 2023, and the studio was finished
            in early 2024. It is open to every Colby student, with a member of the
            Mixing Club there to supervise. There’s plenty of room in the
            recording space to bring in just about any instrument or ensemble, and the
            managers will help you get it recorded.
          </p>
        </div>
      </section>

      <section className="ap-section">
        <div className="ap-label">
          <h2>Meet the supervisor</h2>
        </div>
        <div className="ap-body">
          <img src={supervisor} alt="supervisor" />
          <p className="ap-dropcap">
            The Studio at Colby is supervised by Alex Fulton. Alex is a music producer, sound designer, and audio engineer. 
            He has produced original music and sound design for series on Showtime, Netflix, BET, and CBS, and for 
            brands including Google, Nike, Mazda, General Mills, GSK, and John Deere, among others.
             His company, Fulton Street Media Group, implements the science behind music’s ability to 
             encode and recall memory in custom executions for advertising, health, and education.
          </p>
          <p>
            In addition to his professional work, Fulton is an instructor of audio engineering and music production at Colby College,
             where he oversees the Gordon Center Mixdown Studio. His Jan Plan course, Studio Recording Techniques, trains students in 
             the use of the facility and immerses them in the processes of music production. Students who complete the course are eligible 
             to be hired as Studio Managers in the Mixdown Studio.
          </p>
          <p>
            Fulton also maintains a private recording studio and venue in downtown Waterville, where he produces records
             with local and visiting artists and hosts live immersive music and multimedia events.
          </p>
        </div>
      </section>

      {/* ---------- 02 How it works ---------- */}
      <section className="ap-section">
        <div className="ap-label">
          <h2>How it works</h2>
        </div>
        <div className="ap-body">
          <ol className="ap-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="ap-step">
                <span className="ap-step__num">{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- 03 The engineers ---------- */}
      <section className="ap-section">
        <div className="ap-label">
          <h2>The engineers</h2>
        </div>
        <div className="ap-body">
          <p>
            Every session is run by a student engineer. Each one has taken a
            JanPlan course, been tested on every part of the studio, and is paid
            to run sessions for the Colby community.
          </p>
          <p>
            One might lean toward rap and hip hop beats, another toward folk and
            the blues. All of them can teach you the fundamentals of music
            production and performance.
          </p>
          
           <EngineerCarousel engineers={ENGINEERS} />
           <h3 className="ap-heading">Software</h3>

          <ul className="ap-tags" aria-label="Software the engineers know">
            {SOFTWARE.map((s) => (
              <li key={s.name} className={s.soon ? 'ap-tag ap-tag--soon' : 'ap-tag'}>
                {s.name}
                {s.soon && <small>coming</small>}
              </li>
            ))}
          </ul>
          <p className="ap-note">
            Use something else? The managers can request it through the music
            department. It’s usually approved within about a week.
          </p>

        </div>
      </section>


      {/* ---------- Pull quote ---------- */}
      <figure className="ap-quote">
        <blockquote>
          It’s really a hub for student artists to both work together and also
          learn from each other. And I think that’s very special to have that
          with institutional support.
        </blockquote>
        <figcaption>Rafi Aronson ’27, engineer</figcaption>
      </figure>


      {/* ---------- 04 Mix Club ---------- */}
      <section className="ap-section">
        <div className="ap-label">
          <h2>Mix Club</h2>
        </div>
        <div className="ap-body">
          <div className="ap-when">
            <span className="ap-when__day">Mondays</span>
            <span className="ap-when__time">4:30 p.m.</span>
            <span className="ap-when__place">Film screening room, next to the studio</span>
          </div>
          <p>
            Mix Club happens alongside studio time. Alex Fulton, an instructor
            of audio engineering and music production, picks a track the room
            likes and the group takes it apart together. Join us to learn more!
          </p>
        </div>
      </section>

      <Carousel />

      {/* ---------- CTA ---------- */}
      <section className="ap-cta">
        <h2>Book us today</h2>
        <p>
          The Studio is a place for growth and discovery. Book a session and see
          what you make.
        </p>
        <NavLink className="ap-cta__btn" to="/booking">Book a session</NavLink>
      </section>


    </main>
      <MusicCarousel />
      <Contact />
    </div>
  )
}

export default About
