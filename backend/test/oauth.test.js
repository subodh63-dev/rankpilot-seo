import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import cookieParser from "cookie-parser";
import express from "express";

import oauthRoutes from "../src/routes/oauth.js";

const providerSettings = {
  google: {
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET"
  },
  github: {
    authorizationUrl: "https://github.com/login/oauth/authorize",
    clientIdEnv: "GITHUB_CLIENT_ID",
    clientSecretEnv: "GITHUB_CLIENT_SECRET"
  }
};

test("OAuth routes create provider redirects and reject invalid state", async t => {
  const envNames = [
    "API_PUBLIC_URL",
    "FRONTEND_ORIGIN",
    ...Object.values(providerSettings).flatMap(setting => [
      setting.clientIdEnv,
      setting.clientSecretEnv
    ])
  ];
  const previousEnv = Object.fromEntries(
    envNames.map(name => [name, process.env[name]])
  );

  process.env.API_PUBLIC_URL = "http://localhost:4000";
  process.env.FRONTEND_ORIGIN = "http://localhost:3000";

  for (const [provider, setting] of Object.entries(providerSettings)) {
    process.env[setting.clientIdEnv] = `${provider}-client`;
    process.env[setting.clientSecretEnv] = `${provider}-secret`;
  }

  const app = express();
  app.use(cookieParser());
  app.use(oauthRoutes);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  t.after(async () => {
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });

    for (const name of envNames) {
      if (previousEnv[name] === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = previousEnv[name];
      }
    }
  });

  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;

  for (const [provider, setting] of Object.entries(providerSettings)) {
    const response = await fetch(`${origin}/auth/oauth/${provider}`, {
      redirect: "manual"
    });
    const location = new URL(response.headers.get("location"));
    const stateCookie = response.headers.get("set-cookie");
    const cookieState = stateCookie.match(
      new RegExp(`oauth_state_${provider}=([^;]+)`)
    )?.[1];

    assert.equal(response.status, 302);
    assert.equal(location.origin + location.pathname, setting.authorizationUrl);
    assert.equal(location.searchParams.get("client_id"), `${provider}-client`);
    assert.equal(
      location.searchParams.get("redirect_uri"),
      `http://localhost:4000/api/auth/oauth/${provider}/callback`
    );
    assert.ok(cookieState);
    assert.equal(location.searchParams.get("state"), cookieState);
    assert.match(stateCookie, /HttpOnly/i);
  }

  const callback = await fetch(
    `${origin}/auth/oauth/google/callback?state=wrong&error=access_denied`,
    {
      headers: { Cookie: "oauth_state_google=expected" },
      redirect: "manual"
    }
  );

  assert.equal(callback.status, 302);
  assert.equal(
    new URL(callback.headers.get("location")).searchParams.get("oauthError"),
    "oauth_failed"
  );
});
