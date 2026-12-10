
"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Scene3D from "./Scene3D";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

const INACTIVITY_LIMIT = 15 * 60 * 1000;
const CLICK_EFFECT_CLASSES = [
  "click-3d-primary",
  "click-3d-google",
  "click-3d-github",
  "click-3d-toggle",
  "click-3d-theme",
  "click-3d-navigation",
  "click-3d-auth-action",
  "click-3d-dashboard-action"
];

function playControlEffect(event) {
  if (!(event.target instanceof Element)) return;

  const control = event.target.closest("button, a, [role='button']");
  if (!control || control.matches(":disabled")) return;

  const effectClass = control.matches(".auth-submit, .btn-primary")
    ? "click-3d-primary"
    : control.matches(".auth-provider-button[aria-label*='Google']")
      ? "click-3d-google"
      : control.matches(".auth-provider-button[aria-label*='GitHub']")
        ? "click-3d-github"
        : control.matches(".auth-method-button")
          ? "click-3d-toggle"
          : control.matches(".theme-toggle")
            ? "click-3d-theme"
            : control.closest(".dashboard-sidebar")
              ? "click-3d-navigation"
              : control.closest(".auth-screen")
                ? "click-3d-auth-action"
                : "click-3d-dashboard-action";

  window.requestAnimationFrame(() => {
    if (!control.isConnected) return;

    control.classList.remove(...CLICK_EFFECT_CLASSES);
    void control.offsetWidth;
    control.classList.add(effectClass);
  });
}

function tiltAuthCard(event) {
  if (event.pointerType === "touch") return;

  const bounds = event.currentTarget.getBoundingClientRect();
  const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
  const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;

  event.currentTarget.style.setProperty(
    "--card-tilt-x",
    `${(-vertical * 7).toFixed(2)}deg`
  );
  event.currentTarget.style.setProperty(
    "--card-tilt-y",
    `${(horizontal * 8).toFixed(2)}deg`
  );
}

function resetAuthCardTilt(event) {
  event.currentTarget.style.setProperty("--card-tilt-x", "0deg");
  event.currentTarget.style.setProperty("--card-tilt-y", "0deg");
}

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...options.headers
    }
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/register") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(
        new CustomEvent("rankpilot:session-expired")
      );
    }

    throw new Error(
      typeof data === "string"
        ? data
        : data.message || "Request failed"
    );
  }

  return data;
}

function Stat({ label, value, hint }) {
  return (
    <div className="panel dashboard-stat p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-500">
          {label}
        </p>
        <span className="stat-indicator" />
      </div>

      <p className="mt-4 text-4xl font-black tracking-tight text-slate-900">
        {value}
      </p>

      <p className="mt-2 text-xs font-medium text-slate-400">
        {hint}
      </p>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.27-2.09 3.57-5.17 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.95-2.92l-3.87-3c-1.08.72-2.47 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.98H1.25v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.25a7.2 7.2 0 0 1 0-4.5V6.66h-4a12 12 0 0 0 0 10.68l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.43-3.43A11.47 11.47 0 0 0 12 0 12 12 0 0 0 1.25 6.66l4 3.09C6.2 6.89 8.86 4.77 12 4.77Z"
      />
    </svg>
  );
}

function GithubMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6 fill-current"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-.99-.02-1.94-3.2.7-3.87-1.55-3.87-1.55-.53-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.3 1.19-3.11-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.19a11.07 11.07 0 0 1 5.79 0c2.21-1.5 3.18-1.19 3.18-1.19.63 1.59.23 2.77.11 3.06.74.81 1.19 1.85 1.19 3.11 0 4.42-2.69 5.4-5.25 5.69.41.36.77 1.06.77 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function SerpListings({ projectId, result }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    api(`/projects/${projectId}/results/${result._id}/serp`)
      .then(output => {
        if (!cancelled) setData(output);
      })
      .catch(requestError => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, result._id]);

  return (
    <tr>
      <td colSpan={7} className="p-4 bg-slate-50">
        {loading && (
          <p className="text-sm text-slate-500">
            Loading organic search results...
          </p>
        )}

        {error && (
          <p className="text-sm text-rose-600">
            Could not load SERP listings: {error}
          </p>
        )}

        {!loading && !error && data && !data.hasSerpResults && (
          <p className="text-sm text-slate-500">
            Listings were not saved for this older check. Run it again with
            search depth set to Top 100 to view the organic results.
          </p>
        )}

        {!loading && !error && data?.hasSerpResults && !data.results.length && (
          <p className="text-sm text-slate-500">
            No organic listings were returned for this check.
          </p>
        )}

        {!loading && !error && data?.results.length > 0 && (
          <>
            <p className="text-sm text-slate-600 mb-3">
              Showing {data.results.length} organic listings from the top{" "}
              {data.depth} requested for "{data.keywordText}".
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-slate-500 bg-white">
                  <tr>
                    <th className="p-2">Position</th>
                    <th className="p-2">Title</th>
                    <th className="p-2">Domain</th>
                    <th className="p-2">URL</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map(item => {
                    const safeUrl = /^https?:\/\//i.test(item.url || "");

                    return (
                      <tr
                        key={`${item.position}-${item.url}`}
                        className="border-t border-slate-200"
                      >
                        <td className="p-2 font-semibold">{item.position}</td>
                        <td className="p-2">{item.title || "—"}</td>
                        <td className="p-2">{item.domain || "—"}</td>
                        <td className="p-2 max-w-sm truncate">
                          {safeUrl ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:underline"
                            >
                              {item.url}
                            </a>
                          ) : (
                            item.url || "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </td>
    </tr>
  );
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authStep, setAuthStep] = useState("form");
  const [authFormOpen, setAuthFormOpen] = useState(false);
const [loginMethod, setLoginMethod] = useState("password");
const [otp, setOtp] = useState("");
const [otpEmail, setOtpEmail] = useState("");
const [resetPassword, setResetPassword] = useState("");

  const [auth, setAuth] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");

  const [projectForm, setProjectForm] = useState({
    name: "",
    domain: ""
  });

  const [showProjectForm, setShowProjectForm] = useState(false);
  const [keywords, setKeywords] = useState([]);
  const [results, setResults] = useState([]);
  const [expandedResultId, setExpandedResultId] = useState("");
  const [selectedKeywordIds, setSelectedKeywordIds] = useState([]);
  const [editingKeyword, setEditingKeyword] = useState(null);

  const [editKeywordForm, setEditKeywordForm] = useState({
    keyword: "",
    location: "India",
    device: "desktop",
    active: true
  });

  const [keywordText, setKeywordText] = useState("");
  const [location, setLocation] = useState("India");
  const [device, setDevice] = useState("desktop");
  const [depth, setDepth] = useState(100);

  const [competitor, setCompetitor] = useState("");
  const [scheduleCron, setScheduleCron] = useState("0 6 * * *");
  const [authorityTarget, setAuthorityTarget] = useState("");
  const [authorityResult, setAuthorityResult] = useState(null);
  const [authorityError, setAuthorityError] = useState("");
  const [authorityBusy, setAuthorityBusy] = useState(false);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState("overview");

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [theme, setTheme] = useState("light");
  const [themeReady, setThemeReady] = useState(false);

  const [liveStatus, setLiveStatus] = useState("disconnected");
  const [jobProgress, setJobProgress] = useState({});
  const [failedJobs, setFailedJobs] = useState([]);
  const [checkInProgress, setCheckInProgress] = useState(false);

  const eventSourceRef = useRef(null);
  const inactivityTimerRef = useRef(null);
  const logoutInProgressRef = useRef(false);
  const checkRunRef = useRef(0);

  function openAuthForm(mode) {
    setAuthMode(mode);
    setAuthStep("form");
    setLoginMethod("password");
    setMessage("");
    setAuthFormOpen(true);
  }

  function closeAuthForm() {
    setMessage("");
    setAuthFormOpen(false);
  }

  // Load saved theme once. Keep this hook at Home() top level.
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("rankpilot-theme");

      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
      }
    } catch (error) {
      console.error("Could not load saved theme:", error);
    } finally {
      setThemeReady(true);
    }
  }, []);

  // Save theme only after the initial saved preference has loaded.
  useEffect(() => {
    if (!themeReady) return;

    try {
      localStorage.setItem("rankpilot-theme", theme);
    } catch (error) {
      console.error("Could not save theme:", error);
    }
  }, [theme, themeReady]);

  const project = projects.find(item => item._id === projectId);

  const top10 = results.filter(
    item => item.position && item.position <= 10
  ).length;

  const ranked = results.filter(item => item.position);

  const avg = ranked.length
    ? (
        ranked.reduce((sum, item) => sum + item.position, 0) /
        ranked.length
      ).toFixed(1)
    : "—";

  async function refreshProjects(preferredId) {
    const list = await api("/projects");
    setProjects(list);

    const desiredId = preferredId || projectId;

    if (desiredId && list.some(item => item._id === desiredId)) {
      setProjectId(desiredId);
    } else {
      setProjectId(list[0]?._id || "");
    }

    return list;
  }

  async function refreshData(id = projectId, runId) {
    if (!id) {
      setKeywords([]);
      setResults([]);
      return;
    }

    const [keywordList, resultList] = await Promise.all([
      api(`/projects/${id}/keywords`),
      api(`/projects/${id}/results`)
    ]);

    if (runId !== undefined && checkRunRef.current !== runId) {
      return;
    }

    setKeywords(keywordList);
    setResults(resultList);
  }

  // Check current login session.
  useEffect(() => {
    api("/auth/me")
      .then(data => setUser(data.user))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("oauthError");

    if (!oauthError) return;

    const messages = {
      google_not_configured:
        "Google sign-in is not configured in the backend.",
      github_not_configured:
        "GitHub sign-in is not configured in the backend.",
      oauth_cancelled: "Sign-in was cancelled.",
      oauth_failed: "Sign-in failed. Please try again."
    };

    setMessage(messages[oauthError] || "Sign-in failed. Please try again.");
    setAuthFormOpen(true);
    params.delete("oauthError");

    const query = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
    );
  }, []);

  // Log out after 15 minutes without direct user activity.
  useEffect(() => {
    if (!user) return;

    const clearInactivityTimer = () => {
      if (inactivityTimerRef.current) {
        window.clearTimeout(inactivityTimerRef.current);
        inactivityTimerRef.current = null;
      }
    };

    const resetInactivityTimer = () => {
      clearInactivityTimer();

      inactivityTimerRef.current = window.setTimeout(() => {
        logout({
          notifyServer: true,
          reason: "You were logged out after 15 minutes of inactivity."
        });
      }, INACTIVITY_LIMIT);
    };

    const activityEvents = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "pointerdown"
    ];

    activityEvents.forEach(eventName => {
      window.addEventListener(eventName, resetInactivityTimer, {
        passive: true
      });
    });

    resetInactivityTimer();

    const handleSessionExpired = () => {
      logout({
        notifyServer: false,
        reason: "Your session has expired. Please log in again."
      });
    };

    window.addEventListener(
      "rankpilot:session-expired",
      handleSessionExpired
    );

    return () => {
      clearInactivityTimer();

      activityEvents.forEach(eventName => {
        window.removeEventListener(eventName, resetInactivityTimer);
      });

      window.removeEventListener(
        "rankpilot:session-expired",
        handleSessionExpired
      );
    };
  }, [user]);

  // Load projects after login.
  useEffect(() => {
    if (!user) return;

    refreshProjects().catch(error => setMessage(error.message));
  }, [user]);

  // Load selected project's keywords and ranking results.
  useEffect(() => {
    checkRunRef.current += 1;
    setCheckInProgress(false);
    setExpandedResultId("");
    setSelectedKeywordIds([]);
    setEditingKeyword(null);

    if (!projectId) {
      setKeywords([]);
      setResults([]);
      return;
    }

    refreshData(projectId).catch(error => setMessage(error.message));
  }, [projectId]);

  // Live ranking updates through Server-Sent Events.
  useEffect(() => {
    if (!user || !projectId) return;

    eventSourceRef.current?.close();

    const source = new EventSource(
      `${API}/projects/${projectId}/events`,
      { withCredentials: true }
    );

    eventSourceRef.current = source;

    source.onopen = () => setLiveStatus("connected");
    source.onerror = () => setLiveStatus("reconnecting");

    source.addEventListener("connected", () => {
      setLiveStatus("connected");
    });

    source.addEventListener("progress", event => {
      const data = JSON.parse(event.data);

      setJobProgress(old => ({
        ...old,
        [data.jobId]: data.progress
      }));
    });

    source.addEventListener("ranking", event => {
      const row = JSON.parse(event.data);

      setResults(old => [
        row,
        ...old.filter(item => item._id !== row._id)
      ].slice(0, 1000));
    });

    source.addEventListener("failed", event => {
      const data = JSON.parse(event.data);

      setFailedJobs(old => [
        ...old.filter(item => item.jobId !== data.jobId),
        data
      ]);
    });

    source.addEventListener("completed", event => {
      const data = JSON.parse(event.data);

      setJobProgress(old => ({
        ...old,
        [data.jobId]: {
          percent: 100,
          stage: "Complete"
        }
      }));
    });

    return () => {
      source.close();

      if (eventSourceRef.current === source) {
        eventSourceRef.current = null;
      }

      setLiveStatus("disconnected");
    };
  }, [user, projectId]);

 // Authentication: registration and password login.
function startOAuth(provider) {
  window.location.assign(`${API}/auth/oauth/${provider}`);
}

async function submitAuth(event) {
  event.preventDefault();
  setBusy(true);
  setMessage("");

  try {
    if (authMode === "register") {
      const output = await api("/auth/register", {
        method: "POST",
        body: JSON.stringify(auth)
      });

      setOtpEmail(output.email || auth.email);
      setOtp("");
      setAuthStep("verify-register");
      setMessage(output.message || "Verification OTP sent to your email.");
      return;
    }

    if (loginMethod === "otp") {
      const output = await api("/auth/login/request-otp", {
        method: "POST",
        body: JSON.stringify({ email: auth.email })
      });

      setOtpEmail(auth.email);
      setOtp("");
      setAuthStep("verify-login");
      setMessage(
        output.message || "If the account is eligible, an OTP will be sent."
      );
      return;
    }

    const output = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify(auth)
    });

    setUser(output.user);
    setAuth({ name: "", email: "", password: "" });
    setMessage("Login successful.");
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

// Verify registration or login OTP.
async function verifyAuthOtp(event) {
  event.preventDefault();
  setBusy(true);
  setMessage("");

  try {
    const endpoint =
      authStep === "verify-register"
        ? "/auth/register/verify"
        : "/auth/login/verify-otp";

    const output = await api(endpoint, {
      method: "POST",
      body: JSON.stringify({
        email: otpEmail,
        otp
      })
    });

    if (output.user) {
      setUser(output.user);
      setAuth({ name: "", email: "", password: "" });
      setOtp("");
      setAuthStep("form");
      setMessage("Authentication successful.");
    }
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

// Resend registration OTP.
async function resendRegistrationOtp() {
  setBusy(true);
  setMessage("");

  try {
    const output = await api("/auth/register/resend-otp", {
      method: "POST",
      body: JSON.stringify({ email: otpEmail })
    });

    setMessage(output.message || "A new OTP has been sent.");
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

// Request password reset OTP.
async function requestPasswordReset(event) {
  event.preventDefault();
  setBusy(true);
  setMessage("");

  try {
    const output = await api("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: auth.email })
    });

    setOtpEmail(auth.email);
    setOtp("");
    setAuthStep("reset-password");
    setMessage(output.message || "If an account exists, a reset OTP will be sent.");
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

// Verify reset OTP and update password.
async function submitPasswordReset(event) {
  event.preventDefault();
  setBusy(true);
  setMessage("");

  try {
    const output = await api("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({
        email: otpEmail,
        otp,
        newPassword: resetPassword
      })
    });

    setAuthStep("form");
    setAuthMode("login");
    setLoginMethod("password");
    setAuth({
      name: "",
      email: otpEmail,
      password: ""
    });
    setOtp("");
    setResetPassword("");
    setMessage(output.message || "Password reset successfully. Please log in.");
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

  // Create project.
  async function createProject(event) {
    event.preventDefault();

    if (!projectForm.name.trim() || !projectForm.domain.trim()) {
      setMessage("Project name and domain are required.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const output = await api("/projects", {
        method: "POST",
        body: JSON.stringify(projectForm)
      });

      setProjectForm({
        name: "",
        domain: ""
      });

      setShowProjectForm(false);

      await refreshProjects(output._id);

      setMessage("Project created successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Delete project.
  async function deleteProject() {
    if (!projectId) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this project and all its keywords and ranking history?"
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    try {
      const output = await api(`/projects/${projectId}`, {
        method: "DELETE"
      });

      setSelectedKeywordIds([]);
      setEditingKeyword(null);
      setJobProgress({});
      setFailedJobs([]);

      await refreshProjects("");

      setMessage(output.message || "Project deleted successfully.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Add keywords.
  async function addKeywords() {
    if (!projectId) {
      setMessage("Please select a project first.");
      return;
    }

    const keywordList = keywordText
      .split(/\r?\n/)
      .map(item => item.trim())
      .filter(Boolean);

    if (!keywordList.length) {
      setMessage("Please enter at least one keyword.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const output = await api(
        `/projects/${projectId}/keywords`,
        {
          method: "POST",
          body: JSON.stringify({
            keywords: keywordList
          })
        }
      );

      setKeywordText("");
      await refreshData(projectId);

      setMessage(
        `${output.count} keywords added or updated successfully.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Open keyword editor.
  function openKeywordEditor(keyword) {
    setEditingKeyword(keyword);

    setEditKeywordForm({
      keyword: keyword.keyword || "",
      location: keyword.location || "India",
      device: keyword.device || "desktop",
      active: keyword.active !== false
    });
  }

  // Save edited keyword.
  async function saveKeywordEdit(event) {
    event.preventDefault();

    if (!editingKeyword || !projectId) return;

    setBusy(true);
    setMessage("");

    try {
      const output = await api(
        `/projects/${projectId}/keywords/${editingKeyword._id}`,
        {
          method: "PUT",
          body: JSON.stringify(editKeywordForm)
        }
      );

      setEditingKeyword(null);
      setSelectedKeywordIds([]);

      await refreshData(projectId);

      setMessage(
        output.message || "Keyword updated successfully."
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Delete single keyword.
  async function deleteKeyword(keyword) {
    if (!projectId || !keyword?._id) return;

    const confirmed = window.confirm(
      `Delete "${keyword.keyword}" and its ranking history?`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    try {
      const output = await api(
        `/projects/${projectId}/keywords/${keyword._id}`,
        {
          method: "DELETE"
        }
      );

      setSelectedKeywordIds(old =>
        old.filter(id => id !== keyword._id)
      );

      if (editingKeyword?._id === keyword._id) {
        setEditingKeyword(null);
      }

      await refreshData(projectId);

      setMessage(
        output.message || "Keyword deleted successfully."
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Select or deselect an individual keyword.
  function toggleKeywordSelection(keywordId) {
    setSelectedKeywordIds(old =>
      old.includes(keywordId)
        ? old.filter(id => id !== keywordId)
        : [...old, keywordId]
    );
  }

  // Select or deselect all keywords.
  function toggleSelectAllKeywords() {
    if (selectedKeywordIds.length === keywords.length) {
      setSelectedKeywordIds([]);
    } else {
      setSelectedKeywordIds(keywords.map(item => item._id));
    }
  }

  // Bulk delete selected keywords.
  async function deleteSelectedKeywords() {
    if (!projectId || !selectedKeywordIds.length) return;

    const confirmed = window.confirm(
      `Delete ${selectedKeywordIds.length} selected keywords and their ranking history? This action cannot be undone.`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    try {
      const output = await api(
        `/projects/${projectId}/keywords/bulk-delete`,
        {
          method: "POST",
          body: JSON.stringify({
            keywordIds: selectedKeywordIds
          })
        }
      );

      setSelectedKeywordIds([]);
      setEditingKeyword(null);
      await refreshData(projectId);

      setMessage(output.message || "Selected keywords deleted.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  // Import CSV or Excel.
  async function importCsv(event) {
    const file = event.target.files?.[0];

    if (!file || !projectId) return;

    const form = new FormData();
    form.append("file", file);

    setBusy(true);

    try {
      const output = await api(
        `/projects/${projectId}/keywords/import`,
        {
          method: "POST",
          body: form
        }
      );

      await refreshData(projectId);

      setMessage(
        `Imported ${output.count} rows. Ignored ${output.ignored || 0}.`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  // Start rank check.
  async function startCheck() {
    if (!projectId || checkInProgress) return;

    const checkedProjectId = projectId;
    const runId = ++checkRunRef.current;
    setBusy(true);
    setFailedJobs([]);
    setJobProgress({});

    try {
      const output = await api(`/projects/${checkedProjectId}/check`, {
        method: "POST",
        body: JSON.stringify({
          depth,
          location,
          device
        })
      });

      if (checkRunRef.current !== runId) return;

      const jobIds = Array.isArray(output.jobIds)
        ? output.jobIds
        : [];

      setJobProgress(
        Object.fromEntries(
          jobIds.map(jobId => [
            jobId,
            { percent: 0, stage: "Queued" }
          ])
        )
      );
      setCheckInProgress(jobIds.length > 0);
      setMessage(
        `Queued ${jobIds.length} keyword checks. They will run one at a time, and each result will appear as it finishes.`
      );

      if (jobIds.length) {
        void monitorCheckJobs(checkedProjectId, jobIds, runId);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function monitorCheckJobs(id, jobIds, runId) {
    let completed = 0;
    let failed = 0;

    try {
      for (const jobId of jobIds) {
        let terminal = false;

        while (!terminal && checkRunRef.current === runId) {
          const job = await api(
            `/projects/${id}/jobs/${jobId}`
          );

          if (checkRunRef.current !== runId) return;

          if (job.state === "completed") {
            completed += 1;
            setJobProgress(old => ({
              ...old,
              [jobId]: {
                ...old[jobId],
                keyword: job.keyword,
                percent: 100,
                stage: "Complete"
              }
            }));

            if (job.ranking) {
              setResults(old => [
                job.ranking,
                ...old.filter(item => item._id !== job.ranking._id)
              ].slice(0, 1000));
            } else {
              await refreshData(id, runId);
            }

            terminal = true;
            continue;
          }

          if (job.state === "failed") {
            failed += 1;
            setJobProgress(old => ({
              ...old,
              [jobId]: {
                ...old[jobId],
                keyword: job.keyword,
                percent: 0,
                stage: "Failed"
              }
            }));
            setFailedJobs(old => [
              ...old.filter(item => item.jobId !== jobId),
              {
                jobId,
                failedReason: job.failedReason || "Rank check failed"
              }
            ]);
            terminal = true;
            continue;
          }

          const progress =
            job.progress && typeof job.progress === "object"
              ? job.progress
              : {};

          setJobProgress(old => ({
            ...old,
            [jobId]: {
              ...old[jobId],
              ...progress,
              keyword: job.keyword || progress.keyword,
              percent: progress.percent || 0,
              stage:
                progress.stage ||
                (job.state === "active" ? "Checking ranking" : "Queued")
            }
          }));

          await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (checkRunRef.current !== runId) return;
      }
    } catch (error) {
      if (checkRunRef.current === runId) {
        setCheckInProgress(false);
        setMessage(`Could not monitor ranking checks: ${error.message}`);
      }
      return;
    }

    if (checkRunRef.current === runId) {
      setCheckInProgress(false);
      setMessage(
        `Rank checks finished: ${completed} completed, ${failed} failed.`
      );
    }
  }

  // Pause and resume queue.
  async function queueAction(action) {
    if (!projectId) return;

    try {
      await api(`/projects/${projectId}/queue/${action}`, {
        method: "POST"
      });

      setMessage(
        action === "pause"
          ? "Queue paused. Active checks will finish."
          : "Queue resumed."
      );
    } catch (error) {
      setMessage(error.message);
    }
  }

  // Retry failed job.
  async function retryJob(jobId) {
    try {
      const output = await api(
        `/projects/${projectId}/jobs/${jobId}/retry`,
        { method: "POST" }
      );

      setFailedJobs(old =>
        old.filter(item => item.jobId !== jobId)
      );

      setMessage(`Retry queued: ${output.jobId}`);
    } catch (error) {
      setMessage(error.message);
    }
  }

  // Add competitor.
  async function addCompetitor() {
    try {
      await api(`/projects/${projectId}/competitors`, {
        method: "POST",
        body: JSON.stringify({ domain: competitor })
      });

      setCompetitor("");
      setMessage("Competitor added.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  // Save schedule.
  async function saveSchedule() {
    try {
      await api(`/projects/${projectId}/schedules`, {
        method: "POST",
        body: JSON.stringify({
          cron: scheduleCron,
          depth,
          location,
          device
        })
      });

      setMessage("Schedule saved.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function checkAuthority(event) {
    event.preventDefault();
    setAuthorityBusy(true);
    setAuthorityError("");
    setAuthorityResult(null);

    try {
      const result = await api("/authority/check", {
        method: "POST",
        body: JSON.stringify({ target: authorityTarget })
      });

      setAuthorityResult(result);
    } catch (error) {
      setAuthorityError(error.message);
    } finally {
      setAuthorityBusy(false);
    }
  }

  // Export CSV.
  async function exportCsv() {
    try {
      const response = await fetch(
        `${API}/projects/${projectId}/export`,
        { credentials: "include" }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.dispatchEvent(
            new CustomEvent("rankpilot:session-expired")
          );
        }

        throw new Error("Could not export CSV.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = "rankpilot-results.csv";
      anchor.click();

      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error.message);
    }
  }

  // Logout.
  async function logout({
    notifyServer = true,
    reason = "You have been logged out."
  } = {}) {
    if (logoutInProgressRef.current) return;

    logoutInProgressRef.current = true;

    if (inactivityTimerRef.current) {
      window.clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }

    eventSourceRef.current?.close();
    eventSourceRef.current = null;
    setLiveStatus("disconnected");

    if (notifyServer) {
      try {
        await api("/auth/logout", { method: "POST" });
      } catch (error) {
        console.error("Logout request failed:", error);
      }
    }

    setUser(null);
    setProjects([]);
    setProjectId("");
    setKeywords([]);
    setResults([]);
    setSelectedKeywordIds([]);
    setEditingKeyword(null);
    setJobProgress({});
    setFailedJobs([]);
    setMessage(reason);

    logoutInProgressRef.current = false;
  }

  // Login and registration screen.
  
  if (!user) {
    const isOtpScreen =
      authStep === "verify-register" ||
      authStep === "verify-login";

    const isResetScreen = authStep === "reset-password";
    const isForgotScreen = authStep === "forgot";

    return (
      <main
        className="auth-screen relative min-h-screen overflow-hidden flex items-center justify-center p-5"
        onClickCapture={playControlEffect}
      >
        <Scene3D variant="auth" />
        <div className="auth-glow auth-glow-one" />
        <div className="auth-glow auth-glow-two" />

        <div className="relative z-10 w-full max-w-6xl grid lg:grid-cols-2 gap-10 items-center">

          <section className="hidden lg:block text-white auth-intro">
            <div className="flex items-center gap-3 mb-10">
              <div className="brand-mark">R</div>
              <div>
                <h2 className="text-2xl font-black tracking-wide">
                  RANKPILOT
                </h2>
                <p className="text-blue-200 text-xs tracking-widest">
                  SEO INTELLIGENCE PLATFORM
                </p>
              </div>
            </div>

            <span className="auth-tag">
              SMARTER SEO. BETTER RANKINGS.
            </span>

            <h1 className="text-5xl xl:text-6xl font-black leading-tight mt-7">
              Take control of
              <span className="block text-blue-300">
                your Google
              </span>
              rankings.
            </h1>

            <p className="text-blue-100/75 text-lg mt-6 max-w-lg leading-8">
              Track keywords, monitor competitors and discover
              ranking opportunities from one powerful SEO workspace.
            </p>

            <div className="grid grid-cols-2 gap-4 mt-10 max-w-lg">
              <div className="auth-feature">
                <span>01</span>
                <p>Bulk keyword tracking</p>
              </div>
              <div className="auth-feature">
                <span>02</span>
                <p>Location-based rankings</p>
              </div>
              <div className="auth-feature">
                <span>03</span>
                <p>Desktop & mobile data</p>
              </div>
              <div className="auth-feature">
                <span>04</span>
                <p>Ranking history</p>
              </div>
            </div>
          </section>

          <div
            className={`auth-card w-full max-w-md mx-auto ${
              authFormOpen ? "auth-card-form-open" : "auth-card-welcome"
            }`}
            onPointerMove={tiltAuthCard}
            onPointerLeave={resetAuthCardTilt}
          >
            {!authFormOpen ? (
              <section className="auth-launch-panel" aria-label="Welcome to RankPilot">
                <div className="auth-launch-brand">
                  <div className="brand-mark">R</div>
                  <div>
                    <p className="auth-launch-brand-name">RANKPILOT</p>
                    <p className="auth-launch-brand-caption">
                      SEO INTELLIGENCE PLATFORM
                    </p>
                  </div>
                </div>

                <div className="auth-launch-visual" aria-hidden="true">
                  <div className="auth-launch-orbit auth-launch-orbit-one" />
                  <div className="auth-launch-orbit auth-launch-orbit-two" />
                  <div className="auth-launch-core">R</div>
                  <span className="auth-launch-float">RANK +12</span>
                  <span className="auth-launch-float auth-launch-float-two">
                    TOP 100
                  </span>
                </div>

                <span className="auth-welcome">YOUR SEARCH GROWTH STARTS HERE</span>
                <h2 className="auth-launch-title">
                  Find your next move.
                </h2>
                <p className="auth-launch-description">
                  Track rankings, uncover opportunities, and grow with a
                  clearer view of your search performance.
                </p>

                <div className="auth-launch-actions">
                  <button
                    type="button"
                    className="auth-launch-primary"
                    onClick={() => openAuthForm("login")}
                  >
                    Sign in to RankPilot <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    className="auth-launch-secondary"
                    onClick={() => openAuthForm("register")}
                  >
                    Create an account
                  </button>
                </div>

                <p className="auth-launch-note">
                  Secure access to your SEO workspace
                </p>
              </section>
            ) : (
              <div
                key={`${authStep}-${authMode}`}
                className="auth-form-stage"
              >
                <button
                  type="button"
                  className="auth-form-back"
                  onClick={closeAuthForm}
                >
                  <span aria-hidden="true">←</span> Welcome
                </button>
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div className="brand-mark">R</div>
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  RANKPILOT
                </h2>
                <p className="text-xs text-slate-500">
                  SEO Intelligence Platform
                </p>
              </div>
            </div>

            {/* OTP VERIFICATION */}
            {isOtpScreen && (
              <form onSubmit={verifyAuthOtp}>
                <div className="mb-8">
                  <span className="auth-welcome">
                    EMAIL VERIFICATION
                  </span>

                  <h2 className="text-3xl font-black text-slate-900 mt-3">
                    Verify your email
                  </h2>

                  <p className="text-slate-500 mt-2 text-sm">
                    Enter the 6-digit verification code sent to:
                    <strong className="block mt-1 text-slate-800">
                      {otpEmail}
                    </strong>
                  </p>
                </div>

                <label className="auth-label">
                  6-digit OTP

                  <input
                    className="field auth-input text-center tracking-[0.5em] text-xl"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={otp}
                    onChange={event =>
                      setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="auth-submit w-full mt-5"
                  disabled={busy || otp.length !== 6}
                >
                  {busy ? "Verifying..." : "Verify OTP →"}
                </button>

                {authStep === "verify-register" && (
                  <button
                    type="button"
                    className="w-full text-blue-600 font-bold text-sm mt-5"
                    disabled={busy}
                    onClick={resendRegistrationOtp}
                  >
                    Resend verification OTP
                  </button>
                )}

                {authStep === "verify-login" && (
                  <button
                    type="button"
                    className="w-full text-blue-600 font-bold text-sm mt-5"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setMessage("");

                      try {
                        const output = await api("/auth/login/request-otp", {
                          method: "POST",
                          body: JSON.stringify({ email: otpEmail })
                        });

                        setMessage(
                          output.message || "OTP request submitted."
                        );
                      } catch (error) {
                        setMessage(error.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Request another OTP
                  </button>
                )}

                <button
                  type="button"
                  className="w-full text-slate-500 font-semibold text-sm mt-5"
                  onClick={() => {
                    setAuthStep("form");
                    setOtp("");
                    setMessage("");
                  }}
                >
                  ← Back to login
                </button>
              </form>
            )}

            {/* FORGOT PASSWORD: REQUEST OTP */}
            {isForgotScreen && (
              <form onSubmit={requestPasswordReset}>
                <div className="mb-8">
                  <span className="auth-welcome">
                    ACCOUNT RECOVERY
                  </span>

                  <h2 className="text-3xl font-black text-slate-900 mt-3">
                    Forgot password?
                  </h2>

                  <p className="text-slate-500 mt-2 text-sm">
                    Enter your registered email address to request a password reset OTP.
                  </p>
                </div>

                <label className="auth-label">
                  Email address

                  <input
                    className="field auth-input"
                    type="email"
                    placeholder="you@example.com"
                    value={auth.email}
                    onChange={event =>
                      setAuth({ ...auth, email: event.target.value })
                    }
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="auth-submit w-full mt-5"
                  disabled={busy}
                >
                  {busy ? "Sending..." : "Send Reset OTP →"}
                </button>

                <button
                  type="button"
                  className="w-full text-blue-600 font-bold text-sm mt-5"
                  onClick={() => {
                    setAuthStep("form");
                    setMessage("");
                  }}
                >
                  ← Back to login
                </button>
              </form>
            )}

            {/* RESET PASSWORD */}
            {isResetScreen && (
              <form onSubmit={submitPasswordReset}>
                <div className="mb-8">
                  <span className="auth-welcome">
                    RESET PASSWORD
                  </span>

                  <h2 className="text-3xl font-black text-slate-900 mt-3">
                    Create new password
                  </h2>

                  <p className="text-slate-500 mt-2 text-sm">
                    Enter the OTP sent to {otpEmail} and choose a new password.
                  </p>
                </div>

                <label className="auth-label">
                  Verification OTP

                  <input
                    className="field auth-input text-center tracking-[0.5em]"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    value={otp}
                    onChange={event =>
                      setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    required
                  />
                </label>

                <label className="auth-label mt-4">
                  New password

                  <input
                    className="field auth-input"
                    type="password"
                    minLength={8}
                    placeholder="Enter new password"
                    value={resetPassword}
                    onChange={event =>
                      setResetPassword(event.target.value)
                    }
                    required
                  />
                </label>

                <button
                  type="submit"
                  className="auth-submit w-full mt-5"
                  disabled={busy || otp.length !== 6 || resetPassword.length < 8}
                >
                  {busy ? "Updating..." : "Reset Password →"}
                </button>

                <button
                  type="button"
                  className="w-full text-slate-500 font-semibold text-sm mt-5"
                  onClick={() => {
                    setAuthStep("forgot");
                    setOtp("");
                    setResetPassword("");
                    setMessage("");
                  }}
                >
                  ← Back
                </button>
              </form>
            )}

            {/* LOGIN AND REGISTRATION */}
            {authStep === "form" && (
              <form onSubmit={submitAuth}>
                <div className="mb-8">
                  <span className="auth-welcome">
                    {authMode === "register" ? "GET STARTED" : "WELCOME BACK"}
                  </span>

                  <h2 className="text-3xl font-black text-slate-900 mt-3">
                    {authMode === "register"
                      ? "Create your account"
                      : "Sign in to RankPilot"}
                  </h2>

                  <p className="text-slate-500 mt-2 text-sm">
                    {authMode === "register"
                      ? "Create your account with email verification."
                      : "Continue to your SEO dashboard."}
                  </p>
                </div>

                {authMode === "register" && (
                  <label className="auth-label">
                    Full name

                    <input
                      className="field auth-input"
                      placeholder="Enter your name"
                      autoFocus={authMode === "register"}
                      value={auth.name}
                      onChange={event =>
                        setAuth({ ...auth, name: event.target.value })
                      }
                      required
                    />
                  </label>
                )}

                <label className="auth-label">
                  Email address

                  <input
                    className="field auth-input"
                    type="email"
                    placeholder="you@example.com"
                    autoFocus={authMode === "login"}
                    value={auth.email}
                    onChange={event =>
                      setAuth({ ...auth, email: event.target.value })
                    }
                    required
                  />
                </label>

                {authMode === "login" && (
                  <div className="mt-5">
                    <p className="text-sm font-semibold text-slate-600 mb-2">
                      Choose login method
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        className={`auth-method-button rounded-lg border p-3 text-sm font-bold ${
                          loginMethod === "password"
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-slate-200 text-slate-600"
                        }`}
                        onClick={() => setLoginMethod("password")}
                      >
                        Password
                      </button>

                      <button
                        type="button"
                        className={`auth-method-button rounded-lg border p-3 text-sm font-bold ${
                          loginMethod === "otp"
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-slate-200 text-slate-600"
                        }`}
                        onClick={() => setLoginMethod("otp")}
                      >
                        Email OTP
                      </button>
                    </div>
                  </div>
                )}

                {(authMode === "register" || loginMethod === "password") && (
                  <label className="auth-label mt-4">
                    Password

                    <input
                      className="field auth-input"
                      type="password"
                      minLength={8}
                      placeholder="Enter your password"
                      value={auth.password}
                      onChange={event =>
                        setAuth({ ...auth, password: event.target.value })
                      }
                      required
                    />
                  </label>
                )}

                {authMode === "login" && loginMethod === "password" && (
                  <div className="text-right mt-3">
                    <button
                      type="button"
                      className="text-sm font-bold text-blue-600"
                      onClick={() => {
                        setAuthStep("forgot");
                        setMessage("");
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  className="auth-submit w-full mt-5"
                  disabled={busy}
                >
                  {busy
                    ? "Please wait..."
                    : authMode === "register"
                      ? "Create Account →"
                      : loginMethod === "otp"
                        ? "Send Login OTP →"
                        : "Sign In →"}
                </button>

                <div className="flex items-center gap-3 mt-6 text-xs text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span>or continue with</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <button
                    type="button"
                    className="auth-provider-button"
                    aria-label="Continue with Google"
                    title="Continue with Google"
                    onClick={() => startOAuth("google")}
                    disabled={busy}
                  >
                    <GoogleMark />
                    <span className="sr-only">Continue with Google</span>
                  </button>

                  <button
                    type="button"
                    className="auth-provider-button"
                    aria-label="Continue with GitHub"
                    title="Continue with GitHub"
                    onClick={() => startOAuth("github")}
                    disabled={busy}
                  >
                    <GithubMark />
                    <span className="sr-only">Continue with GitHub</span>
                  </button>
                </div>

                <div className="auth-switch text-center mt-7">
                  <span>
                    {authMode === "login"
                      ? "Don't have an account?"
                      : "Already have an account?"}
                  </span>

                  <button
                    type="button"
                    className="text-blue-600 font-bold ml-2"
                    onClick={() => {
                      setAuthMode(
                        authMode === "login" ? "register" : "login"
                      );
                      setAuthStep("form");
                      setLoginMethod("password");
                      setAuth({ name: "", email: auth.email, password: "" });
                      setMessage("");
                    }}
                  >
                    {authMode === "login" ? "Create account" : "Sign in"}
                  </button>
                </div>
              </form>
            )}

            {message && (
              <p
                key={message}
                className="auth-feedback-message text-sm text-rose-600 mt-5 text-center"
              >
                {message}
              </p>
            )}

            <p className="text-center text-xs text-slate-400 mt-8">
              © 2026 RankPilot SEO. All rights reserved.
            </p>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }


  const progressValues = Object.values(jobProgress);

  const completedCount = progressValues.filter(
    value => value?.percent === 100
  ).length;

  return (
    <main
      className={`dashboard-shell theme-${theme}`}
      onClickCapture={playControlEffect}
    >
      <Scene3D variant="dashboard" />
      <header className="dashboard-header px-5 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">

          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => {
              if (window.innerWidth <= 900) {
                setSidebarOpen(value => !value);
              } else {
                setSidebarCollapsed(value => !value);
              }
            }}
            aria-label="Toggle navigation"
          >
            ☰
          </button>

          <div>
            <p className="font-black tracking-wide text-blue-700">
              RANKPILOT <span className="text-slate-400 font-medium">SEO</span>
            </p>

            <p className="text-xs text-slate-500">
              Bulk Google Rank Tracker
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden md:block">
              Live: {liveStatus}
            </span>

            <button
              type="button"
              className="theme-toggle"
              onClick={() =>
                setTheme(current =>
                  current === "light" ? "dark" : "light"
                )
              }
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? "🌙 Dark" : "☀️ Light"}
            </button>

            <span className="text-sm text-slate-600 hidden sm:block">
              {user.name}
            </span>

            <button className="btn-secondary" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <div className="dashboard-body">
        <aside
          className={`dashboard-sidebar ${
            sidebarOpen ? "sidebar-open" : ""
          } ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
        >
          <div className="sidebar-brand">
            <div className="brand-mark">R</div>

            <div>
              <h2>RANKPILOT</h2>
              <span>SEO WORKSPACE</span>
            </div>
          </div>

          <p className="sidebar-heading">WORKSPACE</p>

          <nav className="sidebar-nav">
            {[
              { id: "overview", icon: "◫", label: "Overview" },
              { id: "keywords", icon: "⌕", label: "Keywords" },
              { id: "competitors", icon: "◎", label: "Competitors" },
              { id: "history", icon: "◷", label: "Ranking History" },
              { id: "schedule", icon: "▦", label: "Schedule" },
              { id: "authority", icon: "◉", label: "Authority Check" }
            ].map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`sidebar-link ${
                  tab === item.id ? "sidebar-link-active" : ""
                }`}
              >
                <span className="sidebar-icon">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <span
              className={`sidebar-status ${
                liveStatus === "connected" ? "status-connected" : ""
              }`}
            />

            <span>Live connection</span>
            <strong>{liveStatus}</strong>
          </div>
        </aside>

        <div className="dashboard-content">
          <div className="max-w-7xl mx-auto p-5 space-y-6">

            {message && (
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-sm text-blue-800 flex justify-between gap-3">
                <span>{message}</span>

                <button
                  type="button"
                  onClick={() => setMessage("")}
                >
                  ×
                </button>
              </div>
            )}

            {/* Project management */}
            <section className="panel p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="font-bold text-lg">
                    Manage projects
                  </h2>

                  <p className="text-sm text-slate-500 mt-1">
                    Add websites, switch projects or remove an unwanted project.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-primary"
                    onClick={() =>
                      setShowProjectForm(value => !value)
                    }
                  >
                    {showProjectForm ? "Close form" : "+ Add New Project"}
                  </button>

                  <button
                    className="btn-secondary"
                    onClick={() =>
                      refreshProjects().catch(error =>
                        setMessage(error.message)
                      )
                    }
                  >
                    Refresh projects
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3 mt-4">
                <label className="text-sm text-slate-500">
                  Select project

                  <select
                    className="field mt-1"
                    value={projectId}
                    onChange={event => {
                      setProjectId(event.target.value);
                      setJobProgress({});
                      setFailedJobs([]);
                    }}
                  >
                    <option value="">Select project</option>

                    {projects.map(item => (
                      <option key={item._id} value={item._id}>
                        {item.name} — {item.domain}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-end">
                  <button
                    className="btn-secondary w-full"
                    disabled={!projectId || busy}
                    onClick={deleteProject}
                  >
                    Delete selected project
                  </button>
                </div>
              </div>

              {showProjectForm && (
                <form
                  onSubmit={createProject}
                  className="border-t mt-5 pt-5"
                >
                  <h3 className="font-semibold mb-3">
                    Create a new website project
                  </h3>

                  <div className="grid md:grid-cols-3 gap-3">
                    <input
                      className="field"
                      placeholder="Project name"
                      value={projectForm.name}
                      onChange={event =>
                        setProjectForm({
                          ...projectForm,
                          name: event.target.value
                        })
                      }
                      required
                    />

                    <input
                      className="field"
                      placeholder="example.com"
                      value={projectForm.domain}
                      onChange={event =>
                        setProjectForm({
                          ...projectForm,
                          domain: event.target.value
                        })
                      }
                      required
                    />

                    <button className="btn-primary" disabled={busy}>
                      {busy ? "Please wait..." : "Create project"}
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Overview tab */}
            {tab === "overview" && (
              <>
                <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-500">
                      Workspace / Dashboard
                    </p>

                    <h1 className="text-3xl font-bold mt-1">
                      SEO Overview
                    </h1>

                    <p className="text-slate-500 mt-1 text-sm">
                      Monitor organic visibility across locations and devices.
                    </p>
                  </div>

                  <div className="text-sm font-medium text-slate-600">
                    {project
                      ? `${project.name} — ${project.domain}`
                      : "No project selected"}
                  </div>
                </section>

                {project && (
                  <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Stat
                      label="Tracked keywords"
                      value={keywords.length}
                      hint="In selected project"
                    />

                    <Stat
                      label="Top 10 rankings"
                      value={top10}
                      hint="Latest stored results"
                    />

                    <Stat
                      label="Average position"
                      value={avg}
                      hint="Among found rankings"
                    />

                    <Stat
                      label="Latest checks"
                      value={results.length}
                      hint="Stored ranking snapshots"
                    />
                  </section>
                )}

                {!project && (
                  <section className="panel p-8 text-center">
                    <h2 className="text-xl font-bold">
                      No projects yet
                    </h2>

                    <p className="text-slate-500 mt-2">
                      Create your first website project to start tracking rankings.
                    </p>

                    <button
                      className="btn-primary mt-4"
                      onClick={() => setShowProjectForm(true)}
                    >
                      + Create your first project
                    </button>
                  </section>
                )}
              </>
            )}

            {project && tab === "overview" && (
              <div className="grid lg:grid-cols-3 gap-5">
                <section className="panel p-5 lg:col-span-2">
                  <h2 className="font-bold text-lg">
                    Start bulk rank check
                  </h2>

                  <div className="grid sm:grid-cols-3 gap-3 mt-5">
                    <label className="text-xs text-slate-500">
                      Location

                      <input
                        className="field mt-1"
                        value={location}
                        onChange={event =>
                          setLocation(event.target.value)
                        }
                      />
                    </label>

                    <label className="text-xs text-slate-500">
                      Device

                      <select
                        className="field mt-1"
                        value={device}
                        onChange={event =>
                          setDevice(event.target.value)
                        }
                      >
                        <option value="desktop">Desktop</option>
                        <option value="mobile">Mobile</option>
                      </select>
                    </label>

                    <label className="text-xs text-slate-500">
                      Search depth

                      <select
                        className="field mt-1"
                        value={depth}
                        onChange={event =>
                          setDepth(Number(event.target.value))
                        }
                      >
                        <option value={10}>Top 10</option>
                        <option value={50}>Top 50</option>
                        <option value={100}>Top 100</option>
                      </select>
                    </label>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      className="btn-primary"
                      onClick={startCheck}
                      disabled={busy || checkInProgress || !keywords.length}
                    >
                      {checkInProgress
                        ? "Checking keywords..."
                        : busy
                          ? "Please wait..."
                          : "Start rank checking"}
                    </button>

                    <button
                      className="btn-secondary"
                      onClick={() => queueAction("pause")}
                    >
                      Pause queue
                    </button>

                    <button
                      className="btn-secondary"
                      onClick={() => queueAction("resume")}
                    >
                      Resume queue
                    </button>

                    <button
                      className="btn-secondary"
                      onClick={() => refreshData()}
                    >
                      Refresh results
                    </button>

                    <button
                      className="btn-secondary"
                      onClick={exportCsv}
                    >
                      Export CSV
                    </button>
                  </div>

                  {progressValues.length > 0 && (
                    <div className="mt-5">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Keyword job progress</span>
                        <span>
                          {completedCount} / {progressValues.length} completed
                        </span>
                      </div>

                      <div className="mt-2 space-y-2 max-h-40 overflow-auto">
                        {Object.entries(jobProgress)
                          .slice(0, 15)
                          .map(([id, value]) => (
                            <div key={id} className="text-xs">
                              <div className="flex justify-between">
                                <span>
                                  {value?.keyword || value?.stage || "Queued"}
                                </span>

                                <span>
                                  {value?.stage || "Queued"} · {value?.percent || 0}%
                                </span>
                              </div>

                              <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600"
                                  style={{
                                    width: `${value?.percent || 0}%`
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {failedJobs.length > 0 && (
                    <div className="mt-4 border-t pt-3">
                      <h3 className="font-semibold text-sm">
                        Failed checks
                      </h3>

                      {failedJobs.map(item => (
                        <div
                          key={item.jobId}
                          className="flex items-center justify-between gap-3 text-xs py-2"
                        >
                          <span>
                            {item.jobId}: {item.failedReason}
                          </span>

                          <button
                            className="btn-secondary"
                            onClick={() => retryJob(item.jobId)}
                          >
                            Retry
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="panel p-5">
                  <h2 className="font-bold text-lg">
                    Add keywords
                  </h2>

                  <textarea
                    className="field mt-3 min-h-32"
                    placeholder={"electrical panel manufacturer in Delhi\nLT panel manufacturer in Noida"}
                    value={keywordText}
                    onChange={event =>
                      setKeywordText(event.target.value)
                    }
                  />

                  <button
                    className="btn-primary w-full mt-3"
                    onClick={addKeywords}
                    disabled={busy}
                  >
                    Add keywords
                  </button>

                  <div className="border-t mt-4 pt-4">
                    <label className="text-sm font-semibold">
                      Import CSV / Excel
                    </label>

                    <input
                      className="block w-full text-sm mt-2"
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={importCsv}
                    />

                    <p className="text-xs text-slate-400 mt-2">
                      Columns: keyword, location, device. Maximum 1,000 rows.
                    </p>
                  </div>
                </section>
              </div>
            )}

            {project && tab === "overview" && (
              <section className="panel p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-lg">
                    Latest ranking results
                  </h2>
                  {checkInProgress && (
                    <span className="text-sm text-blue-600">
                      Updating as each keyword finishes
                    </span>
                  )}
                </div>

                {results.length ? (
                  <div className="overflow-x-auto mt-4">
                    <table className="w-full text-sm text-left">
                      <thead className="text-slate-500 bg-slate-50">
                        <tr>
                          <th className="p-3">Keyword</th>
                          <th className="p-3">Position</th>
                          <th className="p-3">Location</th>
                          <th className="p-3">Device</th>
                          <th className="p-3">Ranking URL</th>
                          <th className="p-3">Checked</th>
                          <th className="p-3">SERP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.slice(0, 20).map(row => (
                          <Fragment key={row._id}>
                            <tr className="border-t">
                              <td className="p-3 font-medium">
                                {row.keywordText}
                              </td>
                              <td className="p-3">
                                {row.position ?? `Not in top ${row.depth || 100}`}
                              </td>
                              <td className="p-3">{row.location}</td>
                              <td className="p-3 capitalize">{row.device}</td>
                              <td className="p-3 max-w-xs truncate">
                                {row.rankingUrl || "—"}
                              </td>
                              <td className="p-3">
                                {new Date(row.checkedAt).toLocaleString()}
                              </td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  aria-expanded={expandedResultId === row._id}
                                  onClick={() =>
                                    setExpandedResultId(current =>
                                      current === row._id ? "" : row._id
                                    )
                                  }
                                >
                                  {expandedResultId === row._id
                                    ? "Hide listings"
                                    : "View listings"}
                                </button>
                              </td>
                            </tr>
                            {expandedResultId === row._id && (
                              <SerpListings
                                projectId={projectId}
                                result={row}
                              />
                            )}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-center text-slate-500 p-6">
                    No ranking results yet. Start a check to see results here.
                  </p>
                )}
              </section>
            )}

            {/* Keywords tab */}
            {project && tab === "keywords" && (
              <section className="panel p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-lg">
                      Keyword rankings
                    </h2>

                    <p className="text-sm text-slate-500 mt-1">
                      Edit keywords, remove unwanted rows, or select multiple keywords.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={toggleSelectAllKeywords}
                      disabled={!keywords.length || busy}
                    >
                      {selectedKeywordIds.length === keywords.length &&
                      keywords.length
                        ? "Deselect All"
                        : "Select All"}
                    </button>

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={deleteSelectedKeywords}
                      disabled={!selectedKeywordIds.length || busy}
                    >
                      Delete Selected ({selectedKeywordIds.length})
                    </button>
                  </div>
                </div>

                {editingKeyword && (
                  <form
                    onSubmit={saveKeywordEdit}
                    className="mt-5 rounded-xl border border-blue-200 bg-blue-50/50 p-4"
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <h3 className="font-semibold">
                        Edit keyword
                      </h3>

                      <button
                        type="button"
                        className="text-sm text-slate-500"
                        onClick={() => setEditingKeyword(null)}
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid md:grid-cols-4 gap-3">
                      <label className="text-xs text-slate-500 md:col-span-2">
                        Keyword

                        <input
                          className="field mt-1"
                          value={editKeywordForm.keyword}
                          onChange={event =>
                            setEditKeywordForm(old => ({
                              ...old,
                              keyword: event.target.value
                            }))
                          }
                          required
                        />
                      </label>

                      <label className="text-xs text-slate-500">
                        Location

                        <input
                          className="field mt-1"
                          value={editKeywordForm.location}
                          onChange={event =>
                            setEditKeywordForm(old => ({
                              ...old,
                              location: event.target.value
                            }))
                          }
                          required
                        />
                      </label>

                      <label className="text-xs text-slate-500">
                        Device

                        <select
                          className="field mt-1"
                          value={editKeywordForm.device}
                          onChange={event =>
                            setEditKeywordForm(old => ({
                              ...old,
                              device: event.target.value
                            }))
                          }
                        >
                          <option value="desktop">Desktop</option>
                          <option value="mobile">Mobile</option>
                        </select>
                      </label>
                    </div>

                    <label className="inline-flex items-center gap-2 text-sm mt-3">
                      <input
                        type="checkbox"
                        checked={editKeywordForm.active}
                        onChange={event =>
                          setEditKeywordForm(old => ({
                            ...old,
                            active: event.target.checked
                          }))
                        }
                      />
                      Active (include in rank checks)
                    </label>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={busy}
                      >
                        {busy ? "Saving..." : "Save changes"}
                      </button>

                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setEditingKeyword(null)}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-sm text-left">
                    <thead className="text-slate-500 bg-slate-50">
                      <tr>
                        <th className="p-3">
                          <input
                            type="checkbox"
                            aria-label="Select all keywords"
                            checked={
                              keywords.length > 0 &&
                              selectedKeywordIds.length === keywords.length
                            }
                            onChange={toggleSelectAllKeywords}
                          />
                        </th>

                        {[
                          "Keyword",
                          "Location",
                          "Device",
                          "Latest position",
                          "Ranking URL",
                          "Actions"
                        ].map(value => (
                          <th className="p-3" key={value}>
                            {value}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {keywords.map(keyword => {
                        const row = results.find(
                          item =>
                            String(item.keyword) === keyword._id
                        );

                        return (
                          <tr key={keyword._id} className="border-t">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                aria-label={`Select ${keyword.keyword}`}
                                checked={selectedKeywordIds.includes(
                                  keyword._id
                                )}
                                onChange={() =>
                                  toggleKeywordSelection(keyword._id)
                                }
                              />
                            </td>

                            <td className="p-3 font-medium">
                              {keyword.keyword}

                              {keyword.active === false && (
                                <span className="ml-2 text-xs text-slate-400">
                                  (Inactive)
                                </span>
                              )}
                            </td>

                            <td className="p-3">
                              {keyword.location}
                            </td>

                            <td className="p-3 capitalize">
                              {keyword.device}
                            </td>

                            <td className="p-3">
                              {row?.position ??
                                (row ? "Not in top 100" : "Not checked")}
                            </td>

                            <td className="p-3 max-w-xs truncate">
                              {row?.rankingUrl || "—"}
                            </td>

                            <td className="p-3">
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() =>
                                    openKeywordEditor(keyword)
                                  }
                                  disabled={busy}
                                >
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  className="btn-secondary text-rose-600"
                                  onClick={() =>
                                    deleteKeyword(keyword)
                                  }
                                  disabled={busy}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {!keywords.length && (
                  <p className="text-center text-slate-500 p-6">
                    No keywords added yet.
                  </p>
                )}
              </section>
            )}

            {/* Competitors tab */}
            {project && tab === "competitors" && (
              <Competitors
                projectId={projectId}
                competitor={competitor}
                setCompetitor={setCompetitor}
                addCompetitor={addCompetitor}
              />
            )}

            {/* Ranking history tab */}
            {project && tab === "history" && (
              <History results={results} />
            )}

            {tab === "authority" && (
              <AuthorityCheck
                target={authorityTarget}
                onTargetChange={value => {
                  setAuthorityTarget(value);
                  setAuthorityError("");
                  setAuthorityResult(null);
                }}
                onSubmit={checkAuthority}
                busy={authorityBusy}
                error={authorityError}
                result={authorityResult}
              />
            )}

            {/* Schedule tab */}
            {project && tab === "schedule" && (
              <section className="panel p-5 max-w-2xl">
                <h2 className="font-bold text-lg">
                  Scheduled tracking
                </h2>

                <label className="block text-sm mt-4">
                  Cron expression

                  <input
                    className="field mt-1"
                    value={scheduleCron}
                    onChange={event =>
                      setScheduleCron(event.target.value)
                    }
                  />
                </label>

                <button
                  className="btn-primary mt-4"
                  onClick={saveSchedule}
                >
                  Save schedule
                </button>
              </section>
            )}

            {/* Footer */}
            <footer className="text-xs text-slate-400 py-5 text-center">
              © 2026 RankPilot SEO · All rights reserved.
              <span className="mx-2">|</span>
              Designed & Developed by{" "}
              <span className="font-bold text-slate-700">
                Subodh Rajput
              </span>
              <span className="text-red-500 text-base ml-1">♥</span>
            </footer>

          </div>
        </div>
      </div>
    </main>
  );
}

function AuthorityCheck({
  target,
  onTargetChange,
  onSubmit,
  busy,
  error,
  result
}) {
  const formatMetric = value =>
    value === null || value === undefined
      ? "No data"
      : Number(value).toLocaleString();

  const metrics = result
    ? [
        {
          label: "DataForSEO Rank",
          value: result.rank === null ? "No data" : `${result.rank}/100`,
          hint: "Provider-specific backlink rank"
        },
        {
          label: "Website spam score",
          value: formatMetric(result.targetSpamScore),
          hint: "Spam score for the target"
        },
        {
          label: "Backlink spam score",
          value: formatMetric(result.backlinksSpamScore),
          hint: "Spam score of the target's backlinks"
        },
        {
          label: "Backlinks",
          value: formatMetric(result.backlinks),
          hint: "Discovered links"
        },
        {
          label: "Referring domains",
          value: formatMetric(result.referringDomains),
          hint: "Domains linking to this target"
        },
        {
          label: "Crawled pages",
          value: formatMetric(result.crawledPages),
          hint: "Pages found by the provider"
        }
      ]
    : [];

  return (
    <div className="space-y-5">
      <section className="panel p-6 max-w-4xl">
        <div className="flex items-start gap-4">
          <div
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-100 text-2xl text-blue-700"
            aria-hidden="true"
          >
            ◉
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">
              Global website metrics
            </p>
            <h1 className="mt-1 text-2xl font-black">
              Authority &amp; Spam Check
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-500">
              Check a public domain or webpage from anywhere in the world.
              Results use DataForSEO&apos;s global backlink index.
            </p>
          </div>
        </div>

        <form className="mt-6" onSubmit={onSubmit}>
          <label
            className="mb-2 block text-sm font-semibold"
            htmlFor="authority-target"
          >
            Website domain or page URL
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="authority-target"
              className="field min-w-0 flex-1"
              type="text"
              inputMode="url"
              maxLength={2048}
              placeholder="example.com or https://example.com/page"
              value={target}
              onChange={event => onTargetChange(event.target.value)}
              required
            />
            <button
              className="btn-primary min-h-11 shrink-0"
              type="submit"
              disabled={busy}
            >
              {busy ? "Checking website..." : "Check website"}
            </button>
          </div>
        </form>

        <p className="mt-3 text-xs leading-5 text-slate-500">
          Each check uses the DataForSEO Backlinks API and may incur provider
          charges. RankPilot limits each signed-in account to 10 checks per minute.
        </p>

        {error && (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        )}
      </section>

      {result && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {metrics.map(metric => (
              <section className="panel p-5" key={metric.label}>
                <p className="text-sm font-semibold text-slate-500">
                  {metric.label}
                </p>
                <p className="mt-3 break-words text-3xl font-black text-slate-900">
                  {metric.value}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {metric.hint}
                </p>
              </section>
            ))}
          </div>

          <section className="panel p-5">
            <p className="text-sm font-semibold text-slate-700">
              Checked target
            </p>
            <p className="mt-1 break-all font-mono text-sm text-slate-600">
              {result.target}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Checked {new Date(result.checkedAt).toLocaleString()}
            </p>
            <p className="mt-4 text-xs leading-5 text-slate-500">
              DataForSEO Rank is DataForSEO&apos;s own backlink-based metric;
              it is not Moz Domain Authority (DA) or Page Authority (PA).
            </p>
          </section>
        </>
      )}
    </div>
  );
}

// Competitors component.
function Competitors({
  projectId,
  competitor,
  setCompetitor,
  addCompetitor
}) {
  const [list, setList] = useState([]);

  async function refresh() {
    const data = await api(`/projects/${projectId}/competitors`);
    setList(data);
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, [projectId]);

  async function add() {
    await addCompetitor();
    await refresh().catch(() => {});
  }

  return (
    <section className="panel p-5">
      <h2 className="font-bold text-lg">
        Competitor domains
      </h2>

      <div className="flex gap-2 mt-4 max-w-xl">
        <input
          className="field"
          placeholder="competitor.com"
          value={competitor}
          onChange={event =>
            setCompetitor(event.target.value)
          }
        />

        <button className="btn-primary" onClick={add}>
          Add
        </button>
      </div>

      <ul className="mt-4 divide-y">
        {list.map(item => (
          <li key={item._id} className="py-3 text-sm">
            {item.domain}
          </li>
        ))}
      </ul>
    </section>
  );
}

// Ranking history component.
function History({ results }) {
  const rows = [...results]
    .sort(
      (a, b) =>
        new Date(a.checkedAt) - new Date(b.checkedAt)
    )
    .slice(-30);

  return (
    <section className="panel p-5">
      <h2 className="font-bold text-lg">
        Ranking history
      </h2>

      <div className="overflow-x-auto mt-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="p-2">Date</th>
              <th className="p-2">Keyword</th>
              <th className="p-2">Position</th>
              <th className="p-2">Location</th>
            </tr>
          </thead>

          <tbody>
            {rows.map(row => (
              <tr key={row._id} className="border-t">
                <td className="p-2">
                  {new Date(row.checkedAt).toLocaleString()}
                </td>

                <td className="p-2">
                  {row.keywordText}
                </td>

                <td className="p-2">
                  {row.position ?? "Not found"}
                </td>

                <td className="p-2">
                  {row.location}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!rows.length && (
          <p className="p-6 text-center text-slate-500">
            No ranking history yet.
          </p>
        )}
      </div>
    </section>
  );
}
