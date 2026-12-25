import React, { type ReactNode } from "react";
import SignatureMark from "@/components/brand/SignatureMark";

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
    <div className="cos cos-auth cos-signature-auth">
      <header className="signature-header">
        <a href="/" className="signature-brand">
          <SignatureMark />
          <span>ComplianceOS</span>
        </a>

        <nav aria-label="Public navigation">
          <a href="/" className="signature-auth-home-link">
            Back to homepage
          </a>
        </nav>
      </header>

      <main className="signature-auth-stage">
        <section
          className="cos-auth-workspace"
          aria-labelledby="auth-title"
        >
          <div className="cos-auth-panel">
            <header className="cos-auth-heading">
              <h1 id="auth-title">{title}</h1>
              <p>{description}</p>
            </header>

            {children}
          </div>
        </section>

        <aside className="signature-auth-scene">
          <div className="signature-auth-art" aria-hidden="true" />
          <div className="signature-auth-message">
            <h2>See compliance differently.</h2>
            <p>
              Connect documents, evidence and assessments in one workspace.
            </p>
          </div>
        </aside>
      </main>

      <footer className="signature-footer signature-auth-footer">
        <p>
          ComplianceOS — Registration and checklist completion do not
          establish verified regulatory compliance.
        </p>
      </footer>
    </div>
  );
}
