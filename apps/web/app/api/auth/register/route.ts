import { enforceAuthenticationRateLimit } from "@/lib/auth/enforceAuthenticationRateLimit";
import { logAuthenticationFailure } from "@/lib/auth/securityLogger";
import { readJsonObject } from "@/lib/http/readJsonObject";
import { privateJson } from "@/lib/http/privateResponse";
import { NextRequest } from "next/server";
import { validateNewPassword } from "@/lib/passwordPolicy";

import {
  Prisma,
} from "@prisma/client";

import {
  prisma,
} from "@/lib/prisma";

import {
  hashPassword,
} from "@/lib/auth";

import {
  createToken,
} from "@/lib/jwt";

/*
 * ============================================================
 * REGISTRATION REQUEST
 * ============================================================
 */

type RegistrationRequest = {
  fullName?: unknown;
  email?: unknown;
  password?: unknown;

  companyName?: unknown;
  tradingName?: unknown;
  registrationNumber?: unknown;
  website?: unknown;
  industry?: unknown;
  country?: unknown;
  employees?: unknown;
};

/*
 * ============================================================
 * NORMALIZATION HELPERS
 * ============================================================
 */

function normalizeRequiredString(
  value: unknown
): string {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeOptionalString(
  value: unknown
): string | null {
  if (
    typeof value !== "string"
  ) {
    return null;
  }

  const normalized =
    value.trim();

  return normalized.length > 0
    ? normalized
    : null;
}

function normalizeEmployeeCount(
  value: unknown
): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" &&
          /^\d+$/.test(value.trim())
        ? Number(value.trim())
        : null;

  return parsed !== null &&
    Number.isSafeInteger(parsed) &&
    parsed >= 0 &&
    parsed <= 2147483647
      ? parsed
      : null;
}

/*
 * ============================================================
 * POST /api/auth/register
 * ============================================================
 *
 * This endpoint creates an account and organisation
 * workspace. It does not verify regulatory compliance.
 *
 * A successful transaction creates:
 *
 * 1. Organisation
 * 2. User
 * 3. OWNER membership
 *
 * Successful account and organisation setup is
 * recorded with:
 *
 * onboardingCompleted = true
 *
 * All related records are created inside
 * one PostgreSQL transaction.
 * ============================================================
 */

export async function POST(
  req: NextRequest
) {
  try {
    /*
     * ========================================================
     * REQUEST BODY
     * ========================================================
     */

    const parsedBody = await readJsonObject(req);

    if (!parsedBody) {
      return privateJson(
        {
          success: false,
          message: "Invalid request body.",
        },
        { status: 400 },
      );
    }

    const body: RegistrationRequest = parsedBody;

    const fullName =
      normalizeRequiredString(
        body.fullName
      );

    const email =
      normalizeRequiredString(
        body.email
      ).toLowerCase();

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    const companyName =
      normalizeRequiredString(
        body.companyName
      );

    const tradingName =
      normalizeOptionalString(
        body.tradingName
      );

    const registrationNumber =
      normalizeOptionalString(
        body.registrationNumber
      );

    const website =
      normalizeOptionalString(
        body.website
      );

    const industry =
      normalizeOptionalString(
        body.industry
      );

    const country =
      normalizeOptionalString(
        body.country
      );

    const employeeCount =
      normalizeEmployeeCount(
        body.employees
      );

    /*
     * ========================================================
     * REQUIRED FIELD VALIDATION
     * ========================================================
     */

    if (
      !fullName ||
      !email ||
      !password ||
      !companyName
    ) {
      return privateJson(
        {
          success: false,

          message:
            "Please complete all required fields before launching ComplianceOS.",
        },

        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * PASSWORD VALIDATION
     * ========================================================
     */

    const passwordError =
      validateNewPassword(password);

    if (passwordError) {
      return privateJson(
        {
          success: false,
          message: passwordError,
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ========================================================
     * DUPLICATE USER CHECK
     * ========================================================
     */

    const rateLimitResponse =
      await enforceAuthenticationRateLimit(
        "REGISTER",
        body.email,
      );

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const existingUser =
      await prisma.user.findUnique({
        where: {
          email,
        },

        select: {
          id: true,
        },
      });

    if (existingUser) {
      return privateJson(
        {
          success: false,

          message:
            "An account with this email already exists.",
        },

        {
          status: 409,
        }
      );
    }

    /*
     * ========================================================
     * PASSWORD HASH
     * ========================================================
     */

    const hashedPassword =
      await hashPassword(
        password
      );

    /*
     * ========================================================
     * ATOMIC REGISTRATION TRANSACTION
     * ========================================================
     *
     * Organisation, user and OWNER membership
     * must succeed together.
     *
     * We do not want:
     *
     * - orphan organisations
     * - users without ownership
     * - memberships without users
     *
     * If any operation fails, PostgreSQL
     * rolls the transaction back.
     * ========================================================
     */

    const result =
      await prisma.$transaction(
        async (tx) => {
          /*
           * --------------------------------------------------
           * ORGANISATION
           * --------------------------------------------------
           */

          const organization =
            await tx.organization.create({
              data: {
                name:
                  companyName,

                tradingName,

                registrationNumber,

                website,

                industry,

                country,

                employeeCount,

                /*
                 * Database score defaults remain storage
                 * values only. Registration does not
                 * establish a calculated compliance result.
                 *
                 * This flag records account and organisation
                 * setup completion, not regulatory verification.
                 */

                onboardingCompleted:
                  true,
              },
            });

          /*
           * --------------------------------------------------
           * USER
           * --------------------------------------------------
           */

          const user =
            await tx.user.create({
              data: {
                fullName,

                email,

                password:
                  hashedPassword,

                organizationId:
                  organization.id,
              },
            });

          /*
           * --------------------------------------------------
           * ORGANISATION OWNER MEMBERSHIP
           * --------------------------------------------------
           *
           * The first user who creates the
           * organisation becomes its OWNER.
           * --------------------------------------------------
           */

          const membership =
            await tx.organizationMember.create({
              data: {
                userId:
                  user.id,

                organizationId:
                  organization.id,

                role:
                  "OWNER",

                active:
                  true,
              },
            });

          /*
           * Generate the session token before committing.
           * A signing failure must reject the transaction.
           * The token is not sent until the transaction succeeds.
           */
          const token =
            createToken({
              id: user.id,
              email: user.email,
              organizationId: organization.id,
              role: user.role,
            });

          return {
            organization,
            user,
            membership,
            token,
          };
        }
      );

    const token = result.token;

    /*
     * ========================================================
     * SAFE RESPONSE
     * ========================================================
     *
     * Never return password hashes to
     * the browser.
     * ========================================================
     */

    const response =
      privateJson(
        {
          success: true,

          user: {
            id:
              result.user.id,

            fullName:
              result.user.fullName,

            email:
              result.user.email,

            role:
              result.user.role,
          },

          organization: {
            id: result.organization.id,
            name: result.organization.name,
            tradingName: result.organization.tradingName,
            registrationNumber: result.organization.registrationNumber,
            website: result.organization.website,
            industry: result.organization.industry,
            country: result.organization.country,
            employeeCount: result.organization.employeeCount,
            onboardingCompleted: result.organization.onboardingCompleted,
          },

          membership: {
            id:
              result.membership.id,

            role:
              result.membership.role,

            active:
              result.membership.active,
          },
        },

        {
          status: 201,
        }
      );

    /*
     * ========================================================
     * AUTH COOKIE
     * ========================================================
     */

    response.cookies.set({
      name:
        "token",

      value:
        token,

      httpOnly:
        true,

      secure:
        process.env.NODE_ENV ===
        "production",

      sameSite:
        "lax",

      path:
        "/",

      maxAge:
        60 *
        60 *
        24 *
        7,
    });

    return response;
  } catch (error) {
    /*
     * ========================================================
     * KNOWN PRISMA CONFLICT
     * ========================================================
     *
     * P2002 = unique constraint violation.
     *
     * This protects against concurrent
     * registration attempts even if both
     * requests pass the earlier duplicate
     * email check.
     * ========================================================
     */

    if (
      error instanceof
        Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return privateJson(
        {
          success: false,

          message:
            "This email address or organisation registration number is already registered.",
        },

        {
          status: 409,
        }
      );
    }

    logAuthenticationFailure("register");

    return privateJson(
      {
        success: false,

        message:
          "Registration failed. Please try again.",
      },

      {
        status: 500,
      }
    );
  }
}
