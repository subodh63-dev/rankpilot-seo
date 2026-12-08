import jwt from "jsonwebtoken";
import { User } from "../models.js";

const SESSION_DURATION = "15m";
const SESSION_MAX_AGE = 15 * 60 * 1000;

function createToken(user) {
  return jwt.sign(
    {
      id: String(user._id || user.id),
      email: user.email,
      role: user.role || "user"
    },
    process.env.JWT_SECRET,
    { expiresIn: SESSION_DURATION }
  );
}

export function setSessionCookie(res, user) {
  const newToken = createToken(user);

  res.cookie("token", newToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/"
  });
}

export function clearSessionCookie(res) {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  });
}

export async function requireAuth(req, res, next) {
  const cookieToken = req.cookies?.token;

  const bearerToken = req.headers.authorization?.replace(
    /^Bearer\s+/i,
    ""
  );

  const token = cookieToken || bearerToken;

  if (!token) {
    return res.status(401).json({
      message: "Authentication required"
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.id)
      .select("_id name email role emailVerified");

    if (!user) {
      return res.status(401).json({
        message: "Account not found. Please log in again."
      });
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role || "user",
      emailVerified: user.emailVerified
    };

    if (cookieToken) {
      setSessionCookie(res, user);
    }

    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" ||
        error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "Session expired. Please log in again."
      });
    }

    next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      message: "Authentication required"
    });
  }

  if (req.user.role !== "admin") {
    return res.status(403).json({
      message: "Administrator access required"
    });
  }

  next();
}