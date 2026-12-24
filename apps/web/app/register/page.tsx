"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";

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
    <main className="min-h-screen bg-slate-100 py-12 px-6">

      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-xl p-10">

        <h1 className="text-4xl font-bold text-center">
          Register Your Business
        </h1>

        <p className="text-center text-gray-500 mt-2 mb-10">
          Create your account and organisation workspace
        </p>

        <form
          onSubmit={handleSubmit}
          className="space-y-6"
        >

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-4 text-red-800"
            >
              {error}
            </p>
          )}

          <p className="text-sm text-slate-600">
            Registration creates your workspace. Compliance
            assessments and document verification are completed
            separately after registration.
          </p>

          <input
            name="fullName"
            aria-label="Full name"
            placeholder="Full Name"
            className="w-full border rounded-lg p-4"
            value={form.fullName}
            onChange={handleChange}
            required
          />

          <input
            name="email"
            aria-label="Email address"
            type="email"
            placeholder="Email Address"
            className="w-full border rounded-lg p-4"
            value={form.email}
            onChange={handleChange}
            required
          />

          <input
            name="password"
            aria-label="Password"
            type="password"
            placeholder="Create a strong passphrase"
            autoComplete="new-password"
            aria-describedby="signup-password-requirements"
            aria-invalid={Boolean(passwordError)}
            className="w-full border rounded-lg p-4"
            value={form.password}
            onChange={handleChange}
            required
          />

          <div id="signup-password-requirements">
            <p className="text-sm text-slate-600">
              {PASSWORD_REQUIREMENTS}
            </p>

            {passwordError && (
              <p
                role="status"
                className="mt-2 text-sm font-medium text-amber-700"
              >
                {passwordError}
              </p>
            )}
          </div>

          <hr />

          <input
            name="companyName"
            aria-label="Company name"
            placeholder="Company Name"
            className="w-full border rounded-lg p-4"
            value={form.companyName}
            onChange={handleChange}
            required
          />

          <input
            name="tradingName"
            aria-label="Trading name (optional)"
            placeholder="Trading Name"
            className="w-full border rounded-lg p-4"
            value={form.tradingName}
            onChange={handleChange}
          />

          <input
            name="registrationNumber"
            aria-label="Registration number (optional)"
            placeholder="Registration Number"
            className="w-full border rounded-lg p-4"
            value={form.registrationNumber}
            onChange={handleChange}
          />

          <input
            name="website"
            aria-label="Website (optional)"
            placeholder="Website"
            className="w-full border rounded-lg p-4"
            value={form.website}
            onChange={handleChange}
          />

          <input
            name="industry"
            aria-label="Industry (optional)"
            placeholder="Industry"
            className="w-full border rounded-lg p-4"
            value={form.industry}
            onChange={handleChange}
          />

          <input
            name="country"
            aria-label="Country (optional)"
            placeholder="Country"
            className="w-full border rounded-lg p-4"
            value={form.country}
            onChange={handleChange}
          />

          <input
            name="employees"
            aria-label="Number of employees (optional)"
            type="number"
            min="0"
            max="2147483647"
            step="1"
            placeholder="Number of Employees"
            className="w-full border rounded-lg p-4"
            value={form.employees}
            onChange={handleChange}
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg p-4 transition disabled:opacity-50"
          >
            {loading ? "Creating Workspace..." : "Create Workspace"}
          </button>

        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <a
            href="/login"
            className="font-semibold text-blue-700 hover:underline"
          >
            Sign in
          </a>
        </p>

      </div>

    </main>
  );
}
