import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  FileText,
  Database,
  Settings,
  LogOut,
  Upload,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock3,
  AlertCircle,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import "./AdminDashboard.css";

const API_URL = "http://localhost:5000/api/admin";

const EMPTY_STATISTICS = {
  uploaded_pdfs: 0,
  processed_text_files: 0,
  indexed_chunks: 0,
};

function AdminDashboard() {
  const navigate = useNavigate();

  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [adminName] = useState("Administrator");

  const [documents, setDocuments] = useState([]);
  const [statistics, setStatistics] = useState(EMPTY_STATISTICS);
  const [systemStatus, setSystemStatus] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const navigationItems = [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Documents", icon: FileText },
    { label: "Knowledge Base", icon: Database },
    { label: "Settings", icon: Settings },
  ];

  // ==================================================
  // 1. VERIFY ADMIN SESSION
  // ==================================================

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      try {
        const response = await fetch(`${API_URL}/session`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Unable to verify your admin session.");
        }

        const data = await response.json();

        if (cancelled) return;

        if (!data.authenticated) {
          sessionStorage.removeItem("adminCsrfToken");
          navigate("/admin/login", { replace: true });
          return;
        }

        // Refresh the token stored by the login page.
        if (data.csrf_token) {
          sessionStorage.setItem(
            "adminCsrfToken",
            data.csrf_token
          );
        }
      } catch (err) {
        if (cancelled) return;

        console.error("Admin session verification failed:", err);

        navigate("/admin/login", { replace: true });
      }
    }

    verifySession();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  // ==================================================
  // 2. LOAD DASHBOARD DATA
  // ==================================================

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [documentsResponse, statsResponse, statusResponse] =
        await Promise.all([
          fetch(`${API_URL}/documents`, {
            credentials: "include",
          }),
          fetch(`${API_URL}/dashboard`, {
            credentials: "include",
          }),
          fetch(`${API_URL}/status`, {
            credentials: "include",
          }),
        ]);

      if (
        documentsResponse.status === 401 ||
        statsResponse.status === 401 ||
        statusResponse.status === 401
      ) {
        sessionStorage.removeItem("adminCsrfToken");
        navigate("/admin/login", { replace: true });
        return;
      }

      if (
        !documentsResponse.ok ||
        !statsResponse.ok ||
        !statusResponse.ok
      ) {
        throw new Error(
          "Unable to load dashboard data. Please try again."
        );
      }

      const documentsData = await documentsResponse.json();
      const statsData = await statsResponse.json();
      const statusData = await statusResponse.json();

      setDocuments(
        (documentsData.documents || []).map((document) => ({
          name: document.filename,
          status: document.status,
          sizeBytes: document.size_bytes || 0,
          updatedAt: "—",
        }))
      );

      setStatistics({
        ...EMPTY_STATISTICS,
        ...(statsData.statistics || {}),
      });

      setSystemStatus(statusData.status || null);
    } catch (err) {
      console.error("Dashboard loading failed:", err);

      setError(
        err.message || "Unable to connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // ==================================================
  // 3. LOGOUT
  // ==================================================

  const handleLogout = async () => {
    try {
      const response = await fetch(`${API_URL}/logout`, {
        method: "POST",
        credentials: "include",
        headers: {
          "X-CSRF-Token":
            sessionStorage.getItem("adminCsrfToken") || "",
        },
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));

        console.error(
          "Logout request failed:",
          data.error || response.statusText
        );
      }
    } catch (err) {
      console.error("Logout request failed:", err);
    } finally {
      sessionStorage.removeItem("adminCsrfToken");
      navigate("/admin/login", { replace: true });
    }
  };

  // ==================================================
  // 4. PDF UPLOAD
  // ==================================================

  const handleUpload = async (event) => {
    const input = event.target;
    const file = input.files?.[0];

    // Allow the same file to be selected again.
    input.value = "";

    if (!file) return;

    setError("");
    setSuccessMessage("");

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a PDF file.");
      return;
    }

    if (file.size === 0) {
      setError("The selected file is empty.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("The PDF must be 20 MB or smaller.");
      return;
    }

    const csrfToken = sessionStorage.getItem("adminCsrfToken");

    if (!csrfToken) {
      setError("Your security token is missing. Please log in again.");
      navigate("/admin/login", { replace: true });
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `${API_URL}/documents/upload`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "X-CSRF-Token": csrfToken,
          },
          body: formData,
        }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        sessionStorage.removeItem("adminCsrfToken");
        navigate("/admin/login", { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(
          data.error || "The PDF could not be uploaded."
        );
      }

      setSuccessMessage(
        data.message || "PDF uploaded successfully."
      );

      await loadDashboardData();
    } catch (err) {
      console.error("PDF upload failed:", err);

      setError(err.message || "Unable to upload the PDF.");
    } finally {
      setUploading(false);
    }
  };

  // ==================================================
  // 5. SEARCH AND HELPERS
  // ==================================================

  const filteredDocuments = documents.filter((document) =>
    document.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatFileSize = (bytes) => {
    if (!bytes) return "—";

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const renderDocumentStatus = (status) => {
    const processed = status === "processed";

    return (
      <span
        className={`admin-status-badge ${
          processed ? "success" : "pending"
        }`}
      >
        {processed ? (
          <CheckCircle2 size={14} />
        ) : (
          <Clock3 size={14} />
        )}

        {processed ? "Processed" : "Uploaded"}
      </span>
    );
  };

  // ==================================================
  // 6. DASHBOARD PAGE
  // ==================================================

  const renderDashboard = () => (
    <>
      <div className="admin-welcome">
        <div>
          <span className="admin-eyebrow">
            COLLEGE KNOWLEDGE MANAGEMENT
          </span>

          <h1>Welcome to CampusAI 👋</h1>

          <p>
            Manage your college documents and AI knowledge base.
          </p>
        </div>

        <div className="admin-secure-badge">
          <ShieldCheck size={18} />
          Admin Portal
        </div>
      </div>

      {error && (
        <div
          className="admin-message admin-message-error"
          role="alert"
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="admin-stats-grid">
        <article className="admin-stat-card">
          <div className="admin-stat-icon purple">
            <FileText size={23} />
          </div>

          <p>Total Documents</p>

          <h2>
            {loading ? "…" : statistics.uploaded_pdfs}
          </h2>

          <span>Uploaded PDF documents</span>
        </article>

        <article className="admin-stat-card">
          <div className="admin-stat-icon green">
            <CheckCircle2 size={23} />
          </div>

          <p>Processed Documents</p>

          <h2>
            {loading ? "…" : statistics.processed_text_files}
          </h2>

          <span>Extracted text files</span>
        </article>

        <article className="admin-stat-card">
          <div className="admin-stat-icon orange">
            <Database size={23} />
          </div>

          <p>Indexed Chunks</p>

          <h2>
            {loading ? "…" : statistics.indexed_chunks}
          </h2>

          <span>Knowledge base passages</span>
        </article>

        <article className="admin-stat-card">
          <div className="admin-stat-icon blue">
            <Clock3 size={23} />
          </div>

          <p>Pending Processing</p>

          <h2>
            {loading
              ? "…"
              : Math.max(
                  0,
                  statistics.uploaded_pdfs -
                    statistics.processed_text_files
                )}
          </h2>

          <span>Documents awaiting processing</span>
        </article>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h2>Recent Documents</h2>

            <p>
              Monitor documents added to your college knowledge base.
            </p>
          </div>

          <button
            type="button"
            className="admin-secondary-button"
            onClick={() => setActivePage("Documents")}
          >
            View All Documents
          </button>
        </div>

        {loading ? (
          <div className="admin-empty-state">
            <p>Loading documents...</p>
          </div>
        ) : documents.length === 0 ? (
          <div className="admin-empty-state">
            <div className="admin-empty-icon">
              <FileText size={30} />
            </div>

            <h3>No documents loaded yet</h3>

            <p>
              Upload a college PDF to start building your knowledge base.
            </p>

            <button
              type="button"
              className="admin-primary-button"
              onClick={() => setActivePage("Documents")}
            >
              <Upload size={17} />
              Upload Documents
            </button>
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Size</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {documents.slice(0, 5).map((document) => (
                  <tr key={document.name}>
                    <td>{document.name}</td>
                    <td>{formatFileSize(document.sizeBytes)}</td>
                    <td>
                      {renderDocumentStatus(document.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-info-banner">
        <div className="admin-info-icon">
          <AlertCircle size={22} />
        </div>

        <div>
          <h3>Document processing status</h3>

          <p>
            Uploaded PDFs are saved on the server. Text extraction,
            embedding generation, and indexing must be completed before
            their contents become searchable by the chatbot.
          </p>
        </div>
      </section>
    </>
  );

  // ==================================================
  // 7. DOCUMENT MANAGEMENT PAGE
  // ==================================================

  const renderDocuments = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">
            KNOWLEDGE MANAGEMENT
          </span>

          <h1>Documents</h1>

          <p>Search and manage college information documents.</p>
        </div>

        <label
          className={`admin-primary-button admin-upload-button ${
            uploading ? "is-uploading" : ""
          }`}
        >
          <Upload size={17} />

          {uploading ? "Uploading..." : "Upload PDF"}

          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleUpload}
            disabled={uploading}
            hidden
          />
        </label>
      </div>

      {error && (
        <div
          className="admin-message admin-message-error"
          role="alert"
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          className="admin-message admin-message-success"
          role="status"
        >
          <CheckCircle2 size={18} />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="admin-search-box">
        <Search size={19} />

        <input
          type="text"
          placeholder="Search documents..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
        />

        <button
          type="button"
          className="admin-refresh-button"
          onClick={loadDashboardData}
          disabled={loading || uploading}
          aria-label="Refresh document list"
          title="Refresh document list"
        >
          <RefreshCw
            size={17}
            className={loading ? "admin-spinning" : ""}
          />
        </button>
      </div>

      {loading ? (
        <div className="admin-empty-state">
          <p>Loading documents...</p>
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="admin-empty-state">
          <div className="admin-empty-icon">
            <FileText size={30} />
          </div>

          <h3>
            {searchTerm
              ? "No matching documents"
              : "No documents to display"}
          </h3>

          <p>
            {searchTerm
              ? "Try another search term."
              : "Upload a PDF to add a document to the workspace."}
          </p>
        </div>
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Size</th>
                <th>Status</th>
                <th>Last Updated</th>
              </tr>
            </thead>

            <tbody>
              {filteredDocuments.map((document) => (
                <tr key={document.name}>
                  <td>{document.name}</td>

                  <td>{formatFileSize(document.sizeBytes)}</td>

                  <td>
                    {renderDocumentStatus(document.status)}
                  </td>

                  <td>{document.updatedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="admin-page-description">
        Maximum PDF size: 20 MB. Uploaded documents are stored in
        the backend data/raw directory.
      </p>
    </section>
  );

  // ==================================================
  // 8. KNOWLEDGE BASE PAGE
  // ==================================================

  const renderKnowledgeBase = () => (
    <section className="admin-panel">
      <span className="admin-eyebrow">
        AI INFRASTRUCTURE
      </span>

      <h1>Knowledge Base</h1>

      <p className="admin-page-description">
        Monitor the document retrieval system powering CampusAI.
      </p>

      <div className="admin-feature-card">
        <Database size={28} />

        <div>
          <h3>ChromaDB</h3>

          <p>
            Vector database used to retrieve relevant college information.
          </p>

          <span
            className={`admin-status-badge ${
              systemStatus?.knowledge_base === "available"
                ? "success"
                : "pending"
            }`}
          >
            {systemStatus?.knowledge_base === "available" ? (
              <CheckCircle2 size={14} />
            ) : (
              <Clock3 size={14} />
            )}

            {systemStatus?.knowledge_base === "available"
              ? "Collection available"
              : loading
                ? "Checking status..."
                : "Collection unavailable"}
          </span>
        </div>
      </div>

      <div className="admin-feature-card">
        <RefreshCw size={28} />

        <div>
          <h3>Document Processing</h3>

          <p>
            PDF extraction, text chunking, embedding generation,
            and indexing are the next processing steps.
          </p>

          <span className="admin-status-badge pending">
            <Clock3 size={14} />
            Processing integration pending
          </span>
        </div>
      </div>

      <div className="admin-feature-card">
        <CheckCircle2 size={28} />

        <div>
          <h3>Indexed Passages</h3>

          <p>
            Current number of passages stored in the ChromaDB collection.
          </p>

          <h2>
            {loading ? "…" : statistics.indexed_chunks}
          </h2>
        </div>
      </div>

      <button
        type="button"
        className="admin-secondary-button"
        onClick={loadDashboardData}
        disabled={loading}
      >
        <RefreshCw size={17} />
        Refresh Status
      </button>
    </section>
  );

  // ==================================================
  // 9. SETTINGS PAGE
  // ==================================================

  const renderSettings = () => (
    <section className="admin-panel">
      <span className="admin-eyebrow">ACCOUNT</span>

      <h1>Settings</h1>

      <p className="admin-page-description">
        Basic administrator account information.
      </p>

      <div className="admin-settings-row">
        <div className="admin-profile-avatar">
          <ShieldCheck size={26} />
        </div>

        <div>
          <h3>{adminName}</h3>
          <p>CampusAI administrator</p>
        </div>

        <span className="admin-status-badge success">
          Authenticated
        </span>
      </div>

      <div className="admin-settings-actions">
        <button
          type="button"
          className="admin-primary-button"
          onClick={handleLogout}
        >
          <LogOut size={17} />
          Sign Out
        </button>
      </div>
    </section>
  );

  // ==================================================
  // 10. MAIN DASHBOARD LAYOUT
  // ==================================================

  return (
    <div className="admin-layout">
      {sidebarOpen && (
        <button
          type="button"
          className="admin-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar ${
          sidebarOpen ? "open" : ""
        }`}
      >
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <ShieldCheck size={25} />
          </div>

          <div>
            <h2>CampusAI</h2>
            <span>ADMIN CONSOLE</span>
          </div>

          <button
            type="button"
            className="admin-close-sidebar"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-nav-label">WORKSPACE</div>

        <nav className="admin-navigation">
          {navigationItems.map(({ label, icon: Icon }) => (
            <button
              type="button"
              key={label}
              className={`admin-nav-item ${
                activePage === label ? "active" : ""
              }`}
              onClick={() => {
                setActivePage(label);
                setSidebarOpen(false);
                setError("");
                setSuccessMessage("");
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user-icon">
            <ShieldCheck size={20} />
          </div>

          <div className="admin-sidebar-user">
            <strong>{adminName}</strong>
            <span>Administrator</span>
          </div>

          <button
            type="button"
            className="admin-logout-icon"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={23} />
          </button>

          <div>
            <span>CampusAI</span>
            <strong>{activePage}</strong>
          </div>

          <div className="admin-topbar-profile">
            <div className="admin-topbar-avatar">
              <ShieldCheck size={19} />
            </div>

            <span>{adminName}</span>
          </div>
        </header>

        <div className="admin-content">
          {activePage === "Dashboard" && renderDashboard()}
          {activePage === "Documents" && renderDocuments()}
          {activePage === "Knowledge Base" && renderKnowledgeBase()}
          {activePage === "Settings" && renderSettings()}
        </div>

        <footer className="admin-footer">
          CampusAI Admin Console <span>•</span> Document management workspace
        </footer>
      </main>
    </div>
  );
}

export default AdminDashboard;