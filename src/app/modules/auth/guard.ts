import { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import config from "../../config";
import { db } from "../../db";
import { Problem, check } from "../../http";
import type { UserRole } from "../../../generated/prisma/client";
declare global {
  namespace Express {
    interface Request {
      actor: { id: string; role: UserRole };
    }
  }
}
export function guard(...roles: UserRole[]): RequestHandler {
  return async (req, res, next) => {
    let sub;
    try {
      sub = jwt.verify(
        req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1] || "",
        config.secret,
        { algorithms: ["HS256"] },
      ).sub;
    } catch {
      throw new Problem(401, "Invalid or expired access token");
    }
    check(typeof sub === "string", 401, "Invalid token");
    const user = await db.user.findUnique({
      where: { id: sub },
      select: { id: true, status: true, role: true },
    });
    check(user, 401, "Invalid user");
    check(
      user.status === "ACTIVE" && (!roles.length || roles.includes(user.role)),
      403,
      "Access denied",
    );
    req.actor = user;
    next();
  };
}
