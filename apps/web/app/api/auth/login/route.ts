import { enforceAuthenticationRateLimit } from "@/lib/auth/enforceAuthenticationRateLimit";
import { logAuthenticationFailure } from "@/lib/auth/securityLogger";
import { readJsonObject } from "@/lib/http/readJsonObject";
import { privateJson } from "@/lib/http/privateResponse";
import { NextRequest } from "next/server";

import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";
import { createToken } from "@/lib/jwt";

export async function POST(req: NextRequest) {
  try {
    const body = await readJsonObject(req);

    if (!body) {
      return privateJson(
        {
          success: false,
          message: "Invalid request body.",
        },
        { status: 400 },
      );
    }

    const { email, password } = body;

    if (
      typeof email !== "string" ||
      email.trim().length === 0 ||
      typeof password !== "string" ||
      password.length === 0
    ) {
      return privateJson(
        {
          success: false,
          message: "Email and password are required.",
        },
        { status: 400 }
      );
    }

    const rateLimitResponse =
      await enforceAuthenticationRateLimit(
        "LOGIN",
        email,
      );

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const user = await prisma.user.findUnique({
      where: {
        email,
      },
      include: {
        organization: true,
      },
    });

    if (!user || !user.password) {
      return privateJson(
        {
          success: false,
          message: "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    const validPassword = await verifyPassword(
      password,
      user.password
    );

    if (!validPassword) {
      return privateJson(
        {
          success: false,
          message: "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    const token = createToken({
      id: user.id,
      email: user.email,
      organizationId: user.organizationId,
      role: user.role,
    });

    const response = privateJson({
      success: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
      organization: user.organization,
    });

    response.cookies.set({
      name: "token",
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch {
    logAuthenticationFailure("login");

    return privateJson(
      {
        success: false,
        message: "Login failed.",
      },
      { status: 500 }
    );
  }
}
