
import { useEffect, useState } from "react";
import "./App.css";
import "./AdminDashboard.css";
import "./Library.css";
import MusicLibrary from "./MusicLibrary.jsx";

const API_URL = "https://myweather-1-apiz.onrender.com";

export default function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("zing_admin_token") || ""
  );

  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [page, setPage] = useState("dashboard");

  const [songRequests, setSongRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState("");
  const [requestsNotice, setRequestsNotice] = useState("");
  const [updatingRequestId, setUpdatingRequestId] = useState(null);

  useEffect(() => {
    async function checkSession() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/admin/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error("Session expired.");
        }

        const data = await response.json();
        setAdmin(data);
      } catch {
        localStorage.removeItem("zing_admin_token");
        setToken("");
        setAdmin(null);
      } finally {
        setLoading(false);
      }
    }

    checkSession();
  }, [token]);

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setLoginLoading(true);

    try {
      const response = await fetch(`${API_URL}/admin/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Login failed. Check your credentials."
        );
      }

      const receivedToken = data.access_token || data.token;

      if (!receivedToken) {
        throw new Error("The server did not return an access token.");
      }

      localStorage.setItem("zing_admin_token", receivedToken);
      setToken(receivedToken);

      const meResponse = await fetch(`${API_URL}/admin/me`, {
        headers: {
          Authorization: `Bearer ${receivedToken}`,
        },
      });

      if (!meResponse.ok) {
        throw new Error("Could not verify your admin account.");
      }

      const adminData = await meResponse.json();
      setAdmin(adminData);
      setPage("dashboard");
      setPassword("");
    } catch (err) {
      localStorage.removeItem("zing_admin_token");
      setToken("");
      setAdmin(null);
      setError(err.message || "Unable to connect to the server.");
    } finally {
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("zing_admin_token");
    setToken("");
    setAdmin(null);
    setPassword("");
    setUsername("");
    setPage("dashboard");
    setError("");
    setSongRequests([]);
    setRequestsNotice("");
  }

  async function loadSongRequests() {
    setRequestsLoading(true);
    setRequestsError("");
    setRequestsNotice("");

    try {
      const response = await fetch(`${API_URL}/song-requests/admin`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json().catch(() => []);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not load song requests."
        );
      }

      if (!Array.isArray(data)) {
        throw new Error("Unexpected song requests response.");
      }

      setSongRequests(data);
    } catch (err) {
      setRequestsError(err.message || "Unable to load song requests.");
    } finally {
      setRequestsLoading(false);
    }
  }

  async function markRequestDone(request) {
    setUpdatingRequestId(request.id);
    setRequestsError("");
    setRequestsNotice("");

    try {
      const response = await fetch(
        `${API_URL}/song-requests/${request.id}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: "Done",
          }),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not complete this request."
        );
      }

      setSongRequests((currentRequests) =>
        currentRequests.map((item) =>
          item.id === request.id
            ? { ...item, status: "Done" }
            : item
        )
      );

      setRequestsNotice(
        `"${request.song_title}" marked as Done.`
      );
    } catch (err) {
      setRequestsError(
        err.message || "Unable to update request."
      );
    } finally {
      setUpdatingRequestId(null);
    }
  }

  useEffect(() => {
    if (page === "requests" && token) {
      loadSongRequests();
    }
  }, [page, token]);

  function formatRequestDate(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return date.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  }

  if (loading) {
    return (
      <main className="admin-loading">
        <div>
          <h2>ZING</h2>
          <p>Checking your administration session...</p>
        </div>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="login-brand">
            <span className="login-logo">Z</span>
            <div>
              <h1>ZING</h1>
              <p>ADMINISTRATION STUDIO</p>
            </div>
          </div>

          <div className="login-heading">
            <span>WELCOME BACK</span>
            <h2>Admin Sign In</h2>
            <p>Sign in to manage your music catalog.</p>
          </div>

          <form onSubmit={handleLogin}>
            <label htmlFor="admin-username">Username</label>
            <input
              id="admin-username"
              type="text"
              placeholder="Enter your username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />

            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />

            {error && <p className="login-error">{error}</p>}

            <button type="submit" disabled={loginLoading}>
              {loginLoading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="login-footer">
            ZING MUSIC · SECURE ADMINISTRATION
          </p>
        </section>
      </main>
    );
  }

  if (page === "library") {
    return (
      <MusicLibrary
        token={token}
        onBack={() => setPage("dashboard")}
      />
    );
  }

  if (page === "requests") {
    return (
      <main className="admin-dashboard">
        <header className="admin-topbar">
          <div className="admin-brand">
            <span className="admin-brand-mark">Z</span>
            <div>
              <h1>ZING</h1>
              <span>ADMIN STUDIO</span>
            </div>
          </div>

          <div className="admin-account">
            <div className="admin-account-info">
              <strong>{admin.username}</strong>
              <span>{admin.role || "admin"}</span>
            </div>

            <button
              type="button"
              className="admin-logout"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </header>

        <section className="admin-dashboard-content">
          <span className="dashboard-eyebrow">
            ADMINISTRATION PORTAL
          </span>

          <h2>Song Requests</h2>

          <p>View songs requested by listeners on ZING.</p>

          <button
            type="button"
            onClick={() => setPage("dashboard")}
          >
            Back to Dashboard
          </button>

          <button
            type="button"
            onClick={loadSongRequests}
            disabled={requestsLoading}
          >
            {requestsLoading ? "Refreshing..." : "Refresh Requests"}
          </button>

          {requestsError && (
            <p role="alert">{requestsError}</p>
          )}

          {requestsNotice && (
            <p role="status">{requestsNotice}</p>
          )}

          {requestsLoading && songRequests.length === 0 && (
            <p>Loading song requests...</p>
          )}

          {!requestsLoading &&
            !requestsError &&
            songRequests.length === 0 && (
              <p>No song requests have been submitted yet.</p>
            )}

          {songRequests.map((request) => (
            <section
              className="admin-dashboard-card"
              key={request.id}
            >
              <div>
                <span className="dashboard-eyebrow">
                  REQUEST #{request.id}
                </span>

                <h3>{request.song_title}</h3>

                <p>Artist: {request.artist_name}</p>

                <p>
                  Status: <strong>{request.status}</strong>
                </p>

                <p>
                  Submitted: {formatRequestDate(request.created_at)}
                </p>
              </div>

              {request.status !== "Done" ? (
                <button
                  type="button"
                  onClick={() => markRequestDone(request)}
                  disabled={updatingRequestId === request.id}
                >
                  {updatingRequestId === request.id
                    ? "Updating..."
                    : "Mark as Done"}
                </button>
              ) : (
                <strong>✓ Done</strong>
              )}
            </section>
          ))}

          <footer className="admin-dashboard-footer">
            <span>© 2026 ZING MUSIC</span>
            <span>BUILT FOR THE BEAT ♥</span>
          </footer>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <header className="admin-topbar">
        <div className="admin-brand">
          <span className="admin-brand-mark">Z</span>
          <div>
            <h1>ZING</h1>
            <span>ADMIN STUDIO</span>
          </div>
        </div>

        <div className="admin-account">
          <div className="admin-account-info">
            <strong>{admin.username}</strong>
            <span>{admin.role || "admin"}</span>
          </div>

          <button
            type="button"
            className="admin-logout"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      <section className="admin-dashboard-content">
        <span className="dashboard-eyebrow">
          ADMINISTRATION PORTAL
        </span>

        <h2>Welcome back, {admin.username}.</h2>

        <p>
          Manage your music catalog, track information and
          publication status from one place.
        </p>

        <section className="admin-dashboard-card">
          <div>
            <span className="dashboard-eyebrow">MUSIC MANAGEMENT</span>
            <h3>Music Library</h3>
            <p>
              Upload tracks, edit metadata, manage drafts and
              publish music for listeners.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPage("library")}
          >
            Open Music Library
          </button>
        </section>

        <section className="admin-dashboard-card">
          <div>
            <span className="dashboard-eyebrow">LISTENER FEEDBACK</span>
            <h3>Song Requests</h3>
            <p>
              View song and artist requests submitted by listeners.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPage("requests")}
          >
            View Song Requests
          </button>
        </section>

        <footer className="admin-dashboard-footer">
          <span>© 2026 ZING MUSIC</span>
          <span>BUILT FOR THE BEAT ♥</span>
        </footer>
      </section>
    </main>
  );
}
