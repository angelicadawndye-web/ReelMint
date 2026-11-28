import { GoogleGenAI, Type } from '@google/genai';
import type {
  DramaEpisode,
  DramaSeries,
  DramaTrope,
  VoicePersona,
} from '../src/types/drama.ts';
import { POSTER_GALLERY } from '../src/data/seedDramas.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets to generate AI drama scripts and voiceovers.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GenerateDramaInput {
  premise: string;
  trope: DramaTrope;
  tone: string;
  episodePriceCents: number;
}

interface GeneratedEpisodePayload {
  episodeNumber: number;
  title: string;
  hookLine: string;
  cliffhanger: string;
  sceneVisual: string;
  lines: Array<{
    speaker: string;
    style: string;
    line: string;
    cameraCue: string;
    durationSec: number;
  }>;
}

interface GeneratedSeriesPayload {
  title: string;
  logline: string;
  leadOneName: string;
  leadTwoName: string;
  episodes: GeneratedEpisodePayload[];
}

const VOICE_PAIRINGS: Record<DramaTrope, [VoicePersona, VoicePersona]> = {
  'Secret Billionaire': ['Kore', 'Fenrir'],
  'CEO Contract Marriage': ['Zephyr', 'Charon'],
  'Heirloom Betrayal': ['Kore', 'Puck'],
  'Second-Chance Rivalry': ['Zephyr', 'Fenrir'],
  'Penthouse Thriller': ['Kore', 'Charon'],
};

export async function generateViralDramaScript(
  input: GenerateDramaInput,
): Promise<DramaSeries> {
  const ai = getAiClient();
  const [leadOneVoice, leadTwoVoice] =
    VOICE_PAIRINGS[input.trope] ?? (['Kore', 'Fenrir'] as [VoicePersona, VoicePersona]);

  const prompt = [
    `Create a viral 9:16 vertical short-drama mini-series designed for high episode-unlock conversion.`,
    `Premise: ${input.premise}`,
    `Trope: ${input.trope}`,
    `Tone: ${input.tone}`,
    `Requirements:`,
    `- Exactly 4 fast-paced episodes (60-90 second micro-drama pacing).`,
    `- Episode 1 is the free viral hook; Episodes 2, 3, and 4 end on sharp cliffhangers that motivate paid unlocks.`,
    `- Use exactly 2 recurring lead characters (leadOneName and leadTwoName) across all dialogue lines.`,
    `- Each episode should have 3 punchy, dramatic dialogue lines with camera cues and natural vocal cues like <breath> or <gasp> where appropriate.`,
    `- Keep titles vivid and concise (2 to 5 words).`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an executive showrunner for viral 9:16 vertical short-drama platforms. Return crisp, emotionally charged, high-retention dialogue strictly matching the JSON schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          logline: { type: Type.STRING },
          leadOneName: { type: Type.STRING },
          leadTwoName: { type: Type.STRING },
          episodes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                episodeNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                hookLine: { type: Type.STRING },
                cliffhanger: { type: Type.STRING },
                sceneVisual: { type: Type.STRING },
                lines: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speaker: { type: Type.STRING },
                      style: { type: Type.STRING },
                      line: { type: Type.STRING },
                      cameraCue: { type: Type.STRING },
                      durationSec: { type: Type.INTEGER },
                    },
                    required: ['speaker', 'style', 'line', 'cameraCue', 'durationSec'],
                  },
                },
              },
              required: [
                'episodeNumber',
                'title',
                'hookLine',
                'cliffhanger',
                'sceneVisual',
                'lines',
              ],
            },
          },
        },
        required: ['title', 'logline', 'leadOneName', 'leadTwoName', 'episodes'],
      },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('Gemini returned an empty drama script response.');
  }

  const parsed = JSON.parse(rawJson) as GeneratedSeriesPayload;
  const seriesId = `series-${Date.now()}`;
  const posterIndex = Math.floor(Math.random() * POSTER_GALLERY.length);

  const episodes: DramaEpisode[] = (parsed.episodes ?? []).slice(0, 4).map((ep, idx) => {
    const epNum = ep.episodeNumber || idx + 1;
    const epId = `ep-${seriesId}-${epNum}`;
    return {
      id: epId,
      episodeNumber: epNum,
      title: ep.title || `Episode ${epNum}`,
      hookLine: ep.hookLine || '',
      cliffhanger: ep.cliffhanger || '',
      sceneVisual: ep.sceneVisual || 'Vertical 9:16 dramatic close-up scene.',
      unlocked: epNum === 1,
      unlockCount: 0,
      views: epNum === 1 ? 1200 : 0,
      lines: (ep.lines ?? []).map((ln, lineIdx) => {
        const isFirstLead =
          ln.speaker.trim().toLowerCase() ===
          parsed.leadOneName.trim().toLowerCase();
        return {
          id: `${epId}-line-${lineIdx + 1}`,
          speaker: ln.speaker,
          voiceName: isFirstLead ? leadOneVoice : leadTwoVoice,
          style: ln.style || 'Intense dramatic delivery',
          line: ln.line,
          cameraCue: ln.cameraCue || 'Tight close-up framing',
          durationSec: Math.min(8, Math.max(3, Number(ln.durationSec) || 5)),
        };
      }),
    };
  });

  return {
    id: seriesId,
    title: parsed.title,
    logline: parsed.logline,
    trope: input.trope,
    tone: input.tone,
    posterUrl: POSTER_GALLERY[posterIndex],
    createdAt: new Date().toISOString(),
    episodePriceCents: input.episodePriceCents,
    freeEpisodesCount: 1,
    views: 1200,
    grossRevenueCents: 0,
    creatorNetCents: 0,
    status: 'Published',
    leadOneName: parsed.leadOneName,
    leadOneVoice,
    leadTwoName: parsed.leadTwoName,
    leadTwoVoice,
    episodes,
  };
}

export async function synthesizeEpisodeVoiceover(
  series: DramaSeries,
  episode: DramaEpisode,
): Promise<string> {
  const ai = getAiClient();

  const speakerA = series.leadOneName;
  const speakerB = series.leadTwoName;

  const parts = episode.lines.map((ln) => {
    const mappedSpeaker =
      ln.speaker.trim().toLowerCase() === speakerA.trim().toLowerCase()
        ? speakerA
        : speakerB;
    return {
      text: `${mappedSpeaker}: ${ln.line}`,
      speechMetadata: {
        speaker: mappedSpeaker,
        style: ln.style,
      },
    };
  });

  if (parts.length === 0) {
    throw new Error('This episode has no dialogue lines to synthesize.');
  }

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-tts',
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            {
              speaker: speakerA,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: series.leadOneVoice || 'Kore' },
              },
            },
            {
              speaker: speakerB,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: series.leadTwoVoice || 'Fenrir' },
              },
            },
          ],
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Gemini TTS did not return audio data for this episode.');
  }
  return base64Audio;
}
