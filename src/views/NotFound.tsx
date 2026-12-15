/* NUVEL — 404. Pre-rendered to /404.html and served with a real 404 status. */
import { Head } from "vite-react-ssg";
import { Ic } from "../components/icons";
import { routeHref } from "../router";
import type { Go } from "../router";

export function NotFound({ go }: { go: Go }) {
  return (
    <div className="view view-enter">
      <Head>
        <title>Page not found — Nuvel</title>
        <meta name="description" content="This page doesn't exist. Head back to the Nuvel homepage or browse our work." />
        <meta name="robots" content="noindex" />
      </Head>
      <section className="section page-head-sec" style={{ minHeight: "70vh", display: "flex", alignItems: "center" }}>
        <div className="wrap" style={{ textAlign: "center", maxWidth: "52ch", margin: "0 auto" }}>
          <span className="eyebrow" style={{ display: "block", marginBottom: "1rem" }}>Error 404</span>
          <h1 className="display page-h1" style={{ fontSize: "clamp(2.4rem,6.5vw,4.4rem)" }}>
            This page <span className="serif">doesn't exist.</span>
          </h1>
          <p className="lede" style={{ marginTop: "1.4rem" }}>The link may be old or mistyped.</p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginTop: "2.4rem", flexWrap: "wrap" }}>
            <a href={routeHref("home")} className="btn hover-pop" onClick={(e) => { e.preventDefault(); go("home"); }}>
              <span>Back home</span>
              <span className="icon-circle">{Ic.arrow()}</span>
            </a>
            <a href={routeHref("work")} className="btn-ghost liquid-glass hover-pop" onClick={(e) => { e.preventDefault(); go("work"); }}>
              See our work {Ic.arrow()}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
