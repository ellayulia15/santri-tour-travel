import type { RequestHandler } from "express";

export const getCurrentUser: RequestHandler = (request, response) => {
  const user = request.authUser;
  if (!user) {
    response.status(401).json({
      status: "error",
      message: "Authentication required.",
    });
    return;
  }

  response.status(200).json({
    status: "success",
    data: {
      id: user.id,
      full_name: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      email_verified_at: user.emailVerifiedAt.toISOString(),
    },
  });
};
