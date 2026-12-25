import Link from "next/link";

const publicNavigation = [
  { href: "#home", label: "Home", icon: "home" },
  { href: "#platform", label: "Platform", icon: "platform" },
  { href: "#vault", label: "Vault", icon: "vault" },
  { href: "#evidence", label: "Evidence", icon: "evidence" },
  { href: "#assessments", label: "Assessments", icon: "assessments" },
] as const;

type PublicNavigationIcon = (typeof publicNavigation)[number]["icon"];

function SignatureMark() {
  return (
    <svg
      className="signature-mark"
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M24 2 43 13 43 35 24 46 5 35 5 13Z" fill="#b9e5e6" />
      <path d="M24 2 43 13 31 14 21 12Z" fill="#b9f1de" />
      <path d="M43 13 43 35 36 25 31 14Z" fill="#71c9be" />
      <path d="M43 35 24 46 28 36 36 25Z" fill="#326b7d" />
      <path d="M24 46 5 35 16 34 28 36Z" fill="#91becb" />
      <path d="M5 35 5 13 12 23 16 34Z" fill="#d7f4f1" />
      <path d="M5 13 24 2 21 12 12 23Z" fill="#48859c" />
      <path d="M21 12 31 14 36 25 28 36 16 34 12 23Z" fill="#102232" />
      <path
        d="M24 2 43 13 43 35 24 46 5 35 5 13Z"
        fill="none"
        stroke="#d9f8f0"
        strokeWidth=".75"
      />
    </svg>
  );
}

function PublicIcon({ name }: { name: PublicNavigationIcon }) {
  return (
    <svg
      className="signature-nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "home" && (
        <path d="M3 10.5 12 3l9 7.5v9A1.5 1.5 0 0 1 19.5 21H15v-6H9v6H4.5A1.5 1.5 0 0 1 3 19.5Z" />
      )}
      {name === "platform" && (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1.3" />
          <rect x="14" y="3" width="7" height="7" rx="1.3" />
          <rect x="3" y="14" width="7" height="7" rx="1.3" />
          <rect x="14" y="14" width="7" height="7" rx="1.3" />
        </>
      )}
      {name === "vault" && (
        <path d="M3 6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      )}
      {name === "evidence" && (
        <>
          <path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
          <path d="M14 3v6h5M8 15l2.5 2.5L16 12" />
        </>
      )}
      {name === "assessments" && (
        <>
          <rect x="3" y="14" width="4" height="7" rx="1" />
          <rect x="10" y="9" width="4" height="12" rx="1" />
          <rect x="17" y="3" width="4" height="18" rx="1" />
        </>
      )}
    </svg>
  );
}

export default function Home() {
  return (
    <main className="cos cos-signature-home">
      <a href="#home" className="signature-skip-link">
        Skip to main content
      </a>

      <header className="signature-header">
        <Link href="/" className="signature-brand">
          <SignatureMark />
          <span>ComplianceOS</span>
        </Link>

        <nav className="signature-header-actions" aria-label="Account">
          <Link href="/login" className="signature-signin">
            Sign in
          </Link>
          <Link href="/register" className="signature-primary">
            Create workspace
          </Link>
        </nav>
      </header>

      <div className="signature-shell">
        <nav className="signature-rail" aria-label="Explore ComplianceOS">
          {publicNavigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="signature-rail-link"
              data-section={item.icon}
            >
              <PublicIcon name={item.icon} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="signature-content">
          <section
            id="home"
            className="signature-hero"
            aria-labelledby="signature-title"
            tabIndex={-1}
          >
            <div className="signature-hero-art" aria-hidden="true" />
            <div className="signature-hero-copy">
              <h1 id="signature-title">See compliance differently.</h1>
              <p>
                Connect documents, evidence and assessments in one workspace.
              </p>
              <div className="signature-hero-actions">
                <Link href="/register" className="signature-primary">
                  Create workspace
                </Link>
                <a href="#platform" className="signature-secondary">
                  Explore platform
                </a>
              </div>
            </div>
          </section>

          <nav className="signature-capability-strip" aria-label="Product capabilities">
            <a href="#vault">Document vault</a>
            <a href="#evidence">Evidence review</a>
            <a href="#assessments">Assessment results</a>
          </nav>

          <section id="platform" className="signature-platform" aria-labelledby="signature-platform-title">
            <div className="signature-platform-heading">
              <h2 id="signature-platform-title">
                A structured workspace for your organisation.
              </h2>
              <p>
                Organise supporting records, review evidence and understand
                assessment results within established frameworks.
              </p>
            </div>

            <div className="signature-feature-grid">
              <article id="vault" className="signature-feature">
                <span className="signature-feature-icon">
                  <PublicIcon name="vault" />
                </span>
                <h3>Document vault</h3>
                <p>
                  Manage supporting organisational documents and distinguish
                  recorded documents from verified documents.
                </p>
              </article>

              <article id="evidence" className="signature-feature">
                <span className="signature-feature-icon">
                  <PublicIcon name="evidence" />
                </span>
                <h3>Evidence review</h3>
                <p>
                  Keep document verification separate from compliance
                  evidence decisions.
                </p>
              </article>

              <article id="assessments" className="signature-feature">
                <span className="signature-feature-icon">
                  <PublicIcon name="assessments" />
                </span>
                <h3>Assessment results</h3>
                <p>
                  Review requirements, applicability and evidence-derived
                  results for established authoritative frameworks.
                </p>
              </article>
            </div>

            <section className="signature-workflows" aria-labelledby="signature-workflows-title">
              <div>
                <h2 id="signature-workflows-title">Executive workflows</h2>
                <p>
                  Track self-reported governance, compliance, funding and
                  procurement tasks without confusing task progress with
                  verified compliance.
                </p>
              </div>
              <Link href="/register" className="signature-primary">
                Create workspace
              </Link>
            </section>
          </section>

          <footer className="signature-footer">
            <p>
              ComplianceOS — Registration and checklist completion do not
              establish regulatory compliance or financial eligibility.
            </p>
          </footer>
        </div>
      </div>
    </main>
  );
}
