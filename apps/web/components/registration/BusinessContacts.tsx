"use client";

import type {
  RegistrationData,
} from "./RegistrationWizard";

import {
  validateNewPassword,
  PASSWORD_REQUIREMENTS,
} from "@/lib/passwordPolicy";

type Props = {
  formData: RegistrationData;
  setFormData: React.Dispatch<
    React.SetStateAction<RegistrationData>
  >;
};

export default function BusinessContacts({
  formData,
  setFormData,
}: Props) {
  const passwordError =
    formData.password.length > 0
      ? validateNewPassword(formData.password)
      : null;

  return (
    <div className="space-y-8">

      <div>
        <h2 className="text-3xl font-bold text-slate-900">
          Account Owner
        </h2>

        <p className="text-gray-500 mt-2">
          Create the administrator account for your ComplianceOS workspace.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">

        <div className="md:col-span-2">
          <label className="block text-sm font-medium mb-2">
            Full Name
          </label>

          <input
            type="text"
            placeholder="John Smith"
            className="w-full border rounded-lg p-3"
            value={formData.fullName}
            onChange={(e) =>
              setFormData({
                ...formData,
                fullName: e.target.value,
              })
            }
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Email Address
          </label>

          <input
            type="email"
            placeholder="john@company.com"
            className="w-full border rounded-lg p-3"
            value={formData.email}
            onChange={(e) =>
              setFormData({
                ...formData,
                email: e.target.value,
              })
            }
          />
        </div>

        <div>
          <label
            htmlFor="legacy-registration-password"
            className="block text-sm font-medium mb-2"
          >
            Password
          </label>

          <input
            type="password"
            id="legacy-registration-password"
            autoComplete="new-password"
            aria-describedby="legacy-password-requirements"
            aria-invalid={Boolean(passwordError)}
            placeholder="Create a strong passphrase"
            className="w-full border rounded-lg p-3"
            value={formData.password}
            onChange={(e) =>
              setFormData({
                ...formData,
                password: e.target.value,
              })
            }
          />

          <div
            id="legacy-password-requirements"
            className="mt-2"
          >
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
        </div>

      </div>

    </div>
  );
}
