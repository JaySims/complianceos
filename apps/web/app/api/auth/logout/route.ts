import { privateJson } from "@/lib/http/privateResponse";
export async function POST() {
  const response = privateJson({
    success: true,
    message: "Logged out successfully.",
  });

  response.cookies.set({
    name: "token",
    value: "",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });

  return response;
}
