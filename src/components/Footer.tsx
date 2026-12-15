/* NUVEL — footer (editorial split). */
import { LogoMark } from "./LogoMark";
import { NAV } from "./Nav";
import { STUDIO } from "../data";
import type { Go } from "../router";
import { routeHref } from "../router";

export function Footer({ go, name }: { go: Go; name: string }) {
  const links = NAV.filter((n) => n.k !== "home");
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="foot-main">
          <div className="foot-lead reveal">
            <div className="eyebrow">Got something to build?</div>
            <h2 className="foot-headline">
              Let's make it <span className="serif">fast</span> and unforgettable.
            </h2>
            <div className="foot-lead-row">
              <a className="foot-link" href={routeHref("contact")} onClick={(e) => { e.preventDefault(); go("contact"); }}>
                Start a project →
              </a>
              <span className="foot-status">
                <i className="foot-dot" /> Available for new projects
              </span>
            </div>
          </div>

          <div className="foot-links">
            <nav className="foot-col">
              <span className="eyebrow">Explore</span>
              {links.map((n) => (
                <a key={n.k} className="muted-8" href={routeHref(n.k)} onClick={(e) => { e.preventDefault(); go(n.k); }}>
                  {n.label}
                </a>
              ))}
              <a className="muted-8" href={routeHref("blog")} onClick={(e) => { e.preventDefault(); go("blog"); }}>
                Journal
              </a>
            </nav>

            <div className="foot-col">
              <span className="eyebrow">Studio</span>
              <span className="muted-8">{STUDIO.location}</span>
              <span className="muted-8">Mon–Fri</span>
              <span className="muted-8">Replies within a day</span>
            </div>
          </div>
        </div>

        <div className="foot-bottom muted-2">
          <a className="foot-brand-min" href={routeHref("home")} onClick={(e) => { e.preventDefault(); go("home"); }} aria-label={name}>
            <LogoMark className="logo-bars" />
            <span className="foot-name">{name}</span>
            <span className="foot-copy">© {new Date().getFullYear()}</span>
          </a>
          <button
            className="foot-top"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
