import { useCallback, useEffect, useRef, useState } from 'react';

export interface VoiceAgent {
  name: string;
  /** Preferred voices, best first. The first match installed in the browser is used. */
  voices: RegExp[];
  pitch: number;
}

export const VOICE_AGENTS: VoiceAgent[] = [
  {
    name: 'Ananya',
    voices: [/neerja.*natural/i, /(ava|jenny|sonia).*natural/i, /google uk english female/i, /heera|veena|samantha|zira/i],
    pitch: 1,
  },
  {
    name: 'Aarav',
    voices: [/prabhat.*natural/i, /(andrew|guy|ryan).*natural/i, /google uk english male/i, /ravi|rishi|daniel|david|mark/i],
    pitch: 0.95,
  },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MAX_SPOKEN_ITEMS = 5;
/** Long enough to flow, short enough that browsers do not go silent partway through. */
const MAX_UTTERANCE_LENGTH = 180;

export function pickVoice(agent: VoiceAgent, voices: SpeechSynthesisVoice[], localOnly = false): SpeechSynthesisVoice | undefined {
  const usable = voices.filter((voice) => /^en\b/i.test(voice.lang) && (!localOnly || voice.localService));
  for (const pattern of agent.voices) {
    const match = usable.find((voice) => pattern.test(voice.name));
    if (match) return match;
  }
  return usable.find((voice) => /^en[-_]IN/i.test(voice.lang)) ?? usable[0];
}

export function isNaturalVoice(voice: SpeechSynthesisVoice | undefined): boolean {
  return /natural|premium|enhanced/i.test(voice?.name ?? '');
}

function spokenTime(hour: number, minute: string): string {
  return `${hour % 12 || 12}${minute === '00' ? '' : `:${minute}`} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Turns an on-screen reply into sentences that sound natural when read aloud. */
export function toSpokenParts(text: string): string[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const isItem = (line: string) => /^\d+\.\s/.test(line);
  const itemCount = lines.filter(isItem).length;
  const parts: string[] = [];
  let spokenItems = 0;

  for (const line of lines) {
    if (isItem(line)) {
      spokenItems += 1;
      if (spokenItems === MAX_SPOKEN_ITEMS + 1) parts.push(`And ${itemCount - MAX_SPOKEN_ITEMS} more on the screen.`);
      if (spokenItems > MAX_SPOKEN_ITEMS) continue;
    }
    const spoken = line
      .replace(/^-\s+/, '')
      .replace(/^(\d+)\.\s+/, '$1, ')
      .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (whole, _year, month, day) =>
        MONTHS[Number(month) - 1] ? `${Number(day)} ${MONTHS[Number(month) - 1]}` : whole)
      .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]m)/gi, (_whole, hour, minute) => spokenTime(Number(hour), minute))
      .replace(/\be\.g\.\s*/gi, 'for example ')
      .replace(/ \[(low|medium|high)\]/g, ', $1 priority')
      .replace(/["“”]/g, '')
      .replace(/\s+[—|-]\s+/g, ', ')
      .replace(/\s+/g, ' ');
    for (const sentence of spoken.split(/(?<=[.!?])\s+/)) {
      if (sentence) parts.push(/[.!?:]$/.test(sentence) ? sentence : `${sentence}.`);
    }
  }
  return parts;
}

/** Joins sentences, because a separate utterance for each one sounds choppy. */
export function joinSentences(sentences: string[]): string[] {
  const joined: string[] = [];
  for (const sentence of sentences) {
    const last = joined[joined.length - 1];
    if (last !== undefined && last.length + sentence.length < MAX_UTTERANCE_LENGTH) joined[joined.length - 1] = `${last} ${sentence}`;
    else joined.push(sentence);
  }
  return joined;
}

/** Reads replies aloud in an agent's voice. */
export function useAgentVoice() {
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  // Identifies the current reply; events from an older one are ignored.
  const runRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  // Browsers can drop an utterance's events if nothing else refers to it.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  const cancel = useCallback(() => {
    runRef.current += 1;
    window.clearTimeout(timerRef.current);
    utteranceRef.current = null;
    const synth = window.speechSynthesis;
    // Chrome can drop speech queued right after a needless cancel().
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    setSpeaking(false);
  }, []);

  /** Speaks `text`, then calls `onDone` unless it was cancelled first. */
  const speak = useCallback((text: string, agent: VoiceAgent, onDone: () => void) => {
    cancel();
    const synth = window.speechSynthesis;
    if (!synth) { onDone(); return; }
    const run = runRef.current;
    const parts = joinSentences(toSpokenParts(text));
    setSpeaking(true);

    const sayPart = (index: number, localOnly: boolean) => {
      if (runRef.current !== run) return;
      if (index >= parts.length) {
        utteranceRef.current = null;
        setSpeaking(false);
        onDone();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(parts[index]);
      const voice = pickVoice(agent, synth.getVoices(), localOnly);
      if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
      utterance.pitch = agent.pitch;
      utteranceRef.current = utterance;

      let settled = false;
      const settle = (next: () => void) => {
        if (settled || runRef.current !== run) return;
        settled = true;
        window.clearTimeout(timerRef.current);
        next();
      };
      utterance.onend = () => settle(() => sayPart(index + 1, localOnly));
      // Online voices fail without a connection, so repeat the piece with a built-in one.
      utterance.onerror = () => settle(() => sayPart(localOnly ? index + 1 : index, true));
      // Move on if the browser never reports the end.
      timerRef.current = window.setTimeout(
        () => settle(() => { synth.cancel(); sayPart(index + 1, localOnly); }),
        15000 + parts[index].length * 150,
      );
      synth.speak(utterance);
    };
    sayPart(0, false);
  }, [cancel]);

  useEffect(() => cancel, [cancel]);

  const hasNaturalVoices = VOICE_AGENTS.every((agent) => isNaturalVoice(pickVoice(agent, voices)));
  return { speaking, hasNaturalVoices, speak, cancel };
}
