"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthenticationLayout from "@/components/auth/AuthenticationLayout";

import {
  validateNewPassword,
  PASSWORD_REQUIREMENTS,
} from "@/lib/passwordPolicy";

export default function RegisterPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submissionLock = useRef(false);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",

    companyName: "",
    tradingName: "",
    registrationNumber: "",
    website: "",
    industry: "",
    country: "",
    employees: "",
  });

  const passwordError =
    form.password.length > 0
      ? validateNewPassword(form.password)
      : null;

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  async function handleSubmit(
    e: React.FormEvent
  ) {
    e.preventDefault();

    if (submissionLock.current) {
      return;
    }

    const validationError =
      validateNewPassword(form.password);

    if (validationError) {
      setError(validationError);
      return;
    }

    const employeeCount =
      form.employees.trim() === ""
        ? null
        : Number(form.employees);

    if (
      employeeCount !== null &&
      (
        !Number.isInteger(employeeCount) ||
        employeeCount < 0 ||
        employeeCount > 2147483647
      )
    ) {
      setError("Enter a valid non-negative employee count.");
      return;
    }

    submissionLock.current = true;
    setError("");
    setLoading(true);

    let succeeded = false;

    try {

      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          password: form.password,

          companyName: form.companyName,
          tradingName: form.tradingName,
          registrationNumber: form.registrationNumber,
          website: form.website,
          industry: form.industry,
          country: form.country,
          employees: employeeCount,
        }),
      });

      const result = await response.json();

      if (!response.ok || result?.success !== true) {
        setError(
          typeof result?.message === "string"
            ? result.message
            : "Registration could not be completed."
        );
        return;
      }

      // Cookie is already stored by the server

      succeeded = true;
      router.replace("/dashboard");
      router.refresh();

    } catch {
      setError("Registration could not be completed. Please try again.");
    } finally {
      if (!succeeded) {
        submissionLock.current = false;
        setLoading(false);
      }
    }
  }

  return (
    <AuthenticationLayout
      title="Create your workspace"
      description="Set up your account and organisation details."
      brandMessage={{
        title: "Every great enterprise begins with a foundation.",
        description: "Establish your business identity and prepare for new opportunities.",
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="cos-auth-form"
        aria-labelledby="auth-title"
        aria-busy={loading}
      >
        {error && (
          <p role="alert" className="cos-auth-error">
            {error}
          </p>
        )}

        <p className="cos-auth-notice">
          Compliance assessments and document verification
          are completed separately after registration.
        </p>

        <fieldset className="cos-auth-group">
          <legend>Account details</legend>

          <div className="cos-field">
            <label htmlFor="register-name">Full name</label>
            <input
              id="register-name"
              name="fullName"
              autoComplete="name"
              placeholder="Enter your full name"
              value={form.fullName}
              onChange={handleChange}
              required
            />
          </div>

          <div className="cos-field">
            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="cos-field">
            <label htmlFor="register-password">Passphrase</label>
            <input
              id="register-password"
              name="password"
              type="password"
              placeholder="Create a strong passphrase"
              autoComplete="new-password"
              aria-describedby="signup-password-requirements"
              aria-invalid={Boolean(passwordError)}
              value={form.password}
              onChange={handleChange}
              required
            />

            <div id="signup-password-requirements"
              className="cos-field-help">
              <p>{PASSWORD_REQUIREMENTS}</p>

              {passwordError && (
                <p role="status" className="cos-password-error">
                  {passwordError}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="cos-auth-group">
          <legend>Organisation details</legend>

          <div className="cos-field">
            <label htmlFor="register-company">Company name</label>
            <input
              id="register-company"
              name="companyName"
              autoComplete="organization"
              placeholder="Registered company name"
              value={form.companyName}
              onChange={handleChange}
              required
            />
          </div>

          <div className="cos-field-grid">
            <div className="cos-field">
              <label htmlFor="register-trading">
                Trading name <span>(optional)</span>
              </label>
              <input
                id="register-trading"
                name="tradingName"
                value={form.tradingName}
                onChange={handleChange}
              />
            </div>

            <div className="cos-field">
              <label htmlFor="register-number">
                Registration number <span>(optional)</span>
              </label>
              <input
                id="register-number"
                name="registrationNumber"
                value={form.registrationNumber}
                onChange={handleChange}
              />
            </div>

            <div className="cos-field">
              <label htmlFor="register-website">
                Website <span>(optional)</span>
              </label>
              <input
                id="register-website"
                name="website"
                autoComplete="url"
                value={form.website}
                onChange={handleChange}
              />
            </div>

            <div className="cos-field">
              <label htmlFor="register-industry">
                Industry <span>(optional)</span>
              </label>
              <input
                id="register-industry"
                name="industry"
                value={form.industry}
                onChange={handleChange}
              />
            </div>

            <div className="cos-field">
              <label htmlFor="register-country">
                Country <span>(optional)</span>
              </label>
              <input
                id="register-country"
                name="country"
                autoComplete="country-name"
                value={form.country}
                onChange={handleChange}
              />
            </div>

            <div className="cos-field">
              <label htmlFor="register-employees">
                Employees <span>(optional)</span>
              </label>
              <input
                id="register-employees"
                name="employees"
                type="number"
                min="0"
                max="2147483647"
                step="1"
                value={form.employees}
                onChange={handleChange}
              />
            </div>
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={loading}
          className="cos-primary cos-auth-submit"
        >
          {loading ? "Creating Workspace..." : "Create Workspace"}
        </button>
      </form>

      <p className="cos-auth-switch">
        Already have an account?{" "}
        <a href="/login">Sign in</a>
      </p>
    </AuthenticationLayout>
  );
}
