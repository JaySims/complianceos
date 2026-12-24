import React, { type ReactNode } from "react";

type Props = {
  title: string;
  description: string;
  children: ReactNode;
};

export default function AuthenticationLayout({
  title,
  description,
  children,
}: Props) {
  return (
    <main className="cos cos-auth">
      <aside className="cos-auth-brand cos-dark">
        <a href="/" className="cos-brand">
          <span className="cos-mark" aria-hidden="true">
            C
          </span>
          ComplianceOS
        </a>

        <div className="cos-auth-message">
          <h2>
            Bring clarity to
            <span> compliance.</span>
          </h2>

          <p>
            One workspace for organisational documents,
            governance tasks and compliance assessments.
          </p>
        </div>

        <p className="cos-auth-disclaimer">
          Registration and checklist completion do not
          establish verified regulatory compliance.
        </p>
      </aside>

      <section className="cos-auth-workspace">
        <div className="cos-auth-panel">
          <header className="cos-auth-heading">
            <a href="/" className="cos-auth-back">
              Back to homepage
            </a>
            <h1 id="auth-title">{title}</h1>
            <p>{description}</p>
          </header>

          {children}
        </div>
      </section>
    </main>
  );
}
