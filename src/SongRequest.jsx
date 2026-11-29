
import { useState } from "react";
import { Music, Send, X, CheckCircle2, Check } from "lucide-react";

const API_URL = "https://myweather-1-apiz.onrender.com";

export default function SongRequest({
  search,
  filteredSongs,
  loadingSongs,
  libraryError,
  renderSongList
}) {
  const [showModal, setShowModal] = useState(false);
  const [songTitle, setSongTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const shouldShowRequest =
    search.trim().length > 0 &&
    filteredSongs.length === 0 &&
    !loadingSongs &&
    !libraryError;

  function openRequestModal() {
    setSongTitle(search.trim());
    setArtistName("");
    setMessage("");
    setSuccess(false);
    setShowModal(true);
  }

  function closeRequestModal() {
    if (submitting) return;
    setShowModal(false);
  }

  async function submitRequest(event) {
    event.preventDefault();

    const cleanTitle = songTitle.trim();
    const cleanArtist = artistName.trim();

    if (!cleanTitle || !cleanArtist) {
      setMessage("Please enter both song and artist name.");
      return;
    }

    setSubmitting(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/song-requests/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          song_title: cleanTitle,
          artist_name: cleanArtist
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not submit your request. Please try again."
        );
      }

      setSuccess(true);
      setMessage("Your request has been received successfully.");
    } catch (error) {
      setSuccess(false);
      setMessage(
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {!shouldShowRequest ? (
        renderSongList(filteredSongs)
      ) : (
        <section className="zing-request-cta">
          <div className="zing-request-cta-copy">
            <div className="zing-request-cta-icon">
              <Music size={21} />
            </div>

            <div>
              <strong>Can't find your song?</strong>
              <p>
                We couldn't find "{search.trim()}". Tell us what you're
                looking for and we'll add it to our request list.
              </p>
            </div>
          </div>

          <button type="button" onClick={openRequestModal}>
            <Send size={15} /> REQUEST SONG
          </button>
        </section>
      )}

      {showModal && (
        <div
          className="zing-request-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              closeRequestModal();
            }
          }}
        >
          <div
            className="zing-request-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="zing-request-title"
          >
            <button
              type="button"
              className="zing-request-close"
              onClick={closeRequestModal}
              disabled={submitting}
              aria-label="Close request dialog"
            >
              <X size={18} />
            </button>

            {success ? (
              <div className="zing-request-done">
                <div className="zing-request-done-icon">
                  <CheckCircle2 size={34} />
                </div>

                <span className="zing-request-eyebrow">
                  REQUEST RECEIVED
                </span>

                <h2>It's on our radar.</h2>

                <p>
                  Thanks for helping us grow the ZING library.
                  Your song request has been submitted successfully.
                </p>

                <button
                  type="button"
                  className="zing-request-submit"
                  onClick={() => setShowModal(false)}
                >
                  DONE <Check size={16} />
                </button>
              </div>
            ) : (
              <>
                <div className="zing-request-icon">
                  <Music size={25} />
                </div>

                <span className="zing-request-eyebrow">
                  MAKE A REQUEST
                </span>

                <h2 id="zing-request-title">Missing a track?</h2>

                <p className="zing-request-subtitle">
                  Tell us what you want to hear. We'll add it to our request list.
                </p>

                <form onSubmit={submitRequest}>
                  <div className="zing-request-field">
                    <label htmlFor="request-song-title">
                      SONG NAME
                    </label>

                    <input
                      id="request-song-title"
                      type="text"
                      maxLength={200}
                      value={songTitle}
                      onChange={event => setSongTitle(event.target.value)}
                      placeholder="Enter song name"
                      required
                      autoFocus
                    />
                  </div>

                  <div className="zing-request-field">
                    <label htmlFor="request-artist-name">
                      ARTIST NAME
                    </label>

                    <input
                      id="request-artist-name"
                      type="text"
                      maxLength={200}
                      value={artistName}
                      onChange={event => setArtistName(event.target.value)}
                      placeholder="Enter artist name"
                      required
                    />
                  </div>

                  {message && (
                    <div className="zing-request-message error">
                      <X size={15} /> {message}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="zing-request-submit"
                    disabled={
                      submitting ||
                      !songTitle.trim() ||
                      !artistName.trim()
                    }
                  >
                    {submitting ? (
                      "SENDING REQUEST..."
                    ) : (
                      <>SUBMIT REQUEST <Send size={16} /></>
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
