import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  INTRO_SCENES,
  INTRO_VOICES,
  type IntroVoiceId,
} from "../data/introScenes";
import { renderIntroVideoFrame } from "./introCanvasRenderer";

interface IntroVideoModalProps {
  open: boolean;
  onClose: () => void;
}

export function IntroVideoModal({ open, onClose }: IntroVideoModalProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [visualOnlyMode, setVisualOnlyMode] = useState(false);
  const [progress, setProgress] = useState(0);
  const [voice, setVoice] = useState<IntroVoiceId>("Kore");
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [muted, setMuted] = useState(false);

  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const exportCancelRef = useRef(false);
  const playSessionRef = useRef(0);

  const currentScene = INTRO_SCENES[sceneIndex];

  const fetchNarration = useCallback(
    async (targetSceneId: string, targetVoice: IntroVoiceId): Promise<string> => {
      const cacheKey = `${targetSceneId}:${targetVoice}`;
      const cached = audioCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const res = await fetch("/api/intro/narrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sceneId: targetSceneId, voiceName: targetVoice }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        audioDataUrl?: string;
        error?: string;
      };

      if (!res.ok || !body.audioDataUrl) {
        throw new Error(body.error || "Unable to generate AI voiceover.");
      }

      audioCacheRef.current.set(cacheKey, body.audioDataUrl);
      return body.audioDataUrl;
    },
    []
  );

  const stopPlayback = useCallback(() => {
    playSessionRef.current += 1;
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
    }
  }, []);

  const startScene = useCallback(
    async (index: number, autoAdvance = true) => {
      const target = INTRO_SCENES[index];
      if (!target) return;

      const sessionToken = ++playSessionRef.current;
      setSceneIndex(index);
      setProgress(0);
      setAudioError(null);
      setAudioLoading(true);
      setIsPlaying(true);

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onended = null;
      }

      try {
        const audioDataUrl = await fetchNarration(target.id, voice);
        if (playSessionRef.current !== sessionToken) return;

        // Pre-fetch next chapter in background for seamless chapter transitions
        const nextScene = INTRO_SCENES[index + 1];
        if (nextScene) {
          void fetchNarration(nextScene.id, voice).catch(() => undefined);
        }

        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = audioDataUrl;
        audio.playbackRate = speed;
        audio.muted = muted;

        audio.onended = () => {
          if (playSessionRef.current !== sessionToken) return;
          setProgress(1);
          if (autoAdvance && index + 1 < INTRO_SCENES.length) {
            void startScene(index + 1, true);
          } else {
            setIsPlaying(false);
          }
        };

        setAudioLoading(false);
        await audio.play();
      } catch (err) {
        if (playSessionRef.current !== sessionToken) return;
        setAudioLoading(false);
        setIsPlaying(false);
        setAudioError(
          err instanceof Error
            ? err.message
            : "Gemini AI voiceover unavailable right now."
        );
      }
    },
    [fetchNarration, muted, speed, voice]
  );

  // Sync mute & playback rate to active audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
      audioRef.current.playbackRate = speed;
    }
  }, [muted, speed]);

  // Cleanup when modal closes
  useEffect(() => {
    if (!open) {
      exportCancelRef.current = true;
      stopPlayback();
    }
  }, [open, stopPlayback]);

  // Continuous 1280x720 canvas render loop (supports both Gemini audio sync and explicit visual-only timed playback)
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.25, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          let activeProgress = progress;
          const audio = audioRef.current;
          if (
            !exporting &&
            isPlaying &&
            !visualOnlyMode &&
            audio &&
            !audio.paused &&
            Number.isFinite(audio.duration) &&
            audio.duration > 0
          ) {
            activeProgress = Math.min(1, audio.currentTime / audio.duration);
            setProgress(activeProgress);
          } else if (!exporting && isPlaying && visualOnlyMode) {
            const dur = Math.max(6, INTRO_SCENES[sceneIndex].estimatedSeconds);
            const nextP = Math.min(1, progress + (dtSec * speed) / dur);
            activeProgress = nextP;
            if (nextP >= 1) {
              if (sceneIndex + 1 < INTRO_SCENES.length) {
                setSceneIndex((prev) => prev + 1);
                setProgress(0);
              } else {
                setIsPlaying(false);
                setProgress(1);
              }
            } else {
              setProgress(nextP);
            }
          }
          renderIntroVideoFrame(
            ctx,
            INTRO_SCENES[sceneIndex],
            sceneIndex,
            INTRO_SCENES.length,
            activeProgress,
            now
          );
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [exporting, isPlaying, open, progress, sceneIndex, speed, visualOnlyMode]);

  const handleTogglePlay = () => {
    if (exporting) return;
    if (isPlaying) {
      playSessionRef.current += 1;
      setIsPlaying(false);
      audioRef.current?.pause();
      return;
    }

    if (visualOnlyMode) {
      if (progress >= 1) setProgress(0);
      setIsPlaying(true);
      return;
    }

    const audio = audioRef.current;
    const expectedSrc = audioCacheRef.current.get(`${currentScene.id}:${voice}`);
    if (audio && expectedSrc && audio.src === expectedSrc && progress > 0 && progress < 0.99) {
      const sessionToken = ++playSessionRef.current;
      setIsPlaying(true);
      audio.onended = () => {
        if (playSessionRef.current !== sessionToken) return;
        setProgress(1);
        if (sceneIndex + 1 < INTRO_SCENES.length) {
          void startScene(sceneIndex + 1, true);
        } else {
          setIsPlaying(false);
        }
      };
      void audio.play().catch(() => {
        void startScene(sceneIndex, true);
      });
    } else {
      void startScene(sceneIndex, true);
    }
  };

  const handleStartVisualCaptionsOnly = () => {
    stopPlayback();
    setVisualOnlyMode(true);
    setProgress(0);
    setIsPlaying(true);
  };

  const handleExportVideo = async () => {
    if (exporting) return;
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") {
      setAudioError("Your browser does not support WebM video export.");
      return;
    }

    stopPlayback();
    exportCancelRef.current = false;
    setExporting(true);
    setAudioError(null);

    let audioCtx: AudioContext | null = null;
    try {
      // 1. Pre-fetch all Gemini AI voiceover clips
      const audioBuffers: AudioBuffer[] = [];
      audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }

      for (let i = 0; i < INTRO_SCENES.length; i += 1) {
        if (exportCancelRef.current) throw new Error("Export cancelled.");
        const sc = INTRO_SCENES[i];
        setExportStatus(`Generating AI voiceover (${i + 1}/${INTRO_SCENES.length})...`);
        const dataUrl = await fetchNarration(sc.id, voice);
        const res = await fetch(dataUrl);
        const arrayBuf = await res.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrayBuf);
        audioBuffers.push(decoded);
      }

      if (exportCancelRef.current) throw new Error("Export cancelled.");

      // 2. Capture 30fps canvas stream + AudioContext destination
      const videoStream = canvas.captureStream(30);
      const audioDest = audioCtx.createMediaStreamDestination();
      const combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks(),
      ]);

      const preferredMime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : "video/webm";

      const recorder = new MediaRecorder(combinedStream, { mimeType: preferredMime });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: "video/webm" }));
        };
      });

      recorder.start(250);

      // 3. Render every scene sequentially in real time with its AI voiceover
      for (let i = 0; i < INTRO_SCENES.length; i += 1) {
        if (exportCancelRef.current) break;
        const sc = INTRO_SCENES[i];
        const buffer = audioBuffers[i];
        setSceneIndex(i);
        setProgress(0);
        setExportStatus(`Recording 720p AI Video · Chapter ${i + 1}/${INTRO_SCENES.length}...`);

        await new Promise<void>((resolve) => {
          const source = audioCtx!.createBufferSource();
          source.buffer = buffer;
          source.connect(audioDest);

          const startTime = performance.now();
          const durationMs = Math.max(1500, buffer.duration * 1000);
          let finished = false;

          const finishScene = () => {
            if (finished) return;
            finished = true;
            try {
              source.stop();
            } catch {
              // ignore already stopped
            }
            resolve();
          };

          source.onended = finishScene;
          source.start();

          const stepRender = () => {
            if (finished || exportCancelRef.current) {
              finishScene();
              return;
            }
            const elapsed = performance.now() - startTime;
            const p = Math.min(1, elapsed / durationMs);
            setProgress(p);
            const ctx = canvas.getContext("2d");
            if (ctx) {
              renderIntroVideoFrame(ctx, sc, i, INTRO_SCENES.length, p, performance.now());
            }
            if (p < 1) {
              window.requestAnimationFrame(stepRender);
            } else {
              window.setTimeout(finishScene, 120);
            }
          };

          window.requestAnimationFrame(stepRender);
        });
      }

      recorder.stop();
      const videoBlob = await recordingDone;

      if (!exportCancelRef.current) {
        const downloadUrl = URL.createObjectURL(videoBlob);
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = "carepoint-hms-intro-ai-video.webm";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
        setExportStatus("Video downloaded (carepoint-hms-intro-ai-video.webm).");
      } else {
        setExportStatus(null);
      }
    } catch (err) {
      if (!exportCancelRef.current) {
        setAudioError(
          err instanceof Error ? err.message : "Failed to render downloadable video."
        );
      }
      setExportStatus(null);
    } finally {
      if (audioCtx) {
        await audioCtx.close().catch(() => undefined);
      }
      setExporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="CarePoint HMS Introductory AI Video"
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-[11px] font-medium text-teal-700">
              AI Product Walkthrough · Gemini Voiceover + 720p Storyboard
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              CarePoint HMS — Introductory AI Video
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Voice</span>
              <select
                value={voice}
                disabled={exporting}
                onChange={(e) => {
                  stopPlayback();
                  setVisualOnlyMode(false);
                  setAudioError(null);
                  setVoice(e.target.value as IntroVoiceId);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {INTRO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            {exporting ? (
              <button
                type="button"
                onClick={() => {
                  exportCancelRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                Cancel Export
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleExportVideo()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-teal-700" />
                <span>Download Video (.webm)</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Close introductory video"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Video Stage */}
          <div className="flex flex-col justify-between bg-slate-950 p-4 lg:col-span-8">
            <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="aspect-video w-full block"
              />

              {audioLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55">
                  <div className="flex items-center gap-2.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
                    <span>Generating Gemini AI voiceover for Chapter {currentScene.chapter}...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Playback Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-900 px-4 py-2.5 text-xs text-slate-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exporting || sceneIndex === 0}
                  onClick={() => {
                    const prevIdx = Math.max(0, sceneIndex - 1);
                    if (visualOnlyMode) {
                      setSceneIndex(prevIdx);
                      setProgress(0);
                    } else {
                      void startScene(prevIdx, isPlaying);
                    }
                  }}
                  aria-label="Previous chapter"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Play Chapter {currentScene.chapter}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={exporting || sceneIndex === INTRO_SCENES.length - 1}
                  onClick={() => {
                    const nextIdx = Math.min(INTRO_SCENES.length - 1, sceneIndex + 1);
                    if (visualOnlyMode) {
                      setSceneIndex(nextIdx);
                      setProgress(0);
                    } else {
                      void startScene(nextIdx, isPlaying);
                    }
                  }}
                  aria-label="Next chapter"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 rounded-md bg-slate-800 p-0.5">
                  {([1, 1.25, 1.5] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setSpeed(rate)}
                      className={`rounded px-2 py-0.5 font-mono-tabular text-[11px] ${
                        speed === rate
                          ? "bg-teal-600 text-white"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute audio" : "Mute audio"}
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {(audioError || exportStatus) && (
              <div className="mt-2.5 space-y-2">
                {exportStatus && (
                  <div className="rounded-lg border border-teal-700/60 bg-teal-950/60 px-3.5 py-2 text-xs text-teal-200">
                    {exportStatus}
                  </div>
                )}
                {audioError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-700/60 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200"
                  >
                    <span className="flex-1 min-w-[220px]">{audioError}</span>
                    {!visualOnlyMode && (
                      <button
                        type="button"
                        onClick={handleStartVisualCaptionsOnly}
                        className="rounded-md border border-red-400/50 bg-red-900/60 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-800/70 whitespace-nowrap"
                      >
                        Play Visual Captions Only
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chapter Playlist Sidebar */}
          <aside className="flex flex-col border-t border-slate-200 bg-slate-50 lg:col-span-4 lg:border-l lg:border-t-0">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <p className="text-xs font-semibold text-slate-900">
                Walkthrough Chapters ({INTRO_SCENES.length})
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Click any chapter to jump directly with AI voiceover.
              </p>
            </div>

            <div className="flex-1 divide-y divide-slate-200/80 overflow-y-auto">
              {INTRO_SCENES.map((scene, idx) => {
                const active = idx === sceneIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    disabled={exporting}
                    onClick={() => {
                      if (visualOnlyMode) {
                        setSceneIndex(idx);
                        setProgress(0);
                        setIsPlaying(true);
                      } else {
                        void startScene(idx, true);
                      }
                    }}
                    className={`w-full px-5 py-3.5 text-left transition-colors ${
                      active ? "bg-white" : "hover:bg-slate-100/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold ${
                          active ? "text-teal-700" : "text-slate-500"
                        }`}
                      >
                        CHAPTER {scene.chapter}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        ~{scene.estimatedSeconds}s
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-xs font-semibold ${
                        active ? "text-slate-900" : "text-slate-700"
                      }`}
                    >
                      {scene.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      {scene.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
