
import { useEffect, useRef, useState } from "react";
import {
  Home, Search, Library, Heart, Plus, Play, Pause,
  SkipBack, SkipForward, Shuffle, Repeat,
  MoreHorizontal, Music2, Compass, Clock3, Disc3,
  ListMusic, Trash2, Pencil, X, Headphones, Menu,
  Check, CheckCircle2, ListPlus, ChevronDown
} from "lucide-react";
import "./index.css";
import SongRequest from "./SongRequest";

const API_URL = "https://myweather-1-apiz.onrender.com";
const LIKES_KEY = "zing_liked_songs";
const PLAYLISTS_KEY = "zing_playlists";
const QUEUE_KEY = "zing_queue";
const SONGS_PER_REQUEST = 1;

const COVER_STYLES = [
  { color: "cover-one", emoji: "🌙" },
  { color: "cover-two", emoji: "🌆" },
  { color: "cover-three", emoji: "🌊" },
  { color: "cover-four", emoji: "🌅" }
];

const starterPlaylists = [
  { id: "daily-mix", name: "Daily Mix", songIds: [] },
  { id: "night-vibes", name: "Night Vibes", songIds: [] },
  { id: "focus-mode", name: "Focus Mode", songIds: [] }
];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function formatTime(seconds) {
  if (!Number.isFinite(Number(seconds))) return "0:00";
  const total = Number(seconds);
  return `${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, "0")}`;
}

function getAudioUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function mapBackendSong(song, index) {
  const cover = COVER_STYLES[index % COVER_STYLES.length];

  return {
    id: song.id,
    title: song.title || "Untitled Song",
    artist: Array.isArray(song.artists) && song.artists.length
      ? song.artists.join(", ")
      : "Unknown Artist",
    album: song.album || "",
    time: formatTime(song.duration),
    duration: song.duration || 0,
    color: cover.color,
    emoji: cover.emoji,
    src: getAudioUrl(song.audio_path),
    artwork: song.artwork_path ? getAudioUrl(song.artwork_path) : null
  };
}

function CoverArt({ song, className = "" }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [song?.artwork]);

  return (
    <div className={`cover-art ${className} ${song?.color || "cover-one"}`}>
      {song?.artwork && !failed ? (
        <img
          src={song.artwork}
          alt={`${song.title} cover`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{song?.emoji || "♫"}</span>
      )}
    </div>
  );
}

export default function App() {
  const audioRef = useRef(null);

  // Background loading controls
  const backgroundLoadingRef = useRef(false);
  const pendingNextRef = useRef(false);
  const loadedOffsetRef = useRef(0);

  const [songs, setSongs] = useState([]);
  const [loadingSongs, setLoadingSongs] = useState(true);
  const [libraryError, setLibraryError] = useState("");

  const [activeTab, setActiveTab] = useState("Home");
  const [currentSong, setCurrentSong] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioRequested, setAudioRequested] = useState(false);
  const [search, setSearch] = useState("");
  const [remoteSearchSongs, setRemoteSearchSongs] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume] = useState(0.7);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [audioError, setAudioError] = useState("");

  const [likedSongs, setLikedSongs] = useState(
    () => readStorage(LIKES_KEY, [])
  );

  const [playlists, setPlaylists] = useState(
    () => readStorage(PLAYLISTS_KEY, starterPlaylists)
  );

  const [queue, setQueue] = useState(
    () => readStorage(QUEUE_KEY, [])
  );

  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const touchStartYRef = useRef(null);

  const [showAddToPlaylist, setShowAddToPlaylist] = useState(false);
  const [songToAdd, setSongToAdd] = useState(null);
  const [targetPlaylistId, setTargetPlaylistId] = useState("");
  const [playlistModalMessage, setPlaylistModalMessage] = useState("");

  function changeTab(tab) {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
  }

  const song = songs[currentSong] || {
    id: null,
    title: "Welcome to ZING",
    artist: "Your music will appear here",
    time: "0:00",
    color: "cover-one",
    emoji: "🎵",
    src: "",
    artwork: null
  };

  const likedTracks = songs.filter(item => likedSongs.includes(item.id));

  const selectedPlaylist = playlists.find(
    playlist => playlist.id === selectedPlaylistId
  );

  const playlistTracks = selectedPlaylist
    ? songs.filter(item => selectedPlaylist.songIds.includes(item.id))
    : [];

  const filteredSongs = (() => {
    const query = search.trim().toLowerCase();
    if (!query) return songs;

    const matches = songs.filter(item =>
      `${item.title} ${item.artist}`.toLowerCase().includes(query)
    );
    const knownIds = new Set(matches.map(item => item.id));
    const remoteMatches = remoteSearchSongs.filter(item => !knownIds.has(item.id));
    return [...matches, ...remoteMatches];
  })();

  const targetPlaylist = playlists.find(
    playlist => playlist.id === targetPlaylistId
  );

  const alreadyInTargetPlaylist =
    songToAdd && targetPlaylist
      ? targetPlaylist.songIds.includes(songToAdd.id)
      : false;

  const queuedTracks = queue
    .map(item => ({
      ...item,
      song: songs.find(track => track.id === item.songId)
    }))
    .filter(item => item.song);

  useEffect(() => {
    localStorage.setItem(LIKES_KEY, JSON.stringify(likedSongs));
  }, [likedSongs]);

  useEffect(() => {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
  }, [playlists]);

  useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  // Load the first song immediately, then fetch remaining songs
  // one at a time in the background.
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadSongsOneByOne() {
      setLoadingSongs(true);
      setLibraryError("");
      backgroundLoadingRef.current = true;

      let offset = 0;

      try {
        while (!cancelled) {
          const response = await fetch(
            `${API_URL}/catalog/songs?limit=${SONGS_PER_REQUEST}&offset=${offset}`,
            { signal: controller.signal }
          );

          if (!response.ok) {
            throw new Error("Could not load the music library.");
          }

          const data = await response.json();

          if (!Array.isArray(data)) {
            throw new Error("Unexpected music library response.");
          }

          // No more songs available
          if (data.length === 0) {
            break;
          }

          const newSongs = data.map((item, index) =>
            mapBackendSong(item, offset + index)
          );

          if (cancelled) break;

          // Append songs. Never replace the current library.
          setSongs(previous => {
            const existingIds = new Set(
              previous.map(item => item.id)
            );

            const uniqueSongs = newSongs.filter(
              item => !existingIds.has(item.id)
            );

            return [...previous, ...uniqueSongs];
          });

          loadedOffsetRef.current = offset + data.length;

          // The first song makes the app usable immediately.
          if (offset === 0) {
            setCurrentSong(0);
            setLoadingSongs(false);
          }

          // If the user pressed Next while waiting for the next song,
          // start playing it as soon as it arrives.
          if (pendingNextRef.current && newSongs.length > 0) {
            const nextSongIndex = offset;

            pendingNextRef.current = false;
            setCurrentSong(nextSongIndex);
            setAudioRequested(true);
            setPlaying(true);
            setAudioError("");
          }

          offset += data.length;
        }
      } catch (error) {
        if (error.name !== "AbortError" && !cancelled) {
          // Only show a full-page error if the first song failed.
          // Later background errors should not interrupt playback.
          if (offset === 0) {
            setLibraryError(
              error.message || "Could not connect to ZING."
            );
          }
        }
      } finally {
        backgroundLoadingRef.current = false;

        if (!cancelled) {
          setLoadingSongs(false);
        }
      }
    }

    loadSongsOneByOne();

    return () => {
      cancelled = true;
      controller.abort();
      backgroundLoadingRef.current = false;
    };
  }, []);

  // Search the complete server catalogue as well as metadata already loaded locally.
  // This makes search work even while the quiet background catalogue scan is still running.
  useEffect(() => {
    const query = search.trim();
    if (activeTab !== "Search" || !query) {
      setRemoteSearchSongs([]);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const params = new URLSearchParams({ search: query, limit: "100", offset: "0" });
        const response = await fetch(`${API_URL}/catalog/songs?${params.toString()}`, {
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Search is temporarily unavailable.");
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Unexpected search response.");
        setRemoteSearchSongs(data.map((item, index) => mapBackendSong(item, index)));
      } catch (error) {
        if (error.name !== "AbortError") setRemoteSearchSongs([]);
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [search, activeTab]);

  // Audio is intentionally NOT requested while the site is only loading metadata.
  // A source is assigned only after the user chooses Play Now.
  // Appending metadata never changes song.id/src, so current playback stays untouched.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioRequested || !song.src) {
      audio.pause();
      if (!audioRequested) {
        audio.removeAttribute("src");
        audio.load();
      }
      return;
    }

    const currentSource = audio.getAttribute("src") || "";
    if (currentSource !== song.src) {
      setCurrentTime(0);
      setDuration(0);
      setAudioError("");
      audio.src = song.src;
      audio.load();
    }

    if (playing) {
      audio.play().catch(() => {
        setPlaying(false);
        setAudioError("Could not play this track. Check the audio file.");
      });
    } else {
      audio.pause();
    }
  }, [audioRequested, song.id, song.src, playing]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    function handleResize() {
      if (window.innerWidth > 760) setMobileSidebarOpen(false);
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!mobileSidebarOpen || window.innerWidth > 760) return;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileSidebarOpen]);

  function selectSong(index) {
    if (index < 0 || index >= songs.length) return;

    pendingNextRef.current = false;
    setCurrentSong(index);
    setAudioRequested(true);
    setPlaying(true);
    setAudioError("");
  }

  function playSong(selectedSong) {
    const index = songs.findIndex(item => item.id === selectedSong.id);
    if (index !== -1) {
      selectSong(index);
      return;
    }

    // A server-side search result may arrive before the background catalogue scan.
    // Put it at a stable index so concurrent metadata appends cannot select the wrong track.
    setSongs(previous => {
      if (previous.some(item => item.id === selectedSong.id)) return previous;
      return [selectedSong, ...previous];
    });
    setCurrentSong(0);
    setAudioRequested(true);
    setPlaying(true);
    setAudioError("");
  }

  function toggleLike(selectedSong) {
    if (!selectedSong?.id) return;

    setLikedSongs(previous =>
      previous.includes(selectedSong.id)
        ? previous.filter(id => id !== selectedSong.id)
        : [...previous, selectedSong.id]
    );
  }

  // QUEUE FUNCTIONS

  function addToQueue(selectedSong) {
    if (!selectedSong?.id) return;

    const queueItem = {
      queueId: `${Date.now()}-${Math.random()}`,
      songId: selectedSong.id
    };

    setQueue(previous => [...previous, queueItem]);
  }

  function playNext(selectedSong) {
    if (!selectedSong?.id) return;

    const queueItem = {
      queueId: `${Date.now()}-${Math.random()}`,
      songId: selectedSong.id
    };

    setQueue(previous => [queueItem, ...previous]);
  }

  function removeFromQueue(queueId) {
    setQueue(previous =>
      previous.filter(item => item.queueId !== queueId)
    );
  }

  function clearQueue() {
    setQueue([]);
  }

  function playQueueSong(queueItem) {
    const index = songs.findIndex(
      item => item.id === queueItem.songId
    );

    if (index === -1) return;

    removeFromQueue(queueItem.queueId);
    selectSong(index);
  }

  function createPlaylist(event) {
    event.preventDefault();

    const name = newPlaylistName.trim();
    if (!name) return;

    const playlist = {
      id: `playlist-${Date.now()}`,
      name,
      songIds: []
    };

    setPlaylists(previous => [...previous, playlist]);
    setSelectedPlaylistId(playlist.id);
    changeTab("Playlist");
    setNewPlaylistName("");
    setShowCreatePlaylist(false);
  }

  function renamePlaylist(playlist) {
    const name = window.prompt("Enter a new playlist name:", playlist.name);
    if (!name?.trim()) return;

    setPlaylists(previous =>
      previous.map(item =>
        item.id === playlist.id ? { ...item, name: name.trim() } : item
      )
    );
  }

  function deletePlaylist(playlist) {
    if (!window.confirm(`Delete "${playlist.name}"?`)) return;

    setPlaylists(previous =>
      previous.filter(item => item.id !== playlist.id)
    );

    if (selectedPlaylistId === playlist.id) {
      setSelectedPlaylistId(null);
      changeTab("Library");
    }
  }

  function addSongToPlaylist(selectedSong) {
    if (!playlists.length) {
      setShowCreatePlaylist(true);
      return;
    }

    setSongToAdd(selectedSong);
    setTargetPlaylistId(playlists[0].id);
    setPlaylistModalMessage("");
    setShowAddToPlaylist(true);
  }

  function confirmAddToPlaylist() {
    if (!songToAdd || !targetPlaylist) return;

    if (alreadyInTargetPlaylist) {
      setPlaylistModalMessage("This song is already in this playlist.");
      return;
    }

    setPlaylists(previous =>
      previous.map(item =>
        item.id === targetPlaylistId
          ? { ...item, songIds: [...item.songIds, songToAdd.id] }
          : item
      )
    );

    setPlaylistModalMessage("Song added to your playlist!");

    setTimeout(() => {
      setShowAddToPlaylist(false);
      setSongToAdd(null);
      setPlaylistModalMessage("");
    }, 650);
  }

  function closeAddToPlaylist() {
    setShowAddToPlaylist(false);
    setSongToAdd(null);
    setPlaylistModalMessage("");
  }

  function removeSongFromPlaylist(selectedSong) {
    if (!selectedPlaylist) return;

    setPlaylists(previous =>
      previous.map(item =>
        item.id === selectedPlaylist.id
          ? {
              ...item,
              songIds: item.songIds.filter(id => id !== selectedSong.id)
            }
          : item
      )
    );
  }

  function nextSong() {
    if (!songs.length) return;

    if (queue.length > 0) {
      const nextQueueItem = queue[0];

      const nextIndex = songs.findIndex(
        item => item.id === nextQueueItem.songId
      );

      if (nextIndex !== -1) {
        setQueue(previous => previous.slice(1));
        selectSong(nextIndex);
        return;
      }

      if (queue.length > 1) {
        const nextValidItem = queue.find(
          item => songs.some(track => track.id === item.songId)
        );

        if (nextValidItem) {
          const validIndex = songs.findIndex(
            item => item.id === nextValidItem.songId
          );

          setQueue(previous =>
            previous.filter(item => item.queueId !== nextValidItem.queueId)
          );

          selectSong(validIndex);
          return;
        }
      }
    }

    if (shuffle && songs.length > 1) {
      let next = currentSong;

      while (next === currentSong) {
        next = Math.floor(Math.random() * songs.length);
      }

      selectSong(next);
      return;
    }

    const nextIndex = currentSong + 1;

    if (nextIndex < songs.length) {
      selectSong(nextIndex);
      return;
    }

    // Wait for the next background-loaded song instead of restarting
    // the current song when the user reaches the end of loaded songs.
    if (backgroundLoadingRef.current) {
      pendingNextRef.current = true;
      setPlaying(false);
      return;
    }

    // Library has reached its end.
    setPlaying(false);
    setCurrentTime(0);
  }

  function previousSong() {
    if (!songs.length) return;

    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    selectSong((currentSong - 1 + songs.length) % songs.length);
  }

  function handleEnded() {
    if (repeat) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setPlaying(false));
    } else if (
      queue.length > 0 ||
      shuffle ||
      currentSong < songs.length - 1 ||
      backgroundLoadingRef.current
    ) {
      nextSong();
    } else {
      setPlaying(false);
      setCurrentTime(0);
    }
  }

  function handleSeek(event) {
    const value = Number(event.target.value);

    if (audioRef.current && Number.isFinite(duration)) {
      audioRef.current.currentTime = value;
      setCurrentTime(value);
    }
  }

  function handlePlayerTouchStart(event) {
    touchStartYRef.current = event.touches?.[0]?.clientY ?? null;
  }

  function handlePlayerTouchEnd(event, expanded = false) {
    const startY = touchStartYRef.current;
    const endY = event.changedTouches?.[0]?.clientY;
    touchStartYRef.current = null;
    if (startY == null || endY == null) return;
    const deltaY = endY - startY;
    if (!expanded && deltaY < -55) setShowFullPlayer(true);
    if (expanded && deltaY > 65) setShowFullPlayer(false);
  }

  function openPlaylist(playlist) {
    setSelectedPlaylistId(playlist.id);
    changeTab("Playlist");
  }

  function renderSongList(list, options = {}) {
    return (
      <SongList
        songs={list}
        onPlay={playSong}
        likedSongs={likedSongs}
        onLike={toggleLike}
        onAdd={addSongToPlaylist}
        onQueue={addToQueue}
        onPlayNext={playNext}
        onRemove={options.onRemove}
      />
    );
  }

  return (
    <div className="zing-shell">
      <style>{`
        @media (max-width: 760px) {
          .zing-shell { grid-template-columns: minmax(0, 1fr) !important; }
          .sidebar {
            position: fixed !important;
            top: 0 !important;
            bottom: 94px !important;
            left: 0 !important;
            width: min(290px, 84vw) !important;
            height: auto !important;
            grid-column: auto !important;
            grid-row: auto !important;
            z-index: 100 !important;
            overflow-y: auto !important;
            transform: translateX(-105%);
            transition: transform .28s ease;
            box-shadow: 20px 0 60px rgba(0,0,0,.55);
            display: flex !important;
            flex-direction: column !important;
          }
          .sidebar.mobile-open { transform: translateX(0); }
          .brand { justify-content: flex-start !important; padding: 0 9px !important; }
          .brand > div:last-child, .sidebar-caption, .nav-item span,
          .nav-item small, .playlist-nav, .sidebar-equalizer,
          .profile > div:not(.avatar), .profile > svg { display: block !important; }
          .nav-group { gap: 5px !important; }
          .nav-item { justify-content: flex-start !important; padding: 0 12px !important; }
          .playlist-nav { display: grid !important; }
          .sidebar-equalizer { display: flex !important; }
          .profile { justify-content: flex-start !important; }
          .mobile-sidebar-backdrop {
            display: block !important;
            position: fixed;
            inset: 0 0 94px;
            width: 100%;
            height: auto;
            padding: 0;
            border: 0;
            border-radius: 0;
            background: rgba(0,0,0,.62);
            backdrop-filter: blur(3px);
            z-index: 90;
          }
          .mobile-menu-button {
            display: grid !important;
            place-items: center;
            width: 38px;
            height: 38px;
            flex-shrink: 0;
            border: 1px solid rgba(130,255,170,.2);
            border-radius: 11px;
            background: rgba(100,255,150,.07);
            color: var(--accent, #8dffad);
          }
          .topbar-left { display: flex; align-items: center; gap: 12px; }
          .main-content, .player-bar { grid-column: 1 !important; }
        }

        @media (min-width: 761px) {
          .mobile-menu-button, .mobile-sidebar-backdrop { display: none !important; }
        }

        .zing-picker-backdrop {
          position: fixed;
          inset: 0;
          z-index: 300;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgba(0,0,0,.76);
          backdrop-filter: blur(12px);
          animation: zingFadeIn .2s ease;
        }

        .zing-picker {
          position: relative;
          width: min(100%, 430px);
          padding: 27px;
          border: 1px solid rgba(137,255,175,.17);
          border-radius: 23px;
          background: linear-gradient(145deg, #151b19, #090d0c 75%);
          box-shadow: 0 25px 90px rgba(0,0,0,.65), 0 0 45px rgba(82,255,139,.06);
          color: #f4f7f4;
          animation: zingModalIn .25s ease;
        }

        .zing-picker-close {
          position: absolute;
          top: 17px;
          right: 17px;
          display: grid;
          place-items: center;
          width: 35px;
          height: 35px;
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 50%;
          background: rgba(255,255,255,.04);
          color: #aab4ad;
          cursor: pointer;
        }

        .zing-picker-close:hover {
          color: white;
          background: rgba(255,255,255,.1);
        }

        .zing-picker-eyebrow {
          display: block;
          margin-bottom: 9px;
          color: #8dffad;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .zing-picker h2 {
          margin: 0;
          font-size: 25px;
          font-weight: 750;
          letter-spacing: -.8px;
        }

        .zing-picker-subtitle {
          margin: 8px 0 22px;
          color: #89948d;
          font-size: 13px;
          line-height: 1.5;
        }

        .zing-picker-song {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-bottom: 22px;
          padding: 12px;
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 15px;
          background: rgba(255,255,255,.035);
        }

        .zing-picker-song .cover-art {
          width: 52px;
          height: 52px;
          flex-shrink: 0;
          border-radius: 10px;
          overflow: hidden;
        }

        .zing-picker-song-info {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .zing-picker-song-info strong {
          overflow: hidden;
          color: #f5f8f5;
          font-size: 14px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .zing-picker-song-info span {
          color: #89948d;
          font-size: 12px;
        }

        .zing-picker-label {
          display: block;
          margin-bottom: 10px;
          color: #9aa69e;
          font-size: 11px;
          font-weight: 750;
          letter-spacing: 1.2px;
        }

        .zing-playlist-options {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 220px;
          overflow-y: auto;
        }

        .zing-playlist-option {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          width: 100%;
          padding: 13px 14px;
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 13px;
          background: rgba(255,255,255,.035);
          color: #dce4de;
          text-align: left;
          cursor: pointer;
          transition: .18s ease;
        }

        .zing-playlist-option:hover {
          border-color: rgba(141,255,173,.3);
          background: rgba(141,255,173,.06);
        }

        .zing-playlist-option.selected {
          border-color: rgba(141,255,173,.55);
          background: rgba(141,255,173,.09);
          color: #a0ffba;
        }

        .zing-playlist-option-left {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }

        .zing-playlist-option-left span {
          overflow: hidden;
          font-size: 13px;
          font-weight: 650;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .zing-playlist-option-left small {
          display: block;
          margin-top: 4px;
          color: #78847c;
          font-size: 10px;
          font-weight: 400;
        }

        .zing-picker-add {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          width: 100%;
          min-height: 47px;
          margin-top: 20px;
          border: 0;
          border-radius: 13px;
          background: #91f5a9;
          color: #07110a;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1px;
          cursor: pointer;
          transition: .2s ease;
        }

        .zing-picker-add:hover:not(:disabled) {
          background: #b1ffc2;
          transform: translateY(-1px);
          box-shadow: 0 7px 25px rgba(120,255,155,.15);
        }

        .zing-picker-add:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .zing-picker-message {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          margin-top: 13px;
          color: #91f5a9;
          font-size: 12px;
          text-align: center;
        }

        .zing-picker-message.error {
          color: #ff9999;
        }

        .zing-picker-create {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          width: 100%;
          margin-top: 12px;
          padding: 10px;
          border: 0;
          background: transparent;
          color: #aab6ae;
          font-size: 12px;
          cursor: pointer;
        }

        .zing-picker-create:hover { color: #a0ffba; }

        .zing-queue-list {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .zing-queue-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 11px;
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 14px;
          background: rgba(255,255,255,.025);
        }

        .zing-queue-item .cover-art {
          width: 49px;
          height: 49px;
          flex-shrink: 0;
          border-radius: 9px;
          overflow: hidden;
        }

        .zing-queue-item-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .zing-queue-item-info strong {
          overflow: hidden;
          color: #f2f6f2;
          font-size: 13px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .zing-queue-item-info span {
          color: #89948d;
          font-size: 11px;
        }

        .zing-queue-item-actions {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .zing-queue-item-actions button {
          display: grid;
          place-items: center;
          width: 34px;
          height: 34px;
          border: 1px solid rgba(255,255,255,.08);
          border-radius: 10px;
          background: rgba(255,255,255,.04);
          color: #aab6ae;
          cursor: pointer;
        }

        .zing-queue-item-actions button:hover {
          border-color: rgba(141,255,173,.35);
          color: #a0ffba;
        }

        .zing-queue-item-actions button.remove:hover {
          border-color: rgba(255,100,100,.3);
          color: #ff9999;
        }

        .zing-queue-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          min-height: 190px;
          color: #829087;
          text-align: center;
        }

        .zing-queue-empty svg {
          color: #91f5a9;
          opacity: .7;
        }

        .zing-queue-empty strong {
          color: #e4ebe5;
          font-size: 15px;
        }

        .zing-queue-empty span {
          font-size: 12px;
        }

        .zing-queue-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 17px;
        }

        .zing-queue-top span {
          color: #89948d;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 1px;
        }

        .zing-queue-clear {
          padding: 9px 13px;
          border: 1px solid rgba(255,120,120,.2);
          border-radius: 10px;
          background: rgba(255,100,100,.06);
          color: #ffaaaa;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: .7px;
          cursor: pointer;
        }

        .zing-queue-clear:hover {
          background: rgba(255,100,100,.12);
        }

        .full-player-overlay {
          position: fixed;
          inset: 0;
          z-index: 250;
          display: flex;
          flex-direction: column;
          align-items: center;
          overflow-y: auto;
          padding: max(22px, env(safe-area-inset-top)) 24px max(28px, env(safe-area-inset-bottom));
          color: #f4f8f4;
          background: radial-gradient(ellipse at 50% 12%, rgba(95,190,125,.19), transparent 43%), linear-gradient(160deg,#111a15,#070a08 72%);
          animation: zingFullPlayerIn .28s cubic-bezier(.2,.75,.25,1);
        }
        .full-player-top {
          display: flex; align-items: center; justify-content: space-between;
          width: min(100%, 650px); margin-bottom: clamp(24px,5vh,54px);
        }
        .full-player-top span { color:#91f5a9; font-size:10px; font-weight:850; letter-spacing:2px; }
        .full-player-close {
          display:grid; place-items:center; width:42px; height:42px; border-radius:50%;
          border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.05); color:#e9f1eb; cursor:pointer;
        }
        .full-player-art { width:min(66vw, min(390px, 43vh)); aspect-ratio:1; border-radius:24px; overflow:hidden;
          box-shadow:0 28px 85px rgba(0,0,0,.55),0 0 55px rgba(120,255,155,.08); }
        .full-player-art .cover-art { width:100%; height:100%; border-radius:inherit; font-size:clamp(70px,15vw,130px); }
        .full-player-meta { width:min(100%,520px); display:flex; align-items:center; justify-content:space-between; gap:16px; margin-top:clamp(24px,5vh,42px); }
        .full-player-meta > div { min-width:0; }
        .full-player-meta h2 { margin:0; overflow:hidden; color:#f5f8f5; font-size:clamp(20px,4vw,29px); font-weight:800; letter-spacing:-.8px; text-overflow:ellipsis; white-space:nowrap; }
        .full-player-meta p { margin:7px 0 0; color:#91a097; font-size:14px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .full-player-like { border:0; background:transparent; color:#aab6ae; cursor:pointer; }
        .full-player-like.is-liked { color:#91f5a9; }
        .full-player-progress { width:min(100%,520px); margin-top:28px; }
        .full-player-progress input { width:100%; accent-color:#91f5a9; cursor:pointer; }
        .full-player-times { display:flex; justify-content:space-between; color:#849188; font-size:11px; font-variant-numeric:tabular-nums; }
        .full-player-controls { display:flex; align-items:center; justify-content:center; gap:clamp(18px,5vw,34px); margin-top:26px; }
        .full-player-controls button { display:grid; place-items:center; width:42px; height:42px; border:0; background:transparent; color:#c1ccc4; cursor:pointer; }
        .full-player-controls button.control-active { color:#91f5a9; }
        .full-player-controls button.full-play { width:66px; height:66px; border-radius:50%; background:#91f5a9; color:#08110b; box-shadow:0 8px 35px rgba(145,245,169,.18); }
        .full-player-bottom { display:flex; align-items:center; gap:12px; width:min(100%,360px); margin-top:28px; color:#9aa79e; }
        .full-player-bottom input { flex:1; min-width:0; accent-color:#91f5a9; }
        .full-player-hint { margin-top:auto; padding-top:30px; color:#59675e; font-size:10px; letter-spacing:1px; text-align:center; }
        @keyframes zingFullPlayerIn { from { opacity:0; transform:translateY(22px); } to { opacity:1; transform:translateY(0); } }
        @media (max-width:760px) {
          .player-bar {
            position: fixed !important;
            left: 10px !important;
            right: 10px !important;
            bottom: calc(12px + env(safe-area-inset-bottom, 0px)) !important;
            z-index: 180 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 10px !important;
            width: auto !important;
            min-height: 68px !important;
            padding: 9px 12px !important;
            border: 1px solid rgba(145,245,169,.2) !important;
            border-radius: 17px !important;
            background: rgba(12,18,14,.97) !important;
            box-shadow: 0 12px 35px rgba(0,0,0,.48) !important;
            backdrop-filter: blur(18px);
            touch-action: pan-y;
          }
          .player-bar .now-playing {
            flex: 1 1 auto !important;
            min-width: 0 !important;
            cursor: pointer;
          }
          .player-bar .now-playing-info { min-width: 0 !important; }
          .player-bar .now-playing-info strong,
          .player-bar .now-playing-info span {
            display: block;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .player-bar .player-cover { width: 46px !important; height: 46px !important; }
          .player-bar .player-center { flex: 0 0 auto !important; width: auto !important; }
          .player-bar .player-controls { gap: 0 !important; }
          .player-bar .player-controls button:not(.main-play) { display: none !important; }
          .player-bar .main-play { width: 42px !important; height: 42px !important; }
          .player-bar .progress-row,
          .player-bar .audio-error,
          .player-bar .player-extra { display: none !important; }
          /* Keep the page content at its natural height; the fixed mini-player must not create a blank clipping area. */
          .full-player-overlay {
            padding-top: max(18px, env(safe-area-inset-top, 0px));
            padding-bottom: max(22px, env(safe-area-inset-bottom, 0px));
          }
          .full-player-art { width:min(76vw, 38vh); }
          .full-player-top { margin-bottom:clamp(20px,4vh,36px); }
        }

        @keyframes zingFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes zingModalIn {
          from { opacity: 0; transform: translateY(12px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @media (max-width: 480px) {
          .zing-picker {
            padding: 23px 19px;
            border-radius: 20px;
          }
          .zing-picker h2 { font-size: 22px; }
          .zing-queue-item { gap: 8px; padding: 9px; }
          .zing-queue-item-actions button {
            width: 31px;
            height: 31px;
          }
        }
      `}</style>

      <audio
        ref={audioRef}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onEnded={handleEnded}
        onError={() => {
          if (playing && song.src) {
            setAudioError("Audio file could not be loaded from the server.");
            setPlaying(false);
          }
        }}
        preload="none"
      />

      <aside className={`sidebar ${mobileSidebarOpen ? "mobile-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Disc3 size={25} /></div>
          <div>
            <strong>ZING<span>.</span></strong>
            <small>Find your beat.</small>
          </div>
        </div>

        <div className="sidebar-caption">MAIN MENU</div>

        <nav className="nav-group">
          <NavButton icon={Home} label="Home" active={activeTab === "Home"} onClick={() => changeTab("Home")} />
          <NavButton icon={Search} label="Search" active={activeTab === "Search"} onClick={() => changeTab("Search")} />
          <NavButton icon={Compass} label="Discover" active={activeTab === "Discover"} onClick={() => changeTab("Discover")} />
        </nav>

        <div className="sidebar-caption library-caption">
          <span>YOUR COLLECTION</span>
          <button className="tiny-add" onClick={() => {
            setMobileSidebarOpen(false);
            setShowCreatePlaylist(true);
          }}>
            <Plus size={16} />
          </button>
        </div>

        <nav className="nav-group">
          <NavButton icon={Library} label="All Music" active={activeTab === "Library"} onClick={() => changeTab("Library")} />
          <NavButton icon={Heart} label="Liked Songs" active={activeTab === "Liked Songs"} onClick={() => changeTab("Liked Songs")} count={likedSongs.length} />
          <NavButton icon={Clock3} label="Recently Played" active={activeTab === "Recently Played"} onClick={() => changeTab("Recently Played")} />
          <NavButton icon={ListMusic} label="Up Next" active={activeTab === "Queue"} onClick={() => changeTab("Queue")} count={queue.length} />
        </nav>

        <div className="sidebar-caption playlist-caption">PLAYLISTS</div>

        <div className="playlist-nav">
          {playlists.map(playlist => (
            <button
              key={playlist.id}
              className={`playlist-nav-item ${selectedPlaylistId === playlist.id && activeTab === "Playlist" ? "selected" : ""}`}
              onClick={() => openPlaylist(playlist)}
            >
              <ListMusic size={16} />
              <span>{playlist.name}</span>
            </button>
          ))}

          <button className="playlist-nav-create" onClick={() => {
            setMobileSidebarOpen(false);
            setShowCreatePlaylist(true);
          }}>
            <Plus size={16} /> New playlist
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-equalizer">
            <div className="eq-bars"><i /><i /><i /><i /><i /><i /><i /></div>
            <span>VIBE CHECK: ALWAYS ON</span>
          </div>

          <div className="profile">
            <div className="avatar"><Headphones size={18} /></div>
            <div>
              <strong>Music Lover</strong>
              <span>LOCAL LIBRARY</span>
            </div>
            <MoreHorizontal size={19} />
          </div>
        </div>
      </aside>

      {mobileSidebarOpen && (
        <button
          type="button"
          className="mobile-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={() => setMobileSidebarOpen(value => !value)}
              aria-label={mobileSidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileSidebarOpen}
            >
              {mobileSidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <span className="topbar-current">{activeTab.toUpperCase()}</span>
          </div>

          <div className="topbar-right">
            <span className="system-label">ZING PLAYER · V.02</span>
            <button className="topbar-create" onClick={() => setShowCreatePlaylist(true)}>
              <Plus size={15} /> CREATE MIX
            </button>
          </div>
        </header>

        <div className="page-content">
          {loadingSongs && songs.length === 0 && (
            <div className="notice">LOADING YOUR MUSIC...</div>
          )}

          {libraryError && <div className="error-notice">{libraryError}</div>}

          {!loadingSongs && !libraryError && songs.length === 0 && (
            <div className="notice">YOUR MUSIC LIBRARY IS EMPTY.</div>
          )}

          {activeTab === "Home" && (
            <>
              <section className="hero-panel music-hero">
                <div className="hero-copy">
                  <h1>{playing ? song.title : "Hello, Ready to listen?"}</h1>
                  <p>{playing ? song.artist : "Music ON-Vibe ON."}</p>

                  <button
                    className="hero-button"
                    onClick={() => {
                      if (!songs.length) return;
                      if (!audioRequested) selectSong(currentSong);
                      else setPlaying(value => !value);
                    }}
                    disabled={!songs.length}
                  >
                    {playing
                      ? <><Pause size={16} /> PAUSE</>
                      : <><Play size={16} fill="currentColor" /> PLAY MUSIC</>
                    }
                  </button>
                </div>

                <div className={`hero-record ${playing ? "record-playing" : ""}`}>
                  <div className="record-grooves">
                    <div className="record-label">
                      <CoverArt song={song} className="record-artwork" />
                    </div>
                  </div>
                  <div className="record-arm" />
                </div>
              </section>

              <section className="content-section">
                <SectionHeading
                  eyebrow="YOUR MUSiC LIST"
                  title="JUST PLAY IT"
                  action="VIEW ALL"
                  onAction={() => changeTab("Library")}
                />
                {renderSongList(songs.slice(0, 3))}
              </section>

              <section className="content-section">
                <SectionHeading
                  eyebrow="CURATED BY YOU"
                  title="Your playlists"
                  action="NEW PLAYLIST +"
                  onAction={() => setShowCreatePlaylist(true)}
                />

                <div className="playlist-grid">
                  {playlists.map((playlist, index) => (
                    <PlaylistCard
                      key={playlist.id}
                      playlist={playlist}
                      index={index}
                      count={playlist.songIds.length}
                      onClick={() => openPlaylist(playlist)}
                    />
                  ))}

                  <button className="playlist-card create-card" onClick={() => setShowCreatePlaylist(true)}>
                    <div className="create-card-art"><Plus size={30} /></div>
                    <strong>Create a playlist</strong>
                    <span>Make it yours</span>
                  </button>
                </div>
              </section>
            </>
          )}

          {activeTab === "Search" && (
            <PageSection eyebrow="FIND YOUR FREQUENCY" title={<>Search <em>the archive.</em></>}>
              <div className="search-box">
                <Search size={19} />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Search songs or artists..."
                  autoFocus
                />
                {search && (
                  <button onClick={() => setSearch("")}><X size={17} /></button>
                )}
              </div>

              <SongRequest
                search={search}
                filteredSongs={filteredSongs}
                loadingSongs={searchLoading}
                libraryError={libraryError}
                renderSongList={renderSongList}
              />
            </PageSection>
          )}

          {activeTab === "Library" && (
            <PageSection eyebrow="ALL YOUR TRACKS" title={<>The <em>collection.</em></>}>
              {renderSongList(songs)}
            </PageSection>
          )}

          {activeTab === "Liked Songs" && (
            <PageSection eyebrow="THE ONES YOU LOVE" title={<>Liked <em>forever.</em></>}>
              <div className="collection-banner liked-banner">
                <div className="collection-icon"><Heart size={32} fill="currentColor" /></div>
                <div>
                  <strong>{likedTracks.length} TRACKS</strong>
                  <span>Your personal favourites.</span>
                </div>
              </div>
              {renderSongList(likedTracks)}
            </PageSection>
          )}

          {activeTab === "Playlist" && selectedPlaylist && (
            <PageSection
              eyebrow="YOUR HANDPICKED MIX"
              title={<>{selectedPlaylist.name.split(" ")[0]} <em>{selectedPlaylist.name.split(" ").slice(1).join(" ") || "playlist"}.</em></>}
            >
              <div className="playlist-actions">
                <span>{playlistTracks.length} TRACKS</span>
                <div>
                  <button onClick={() => renamePlaylist(selectedPlaylist)}>
                    <Pencil size={14} /> RENAME
                  </button>
                  <button className="danger-button" onClick={() => deletePlaylist(selectedPlaylist)}>
                    <Trash2 size={14} /> DELETE
                  </button>
                </div>
              </div>

              {playlistTracks.length > 0 && (
                <button className="hero-button playlist-play" onClick={() => playSong(playlistTracks[0])}>
                  <Play size={15} fill="currentColor" /> PLAY THIS MIX
                </button>
              )}

              {renderSongList(playlistTracks, { onRemove: removeSongFromPlaylist })}
              <div className="add-hint">Add tracks from All Music using the + button.</div>
            </PageSection>
          )}

          {activeTab === "Queue" && (
            <PageSection
              eyebrow="YOUR LISTENING LINEUP"
              title={<>Up <em>next.</em></>}
            >
              <div className="collection-banner">
                <div className="collection-icon"><ListMusic size={32} /></div>
                <div>
                  <strong>{queuedTracks.length} TRACKS IN QUEUE</strong>
                  <span>Songs waiting to play.</span>
                </div>
              </div>

              <div className="zing-queue-top">
                <span>UP NEXT · {queuedTracks.length} SONGS</span>
                {queuedTracks.length > 0 && (
                  <button
                    className="zing-queue-clear"
                    onClick={() => {
                      if (window.confirm("Clear your entire queue?")) {
                        clearQueue();
                      }
                    }}
                  >
                    <Trash2 size={13} /> CLEAR QUEUE
                  </button>
                )}
              </div>

              {queuedTracks.length === 0 ? (
                <div className="zing-queue-empty">
                  <ListMusic size={36} />
                  <strong>Your queue is empty</strong>
                  <span>Add songs from your library using the queue button.</span>
                </div>
              ) : (
                <div className="zing-queue-list">
                  {queuedTracks.map((item, index) => (
                    <div className="zing-queue-item" key={item.queueId}>
                      <span className="song-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>

                      <CoverArt song={item.song} />

                      <div className="zing-queue-item-info">
                        <strong>{item.song.title}</strong>
                        <span>{item.song.artist}</span>
                      </div>

                      <div className="zing-queue-item-actions">
                        <button
                          type="button"
                          title="Play this song now"
                          onClick={() => playQueueSong(item)}
                        >
                          <Play size={15} fill="currentColor" />
                        </button>

                        <button
                          type="button"
                          className="remove"
                          title="Remove from queue"
                          onClick={() => removeFromQueue(item.queueId)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="add-hint">
                Add songs from All Music or Search to build your queue.
              </div>
            </PageSection>
          )}

          {activeTab === "Discover" && (
            <PageSection eyebrow="EXPLORE YOUR SOUND" title={<>Find your <em>next favourite.</em></>}>
              <div className="discover-grid">
                <button onClick={() => changeTab("Library")}>
                  <Disc3 size={28} /><strong>All tracks</strong><span>{songs.length} songs</span>
                </button>
                <button onClick={() => changeTab("Liked Songs")}>
                  <Heart size={28} /><strong>Your favourites</strong><span>{likedTracks.length} liked songs</span>
                </button>
                <button onClick={() => {
                  setMobileSidebarOpen(false);
                  setShowCreatePlaylist(true);
                }}>
                  <Plus size={28} /><strong>Build a mix</strong><span>Create a playlist</span>
                </button>
                <button onClick={() => changeTab("Queue")}>
                  <ListMusic size={28} /><strong>Up Next</strong><span>{queuedTracks.length} queued songs</span>
                </button>
              </div>
              {renderSongList(songs)}
            </PageSection>
          )}

          {activeTab === "Recently Played" && (
            <PageSection eyebrow="BACK TO THE GOOD STUFF" title={<>Recently <em>played.</em></>}>
              <p className="coming-note">Listening history will arrive in a future update.</p>
              {renderSongList(songs.slice(0, 5))}
            </PageSection>
          )}
        </div>
      </main>

      <footer
        className="player-bar"
        onTouchStart={handlePlayerTouchStart}
        onTouchEnd={event => handlePlayerTouchEnd(event, false)}
      >
        <div
          className="now-playing"
          role="button"
          tabIndex={0}
          onClick={() => setShowFullPlayer(true)}
          onKeyDown={event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setShowFullPlayer(true);
            }
          }}
          aria-label={`Open player for ${song.title}`}
        >
          <CoverArt song={song} className="player-cover" />

          <div className="now-playing-info">
            <strong>{song.title}</strong>
            <span>{song.artist}</span>
          </div>

          <button
            className={`player-heart ${likedSongs.includes(song.id) ? "is-liked" : ""}`}
            onClick={event => {
              event.stopPropagation();
              toggleLike(song);
            }}
            aria-label="Toggle like"
          >
            <Heart size={18} fill={likedSongs.includes(song.id) ? "currentColor" : "none"} />
          </button>
        </div>

        <div className="player-center">
          <div className="player-controls">
            <button className={shuffle ? "control-active" : ""} onClick={() => setShuffle(!shuffle)}>
              <Shuffle size={17} />
            </button>
            <button onClick={previousSong}>
              <SkipBack size={19} fill="currentColor" />
            </button>
            <button className="main-play" onClick={() => {
              if (!songs.length) return;
              if (!audioRequested) selectSong(currentSong);
              else setPlaying(value => !value);
            }}>
              {playing
                ? <Pause size={20} fill="currentColor" />
                : <Play size={20} fill="currentColor" />
              }
            </button>
            <button onClick={nextSong}>
              <SkipForward size={19} fill="currentColor" />
            </button>
            <button className={repeat ? "control-active" : ""} onClick={() => setRepeat(!repeat)}>
              <Repeat size={17} />
            </button>
          </div>

          <div className="progress-row">
            <span>{formatTime(currentTime)}</span>
            <input
              type="range"
              min="0"
              max={duration || 100}
              step="0.1"
              value={Math.min(currentTime, duration || 100)}
              onChange={handleSeek}
              aria-label="Song progress"
            />
            <span>{formatTime(duration)}</span>
          </div>

          {audioError && <div className="audio-error">{audioError}</div>}
        </div>

        <div className="player-extra">
          <button
            type="button"
            className={activeTab === "Queue" ? "control-active" : ""}
            onClick={() => changeTab("Queue")}
            title="Open queue"
            aria-label="Open queue"
          >
            <ListMusic size={18} />
            {queue.length > 0 && <span className="queue-count">{queue.length}</span>}
          </button>

        </div>
      </footer>

      {showFullPlayer && (
        <section
          className="full-player-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Now playing"
          onTouchStart={handlePlayerTouchStart}
          onTouchEnd={event => handlePlayerTouchEnd(event, true)}
        >
          <div className="full-player-top">
            <span>NOW PLAYING</span>
            <button type="button" className="full-player-close" onClick={() => setShowFullPlayer(false)} aria-label="Collapse player">
              <ChevronDown size={23} />
            </button>
          </div>

          <div className="full-player-art"><CoverArt song={song} /></div>

          <div className="full-player-meta">
            <div>
              <h2>{song.title}</h2>
              <p>{song.artist}</p>
            </div>
            <button
              type="button"
              className={`full-player-like ${likedSongs.includes(song.id) ? "is-liked" : ""}`}
              onClick={() => toggleLike(song)}
              aria-label="Toggle like"
            >
              <Heart size={25} fill={likedSongs.includes(song.id) ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="full-player-progress">
            <input
              type="range" min="0" max={duration || 100} step="0.1"
              value={Math.min(currentTime, duration || 100)}
              onChange={handleSeek} aria-label="Song progress"
            />
            <div className="full-player-times"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>
          </div>

          <div className="full-player-controls">
            <button className={shuffle ? "control-active" : ""} onClick={() => setShuffle(value => !value)} aria-label="Shuffle"><Shuffle size={21} /></button>
            <button onClick={previousSong} aria-label="Previous song"><SkipBack size={25} fill="currentColor" /></button>
            <button className="full-play" onClick={() => {
              if (!songs.length) return;
              if (!audioRequested) selectSong(currentSong);
              else setPlaying(value => !value);
            }} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={27} fill="currentColor" /> : <Play size={27} fill="currentColor" />}
            </button>
            <button onClick={nextSong} aria-label="Next song"><SkipForward size={25} fill="currentColor" /></button>
            <button className={repeat ? "control-active" : ""} onClick={() => setRepeat(value => !value)} aria-label="Repeat"><Repeat size={21} /></button>
          </div>

          <div className="full-player-hint">SWIPE DOWN OR TAP THE ARROW TO MINIMIZE</div>
        </section>
      )}

      {/* Add to Playlist Modal */}
      {showAddToPlaylist && songToAdd && (
        <div
          className="zing-picker-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeAddToPlaylist();
          }}
        >
          <div className="zing-picker" role="dialog" aria-modal="true" aria-labelledby="zing-picker-title">
            <button
              type="button"
              className="zing-picker-close"
              onClick={closeAddToPlaylist}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <span className="zing-picker-eyebrow">MAKE IT YOURS</span>
            <h2 id="zing-picker-title">Add to playlist</h2>
            <p className="zing-picker-subtitle">Choose a mix for this track.</p>

            <div className="zing-picker-song">
              <CoverArt song={songToAdd} />
              <div className="zing-picker-song-info">
                <strong>{songToAdd.title}</strong>
                <span>{songToAdd.artist}</span>
              </div>
            </div>

            <span className="zing-picker-label">YOUR PLAYLISTS</span>

            <div className="zing-playlist-options">
              {playlists.map(playlist => {
                const isSelected = targetPlaylistId === playlist.id;
                const containsSong = playlist.songIds.includes(songToAdd.id);

                return (
                  <button
                    type="button"
                    key={playlist.id}
                    className={`zing-playlist-option ${isSelected ? "selected" : ""}`}
                    onClick={() => {
                      setTargetPlaylistId(playlist.id);
                      setPlaylistModalMessage("");
                    }}
                  >
                    <div className="zing-playlist-option-left">
                      <ListMusic size={19} />
                      <div>
                        <span>{playlist.name}</span>
                        <small>
                          {playlist.songIds.length} {playlist.songIds.length === 1 ? "track" : "tracks"}
                          {containsSong ? " · Already added" : ""}
                        </small>
                      </div>
                    </div>

                    {isSelected && <CheckCircle2 size={19} />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="zing-picker-add"
              onClick={confirmAddToPlaylist}
              disabled={!targetPlaylist || alreadyInTargetPlaylist || !!playlistModalMessage}
            >
              {alreadyInTargetPlaylist ? (
                <>ALREADY IN PLAYLIST <Check size={17} /></>
              ) : (
                <>ADD TO PLAYLIST <Plus size={17} /></>
              )}
            </button>

            {playlistModalMessage && (
              <div className={`zing-picker-message ${alreadyInTargetPlaylist ? "error" : ""}`}>
                {alreadyInTargetPlaylist ? <X size={15} /> : <CheckCircle2 size={15} />}
                {playlistModalMessage}
              </div>
            )}

            <button
              type="button"
              className="zing-picker-create"
              onClick={() => {
                closeAddToPlaylist();
                setShowCreatePlaylist(true);
              }}
            >
              <Plus size={15} /> Create a new playlist
            </button>
          </div>
        </div>
      )}

      {showCreatePlaylist && (
        <div
          className="modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setShowCreatePlaylist(false);
            }
          }}
        >
          <form className="create-modal" onSubmit={createPlaylist}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setShowCreatePlaylist(false)}
            >
              <X size={19} />
            </button>

            <div className="modal-icon"><ListMusic size={27} /></div>
            <span className="eyebrow">MAKE IT YOURS</span>
            <h2>Create a <em>playlist.</em></h2>
            <p>Give your next favourite mix a name.</p>

            <input
              autoFocus
              maxLength={40}
              value={newPlaylistName}
              onChange={event => setNewPlaylistName(event.target.value)}
              placeholder="e.g. 2AM drives"
            />

            <button className="modal-submit" type="submit" disabled={!newPlaylistName.trim()}>
              CREATE PLAYLIST <Plus size={16} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function NavButton({ icon: Icon, label, active, onClick, count }) {
  return (
    <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>
      <Icon size={18} />
      <span>{label}</span>
      {count > 0 && <small>{count}</small>}
    </button>
  );
}

function SectionHeading({ eyebrow, title, action, onAction }) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      {action && (
        <button className="section-action" onClick={onAction}>
          {action} <span>↗</span>
        </button>
      )}
    </div>
  );
}

function PageSection({ eyebrow, title, children }) {
  return (
    <section className="page-section">
      <div className="page-title">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
      </div>
      {children}
    </section>
  );
}

function PlaylistCard({ playlist, index, count, onClick }) {
  const symbols = ["◉", "☾", "✳", "♫", "✦"];

  return (
    <button className={`playlist-card playlist-card-${index % 4}`} onClick={onClick}>
      <div className="playlist-card-art">
        <span>{symbols[index % symbols.length]}</span>
        <div className="card-play"><Play size={19} fill="currentColor" /></div>
      </div>
      <strong>{playlist.name}</strong>
      <span>{count} {count === 1 ? "track" : "tracks"}</span>
    </button>
  );
}


function SongList({
  songs: list,
  onPlay,
  likedSongs,
  onLike,
  onAdd,
  onQueue,
  onPlayNext,
  onRemove
}) {
  return (
    <div className="song-list">
      <div
        className="song-header"
        style={{
          display: "grid",
          gridTemplateColumns: "34px minmax(0, 1fr) 112px",
          alignItems: "center"
        }}
      >
        <span>#</span>
        <span>TRACK / ARTIST</span>
        <span>ACTIONS</span>
      </div>

      {list.length === 0 ? (
        <div className="empty-list">
          <Music2 size={27} />
          <span>Nothing here just yet.</span>
        </div>
      ) : (
        list.map((item, index) => (
          <div
            className="song-row"
            key={item.id}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) 112px",
              alignItems: "center"
            }}
          >
            <button
              className="song-main"
              onClick={() => onPlay(item)}
              style={{
                display: "grid",
                gridTemplateColumns: "34px minmax(0, 1fr)",
                alignItems: "center",
                minWidth: 0,
                width: "100%"
              }}
            >
              <span className="song-number">
                {String(index + 1).padStart(2, "0")}
              </span>

              <div className="song-info">
                <CoverArt song={item} className="song-cover" />
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.artist}</span>
                </div>
              </div>
            </button>

            <div className="song-actions">
              <button
                className={likedSongs.includes(item.id) ? "is-liked" : ""}
                onClick={() => onLike(item)}
                title="Like song"
              >
                <Heart
                  size={16}
                  fill={likedSongs.includes(item.id) ? "currentColor" : "none"}
                />
              </button>

              <button onClick={() => onQueue(item)} title="Add to queue">
                <ListPlus size={17} />
              </button>

              {onRemove ? (
                <button
                  onClick={() => onRemove(item)}
                  title="Remove from playlist"
                >
                  <X size={16} />
                </button>
              ) : (
                <button
                  onClick={() => onAdd(item)}
                  title="Add to playlist"
                >
                  <Plus size={17} />
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

