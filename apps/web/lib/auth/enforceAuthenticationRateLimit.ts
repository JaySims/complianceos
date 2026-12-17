import {
  createAuthenticationRateLimitKey,
  isValidAuthenticationRateLimitIdentifier,
} from "@/lib/auth/createAuthenticationRateLimitKey";

import {
  consumeAuthenticationRateLimit,
} from "@/lib/auth/consumeAuthenticationRateLimit";

import type {
  AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

import {
  logAuthenticationFailure,
} from "@/lib/auth/securityLogger";

import { privateJson } from "@/lib/http/privateResponse";

export async function enforceAuthenticationRateLimit(
  operation: AuthenticationRateLimitOperation,
  email: unknown,
): Promise<Response | null> {
  if (!isValidAuthenticationRateLimitIdentifier(email)) {
    return privateJson(
      {
        success: false,
        message: "Invalid email identifier.",
      },
      { status: 400 },
    );
  }

  try {
    const key = createAuthenticationRateLimitKey(
      operation,
      email,
    );

    const decision = await consumeAuthenticationRateLimit(
      key,
      operation,
    );

    if (decision.allowed) {
      return null;
    }

    return privateJson(
      {
        success: false,
        message:
          "Too many authentication attempts. Please try again later.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            decision.retryAfterSeconds,
          ),
        },
      },
    );
  } catch {
    logAuthenticationFailure(
      operation === "LOGIN" ? "login" : "register",
    );

    return privateJson(
      {
        success: false,
        message:
          "Authentication is temporarily unavailable. Please try again later.",
      },
      { status: 503 },
    );
  }
}
