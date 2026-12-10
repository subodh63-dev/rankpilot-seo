import express from "express";
import rateLimit from "express-rate-limit";
import cron from "node-cron";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import XLSX from "xlsx";

import { detectIndiaLocation } from "./services/location/indiaLocation.js";
import { sendOtpEmail } from "./services/email.js";
import {
  dataForSeoAuthorityCheck,
  InvalidAuthorityTargetError
} from "./services/authority/dataforseo.js";
import oauthRoutes from "./routes/oauth.js";

import {
  User,
  Project,
  Keyword,
  Competitor,
  RankingResult,
  Schedule,
  AuthChallenge
} from "./models.js";


import {
  requireAuth,
  setSessionCookie
} from "./middleware/auth.js";

import {
  rankQueue,
  rankQueueEvents
} from "./config/queue.js";

const router = express.Router();
router.use(oauthRoutes);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

const MAX_BATCH = 1000;

const cleanDomain = value =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];

const cleanEmail = value =>
  String(value || "").trim().toLowerCase();


function clearSession(res) {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  });
}

function requireAdmin(req, res, next) {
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

async function ownedProject(req, res) {
  const project = await Project.findOne({
    _id: req.params.projectId,
    owner: req.user.id
  });

  if (!project) {
    res.status(404).json({
      message: "Project not found"
    });
  }

  return project;
}

function parseDepth(value) {
  return Math.min(100, Math.max(10, Number(value) || 100));
}

async function removeKeywordJobs(projectId, keywordIds) {
  const ids = new Set(keywordIds.map(String));

  const jobs = await rankQueue.getJobs(
    ["waiting", "delayed", "paused", "failed"],
    0,
    -1
  );

  for (const job of jobs) {
    const matchesProject =
      String(job.data.projectId) === String(projectId);

    const matchesKeyword =
      ids.has(String(job.data.keywordId));

    if (matchesProject && matchesKeyword) {
      try {
        await job.remove();
      } catch (error) {
        console.warn(
          "Could not remove keyword job:",
          job.id,
          error.message
        );
      }
    }
  }
}

function sendSse(res, event, data) {
  if (!res.writableEnded) {
    res.write(
      `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    );
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================

// ==========================================
// AUTHENTICATION
// ==========================================

const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

async function createOtpChallenge({ email, purpose, name, passwordHash }) {
  const existing = await AuthChallenge.findOne({ email, purpose });

  if (
    existing &&
    Date.now() - new Date(existing.updatedAt).getTime() <
      OTP_RESEND_SECONDS * 1000
  ) {
    return {
      success: false,
      message: "Please wait before requesting another OTP."
    };
  }

  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);

  const challenge = existing || new AuthChallenge({
    email,
    purpose
  });

  challenge.codeHash = codeHash;
  challenge.name = name || undefined;
  challenge.passwordHash = passwordHash || undefined;
  challenge.attempts = 0;
  challenge.expiresAt = new Date(
    Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
  );

  await challenge.save();

  try {
    await sendOtpEmail(email, code, purpose);
  } catch (error) {
    await AuthChallenge.deleteOne({
      _id: challenge._id
    });

    throw error;
  }

  return { success: true };
}

async function verifyOtpChallenge(email, purpose, code) {
  const challenge = await AuthChallenge.findOne({
    email,
    purpose
  });

  if (!challenge) {
    return {
      success: false,
      status: 400,
      message: "OTP not found. Please request a new OTP."
    };
  }

  if (challenge.expiresAt.getTime() < Date.now()) {
    await AuthChallenge.deleteOne({ _id: challenge._id });

    return {
      success: false,
      status: 400,
      message: "OTP expired. Please request a new OTP."
    };
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await AuthChallenge.deleteOne({ _id: challenge._id });

    return {
      success: false,
      status: 429,
      message: "Too many incorrect attempts. Please request a new OTP."
    };
  }

  const isValid = await bcrypt.compare(
    String(code || ""),
    challenge.codeHash
  );

  if (!isValid) {
    challenge.attempts += 1;
    await challenge.save();

    return {
      success: false,
      status: 400,
      message: "Incorrect OTP."
    };
  }

  return {
    success: true,
    challenge
  };
}

// ------------------------------------------
// REGISTER: REQUEST EMAIL OTP
// ------------------------------------------

router.post("/auth/register", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = cleanEmail(req.body.email);
    const password = String(req.body.password || "");

    if (!name || !email || password.length < 8) {
      return res.status(400).json({
        message: "Name, valid email and password (8+ characters) are required."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    if (await User.findOne({ email })) {
      return res.status(409).json({
        message: "This email is already registered. Please log in."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await createOtpChallenge({
      email,
      purpose: "register",
      name,
      passwordHash
    });

    if (!result.success) {
      return res.status(429).json({
        message: result.message
      });
    }

    return res.json({
      success: true,
      otpRequired: true,
      email,
      message: "Verification OTP sent to your email."
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// REGISTER: VERIFY EMAIL OTP
// ------------------------------------------

router.post("/auth/register/verify", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);
    const code = String(req.body.otp || "");

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        message: "Valid email and 6-digit OTP are required."
      });
    }

    if (await User.findOne({ email })) {
      await AuthChallenge.deleteOne({
        email,
        purpose: "register"
      });

      return res.status(409).json({
        message: "This email is already registered. Please log in."
      });
    }

    const result = await verifyOtpChallenge(
      email,
      "register",
      code
    );

    if (!result.success) {
      return res.status(result.status).json({
        message: result.message
      });
    }

    const challenge = result.challenge;

    if (!challenge.passwordHash || !challenge.name) {
      return res.status(400).json({
        message: "Registration details are missing. Please register again."
      });
    }

    const user = await User.create({
      name: challenge.name,
      email,
      passwordHash: challenge.passwordHash,
      role: "user",
      emailVerified: true
    });

    await AuthChallenge.deleteOne({
      _id: challenge._id
    });

    setSessionCookie(res, user);

    return res.status(201).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This email is already registered."
      });
    }

    next(error);
  }
});

// ------------------------------------------
// RESEND REGISTRATION OTP
// ------------------------------------------

router.post("/auth/register/resend-otp", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);

    if (!email) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    if (await User.findOne({ email })) {
      return res.status(409).json({
        message: "This email is already registered. Please log in."
      });
    }

    const existing = await AuthChallenge.findOne({
      email,
      purpose: "register"
    });

    if (!existing) {
      return res.status(400).json({
        message: "Registration request not found. Please register again."
      });
    }

    const result = await createOtpChallenge({
      email,
      purpose: "register",
      name: existing.name,
      passwordHash: existing.passwordHash
    });

    if (!result.success) {
      return res.status(429).json({
        message: result.message
      });
    }

    return res.json({
      success: true,
      message: "A new OTP has been sent."
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// LOGIN: PASSWORD
// ------------------------------------------

router.post("/auth/login", async (req, res, next) => {
  try {
    const user = await User.findOne({
      email: cleanEmail(req.body.email)
    });

    if (
      !user ||
      !user.passwordHash ||
      !await bcrypt.compare(
        String(req.body.password || ""),
        user.passwordHash
      )
    ) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    if (user.emailVerified === false) {
      return res.status(403).json({
        message: "Please verify your email before logging in."
      });
    }

    setSessionCookie(res, user);

    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || "user"
      }
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// LOGIN: REQUEST EMAIL OTP
// ------------------------------------------

router.post("/auth/login/request-otp", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);

    if (!email) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    const user = await User.findOne({ email });

    // Generic response avoids revealing whether an account exists.
    if (!user || user.emailVerified === false) {
      return res.json({
        success: true,
        message: "If the account is eligible, an OTP will be sent."
      });
    }

    const result = await createOtpChallenge({
      email,
      purpose: "login"
    });

    if (!result.success) {
      return res.status(429).json({
        message: result.message
      });
    }

    return res.json({
      success: true,
      message: "Login OTP sent to your email."
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// LOGIN: VERIFY EMAIL OTP
// ------------------------------------------

router.post("/auth/login/verify-otp", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);
    const code = String(req.body.otp || "");

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({
        message: "Valid email and 6-digit OTP are required."
      });
    }

    const user = await User.findOne({ email });

    if (!user || user.emailVerified === false) {
      return res.status(401).json({
        message: "Invalid or expired OTP."
      });
    }

    const result = await verifyOtpChallenge(
      email,
      "login",
      code
    );

    if (!result.success) {
      return res.status(result.status).json({
        message: result.message
      });
    }

    await AuthChallenge.deleteOne({
      _id: result.challenge._id
    });

    setSessionCookie(res, user);

    return res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || "user"
      }
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// FORGOT PASSWORD: REQUEST OTP
// ------------------------------------------

router.post("/auth/forgot-password", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);

    if (!email) {
      return res.status(400).json({
        message: "Email is required."
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.json({
        success: true,
        message: "If an account exists, a password reset OTP will be sent."
      });
    }

    const result = await createOtpChallenge({
      email,
      purpose: "reset"
    });

    if (!result.success) {
      return res.status(429).json({
        message: result.message
      });
    }

    return res.json({
      success: true,
      message: "Password reset OTP sent to your email."
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// FORGOT PASSWORD: VERIFY OTP AND RESET
// ------------------------------------------

router.post("/auth/reset-password", async (req, res, next) => {
  try {
    const email = cleanEmail(req.body.email);
    const code = String(req.body.otp || "");
    const newPassword = String(req.body.newPassword || "");

    if (
      !email ||
      !/^\d{6}$/.test(code) ||
      newPassword.length < 8
    ) {
      return res.status(400).json({
        message: "Email, 6-digit OTP and a new password (8+ characters) are required."
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({
        message: "Invalid or expired OTP."
      });
    }

    const result = await verifyOtpChallenge(
      email,
      "reset",
      code
    );

    if (!result.success) {
      return res.status(result.status).json({
        message: result.message
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    await AuthChallenge.deleteOne({
      _id: result.challenge._id
    });

    // Do not automatically log in after a password reset.
    clearSession(res);

    return res.json({
      success: true,
      message: "Password reset successfully. Please log in."
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------
// LOGOUT
// ------------------------------------------

router.post("/auth/logout", (_req, res) => {
  clearSession(res);

  res.json({
    success: true,
    message: "Logged out successfully"
  });
});

// ------------------------------------------
// CURRENT USER
// ------------------------------------------

router.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("name email role emailVerified");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// ADMIN LOGIN
// ==========================================

router.post("/admin/login", async (req, res, next) => {
  try {
    const user = await User.findOne({
      email: cleanEmail(req.body.email)
    });

    if (
      !user ||
      user.role !== "admin" ||
      !user.passwordHash ||
      !await bcrypt.compare(
        String(req.body.password || ""),
        user.passwordHash
      )
    ) {
      return res.status(401).json({
        message: "Invalid administrator credentials"
      });
    }

    setSessionCookie(res, user);

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
});
// ==========================================
// AUTHENTICATED ROUTES
// ==========================================

router.use(requireAuth);

const authorityCheckLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  keyGenerator: req => String(req.user.id),
  message: {
    message: "Too many website checks. Please try again in a minute."
  }
});

router.post(
  "/authority/check",
  authorityCheckLimiter,
  async (req, res, next) => {
    try {
      res.json(await dataForSeoAuthorityCheck(req.body?.target));
    } catch (error) {
      if (error instanceof InvalidAuthorityTargetError) {
        return res.status(400).json({ message: error.message });
      }

      next(error);
    }
  }
);

// ==========================================
// ADMIN ROUTES
// ==========================================

router.get("/admin/me", requireAdmin, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("name email role");

    if (!user) {
      return res.status(404).json({
        message: "Administrator not found"
      });
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/admin/dashboard",
  requireAdmin,
  async (_req, res, next) => {
    try {
      const [
        totalUsers,
        totalProjects,
        totalKeywords,
        totalResults,
        totalCompetitors
      ] = await Promise.all([
        User.countDocuments(),
        Project.countDocuments(),
        Keyword.countDocuments(),
        RankingResult.countDocuments(),
        Competitor.countDocuments()
      ]);

      res.json({
        totalUsers,
        totalProjects,
        totalKeywords,
        totalResults,
        totalCompetitors
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/admin/users",
  requireAdmin,
  async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(
        100,
        Math.max(1, Number(req.query.limit) || 20)
      );

      const [users, total] = await Promise.all([
        User.find()
          .select("name email role createdAt")
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        User.countDocuments()
      ]);

      res.json({
        users,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// PROJECT MANAGEMENT
// ==========================================

router.get("/projects", async (req, res, next) => {
  try {
    const projects = await Project.find({
      owner: req.user.id
    }).sort({ updatedAt: -1 });

    res.json(projects);
  } catch (error) {
    next(error);
  }
});

router.post("/projects", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const domain = cleanDomain(req.body.domain);

    if (!name || !domain.includes(".")) {
      return res.status(400).json({
        message: "Valid project name and domain are required"
      });
    }

    const existing = await Project.findOne({
      owner: req.user.id,
      domain
    });

    if (existing) {
      return res.status(409).json({
        message: "This website already exists in your projects"
      });
    }

    const project = await Project.create({
      owner: req.user.id,
      name,
      domain,
      countryCode: req.body.countryCode || "IN",
      defaultLocation: String(
        req.body.defaultLocation || "India"
      ).trim()
    });

    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
});

router.delete(
  "/projects/:projectId",
  async (req, res, next) => {
    try {
      const project = await Project.findOne({
        _id: req.params.projectId,
        owner: req.user.id
      });

      if (!project) {
        return res.status(404).json({
          message: "Project not found"
        });
      }

      const jobs = await rankQueue.getJobs(
        ["waiting", "delayed", "paused", "failed"],
        0,
        -1
      );

      for (const job of jobs) {
        if (
          String(job.data.projectId) === String(project._id)
        ) {
          try {
            await job.remove();
          } catch (error) {
            console.warn(
              "Could not remove queue job:",
              job.id,
              error.message
            );
          }
        }
      }

      await Promise.all([
        Keyword.deleteMany({ project: project._id }),
        Competitor.deleteMany({ project: project._id }),
        RankingResult.deleteMany({ project: project._id }),
        Schedule.deleteMany({ project: project._id })
      ]);

      await project.deleteOne();

      res.json({
        success: true,
        message: "Project and associated data deleted successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// KEYWORDS - GET
// ==========================================

router.get(
  "/projects/:projectId/keywords",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const keywords = await Keyword.find({
        project: req.params.projectId
      }).sort({ createdAt: -1 });

      res.json(keywords);
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// KEYWORDS - ADD WITH INDIA LOCATION DETECTION
// ==========================================

router.post(
  "/projects/:projectId/keywords",
  async (req, res, next) => {
    try {
      const project = await ownedProject(req, res);
      if (!project) return;

      if (
        !Array.isArray(req.body.keywords) ||
        req.body.keywords.length > MAX_BATCH
      ) {
        return res.status(400).json({
          message: `Submit between 1 and ${MAX_BATCH} keywords per batch`
        });
      }

      const items = req.body.keywords
        .map(item =>
          typeof item === "string"
            ? { keyword: item }
            : item
        )
        .filter(item =>
          String(item.keyword || "").trim()
        );

      if (!items.length) {
        return res.status(400).json({
          message: "Add at least one keyword"
        });
      }

      const inserted = [];
      const detectionReport = [];

      for (const item of items) {
        const keywordText = String(item.keyword).trim();
        const manualLocation = String(
          item.location || ""
        ).trim();

        let location;
        let locationSource;

        if (
          manualLocation &&
          manualLocation.toLowerCase() !== "india"
        ) {
          location = manualLocation;
          locationSource = "manual";
        } else {
          const detection = detectIndiaLocation(keywordText);

          if (detection.status === "matched") {
            location = detection.location;
            locationSource = "auto";
          } else {
            location = project.defaultLocation || "India";
            locationSource = "project";
          }

          detectionReport.push({
            keyword: keywordText,
            status: detection.status,
            location,
            candidates: detection.candidates || []
          });
        }

        const device =
          item.device === "mobile"
            ? "mobile"
            : "desktop";

        const doc = {
          project: project._id,
          keyword: keywordText,
          location,
          locationSource,
          device
        };

        const saved = await Keyword.findOneAndUpdate(
          {
            project: doc.project,
            keyword: doc.keyword,
            location: doc.location,
            device: doc.device
          },
          {
            $setOnInsert: doc
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true
          }
        );

        inserted.push(saved);
      }

      res.status(201).json({
        count: inserted.length,
        keywords: inserted,
        detectionReport
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "Duplicate keyword, location and device combination"
        });
      }

      next(error);
    }
  }
);

// ==========================================
// EDIT SINGLE KEYWORD
// ==========================================

router.put(
  "/projects/:projectId/keywords/:keywordId",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const keyword = await Keyword.findOne({
        _id: req.params.keywordId,
        project: req.params.projectId
      });

      if (!keyword) {
        return res.status(404).json({
          message: "Keyword not found"
        });
      }

      const updatedKeyword = String(
        req.body.keyword ?? keyword.keyword
      ).trim();

      const updatedLocation = String(
        req.body.location ?? keyword.location
      ).trim();

      const updatedDevice =
        req.body.device === undefined
          ? keyword.device
          : req.body.device === "mobile"
            ? "mobile"
            : "desktop";

      if (!updatedKeyword || !updatedLocation) {
        return res.status(400).json({
          message: "Keyword and location are required"
        });
      }

      keyword.keyword = updatedKeyword;
      keyword.location = updatedLocation;
      keyword.locationSource = "manual";
      keyword.device = updatedDevice;

      if (typeof req.body.active === "boolean") {
        keyword.active = req.body.active;
      }

      await keyword.save();

      res.json({
        success: true,
        message: "Keyword updated successfully",
        keyword
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "This keyword already exists with the same location and device"
        });
      }

      next(error);
    }
  }
);

// ==========================================
// DELETE SINGLE KEYWORD
// ==========================================

router.delete(
  "/projects/:projectId/keywords/:keywordId",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const keyword = await Keyword.findOne({
        _id: req.params.keywordId,
        project: req.params.projectId
      });

      if (!keyword) {
        return res.status(404).json({
          message: "Keyword not found"
        });
      }

      await removeKeywordJobs(
        req.params.projectId,
        [keyword._id]
      );

      const [deletedKeyword, deletedResults] =
        await Promise.all([
          Keyword.deleteOne({
            _id: keyword._id,
            project: req.params.projectId
          }),

          RankingResult.deleteMany({
            project: req.params.projectId,
            keyword: keyword._id
          })
        ]);

      res.json({
        success: true,
        deletedKeywords: deletedKeyword.deletedCount,
        deletedResults: deletedResults.deletedCount,
        message: "Keyword and its ranking history deleted successfully"
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// BULK DELETE KEYWORDS
// ==========================================

router.post(
  "/projects/:projectId/keywords/bulk-delete",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const keywordIds = Array.isArray(req.body.keywordIds)
        ? [...new Set(req.body.keywordIds.map(String))]
        : [];

      if (!keywordIds.length) {
        return res.status(400).json({
          message: "Select at least one keyword"
        });
      }

      if (keywordIds.length > MAX_BATCH) {
        return res.status(400).json({
          message: `You can delete up to ${MAX_BATCH} keywords at once`
        });
      }

      const keywords = await Keyword.find({
        _id: { $in: keywordIds },
        project: req.params.projectId
      }).select("_id");

      if (keywords.length !== keywordIds.length) {
        return res.status(400).json({
          message: "Some selected keywords were not found in this project"
        });
      }

      const ids = keywords.map(item => item._id);

      await removeKeywordJobs(
        req.params.projectId,
        ids
      );

      const [deletedKeywords, deletedResults] =
        await Promise.all([
          Keyword.deleteMany({
            _id: { $in: ids },
            project: req.params.projectId
          }),

          RankingResult.deleteMany({
            keyword: { $in: ids },
            project: req.params.projectId
          })
        ]);

      res.json({
        success: true,
        message: `${deletedKeywords.deletedCount} keywords deleted successfully`,
        deletedKeywords: deletedKeywords.deletedCount,
        deletedResults: deletedResults.deletedCount
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// CSV AND EXCEL IMPORT
// ==========================================

router.post(
  "/projects/:projectId/keywords/import",
  upload.single("file"),
  async (req, res, next) => {
    try {
      const project = await ownedProject(req, res);
      if (!project) return;

      if (!req.file) {
        return res.status(400).json({
          message: "CSV or Excel file is required"
        });
      }

      const filename = (
        req.file.originalname || ""
      ).toLowerCase();

      let rows = [];

      if (filename.endsWith(".xlsx") || filename.endsWith(".xls")) {
        const workbook = XLSX.read(req.file.buffer, {
          type: "buffer"
        });

        const sheet =
          workbook.Sheets[workbook.SheetNames[0]];

        rows = XLSX.utils.sheet_to_json(sheet, {
          defval: ""
        });
      } else if (filename.endsWith(".csv")) {
        rows = parse(
          req.file.buffer.toString("utf8"),
          {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            bom: true
          }
        );
      } else {
        return res.status(400).json({
          message: "Only CSV, XLSX and XLS files are supported"
        });
      }

      if (!rows.length) {
        return res.status(400).json({
          message: "The uploaded file is empty"
        });
      }

      if (rows.length > MAX_BATCH) {
        return res.status(400).json({
          message: `Maximum ${MAX_BATCH} rows can be imported at once`
        });
      }

      const imported = [];
      const detectionReport = [];

      for (const row of rows) {
        const keywordText = String(
          row.keyword ||
          row.Keyword ||
          row.KEYWORD ||
          ""
        ).trim();

        if (!keywordText) continue;

        const manualLocation = String(
          row.location ||
          row.Location ||
          row.LOCATION ||
          ""
        ).trim();

        let location;
        let locationSource;

        if (
          manualLocation &&
          manualLocation.toLowerCase() !== "india"
        ) {
          location = manualLocation;
          locationSource = "manual";
        } else {
          const detection = detectIndiaLocation(keywordText);

          if (detection.status === "matched") {
            location = detection.location;
            locationSource = "auto";
          } else {
            location = project.defaultLocation || "India";
            locationSource = "project";
          }

          detectionReport.push({
            keyword: keywordText,
            status: detection.status,
            location,
            candidates: detection.candidates || []
          });
        }

        const deviceValue = String(
          row.device || row.Device || "desktop"
        ).toLowerCase();

        const device =
          deviceValue === "mobile"
            ? "mobile"
            : "desktop";

        const doc = {
          project: project._id,
          keyword: keywordText,
          location,
          locationSource,
          device
        };

        const saved = await Keyword.findOneAndUpdate(
          {
            project: doc.project,
            keyword: doc.keyword,
            location: doc.location,
            device: doc.device
          },
          {
            $setOnInsert: doc
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true
          }
        );

        imported.push(saved);
      }

      res.status(201).json({
        success: true,
        count: imported.length,
        ignored: rows.length - imported.length,
        keywords: imported,
        detectionReport
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "Duplicate keyword, location and device combination"
        });
      }

      next(error);
    }
  }
);

// ==========================================
// COMPETITORS
// ==========================================

router.post(
  "/projects/:projectId/competitors",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const domain = cleanDomain(req.body.domain);

      if (!domain.includes(".")) {
        return res.status(400).json({
          message: "Valid competitor domain required"
        });
      }

      const competitor = await Competitor.findOneAndUpdate(
        {
          project: req.params.projectId,
          domain
        },
        {
          $setOnInsert: {
            project: req.params.projectId,
            domain
          }
        },
        {
          upsert: true,
          new: true
        }
      );

      res.status(201).json(competitor);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/projects/:projectId/competitors",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      res.json(await Competitor.find({
        project: req.params.projectId
      }));
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// START BULK RANK CHECK
// ==========================================

router.post(
  "/projects/:projectId/check",
  async (req, res, next) => {
    try {
      const project = await ownedProject(req, res);
      if (!project) return;

      if (
        Array.isArray(req.body.keywordIds) &&
        req.body.keywordIds.length > MAX_BATCH
      ) {
        return res.status(400).json({
          message: `A check is limited to ${MAX_BATCH} keywords`
        });
      }

      const depth = parseDepth(req.body.depth);

      const filter = {
        project: project._id,
        active: true
      };

      if (
        Array.isArray(req.body.keywordIds) &&
        req.body.keywordIds.length
      ) {
        filter._id = {
          $in: req.body.keywordIds
        };
      }

      const keywords = await Keyword.find(filter)
        .limit(MAX_BATCH);

      if (!keywords.length) {
        return res.status(400).json({
          message: "No active keywords found in this project"
        });
      }

      const competitors = await Competitor.find({
        project: project._id
      });

      const jobs = await rankQueue.addBulk(
        keywords.map(keyword => ({
          name: "check-keyword",
          data: {
            projectId: String(project._id),
            keywordId: String(keyword._id),
            keyword: keyword.keyword,
            domain: project.domain,
            competitors: competitors.map(
              item => item.domain
            ),
            location: String(
              keyword.location ||
              project.defaultLocation ||
              "India"
            ),
            device:
              keyword.device === "mobile"
                ? "mobile"
                : "desktop",
            depth
          },
          opts: {
            attempts: 3,
            backoff: {
              type: "exponential",
              delay: 1500
            },
            removeOnComplete: {
              age: 86400,
              count: 5000
            },
            removeOnFail: false
          }
        }))
      );

      res.status(202).json({
        jobIds: jobs.map(job => job.id),
        queued: jobs.length
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// LIVE SSE UPDATES
// ==========================================

router.get(
  "/projects/:projectId/events",
  async (req, res, next) => {
    try {
      const project = await ownedProject(req, res);
      if (!project) return;

      res.setHeader(
        "Content-Type",
        "text/event-stream"
      );
      res.setHeader(
        "Cache-Control",
        "no-cache, no-transform"
      );
      res.setHeader(
        "Connection",
        "keep-alive"
      );

      res.flushHeaders?.();

      sendSse(res, "connected", {
        projectId: String(project._id),
        at: new Date().toISOString()
      });

      const onProgress = async ({ jobId, data }) => {
        try {
          const job = await rankQueue.getJob(jobId);

          if (
            job &&
            String(job.data.projectId) === String(project._id)
          ) {
            sendSse(res, "progress", {
              jobId,
              progress: data
            });
          }
        } catch (error) {
          console.error(
            "SSE progress error:",
            error.message
          );
        }
      };

      const onCompleted = async ({
        jobId,
        returnvalue
      }) => {
        try {
          const job = await rankQueue.getJob(jobId);

          if (
            job &&
            String(job.data.projectId) === String(project._id)
          ) {
            let result = returnvalue || job.returnvalue;

            if (typeof result === "string") {
              try {
                result = JSON.parse(result);
              } catch {
                // Keep original value.
              }
            }

            if (result?.resultId) {
              const row = await RankingResult
                .findById(result.resultId)
                .lean();

              if (row) {
                sendSse(res, "ranking", row);
              }
            }

            sendSse(res, "completed", {
              jobId,
              result
            });
          }
        } catch (error) {
          console.error(
            "SSE completion error:",
            error.message
          );
        }
      };

      const onFailed = async ({
        jobId,
        failedReason
      }) => {
        try {
          const job = await rankQueue.getJob(jobId);

          if (
            job &&
            String(job.data.projectId) === String(project._id)
          ) {
            sendSse(res, "failed", {
              jobId,
              failedReason
            });
          }
        } catch (error) {
          console.error(
            "SSE failure error:",
            error.message
          );
        }
      };

      rankQueueEvents.on("progress", onProgress);
      rankQueueEvents.on("completed", onCompleted);
      rankQueueEvents.on("failed", onFailed);

      const heartbeat = setInterval(() => {
        if (!res.writableEnded) {
          res.write(": keep-alive\n\n");
        }
      }, 20000);

      req.on("close", () => {
        clearInterval(heartbeat);

        rankQueueEvents.off("progress", onProgress);
        rankQueueEvents.off("completed", onCompleted);
        rankQueueEvents.off("failed", onFailed);
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// JOB STATUS
// ==========================================

router.get(
  "/projects/:projectId/jobs/:jobId",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const job = await rankQueue.getJob(
        req.params.jobId
      );

      if (
        !job ||
        String(job.data.projectId) !== req.params.projectId
      ) {
        return res.status(404).json({
          message: "Job not found"
        });
      }

      const state = await job.getState();
      const result = job.returnvalue || null;
      const ranking = state === "completed" && result?.resultId
        ? await RankingResult.findById(result.resultId).lean()
        : null;

      res.json({
        id: job.id,
        keyword: job.data.keyword || null,
        state,
        progress: job.progress,
        failedReason: job.failedReason || null,
        result,
        ranking
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// RETRY FAILED JOB
// ==========================================

router.post(
  "/projects/:projectId/jobs/:jobId/retry",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const job = await rankQueue.getJob(
        req.params.jobId
      );

      if (
        !job ||
        String(job.data.projectId) !== req.params.projectId
      ) {
        return res.status(404).json({
          message: "Job not found"
        });
      }

      if (await job.getState() !== "failed") {
        return res.status(409).json({
          message: "Only failed jobs can be retried"
        });
      }

      const retry = await rankQueue.add(
        "check-keyword",
        { ...job.data },
        {
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 1500
          },
          removeOnComplete: {
            age: 86400,
            count: 5000
          },
          removeOnFail: false
        }
      );

      res.status(202).json({
        jobId: retry.id,
        state: "waiting"
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// PAUSE QUEUE
// ==========================================

router.post(
  "/projects/:projectId/queue/pause",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      await rankQueue.pause();

      res.json({
        ok: true,
        paused: true
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// RESUME QUEUE
// ==========================================

router.post(
  "/projects/:projectId/queue/resume",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      await rankQueue.resume();

      res.json({
        ok: true,
        paused: false
      });
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// RESULTS
// ==========================================

router.get(
  "/projects/:projectId/results/:resultId/serp",
  async (req, res, next) => {
    try {
      const project = await ownedProject(req, res);
      if (!project) return;

      if (!/^[a-f\d]{24}$/i.test(req.params.resultId)) {
        return res.status(404).json({
          message: "Ranking result not found"
        });
      }

      const result = await RankingResult.findOne({
        _id: req.params.resultId,
        project: project._id
      })
        .select("keywordText depth serpResults")
        .lean();

      if (!result) {
        return res.status(404).json({
          message: "Ranking result not found"
        });
      }

      res.json({
        keywordText: result.keywordText,
        depth: result.depth,
        hasSerpResults: Array.isArray(result.serpResults),
        results: result.serpResults || []
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/projects/:projectId/results",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const results = await RankingResult.find({
        project: req.params.projectId
      })
        .sort({ checkedAt: -1 })
        .limit(1000)
        .select("-serpResults");

      res.json(results);
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================

// ==========================================
// HISTORY - FILTERED RANKING HISTORY
// ==========================================

router.get(
  "/projects/:projectId/history",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const filter = {
        project: req.params.projectId
      };

      // Date range filter
      const range = String(req.query.range || "30d");
      const now = new Date();

      if (["7d", "30d", "90d"].includes(range)) {
        const days = Number(range.replace("d", ""));
        const startDate = new Date(now);
        startDate.setDate(startDate.getDate() - days);

        filter.checkedAt = {
          $gte: startDate,
          $lte: now
        };
      }

      // Optional keyword filter
      if (req.query.keywordId) {
        filter.keyword = req.query.keywordId;
      }

      // Optional device filter
      if (["desktop", "mobile"].includes(req.query.device)) {
        filter.device = req.query.device;
      }

      // Optional location filter
      if (req.query.location) {
        filter.location = String(req.query.location).trim();
      }

      const rows = await RankingResult.find(filter)
        .sort({ checkedAt: 1 })
        .limit(10000)
        .select(
          "keyword keywordText position checkedAt location device rankingUrl found targetDomain depth"
        )
        .lean();

      res.json({
        success: true,
        count: rows.length,
        range,
        results: rows
      });
    } catch (error) {
      next(error);
    }
  }
);


// ==========================================
// CSV EXPORT
// ==========================================

router.get(
  "/projects/:projectId/export",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const rows = await RankingResult.find({
        project: req.params.projectId
      })
        .sort({ checkedAt: -1 })
        .limit(5000)
        .lean();

      const csv = stringify(
        rows.map(row => ({
          keyword: row.keywordText,
          target_domain: row.targetDomain,
          position: row.position ?? "Not found",
          ranking_url: row.rankingUrl || "",
          location: row.location,
          device: row.device,
          checked_at: row.checkedAt?.toISOString(),
          depth: row.depth
        })),
        { header: true }
      );

      res.setHeader(
        "Content-Type",
        "text/csv"
      );

      res.setHeader(
        "Content-Disposition",
        "attachment; filename=rankpilot-results.csv"
      );

      res.send(csv);
    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// SCHEDULES
// ==========================================

router.post(
  "/projects/:projectId/schedules",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      const cronExpression =
        req.body.cron === undefined ||
        req.body.cron === null ||
        req.body.cron === ""
          ? "0 6 * * *"
          : String(req.body.cron).trim();

      if (!cronExpression || !cron.validate(cronExpression)) {
        return res.status(400).json({
          message: "Enter a valid cron expression."
        });
      }

      const schedule = await Schedule.create({
        project: req.params.projectId,
        cron: cronExpression,
        depth: parseDepth(req.body.depth),
        location: req.body.location || "India",
        device:
          req.body.device === "mobile"
            ? "mobile"
            : "desktop"
      });

      res.status(201).json(schedule);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/projects/:projectId/schedules",
  async (req, res, next) => {
    try {
      if (!await ownedProject(req, res)) return;

      res.json(await Schedule.find({
        project: req.params.projectId
      }));
    } catch (error) {
      next(error);
    }
  }
);

export default router;