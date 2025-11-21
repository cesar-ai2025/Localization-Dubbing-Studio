
export interface Segment {
  id: string;
  startTime: number; // in seconds
  endTime: number; // in seconds
  speaker: string;
  originalText: string;
  translatedText: string;
  audioData?: string; // base64 encoded audio
  isGeneratingAudio?: boolean;
}

export interface ProjectFile {
  name: string;
  type: 'video' | 'audio';
  url: string;
  data: string; // Base64 data for API
  mimeType: string;
}

export interface CustomVoice {
  id: string;
  name: string;
  base64Audio: string;
  mimeType: string;
}

export enum SupportedLanguage {
  English = 'English',
  Spanish = 'Spanish',
  French = 'French',
  German = 'German',
  Italian = 'Italian',
  Portuguese = 'Portuguese',
  Dutch = 'Dutch',
  Japanese = 'Japanese',
  Korean = 'Korean',
  Chinese = 'Chinese',
  Russian = 'Russian',
  Hindi = 'Hindi',
  Arabic = 'Arabic',
  Turkish = 'Turkish',
  Polish = 'Polish',
  Swedish = 'Swedish',
  Norwegian = 'Norwegian',
  Danish = 'Danish',
  Finnish = 'Finnish',
  Greek = 'Greek',
  Czech = 'Czech',
  Hungarian = 'Hungarian',
  Romanian = 'Romanian',
  Thai = 'Thai',
  Vietnamese = 'Vietnamese',
  Indonesian = 'Indonesian',
  Ukrainian = 'Ukrainian',
  Hebrew = 'Hebrew',
  Malay = 'Malay'
}

export enum VoiceOption {
  Kore = 'Kore',
  Puck = 'Puck',
  Charon = 'Charon',
  Fenrir = 'Fenrir',
  Zephyr = 'Zephyr'
}

export enum ExportResolution {
  Source = 'Source',
  HD = 'HD (720p)',
  FHD = 'Full HD (1080p)',
  UHD = '4K (2160p)'
}

export enum ExportQuality {
  Draft = 'Draft',
  Standard = 'Standard',
  High = 'High'
}
