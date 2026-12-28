"use client";

import React, { useState } from "react";
import AuthenticationLayout from "@/components/auth/AuthenticationLayout";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();

    try {
      setError("");
      setLoading(true);

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          email,
          password,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(
          typeof result?.message === "string"
            ? result.message
            : "Unable to sign in."
        );
        return;
      }

      // Authentication cookie is automatically stored by the browser.
      // No localStorage is required.

      router.replace("/dashboard");
      router.refresh();

    } catch (error) {
      console.error(error);
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthenticationLayout
      title="Welcome back"
      description="Sign in to your organisation workspace."
      brandMessage={{
        title: "Your next opportunity starts here.",
        description: "Return to your workspace and continue building your organisation.",
      }}
    >
      <form
        onSubmit={handleLogin}
        className="cos-auth-form"
        aria-labelledby="auth-title"
        aria-busy={loading}
      >
        {error && (
          <p role="alert" className="cos-auth-error">
            {error}
          </p>
        )}

        <div className="cos-field">
          <label htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="cos-field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="cos-primary cos-auth-submit"
        >
          {loading ? "Signing In..." : "Sign In"}
        </button>
      </form>

      <p className="cos-auth-switch">
        New to ComplianceOS?{" "}
        <a href="/register">Create an account</a>
      </p>
    </AuthenticationLayout>
  );
}
