import { useCallback, useEffect, useRef, useState } from 'react';

/** How long the speaker must pause before their words are sent. */
export const SPEECH_PAUSE_MS = 3000;
/** How long to wait for the first words before giving up. */
export const SPEECH_START_TIMEOUT_MS = 12000;
/** Fallback for browsers that never fire `end` after `stop()`. */
export const SPEECH_STOP_TIMEOUT_MS = 1500;

interface SpeechResult {
  isFinal: boolean;
  [index: number]: { transcript: string } | undefined;
}

/** The part of the Web Speech API used here; TypeScript's DOM types omit it. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface Session {
  recognition: Recognition;
  transcript: string;
  error?: string;
  timer?: number;
  stopping?: boolean;
}

export interface SpeechInputHandlers {
  /** The full transcript so far, including words still being recognised. */
  onTranscript: (text: string) => void;
  /** The finished transcript; never empty. */
  onComplete: (text: string) => void;
  onError: (message: string, error: string) => void;
}

/** Collapses spaces and rewrites "10 p.m." as "10 pm", the form the time parser reads. */
export function normalizeTranscript(text: string): string {
  return text
    .replace(/\b([ap])\.\s?m\b\.?/gi, '$1m')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speechErrorMessage(error: string): string {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return window.isSecureContext === false
        ? 'I\'m sorry, voice input only works on a secure page. Please check that the web address starts with https, then try again.'
        : "I'm sorry, microphone access is blocked. Please allow the microphone for this site in your browser's settings, then try again.";
    case 'audio-capture':
      return 'I\'m sorry, no microphone was found. Please connect one, or check your system sound settings, then try again.';
    case 'network':
      return "I'm sorry, I couldn't turn your speech into text. Please check your internet connection, or try Chrome or Edge.";
    case 'no-speech':
      return "I'm sorry, I didn't hear anything. Please select the microphone and try again.";
    case 'unsupported':
      return 'I\'m sorry, voice input is not supported in this browser. Please try Chrome or Edge, or type your request.';
    default:
      return 'I\'m sorry, voice input stopped unexpectedly. Please try again.';
  }
}

/** Speech-to-text for one utterance at a time, using the browser's recogniser. */
export function useSpeechInput(handlers: SpeechInputHandlers) {
  const [listening, setListening] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  /** Detaches the session, so late events from it are ignored. */
  const release = useCallback((session: Session) => {
    window.clearTimeout(session.timer);
    session.recognition.onresult = null;
    session.recognition.onerror = null;
    session.recognition.onend = null;
    sessionRef.current = null;
    setListening(false);
  }, []);

  const finish = useCallback((session: Session) => {
    if (sessionRef.current !== session) return;
    release(session);
    const { transcript, error } = session;
    if (transcript && (!error || error === 'no-speech')) handlersRef.current.onComplete(transcript);
    else handlersRef.current.onError(speechErrorMessage(error ?? 'no-speech'), error ?? 'no-speech');
  }, [release]);

  const stopSession = useCallback((session: Session) => {
    if (sessionRef.current !== session || session.stopping) return;
    session.stopping = true;
    // The browser delivers its last words between stop() and `end`, so finish there.
    window.clearTimeout(session.timer);
    session.timer = window.setTimeout(() => {
      try { session.recognition.abort(); } catch { /* already stopped */ }
      finish(session);
    }, SPEECH_STOP_TIMEOUT_MS);
    try { session.recognition.stop(); } catch { finish(session); }
  }, [finish]);

  const stop = useCallback(() => {
    if (sessionRef.current) stopSession(sessionRef.current);
  }, [stopSession]);

  /** Stops listening and discards whatever was heard. */
  const cancel = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    release(session);
    try { session.recognition.abort(); } catch { /* already stopped */ }
  }, [release]);

  const start = useCallback(() => {
    if (sessionRef.current) return;
    const speechWindow = window as unknown as Partial<
      Record<'SpeechRecognition' | 'webkitSpeechRecognition', new () => Recognition>
    >;
    const RecognitionClass = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!RecognitionClass) {
      handlersRef.current.onError(speechErrorMessage('unsupported'), 'unsupported');
      return;
    }

    const recognition = new RecognitionClass();
    const session: Session = { recognition, transcript: '' };
    const stopAfter = (delay: number) => {
      window.clearTimeout(session.timer);
      session.timer = window.setTimeout(() => stopSession(session), delay);
    };

    // Requests are parsed as English, so keep the user's own English accent if they have one.
    recognition.lang = /^en\b/i.test(navigator.language ?? '') ? navigator.language : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      // Rebuild from every result: some browsers resend earlier ones.
      session.transcript = normalizeTranscript(
        Array.from(event.results, (result) => result[0]?.transcript ?? '').join(' '),
      );
      if (session.transcript) handlersRef.current.onTranscript(session.transcript);
      if (!session.stopping) stopAfter(SPEECH_PAUSE_MS);
    };
    recognition.onerror = (event) => { session.error = event.error; };
    recognition.onend = () => finish(session);

    sessionRef.current = session;
    setListening(true);
    try {
      recognition.start();
      stopAfter(SPEECH_START_TIMEOUT_MS);
    } catch {
      session.error = 'start-failed';
      finish(session);
    }
  }, [finish, stopSession]);

  useEffect(() => cancel, [cancel]);

  return { listening, start, stop, cancel };
}
