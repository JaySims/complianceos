import Link from "next/link";

export default function Home() {
  return (
    <main className="cos cos-home">
      <section className="cos-dark">
        <div className="cos-container">
          <header className="cos-header">
            <Link href="/" className="cos-brand">
              <span className="cos-mark" aria-hidden="true">
                C
              </span>
              ComplianceOS
            </Link>

            <nav className="cos-nav" aria-label="Main navigation">
              <a href="#platform">Platform</a>
              <Link href="/login">Sign in</Link>
              <Link href="/register" className="cos-primary">
                Create workspace
              </Link>
            </nav>
          </header>

          <div className="cos-hero">
            <div>
              <p className="cos-eyebrow">
                Enterprise compliance workspace
              </p>

              <h1>
                Bring clarity to
                {" "}
                <span>compliance.</span>
              </h1>

              <p className="cos-intro">
                Organise your business documents,
                manage governance tasks and review
                supporting evidence against established
                compliance frameworks.
              </p>

              <div className="cos-actions">
                <Link href="/register" className="cos-primary">
                  Create your workspace
                </Link>

                <Link href="/login" className="cos-secondary">
                  Sign in
                </Link>
              </div>
            </div>

            <section className="cos-process">
              <h2>From document to decision</h2>

              <div className="cos-process-item">
                <h3>Record supporting documents</h3>
                <p>
                  Manage organisational documents
                  in your private vault.
                </p>
              </div>

              <div className="cos-process-item">
                <h3>Review evidence</h3>
                <p>
                  Keep document verification separate
                  from compliance evidence decisions.
                </p>
              </div>

              <div className="cos-process-item">
                <h3>Understand assessment results</h3>
                <p>
                  View evidence-derived assessment
                  results where authoritative frameworks
                  have been established.
                </p>
              </div>
            </section>
          </div>
        </div>
      </section>

      <section id="platform"
        className="cos-container cos-features">
        <h2>
          A structured workspace for your organisation.
        </h2>

        <div className="cos-feature-grid">
          <article className="cos-feature">
            <h3>Document management</h3>
            <p>
              Organise supporting documentation and
              distinguish recorded documents from
              verified documents.
            </p>
          </article>

          <article className="cos-feature">
            <h3>Compliance assessments</h3>
            <p>
              Review requirements, applicability
              and evidence within established
              compliance frameworks.
            </p>
          </article>

          <article className="cos-feature">
            <h3>Executive workflows</h3>
            <p>
              Track self-reported governance,
              compliance, funding and procurement tasks
              without confusing task progress with
              verified compliance.
            </p>
          </article>
        </div>
      </section>

      <footer className="cos-dark cos-footer">
        <div className="cos-container">
          <p>
            ComplianceOS — Registration and checklist
            completion do not establish regulatory
            compliance or financial eligibility.
          </p>
        </div>
      </footer>
    </main>
  );
}
