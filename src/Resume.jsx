import { PROFILE, COLLEGE, COMPANIES, SKILLS } from './data'

/* Plain HTML resume after the 3D story: readable by recruiters in a hurry,
   search engines, link previews and screen readers, and without WebGL. */
export default function Resume() {
  const jobs = [...COMPANIES].reverse() // most recent first
  return (
    <main id="resume" className="resume" aria-labelledby="resume-title">
      <div className="resume-in">
        <header className="r-head">
          <img
            src={import.meta.env.BASE_URL + 'img/me.webp'}
            alt={PROFILE.name}
            width="88"
            height="88"
            className="r-photo"
            loading="lazy"
            onError={(e) => {
              // no real photo yet: use the cartoon portrait
              e.currentTarget.onerror = null
              e.currentTarget.src = import.meta.env.BASE_URL + 'img/avatar-256.webp'
            }}
          />
          <div>
            <h1 id="resume-title">{PROFILE.name}</h1>
            <p className="r-title">{PROFILE.title}</p>
            <p className="r-meta">{PROFILE.location}</p>
          </div>
          <div className="r-actions">
            <a className="btn primary" href={PROFILE.linkedin} target="_blank" rel="noreferrer">Connect on LinkedIn</a>
            <button className="btn" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to the 3D story</button>
          </div>
        </header>

        <section aria-labelledby="r-about">
          <h2 id="r-about">About</h2>
          <p className="r-summary">{PROFILE.summary}</p>
        </section>

        <section aria-labelledby="r-exp">
          <h2 id="r-exp">Experience</h2>
          <ol className="r-jobs">
            {jobs.map((c) => (
              <li key={c.key} className="r-job">
                <div className="r-job-head">
                  <h3>{c.name}</h3>
                  <span className="r-dates">{c.dates}</span>
                </div>
                {c.roles ? (
                  <p className="r-role">{c.roles.map((r) => `${r.role} (${r.dates})`).join(' · ')}</p>
                ) : (
                  <p className="r-role">{c.role}</p>
                )}
                <ul>
                  {(c.resume || c.points).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="r-edu">
          <h2 id="r-edu">Education</h2>
          <div className="r-job">
            <div className="r-job-head">
              <h3>{COLLEGE.name}</h3>
              <span className="r-dates">{COLLEGE.joined} – {COLLEGE.passed}</span>
            </div>
            <p className="r-role">{COLLEGE.degree}</p>
          </div>
        </section>

        <section aria-labelledby="r-skills">
          <h2 id="r-skills">Skills</h2>
          <dl className="r-skills">
            {SKILLS.map((g) => (
              <div key={g.group}>
                <dt>{g.group}</dt>
                <dd>
                  {g.items.map((i) => (
                    <span key={i} className="chip">{i}</span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <footer className="r-foot">
          <p>Let's build something together.</p>
          <a className="btn primary" href={PROFILE.linkedin} target="_blank" rel="noreferrer">Connect on LinkedIn</a>
        </footer>
      </div>
    </main>
  )
}
