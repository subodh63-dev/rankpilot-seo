import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";

import { OAuthIdentity, User } from "../models.js";
import { setSessionCookie } from "../middleware/auth.js";

const router = Router();

const PROVIDERS = {
  google: {
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET",
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: "openid email profile"
  },
  github: {
    clientIdEnv: "GITHUB_CLIENT_ID",
    clientSecretEnv: "GITHUB_CLIENT_SECRET",
    authorizationUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email"
  }
};

function providerConfig(provider) {
  const definition = PROVIDERS[provider];
  if (!definition) return null;

  const clientId = process.env[definition.clientIdEnv];
  const clientSecret = process.env[definition.clientSecretEnv];

  if (!clientId || !clientSecret) return null;

  const apiOrigin =
    process.env.API_PUBLIC_URL ||
    `http://localhost:${process.env.PORT || 4000}`;

  return {
    ...definition,
    clientId,
    clientSecret,
    redirectUri: new URL(
      `/api/auth/oauth/${provider}/callback`,
      apiOrigin
    ).toString()
  };
}

function frontendRedirect(error) {
  const url = new URL(
    "/",
    process.env.FRONTEND_ORIGIN || "http://localhost:3000"
  );

  if (error) {
    url.searchParams.set("oauthError", error);
  }

  return url.toString();
}

function stateCookieName(provider) {
  return `oauth_state_${provider}`;
}

function stateCookieOptions(provider) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/api/auth/oauth/${provider}`
  };
}

async function requestJson(url, options) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(20000)
  });

  const responseText = await response.text();
  let data;

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error("OAuth provider returned an invalid response");
  }

  if (!response.ok) {
    throw new Error(`OAuth provider returned HTTP ${response.status}`);
  }

  return data;
}

async function exchangeCode(provider, code, config) {
  const form = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.redirectUri
  });

  if (provider === "google") {
    form.set("grant_type", "authorization_code");
  }

  const token = await requestJson(config.tokenUrl, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: form
  });

  if (!token.access_token) {
    throw new Error("OAuth provider did not return an access token");
  }

  return token.access_token;
}

async function getGithubProfile(accessToken) {
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${accessToken}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "RankPilot"
  };

  const [profile, emailList] = await Promise.all([
    requestJson("https://api.github.com/user", { headers }),
    requestJson("https://api.github.com/user/emails", { headers })
  ]);

  const verifiedEmail = emailList.find(
    item => item.primary && item.verified
  ) || emailList.find(item => item.verified);

  return {
    subject: String(profile.id || ""),
    email: verifiedEmail?.email || "",
    emailVerified: Boolean(verifiedEmail),
    name: profile.name || profile.login || ""
  };
}

async function getOAuthProfile(provider, accessToken) {
  if (provider === "github") {
    return getGithubProfile(accessToken);
  }

  const profile = await requestJson(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json"
      }
    }
  );

  return {
    subject: String(profile.sub || ""),
    email: String(profile.email || ""),
    emailVerified: profile.email_verified === true,
    name: String(profile.name || "")
  };
}

function validateProfile(profile) {
  const subject = String(profile.subject || "").trim();
  const email = String(profile.email || "").trim().toLowerCase();
  const name = String(profile.name || "").trim();

  if (
    !subject ||
    !profile.emailVerified ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("Provider did not return a verified email address");
  }

  return {
    subject,
    email,
    name: name || email.split("@")[0]
  };
}

async function findOrCreateUser(provider, profile) {
  let identity = await OAuthIdentity.findOne({
    provider,
    subject: profile.subject
  });

  if (identity) {
    const linkedUser = await User.findById(identity.user);
    if (linkedUser) return linkedUser;

    await OAuthIdentity.deleteOne({ _id: identity._id });
  }

  let user = await User.findOne({ email: profile.email });

  if (!user) {
    const passwordHash = await bcrypt.hash(
      crypto.randomBytes(32).toString("hex"),
      12
    );

    try {
      user = await User.create({
        name: profile.name,
        email: profile.email,
        emailVerified: true,
        passwordHash,
        role: "user"
      });
    } catch (error) {
      if (error.code !== 11000) throw error;

      user = await User.findOne({ email: profile.email });
      if (!user) throw error;
    }
  }

  if (!user.emailVerified || !user.name) {
    user.emailVerified = true;
    user.name = user.name || profile.name;
    await user.save();
  }

  try {
    await OAuthIdentity.create({
      provider,
      subject: profile.subject,
      user: user._id
    });
  } catch (error) {
    if (error.code !== 11000) throw error;

    identity = await OAuthIdentity.findOne({
      provider,
      subject: profile.subject
    });

    const linkedUser = identity
      ? await User.findById(identity.user)
      : null;

    if (!linkedUser) throw error;
    user = linkedUser;
  }

  return user;
}

router.get("/auth/oauth/:provider", (req, res) => {
  const provider = String(req.params.provider || "").toLowerCase();
  const config = providerConfig(provider);

  if (!config) {
    return res.redirect(
      frontendRedirect(`${provider}_not_configured`)
    );
  }

  const state = crypto.randomBytes(32).toString("base64url");
  res.cookie(
    stateCookieName(provider),
    state,
    {
      ...stateCookieOptions(provider),
      maxAge: 10 * 60 * 1000
    }
  );

  const authorizationUrl = new URL(config.authorizationUrl);
  authorizationUrl.searchParams.set("client_id", config.clientId);
  authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("scope", config.scope);
  authorizationUrl.searchParams.set("state", state);

  return res.redirect(authorizationUrl.toString());
});

router.get("/auth/oauth/:provider/callback", async (req, res) => {
  const provider = String(req.params.provider || "").toLowerCase();

  if (!PROVIDERS[provider]) {
    return res.redirect(frontendRedirect("oauth_failed"));
  }

  const cookieName = stateCookieName(provider);
  const cookieOptions = stateCookieOptions(provider);
  const expectedState = req.cookies?.[cookieName];
  const receivedState = req.query.state;
  res.clearCookie(cookieName, cookieOptions);

  if (
    typeof expectedState !== "string" ||
    typeof receivedState !== "string" ||
    expectedState.length !== receivedState.length ||
    !crypto.timingSafeEqual(
      Buffer.from(expectedState),
      Buffer.from(receivedState)
    )
  ) {
    return res.redirect(frontendRedirect("oauth_failed"));
  }

  if (req.query.error === "access_denied") {
    return res.redirect(frontendRedirect("oauth_cancelled"));
  }

  const config = providerConfig(provider);
  if (!config) {
    return res.redirect(frontendRedirect(`${provider}_not_configured`));
  }

  if (typeof req.query.code !== "string" || !req.query.code) {
    return res.redirect(frontendRedirect("oauth_failed"));
  }

  try {
    const accessToken = await exchangeCode(
      provider,
      req.query.code,
      config
    );
    const rawProfile = await getOAuthProfile(provider, accessToken);
    const profile = validateProfile(rawProfile);
    const user = await findOrCreateUser(provider, profile);

    setSessionCookie(res, user);
    return res.redirect(frontendRedirect());
  } catch (error) {
    console.error(`OAuth ${provider} sign-in failed:`, error.message);
    return res.redirect(frontendRedirect("oauth_failed"));
  }
});

export default router;
