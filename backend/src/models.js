
import mongoose from "mongoose";

const { Schema, model } = mongoose;

// ==========================================
// USER
// ==========================================

const userSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  emailVerified: {
    type: Boolean,
    default: undefined
  },
  passwordHash: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ["user", "admin"],
    default: "user"
  }
}, { timestamps: true });

// ==========================================
// PROJECT
// ==========================================

const projectSchema = new Schema({
  owner: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  domain: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  countryCode: {
    type: String,
    default: "IN"
  },
  languageCode: {
    type: String,
    default: "en"
  },

  // Used when a keyword has no detectable city.
  defaultLocation: {
    type: String,
    default: "India",
    trim: true
  }
}, { timestamps: true });

// ==========================================
// KEYWORD
// ==========================================

const keywordSchema = new Schema({
  project: {
    type: Schema.Types.ObjectId,
    ref: "Project",
    required: true,
    index: true
  },

  // Original keyword. Never append the location here.
  keyword: {
    type: String,
    required: true,
    trim: true
  },

  // Google search location stored separately.
  location: {
    type: String,
    default: "India",
    trim: true
  },

  // How the location was selected.
  locationSource: {
    type: String,
    enum: ["auto", "manual", "project"],
    default: "manual"
  },

  device: {
    type: String,
    enum: ["desktop", "mobile"],
    default: "desktop"
  },

  active: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

keywordSchema.index(
  {
    project: 1,
    keyword: 1,
    location: 1,
    device: 1
  },
  { unique: true }
);

// ==========================================
// COMPETITOR
// ==========================================

const competitorSchema = new Schema({
  project: {
    type: Schema.Types.ObjectId,
    ref: "Project",
    required: true,
    index: true
  },
  domain: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  }
}, { timestamps: true });

competitorSchema.index(
  { project: 1, domain: 1 },
  { unique: true }
);

// ==========================================
// RANKING RESULTS
// ==========================================

const serpResultSchema = new Schema({
  position: Number,
  title: String,
  domain: String,
  url: String
}, { _id: false });

const resultSchema = new Schema({
  project: {
    type: Schema.Types.ObjectId,
    ref: "Project",
    required: true,
    index: true
  },
  keyword: {
    type: Schema.Types.ObjectId,
    ref: "Keyword",
    required: true,
    index: true
  },
  keywordText: String,
  targetDomain: String,
  position: {
    type: Number,
    default: null
  },
  rankingUrl: {
    type: String,
    default: null
  },
  found: {
    type: Boolean,
    default: false
  },
  depth: {
    type: Number,
    default: 100
  },
  location: String,
  device: String,

  // Records the location selection used for this check.
  locationSource: {
    type: String,
    enum: ["auto", "manual", "project"],
    default: "manual"
  },

  checkedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  competitors: [{
    domain: String,
    position: Number,
    url: String
  }],
  serpResults: {
    type: [serpResultSchema],
    default: undefined
  }
}, { timestamps: true });

// ==========================================
// SCHEDULES
// ==========================================

const scheduleSchema = new Schema({
  project: {
    type: Schema.Types.ObjectId,
    ref: "Project",
    required: true,
    index: true
  },
  enabled: {
    type: Boolean,
    default: true
  },
  cron: {
    type: String,
    default: "0 6 * * *"
  },
  depth: {
    type: Number,
    default: 100
  },
  location: {
    type: String,
    default: "India"
  },
  device: {
    type: String,
    default: "desktop"
  },
  lastRunAt: Date
}, { timestamps: true });

// ==========================================
// EXPORT MODELS
// ==========================================

export const User =
  mongoose.models.User || model("User", userSchema);

const oauthIdentitySchema = new Schema({
  provider: {
    type: String,
    enum: ["google", "github"],
    required: true
  },
  subject: {
    type: String,
    required: true
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true
  }
}, { timestamps: true });

oauthIdentitySchema.index(
  { provider: 1, subject: 1 },
  { unique: true }
);
oauthIdentitySchema.index({ user: 1 });

export const OAuthIdentity =
  mongoose.models.OAuthIdentity ||
  model("OAuthIdentity", oauthIdentitySchema);

export const Project =
  mongoose.models.Project || model("Project", projectSchema);

export const Keyword =
  mongoose.models.Keyword || model("Keyword", keywordSchema);

export const Competitor =
  mongoose.models.Competitor || model("Competitor", competitorSchema);

export const RankingResult =
  mongoose.models.RankingResult || model("RankingResult", resultSchema);

export const Schedule =
  mongoose.models.Schedule || model("Schedule", scheduleSchema);
// ==========================================
// AUTH CHALLENGES - EMAIL OTP / PASSWORD RESET
// ==========================================

const authChallengeSchema = new Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  purpose: {
    type: String,
    enum: ["register", "login", "reset"],
    required: true
  },
  codeHash: {
    type: String,
    required: true
  },
  name: String,
  passwordHash: String,
  attempts: {
    type: Number,
    default: 0
  },
  expiresAt: {
    type: Date,
    required: true
  }
}, { timestamps: true });

authChallengeSchema.index(
  { email: 1, purpose: 1 },
  { unique: true }
);

authChallengeSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const AuthChallenge =
  mongoose.models.AuthChallenge ||
  model("AuthChallenge", authChallengeSchema);