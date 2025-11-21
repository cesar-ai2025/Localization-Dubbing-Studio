
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Segment, VoiceOption, CustomVoice } from '../types';

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Analyzes the video/audio content to generate a transcript and translation.
 * Uses Gemini 2.5 Flash for fast multimodal analysis.
 */
export const analyzeAndTranslate = async (
  fileBase64: string,
  mimeType: string,
  targetLanguage: string
): Promise<Segment[]> => {
  
  const prompt = `
    You are a professional dubbing specialist. Analyze the audio/video content provided.
    
    Tasks:
    1. Identify distinct speakers and separate their dialogue.
    2. Transcribe the spoken audio verbatim.
    3. Translate the transcription into ${targetLanguage} naturally, preserving the tone, emotion, and context of the original speech.
    4. Provide extremely accurate start and end timestamps (in seconds) for each phrase. This is critical for lip-sync dubbing. Ensure segments do not overlap for the same speaker.
    
    Return the result strictly as a JSON array of objects fitting the schema.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: fileBase64
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              startTime: { type: Type.NUMBER, description: "Start time in seconds (float)" },
              endTime: { type: Type.NUMBER, description: "End time in seconds (float)" },
              speaker: { type: Type.STRING, description: "Name or ID of the speaker" },
              originalText: { type: Type.STRING, description: "Original transcription" },
              translatedText: { type: Type.STRING, description: "Translation in target language" }
            },
            required: ["startTime", "endTime", "speaker", "originalText", "translatedText"]
          }
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");

    const rawSegments = JSON.parse(text);
    
    // Add IDs and clean up data
    return rawSegments.map((seg: any, index: number) => ({
      ...seg,
      id: `seg-${index}-${Date.now()}`,
      isGeneratingAudio: false
    }));

  } catch (error) {
    console.error("Error in analyzeAndTranslate:", error);
    throw error;
  }
};

/**
 * Generates dubbed audio.
 * If 'voice' is a VoiceOption string, it uses standard TTS.
 * If 'voice' is a CustomVoice object, it uses multimodal mimicry.
 */
export const generateDubbedAudio = async (
  text: string,
  voice: VoiceOption | CustomVoice
): Promise<string> => {
  try {
    // Check if it's a Custom Voice (Object) or Standard Voice (String Enum)
    const isCustomVoice = typeof voice !== 'string' && 'base64Audio' in voice;

    if (isCustomVoice) {
      const customVoice = voice as CustomVoice;
      
      // Multimodal Voice Cloning / Mimicry
      // We pass the reference audio and ask the model to speak the text in that style.
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-native-audio-preview-09-2025", // Use a model capable of native audio generation
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: customVoice.mimeType,
                  data: customVoice.base64Audio
                }
              },
              { 
                text: `Please repeat the following text exactly as written. Mimic the voice, tone, and pacing of the audio clip provided in the input. Do not add any introductory or concluding remarks. Just speak the text: "${text}"` 
              }
            ]
          }
        ],
        config: {
          responseModalities: [Modality.AUDIO],
        },
      });

      const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioData) throw new Error("Failed to generate cloned audio data");
      return audioData;

    } else {
      // Standard TTS
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice as string },
            },
          },
        },
      });

      const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioData) throw new Error("Failed to generate audio data");
      return audioData;
    }

  } catch (error) {
    console.error("Error generating speech:", error);
    throw error;
  }
};
