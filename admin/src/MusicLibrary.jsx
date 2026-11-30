
import { useEffect, useMemo, useRef, useState } from "react";
import "./MusicLibrary.css";

const API_URL = "https://myweather-1-apiz.onrender.com";

const EMPTY_FORM = {
  title: "",
  artists: "",
  album: "",
  genres: "",
  moods: "",
  language: "",
  duration: "",
  audio_path: "",
  artwork_path: "",
  release_date: "",
  track_number: "",
  is_explicit: false,
  is_published: false,
  description: "",
};

function splitValues(value = "") {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function namesToText(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => typeof item === "string" ? item : item?.name || "")
      .filter(Boolean)
      .join(", ");
  }

  return typeof value === "string" ? value : "";
}

function mediaUrl(path) {
  if (!path) return "";

  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  return `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function songToForm(song) {
  return {
    title: song.title || "",
    artists: namesToText(song.artists),
    album:
      typeof song.album === "string"
        ? song.album
        : song.album?.title || "",
    genres: namesToText(song.genres),
    moods: namesToText(song.moods),
    language:
      typeof song.language === "string"
        ? song.language
        : song.language?.name || "",
    duration: song.duration ?? "",
    audio_path: song.audio_path || "",
    artwork_path: song.artwork_path || "",
    release_date: song.release_date || "",
    track_number: song.track_number ?? "",
    is_explicit: Boolean(song.is_explicit),
    is_published: Boolean(song.is_published),
    description: song.description || "",
  };
}

function formatDuration(seconds) {
  if (!seconds) return "—";

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function filenameToTitle(filename = "") {
  return filename
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

function validAudioUrl(value) {
  try {
    const url = new URL(value);

    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      Boolean(url.hostname)
    );
  } catch {
    return false;
  }
}

async function readResponse(response) {
  return response.json().catch(() => ({}));
}

export default function MusicLibrary({ token, onBack }) {
  const bulkFileInputRef = useRef(null);

  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSong, setEditingSong] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingArtwork, setUploadingArtwork] = useState(false);

  const [uploadError, setUploadError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [artworkError, setArtworkError] = useState("");
  const [artworkMessage, setArtworkMessage] = useState("");
  const [notice, setNotice] = useState("");

  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [bulkResults, setBulkResults] = useState([]);

  async function loadSongs(showLoader = true) {
    if (showLoader) setLoading(true);

    setError("");

    try {
      const response = await fetch(`${API_URL}/catalog/admin/songs`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Session expired. Please sign in again."
            : `Could not load songs (${response.status}).`
        );
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Unexpected music catalog response.");
      }

      setSongs(data);
    } catch (err) {
      setError(err.message || "Unable to connect to the server.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  useEffect(() => {
    loadSongs();
  }, [token]);

  const filteredSongs = useMemo(() => {
    return songs.filter((song) => {
      const query = search.toLowerCase();

      const matchesSearch =
        song.title?.toLowerCase().includes(query) ||
        namesToText(song.artists).toLowerCase().includes(query);

      const matchesFilter =
        filter === "all" ||
        (filter === "published" && song.is_published) ||
        (filter === "draft" && !song.is_published);

      return matchesSearch && matchesFilter;
    });
  }, [songs, search, filter]);

  function clearUploadMessages() {
    setUploadError("");
    setUploadMessage("");
    setArtworkError("");
    setArtworkMessage("");
  }

  function openNewSong() {
    setEditingSong(null);
    setForm(EMPTY_FORM);
    clearUploadMessages();
    setNotice("");
    setError("");
    setEditorOpen(true);
  }

  function openEditor(song) {
    setEditingSong(song);
    setForm(songToForm(song));
    clearUploadMessages();
    setNotice("");
    setError("");
    setEditorOpen(true);
  }

  function closeEditor() {
    if (saving || uploading || uploadingArtwork) return;

    setEditorOpen(false);
    setEditingSong(null);
    setForm(EMPTY_FORM);
    clearUploadMessages();
  }

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function buildPayload(values) {
    return {
      title: values.title.trim(),
      artists: splitValues(values.artists),
      album: values.album.trim() || null,
      genres: splitValues(values.genres),
      moods: splitValues(values.moods),
      language: values.language.trim() || null,
      duration:
        values.duration === "" ? null : Number(values.duration),
      audio_path: values.audio_path.trim(),
      artwork_path: values.artwork_path.trim() || null,
      release_date: values.release_date || null,
      track_number:
        values.track_number === "" ? null : Number(values.track_number),
      is_explicit: values.is_explicit,
      is_published: values.is_published,
      description: values.description.trim() || null,
    };
  }

  async function uploadAudioFile(file) {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${API_URL}/admin/uploads/audio`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const result = await readResponse(response);

    if (!response.ok) {
      throw new Error(
        result.detail || result.message || "Audio upload failed."
      );
    }

    return result;
  }

  async function createSongFromUpload(result, file) {
    const metadata = result.metadata || {};

    const trackNumber = metadata.track_number
      ? parseInt(String(metadata.track_number).split("/")[0], 10)
      : null;

    const releaseDate =
      typeof metadata.release_date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(metadata.release_date)
        ? metadata.release_date
        : null;

    const title =
      metadata.title?.trim() || filenameToTitle(file.name);

    const artists = splitValues(namesToText(metadata.artists));

    const payload = {
      title,
      artists: artists.length ? artists : ["Unknown Artist"],
      album: metadata.album || null,
      genres: splitValues(namesToText(metadata.genres)),
      moods: [],
      language: null,
      duration: result.duration ?? null,
      audio_path: result.audio_path,
      artwork_path: null,
      release_date: releaseDate,
      track_number: Number.isInteger(trackNumber) ? trackNumber : null,
      is_explicit: false,
      is_published: false,
      description: null,
    };

    const response = await fetch(`${API_URL}/catalog/songs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await readResponse(response);

    if (!response.ok) {
      throw new Error(
        data.detail || data.message || "Could not create catalogue entry."
      );
    }

    return data;
  }

  async function handleBulkUpload(event) {
    const files = Array.from(event.target.files || []);

    event.target.value = "";

    if (!files.length) return;

    if (editorOpen) {
      setBulkError("Please close the song editor before bulk uploading.");
      return;
    }

    setBulkUploading(true);
    setBulkError("");
    setBulkResults([]);
    setNotice("");

    const results = [];
    let successful = 0;

    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];

        setBulkProgress(
          `Processing ${index + 1} of ${files.length}: ${file.name}`
        );

        try {
          const extension = file.name.split(".").pop()?.toLowerCase();

          if (!["mp3", "wav", "flac"].includes(extension)) {
            throw new Error("Only MP3, WAV and FLAC files are supported.");
          }

          const uploaded = await uploadAudioFile(file);
          await createSongFromUpload(uploaded, file);

          successful += 1;

          results.push({
            name: file.name,
            success: true,
            message: "Added to catalogue as draft.",
          });
        } catch (err) {
          results.push({
            name: file.name,
            success: false,
            message: err.message || "Upload failed.",
          });
        }

        setBulkResults([...results]);
      }

      setNotice(
        `${successful} of ${files.length} songs successfully added to your catalogue.`
      );

      await loadSongs(false);
    } catch (err) {
      setBulkError(err.message || "Bulk upload could not be completed.");
    } finally {
      setBulkUploading(false);
      setBulkProgress("");
    }
  }

  async function handleAudioUpload(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setUploading(true);
    setUploadError("");
    setUploadMessage("");

    try {
      const result = await uploadAudioFile(file);
      const metadata = result.metadata || {};

      const trackNumber = metadata.track_number
        ? parseInt(String(metadata.track_number).split("/")[0], 10)
        : null;

      const releaseDate =
        typeof metadata.release_date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(metadata.release_date)
          ? metadata.release_date
          : "";

      setForm((previous) => ({
        ...previous,
        audio_path: result.audio_path || previous.audio_path,
        duration: result.duration ?? previous.duration,
        title: metadata.title || previous.title || filenameToTitle(file.name),
        artists: namesToText(metadata.artists) || previous.artists,
        album: metadata.album || previous.album,
        genres: namesToText(metadata.genres) || previous.genres,
        release_date: releaseDate || previous.release_date,
        track_number: Number.isInteger(trackNumber)
          ? trackNumber
          : previous.track_number,
      }));

      setUploadMessage(
        `Audio uploaded successfully: ${result.original_filename}`
      );
    } catch (err) {
      setUploadError(err.message || "Unable to upload audio.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleArtworkUpload(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setUploadingArtwork(true);
    setArtworkError("");
    setArtworkMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_URL}/admin/uploads/artwork`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          result.detail || result.message || "Artwork upload failed."
        );
      }

      setForm((previous) => ({
        ...previous,
        artwork_path: result.artwork_path || previous.artwork_path,
      }));

      setArtworkMessage(
        `Cover image uploaded: ${result.original_filename}`
      );
    } catch (err) {
      setArtworkError(err.message || "Unable to upload artwork.");
    } finally {
      setUploadingArtwork(false);
      event.target.value = "";
    }
  }

  async function saveSong(event) {
    event.preventDefault();

    if (uploading || uploadingArtwork) return;

    if (!form.audio_path.trim()) {
      setUploadError("Please provide an audio file or direct audio URL.");
      return;
    }

    const audioPath = form.audio_path.trim();

    if (
      (audioPath.startsWith("http://") || audioPath.startsWith("https://")) &&
      !validAudioUrl(audioPath)
    ) {
      setUploadError("Please enter a valid HTTP or HTTPS audio URL.");
      return;
    }

    if (!splitValues(form.artists).length) {
      setUploadError("Please enter at least one artist name.");
      return;
    }

    setSaving(true);
    setError("");
    setUploadError("");
    setNotice("");

    try {
      const isEditing = Boolean(editingSong);

      const url = isEditing
        ? `${API_URL}/catalog/songs/${editingSong.id}`
        : `${API_URL}/catalog/songs`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(form)),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          `Could not save song (${response.status}).`
        );
      }

      const wasPublished = form.is_published;

      setEditorOpen(false);
      setEditingSong(null);
      setForm(EMPTY_FORM);

      setNotice(
        isEditing
          ? "Song details updated successfully."
          : wasPublished
            ? "New song created and published successfully."
            : "New song saved as a draft successfully."
      );

      await loadSongs(false);
    } catch (err) {
      setError(err.message || "Unable to save song.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(song) {
    const action = song.is_published ? "unpublish" : "publish";

    if (
      !window.confirm(
        `Are you sure you want to ${action} "${song.title}"?`
      )
    ) {
      return;
    }

    try {
      const payload = buildPayload(songToForm(song));
      payload.is_published = !song.is_published;

      const response = await fetch(
        `${API_URL}/catalog/songs/${song.id}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not change publication status."
        );
      }

      setNotice(`"${song.title}" ${action}ed successfully.`);
      await loadSongs(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteSong(song) {
    if (
      !window.confirm(
        `Permanently delete "${song.title}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/catalog/songs/${song.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.detail || "Could not delete song.");
      }

      setNotice(`"${song.title}" was deleted.`);
      await loadSongs(false);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="library-page">
      <header className="library-header">
        <div>
          <button className="library-back" onClick={onBack}>
            ← Dashboard
          </button>

          <p className="library-eyebrow">CATALOG MANAGEMENT</p>
          <h1>Music Library</h1>

          <p className="library-subtitle">
            Manage, organize and publish your music collection.
          </p>
        </div>

        <div className="library-header-actions">
          <button
            type="button"
            className="library-refresh"
            onClick={() => loadSongs()}
            disabled={loading || bulkUploading}
          >
            ↻ Refresh
          </button>

          <button
            type="button"
            className="library-add"
            onClick={openNewSong}
            disabled={bulkUploading}
          >
            + Add New Song
          </button>
        </div>
      </header>

      <section className="library-stats">
        <div className="library-stat">
          <span>Total tracks</span>
          <strong>{songs.length}</strong>
        </div>

        <div className="library-stat">
          <span>Published</span>
          <strong>
            {songs.filter((song) => song.is_published).length}
          </strong>
        </div>

        <div className="library-stat">
          <span>Drafts</span>
          <strong>
            {songs.filter((song) => !song.is_published).length}
          </strong>
        </div>
      </section>

      {/* Bulk upload */}
      <section
        style={{
          background: "#111a2d",
          border: "1px solid #293653",
          borderRadius: "15px",
          padding: "22px",
          marginBottom: "24px",
        }}
      >
        <div style={{ marginBottom: "15px" }}>
          <p className="library-eyebrow">MULTIPLE FILES</p>
          <h2 style={{ margin: "0 0 8px", color: "#f0f3fa" }}>
            Bulk audio upload
          </h2>
          <p style={{ color: "#8794ad", fontSize: "13px", margin: 0 }}>
            Select multiple MP3, WAV or FLAC files. Each file will
            automatically get its own draft entry in your catalogue.
          </p>
        </div>

        <button
          type="button"
          className="library-add"
          onClick={() => bulkFileInputRef.current?.click()}
          disabled={bulkUploading || loading}
        >
          {bulkUploading ? "Uploading..." : "＋ Select multiple audio files"}
        </button>

        <input
          ref={bulkFileInputRef}
          type="file"
          accept=".mp3,.wav,.flac,audio/mpeg,audio/wav,audio/flac"
          multiple
          onChange={handleBulkUpload}
          disabled={bulkUploading || loading}
          style={{ display: "none" }}
        />

        {bulkUploading && (
          <p style={{ color: "#b7c9ff", marginTop: "14px" }}>
            {bulkProgress}
          </p>
        )}

        {bulkError && (
          <p style={{ color: "#ff7777", marginTop: "12px" }}>
            {bulkError}
          </p>
        )}

        {bulkResults.length > 0 && (
          <div style={{ marginTop: "18px" }}>
            <strong style={{ color: "#e9edf8", fontSize: "13px" }}>
              Upload results
            </strong>

            <div
              style={{
                marginTop: "10px",
                display: "grid",
                gap: "8px",
              }}
            >
              {bulkResults.map((result, index) => (
                <div
                  key={`${result.name}-${index}`}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "9px",
                    background: "#091224",
                    fontSize: "12px",
                    color: result.success ? "#80d9bc" : "#ff9eae",
                    overflowWrap: "anywhere",
                  }}
                >
                  <strong>
                    {result.success ? "✓ " : "✕ "}
                    {result.name}
                  </strong>
                  <div style={{ marginTop: "4px", color: "#9eabc4" }}>
                    {result.message}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="library-toolbar">
        <input
          type="search"
          placeholder="Search songs or artists..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <div className="library-filters">
          {["all", "published", "draft"].map((item) => (
            <button
              key={item}
              className={filter === item ? "active" : ""}
              onClick={() => setFilter(item)}
            >
              {item === "all"
                ? "All tracks"
                : item === "published"
                  ? "Published"
                  : "Drafts"}
            </button>
          ))}
        </div>
      </section>

      {notice && <div className="library-notice">{notice}</div>}
      {error && <div className="library-error">{error}</div>}

      {loading ? (
        <div className="library-empty">
          Loading your music library...
        </div>
      ) : filteredSongs.length === 0 ? (
        <div className="library-empty">
          <span>♫</span>
          <h3>No tracks found</h3>
          <p>
            {songs.length === 0
              ? "Your music library is empty. Add your first song!"
              : "Try another search or change the selected filter."}
          </p>

          {songs.length === 0 && (
            <button
              type="button"
              className="library-add"
              onClick={openNewSong}
            >
              + Upload your first song
            </button>
          )}
        </div>
      ) : (
        <section className="library-table-wrap">
          <table className="library-table">
            <thead>
              <tr>
                <th>Track</th>
                <th>Album</th>
                <th>Genre</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredSongs.map((song) => (
                <tr key={song.id}>
                  <td>
                    <div className="library-track">
                      <div className="library-cover">
                        {song.artwork_path ? (
                          <img
                            src={mediaUrl(song.artwork_path)}
                            alt={`${song.title} cover`}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              borderRadius: "inherit",
                            }}
                          />
                        ) : (
                          "♫"
                        )}
                      </div>

                      <div>
                        <strong>{song.title}</strong>
                        <span>
                          {namesToText(song.artists) || "Unknown artist"}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td>
                    {typeof song.album === "string"
                      ? song.album || "—"
                      : song.album?.title || "—"}
                  </td>

                  <td>{namesToText(song.genres) || "—"}</td>

                  <td>{formatDuration(song.duration)}</td>

                  <td>
                    <span
                      className={`library-status ${
                        song.is_published ? "published" : "draft"
                      }`}
                    >
                      {song.is_published ? "Published" : "Draft"}
                    </span>
                  </td>

                  <td>
                    <div className="library-actions">
                      <button onClick={() => openEditor(song)}>
                        Edit
                      </button>

                      <button onClick={() => togglePublished(song)}>
                        {song.is_published ? "Unpublish" : "Publish"}
                      </button>

                      <button
                        className="danger"
                        onClick={() => deleteSong(song)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {editorOpen && (
        <div
          className="library-modal-backdrop"
          onClick={closeEditor}
        >
          <section
            className="library-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <p className="library-eyebrow">CATALOG EDITOR</p>
                <h2>{editingSong ? "Edit track" : "Add new song"}</h2>
              </div>

              <button
                type="button"
                onClick={closeEditor}
                disabled={saving || uploading || uploadingArtwork}
              >
                ×
              </button>
            </header>

            <form onSubmit={saveSong}>
              <div className="audio-upload-section">
                <h3>Upload audio file</h3>

                <p>
                  Select an MP3, WAV or FLAC file. Available metadata
                  will be extracted automatically.
                </p>

                <input
                  type="file"
                  accept=".mp3,.wav,.flac,audio/mpeg,audio/wav,audio/flac"
                  onChange={handleAudioUpload}
                  disabled={uploading || saving || uploadingArtwork}
                />

                {uploading && <p>Uploading audio and extracting metadata...</p>}

                {uploadMessage && (
                  <p style={{ color: "#79dba0" }}>{uploadMessage}</p>
                )}

                {uploadError && (
                  <p style={{ color: "#ff7777" }}>{uploadError}</p>
                )}
              </div>

              <div
                style={{
                  border: "1px solid #293653",
                  borderRadius: "12px",
                  padding: "15px",
                  background: "#0b1427",
                }}
              >
                <h3 style={{ marginTop: 0, color: "#e9edf8" }}>
                  Or use a direct audio URL
                </h3>

                <p style={{ color: "#8794ad", fontSize: "12px" }}>
                  Paste a direct MP3/WAV/FLAC file link. The audio will
                  not be downloaded or uploaded to ZING.
                </p>

                <input
                  name="audio_path"
                  type="text"
                  value={form.audio_path}
                  onChange={updateField}
                  placeholder="https://example.com/audio/song.mp3"
                  required
                />

                <p style={{ color: "#8794ad", fontSize: "11px" }}>
                  Use a direct audio file URL, not a YouTube or Spotify
                  webpage link. Some hosts block external playback.
                </p>
              </div>

              <div className="audio-upload-section">
                <h3>Cover artwork</h3>

                <p>
                  Upload a JPG, PNG, or WEBP image. Maximum file size: 5 MB.
                </p>

                {form.artwork_path && (
                  <div style={{ marginBottom: "14px" }}>
                    <img
                      src={mediaUrl(form.artwork_path)}
                      alt="Song cover preview"
                      style={{
                        width: "140px",
                        height: "140px",
                        objectFit: "cover",
                        borderRadius: "12px",
                        display: "block",
                        marginBottom: "10px",
                      }}
                    />
                  </div>
                )}

                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleArtworkUpload}
                  disabled={uploadingArtwork || saving || uploading}
                />

                {uploadingArtwork && <p>Uploading cover artwork...</p>}

                {artworkMessage && (
                  <p style={{ color: "#79dba0" }}>{artworkMessage}</p>
                )}

                {artworkError && (
                  <p style={{ color: "#ff7777" }}>{artworkError}</p>
                )}
              </div>

              <label>
                Song title *
                <input
                  name="title"
                  value={form.title}
                  onChange={updateField}
                  required
                />
              </label>

              <label>
                Artists (comma separated) *
                <input
                  name="artists"
                  value={form.artists}
                  onChange={updateField}
                  placeholder="Artist name"
                  required
                />
              </label>

              <label>
                Album
                <input
                  name="album"
                  value={form.album}
                  onChange={updateField}
                />
              </label>

              <div className="library-form-grid">
                <label>
                  Genres
                  <input
                    name="genres"
                    value={form.genres}
                    onChange={updateField}
                  />
                </label>

                <label>
                  Moods
                  <input
                    name="moods"
                    value={form.moods}
                    onChange={updateField}
                  />
                </label>

                <label>
                  Language
                  <input
                    name="language"
                    value={form.language}
                    onChange={updateField}
                  />
                </label>

                <label>
                  Duration (seconds)
                  <input
                    name="duration"
                    type="number"
                    min="0"
                    value={form.duration}
                    onChange={updateField}
                  />
                </label>

                <label>
                  Release date
                  <input
                    name="release_date"
                    type="date"
                    value={form.release_date}
                    onChange={updateField}
                  />
                </label>

                <label>
                  Track number
                  <input
                    name="track_number"
                    type="number"
                    min="1"
                    value={form.track_number}
                    onChange={updateField}
                  />
                </label>
              </div>

              <label>
                Artwork path
                <input
                  name="artwork_path"
                  value={form.artwork_path}
                  onChange={updateField}
                />
              </label>

              <label>
                Description
                <textarea
                  name="description"
                  value={form.description}
                  onChange={updateField}
                  rows="3"
                />
              </label>

              <div className="library-checkboxes">
                <label>
                  <input
                    type="checkbox"
                    name="is_explicit"
                    checked={form.is_explicit}
                    onChange={updateField}
                  />
                  Explicit content
                </label>

                <label>
                  <input
                    type="checkbox"
                    name="is_published"
                    checked={form.is_published}
                    onChange={updateField}
                  />
                  Publish to listeners
                </label>
              </div>

              <footer>
                <button
                  type="button"
                  className="library-cancel"
                  onClick={closeEditor}
                  disabled={saving || uploading || uploadingArtwork}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="library-save"
                  disabled={saving || uploading || uploadingArtwork}
                >
                  {uploading || uploadingArtwork
                    ? "Uploading..."
                    : saving
                      ? "Saving..."
                      : editingSong
                        ? "Save changes"
                        : "Create song"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
