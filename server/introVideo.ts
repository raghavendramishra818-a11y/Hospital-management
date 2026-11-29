import { GoogleGenAI } from "@google/genai";
import {
  INTRO_SCENES,
  INTRO_VOICES,
  type IntroVoiceId,
} from "../src/data/introScenes.ts";

let ttsClient: GoogleGenAI | null = null;
const narrationCache = new Map<string, string>();

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in the Settings > Secrets panel to generate AI video voiceover."
    );
  }
  if (!ttsClient) {
    ttsClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return ttsClient;
}

export function isAllowedVoice(raw: unknown): raw is IntroVoiceId {
  return INTRO_VOICES.some((v) => v.id === raw);
}

export async function generateIntroSceneAudio(params: {
  sceneId: string;
  voiceName?: IntroVoiceId;
}): Promise<{ sceneId: string; voiceName: IntroVoiceId; audioDataUrl: string; cached: boolean }> {
  const scene = INTRO_SCENES.find((s) => s.id === params.sceneId);
  if (!scene) {
    throw new Error("Unknown introductory video scene.");
  }

  const voiceName: IntroVoiceId = params.voiceName && isAllowedVoice(params.voiceName)
    ? params.voiceName
    : "Kore";

  const cacheKey = `${scene.id}:${voiceName}`;
  const existing = narrationCache.get(cacheKey);
  if (existing) {
    return {
      sceneId: scene.id,
      voiceName,
      audioDataUrl: existing,
      cached: true,
    };
  }

  const ai = getTtsClient();
  const interaction = await ai.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text: scene.narrationText,
        annotations: [
          {
            type: "speech_metadata",
            style: "Clear, warm, authoritative product walkthrough narrator",
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: "en-US",
          voice: voiceName,
        },
      ],
    },
  });

  const audio = interaction.output_audio;
  const base64Audio = audio?.data;
  const mimeType = audio?.mime_type || "audio/wav";

  if (!base64Audio) {
    throw new Error("Gemini TTS did not return an audio clip for this chapter.");
  }

  const audioDataUrl = `data:${mimeType};base64,${base64Audio}`;
  narrationCache.set(cacheKey, audioDataUrl);

  return {
    sceneId: scene.id,
    voiceName,
    audioDataUrl,
    cached: false,
  };
}
