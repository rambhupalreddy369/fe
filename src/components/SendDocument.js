import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  createEmbedSignRequest,
  refreshEmbedSignUrl,
  getSignStatus,
} from "../api";

// Flow states
const FLOW = {
  FORM: "FORM",
  PREPARING: "PREPARING",
  SIGNING: "SIGNING",
  POLLING: "POLLING",
  COMPLETED: "COMPLETED",
  PLAN_LIMITED: "PLAN_LIMITED",
  ERROR: "ERROR",
};

const POLL_INTERVAL_MS = 4000;
// Embed tokens expire in 2 min — refresh at 1:45
const TOKEN_REFRESH_MS = 105_000;

export default function SendDocument() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    address: "",
    phone: "",
  });

  const [flowState, setFlowState] = useState(FLOW.FORM);
  const [requestId, setRequestId] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [signUrl, setSignUrl] = useState(null);
  const [statusInfo, setStatusInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [planInfo, setPlanInfo] = useState(null); // { dashboardUrl, message }

  const pollTimerRef = useRef(null);
  const tokenRefreshRef = useRef(null);

  // ── Helpers ──────────────────────────────────────────────────────────────

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (tokenRefreshRef.current) {
      clearTimeout(tokenRefreshRef.current);
      tokenRefreshRef.current = null;
    }
  };

  const handleError = (msg) => {
    stopPolling();
    setErrorMsg(msg);
    setFlowState(FLOW.ERROR);
  };

  // ── Poll signing status ───────────────────────────────────────────────────

  const startPolling = useCallback(
    (rid) => {
      if (pollTimerRef.current) return; // already polling
      pollTimerRef.current = setInterval(async () => {
        try {
          const res = await getSignStatus(rid);
          const info = res.data;
          setStatusInfo(info);
          if (String(info.status).toLowerCase() === "completed") {
            stopPolling();
            setFlowState(FLOW.COMPLETED);
          }
        } catch (err) {
          console.error("[poll]", err.message);
        }
      }, POLL_INTERVAL_MS);
    },
    [], // eslint-disable-line
  );

  // ── Refresh embed token before expiry ────────────────────────────────────

  const scheduleTokenRefresh = useCallback(
    (rid) => {
      tokenRefreshRef.current = setTimeout(async () => {
        try {
          const res = await refreshEmbedSignUrl(rid);
          setSignUrl(res.data.signUrl);
          scheduleTokenRefresh(rid); // reschedule
        } catch (err) {
          console.error("[token-refresh]", err.message);
        }
      }, TOKEN_REFRESH_MS);
    },
    [], // eslint-disable-line
  );

  // Cleanup on unmount
  useEffect(() => () => stopPolling(), []);

  // ── Handle sign-callback redirects from Zoho ─────────────────────────────

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const event = params.get("event");
    if (!event) return;

    if (event === "sign_success" || event === "sign_completed") {
      // Move from SIGNING → POLLING
      const storedId = sessionStorage.getItem("zoho_sign_request_id");
      if (storedId) {
        setRequestId(storedId);
        setFlowState(FLOW.POLLING);
        startPolling(storedId);
      }
    } else if (event === "sign_declined" || event === "sign_later") {
      handleError(`Signing ${event.replace("sign_", "")}. You can restart.`);
    }
    // Clean the URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }, []); // eslint-disable-line

  // ── Form submit → start flow ──────────────────────────────────────────────

  const handleStartSigning = async () => {
    if (!formData.name || !formData.email) {
      alert("Please fill in Name and Email.");
      return;
    }

    setFlowState(FLOW.PREPARING);
    setErrorMsg("");

    try {
      const res = await createEmbedSignRequest(formData);
      const {
        requestId: rid,
        actionId: aid,
        signUrl: url,
        submitBlocked,
        planLimited,
        dashboardUrl,
        message,
      } = res.data;

      setRequestId(rid);
      sessionStorage.setItem("zoho_sign_request_id", rid);

      // Plan-limited fallback — no embedded signing available
      if (planLimited) {
        setPlanInfo({ dashboardUrl, message });
        setFlowState(FLOW.PLAN_LIMITED);
        return;
      }

      setActionId(aid);
      setSignUrl(url);

      if (submitBlocked) {
        console.warn(
          "Submit blocked by plan — embedtoken might still work on draft.",
        );
      }

      setFlowState(FLOW.SIGNING);
      scheduleTokenRefresh(rid);
    } catch (err) {
      const msg =
        err.response?.data?.error || err.response?.data?.message || err.message;
      handleError("Failed to create signing request: " + msg);
    }
  };

  // ── User finished signing inside the iframe ────────────────────────────────

  const handleSigningDone = () => {
    stopPolling();
    setFlowState(FLOW.POLLING);
    startPolling(requestId);
  };

  // ── Reset ─────────────────────────────────────────────────────────────────

  const handleReset = () => {
    stopPolling();
    setFlowState(FLOW.FORM);
    setRequestId(null);
    setActionId(null);
    setSignUrl(null);
    setStatusInfo(null);
    setErrorMsg("");
    setPlanInfo(null);
    sessionStorage.removeItem("zoho_sign_request_id");
  };

  // ── Handle changes ────────────────────────────────────────────────────────

  const handleChange = (e) =>
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={styles.container}>
      <h2>Contract Signing</h2>

      {/* ── FORM ── */}
      {flowState === FLOW.FORM && (
        <div>
          <p style={styles.subtitle}>
            Fill in your details to generate and sign the contract.
          </p>
          <div style={styles.form}>
            {[
              { name: "name", placeholder: "Full Name *" },
              { name: "email", placeholder: "Email *", type: "email" },
              { name: "company", placeholder: "Company" },
              { name: "address", placeholder: "Address" },
              { name: "phone", placeholder: "Phone" },
            ].map(({ name, placeholder, type = "text" }) => (
              <input
                key={name}
                name={name}
                type={type}
                placeholder={placeholder}
                value={formData[name]}
                onChange={handleChange}
                style={styles.input}
              />
            ))}
          </div>
          <button onClick={handleStartSigning} style={styles.primaryBtn}>
            Generate &amp; Sign Document
          </button>
        </div>
      )}

      {/* ── PREPARING ── */}
      {flowState === FLOW.PREPARING && (
        <div style={styles.centeredBox}>
          <div style={styles.spinner} />
          <p>Preparing your document in Zoho Sign…</p>
        </div>
      )}

      {/* ── PLAN LIMITED ── */}
      {flowState === FLOW.PLAN_LIMITED && planInfo && (
        <div style={styles.planBox}>
          <h3>📄 Document Created in Zoho Sign</h3>
          <p style={{ marginBottom: 12 }}>
            {planInfo.message ||
              "Your document draft is ready. Please sign it via the Zoho Sign dashboard."}
          </p>
          <p style={{ fontSize: 13, color: "#555", marginBottom: 16 }}>
            <strong>Request ID:</strong> {requestId}
          </p>
          <a
            href={planInfo.dashboardUrl}
            target="_blank"
            rel="noreferrer"
            style={styles.downloadLink}
          >
            Open Zoho Sign Dashboard →
          </a>
          <br />
          <button
            onClick={handleReset}
            style={{ ...styles.secondaryBtn, marginTop: 16 }}
          >
            Start Over
          </button>
        </div>
      )}

      {/* ── SIGNING ── */}
      {flowState === FLOW.SIGNING && signUrl && (
        <div>
          <p style={{ marginBottom: 12, color: "#555" }}>
            Please complete your signature in the panel below. When done, click{" "}
            <strong>I have signed</strong>.
          </p>
          <iframe
            src={signUrl}
            title="Zoho Sign"
            style={styles.iframe}
            allow="camera; microphone"
          />
          <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
            <button onClick={handleSigningDone} style={styles.primaryBtn}>
              I have signed ✓
            </button>
            <button onClick={handleReset} style={styles.secondaryBtn}>
              Cancel
            </button>
          </div>
          <p style={{ fontSize: 12, color: "#888", marginTop: 8 }}>
            Note: If the signing page asks you to log in, open it in a new tab:{" "}
            <a href={signUrl} target="_blank" rel="noreferrer">
              Open Zoho Sign
            </a>
          </p>
        </div>
      )}

      {/* ── POLLING ── */}
      {flowState === FLOW.POLLING && (
        <div style={styles.centeredBox}>
          <div style={styles.spinner} />
          <p>Waiting for Zoho Sign to confirm completion…</p>
          {statusInfo && (
            <p style={{ fontSize: 13, color: "#888" }}>
              Status: <strong>{statusInfo.status}</strong>
            </p>
          )}
          <button
            onClick={handleSigningDone}
            style={{ ...styles.secondaryBtn, marginTop: 12 }}
          >
            Re-check now
          </button>
        </div>
      )}

      {/* ── COMPLETED ── */}
      {flowState === FLOW.COMPLETED && (
        <div style={styles.successBox}>
          <h3>✅ Document Signed Successfully!</h3>
          <p>Your signed document has been saved to the vault.</p>
          {requestId && (
            <a
              href={`http://localhost:9000/api/vault/${requestId}/download`}
              target="_blank"
              rel="noreferrer"
              style={styles.downloadLink}
            >
              ⬇ Download Signed PDF
            </a>
          )}
          <button
            onClick={handleReset}
            style={{ ...styles.secondaryBtn, marginTop: 16 }}
          >
            Start New Document
          </button>
        </div>
      )}

      {/* ── ERROR ── */}
      {flowState === FLOW.ERROR && (
        <div style={styles.errorBox}>
          <h3>Something went wrong</h3>
          <p>{errorMsg}</p>
          <button onClick={handleReset} style={styles.primaryBtn}>
            Try Again
          </button>
        </div>
      )}
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = {
  container: {
    padding: 24,
    maxWidth: 780,
    margin: "0 auto",
    fontFamily: "sans-serif",
  },
  subtitle: { color: "#555", marginBottom: 16 },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    marginBottom: 16,
  },
  input: {
    padding: "9px 12px",
    fontSize: 14,
    border: "1px solid #ccc",
    borderRadius: 4,
  },
  primaryBtn: {
    padding: "10px 22px",
    backgroundColor: "#2196F3",
    color: "white",
    border: "none",
    borderRadius: 4,
    cursor: "pointer",
    fontSize: 15,
  },
  secondaryBtn: {
    padding: "10px 22px",
    backgroundColor: "#888",
    color: "white",
    border: "none",
    borderRadius: 4,
    cursor: "pointer",
    fontSize: 15,
  },
  centeredBox: {
    textAlign: "center",
    padding: 40,
    color: "#555",
  },
  iframe: {
    width: "100%",
    height: 620,
    border: "1px solid #ddd",
    borderRadius: 6,
  },
  successBox: {
    background: "#e8f5e9",
    border: "1px solid #4CAF50",
    borderRadius: 8,
    padding: 24,
    textAlign: "center",
  },
  planBox: {
    background: "#fff8e1",
    border: "1px solid #ffc107",
    borderRadius: 8,
    padding: 24,
  },
  errorBox: {
    background: "#fff3e0",
    border: "1px solid #f57c00",
    borderRadius: 8,
    padding: 24,
    textAlign: "center",
  },
  downloadLink: {
    display: "inline-block",
    marginTop: 12,
    padding: "10px 20px",
    background: "#4CAF50",
    color: "white",
    borderRadius: 4,
    textDecoration: "none",
    fontSize: 15,
  },
  spinner: {
    width: 36,
    height: 36,
    border: "4px solid #ddd",
    borderTop: "4px solid #2196F3",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    margin: "0 auto 16px",
  },
};

// Inject spin keyframe once
if (!document.getElementById("spin-style")) {
  const s = document.createElement("style");
  s.id = "spin-style";
  s.textContent = "@keyframes spin { to { transform: rotate(360deg); } }";
  document.head.appendChild(s);
}
