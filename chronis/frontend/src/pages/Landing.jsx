import { Link } from 'react-router-dom';
import ThemeToggle from '../components/ThemeToggle';
import MemoryFlow from '../components/MemoryFlow';
import ChronisExplorer from '../components/ChronisExplorer';

const steps = [
  {
    number: '01',
    title: 'Capture what matters',
    body: 'Add an event yourself or send one from a registered device. Your notes stay connected to where they came from.',
  },
  {
    number: '02',
    title: 'Let patterns become memories',
    body: 'Chronis spots clear decisions, intentions, and repeated notes using simple, transparent rules.',
  },
  {
    number: '03',
    title: 'Ask and see the evidence',
    body: 'Search your memories with a question. Answers link back to the events that support them—or say when there is no match.',
  },
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to="/" className="logo landing-brand"><b />Chronis</Link>
        <nav aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#privacy">Your data</a>
        </nav>
        <div className="landing-nav-actions">
          <ThemeToggle />
          <Link className="landing-login" to="/login">Log in</Link>
          <Link className="btn primary landing-nav-cta" to="/signup">Get started</Link>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow"><i /> PERSONAL MEMORY, MADE SEARCHABLE</span>
            <h1>Remember the things you meant to remember.</h1>
            <p className="landing-lede">
              Chronis turns everyday notes and captured events into personal memories you can search,
              question, and trace back to their source.
            </p>
            <div className="landing-actions">
              <Link className="btn primary landing-btn" to="/signup">Create your account <span aria-hidden="true">→</span></Link>
              <a className="landing-text-link" href="#how-it-works">See how it works</a>
            </div>
            <p className="landing-note">Your memories, grounded in your own events.</p>
          </div>

          <div className="landing-demo" aria-label="Illustrative example of asking Chronis about a saved decision">
            <div className="landing-demo-top">
              <span><b /> CHRONIS <span className="landing-demo-slash">/</span> ASK</span>
              <span className="landing-demo-live"><i /> YOUR PRIVATE SPACE</span>
            </div>
            <div className="landing-demo-content">
              <span className="landing-demo-label">YOUR QUESTION</span>
              <p className="landing-demo-question">When did I decide to plan my week?</p>
              <div className="landing-demo-answer">
                <span className="landing-demo-label">A GROUNDED ANSWER</span>
                <p>You recorded this decision on May 14.</p>
                <div className="landing-citation">
                  <span>↳</span>
                  <div><small>SOURCE EVENT · MAY 14</small><p>“I decided to plan my week on Sundays.”</p></div>
                </div>
              </div>
              <div className="landing-demo-foot"><span>Answers link back to their sources</span><span>↗</span></div>
            </div>
            <div className="landing-demo-caption">A small example of memory with context.</div>
          </div>
        </section>

        <section className="landing-trust" aria-label="Product principles">
          <span>BUILT AROUND YOUR OWN LIFE</span>
          <div><i /> Source-linked memories</div>
          <div><i /> Rules you can understand</div>
          <div><i /> Export or erase your data</div>
        </section>

        <section className="landing-how" id="how-it-works">
          <div className="landing-section-heading">
            <span className="landing-eyebrow">FROM MOMENTS TO MEANING</span>
            <h2>A personal memory system—not another feed.</h2>
            <p>Keep useful moments together, then find them when you need them.</p>
          </div>
          <div className="landing-steps">
            {steps.map((step) => (
              <article className="landing-step" key={step.number}>
                <span className="landing-step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </article>
            ))}
          </div>
          <div className="landing-rule">
            <span className="landing-rule-mark">“</span>
            <p>
              Chronis looks for sentences like <code>I decided…</code> and <code>I will…</code>,
              and can notice a note repeated on three different days within 30 days.
            </p>
            <span className="landing-rule-label">CLEAR, EXPLAINABLE RULES</span>
          </div>
        </section>

        <MemoryFlow />

        <ChronisExplorer />

        <section className="landing-privacy" id="privacy">
          <div>
            <span className="landing-eyebrow">YOU STAY IN CONTROL</span>
            <h2>Your history should belong to you.</h2>
            <p>
              Review the events behind a memory, manage your connected devices, export your data,
              or erase events and your account from Privacy &amp; Settings.
            </p>
          </div>
          <div className="landing-privacy-list">
            <div><span>01</span><strong>See the source</strong><small>Memories link to the events they came from.</small></div>
            <div><span>02</span><strong>Take your data</strong><small>Request and download an export.</small></div>
            <div><span>03</span><strong>Delete when you choose</strong><small>Erase selected events or your account.</small></div>
          </div>
        </section>

        <section className="landing-bottom">
          <div><span className="landing-eyebrow">START WITH WHAT YOU REMEMBER</span><h2>Make your moments easier to find.</h2></div>
          <Link className="btn primary landing-btn" to="/signup">Get started with Chronis <span aria-hidden="true">→</span></Link>
        </section>
      </main>

      <footer className="landing-footer">
        <Link to="/" className="logo landing-brand"><b />Chronis</Link>
        <span>A personal memory, with receipts.</span>
        <Link to="/login">Already have an account? Log in</Link>
      </footer>
    </div>
  );
}
