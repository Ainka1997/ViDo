import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEECH_PAUSE_MS, SPEECH_START_TIMEOUT_MS, SPEECH_STOP_TIMEOUT_MS } from '../useSpeechInput';
import { ConverseView } from './ConverseView';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));

class FakeRecognition {
  static latest: FakeRecognition;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() { FakeRecognition.latest = this; }
  hear(...results: [text: string, isFinal: boolean][]) {
    act(() => this.onresult?.({
      resultIndex: results.length - 1,
      results: results.map(([transcript, isFinal]) => ({ isFinal, 0: { transcript } })),
    }));
  }
  fail(error: string) { act(() => { this.onerror?.({ error }); this.onend?.(); }); }
  end() { act(() => this.onend?.()); }
}

const synth = { speak: vi.fn(), cancel: vi.fn(), speaking: false, pending: false };
const onCreateTask = vi.fn().mockResolvedValue(undefined);
const mic = () => screen.getByRole('button', { name: /voice input/i });
const box = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const startListening = () => { fireEvent.click(mic()); return FakeRecognition.latest; };
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('Converse voice mode', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn() as never;
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const open = () => render(<ConverseView tasks={[]} onCreateTask={onCreateTask} isPreview />);

  it('shows words while they are spoken and sends them after a pause', () => {
    open();
    const rec = startListening();
    rec.hear(['what tasks', false]);
    expect(box().value).toBe('what tasks');
    rec.hear(['what tasks are overdue', true]);
    wait(SPEECH_PAUSE_MS);
    expect(rec.stop).toHaveBeenCalledOnce();
    rec.end();
    expect(screen.getByText('what tasks are overdue')).toBeInTheDocument();
    expect(box().value).toBe('');
    expect(mic()).toHaveAccessibleName('Start voice input');
  });

  it('shows clearly that it is listening, and only while it is', () => {
    open();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    const rec = startListening();
    expect(screen.getByRole('status')).toHaveTextContent('Listening');
    expect(screen.getByTestId('listening-bars')).toBeInTheDocument();
    rec.hear(['show overdue tasks', true]);
    rec.end();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByTestId('listening-bars')).not.toBeInTheDocument();
  });

  it('keeps words that arrive after a manual stop, and sends them once', () => {
    open();
    const rec = startListening();
    rec.hear(['show my', false]);
    fireEvent.click(mic());
    rec.hear(['show my today tasks', true]);
    rec.end();
    wait(SPEECH_START_TIMEOUT_MS);
    expect(screen.getAllByText('show my today tasks')).toHaveLength(1);
  });

  it('sends unfinished words when the browser never reports the end', () => {
    open();
    const rec = startListening();
    rec.hear(['show overdue tasks', false]);
    fireEvent.click(mic());
    wait(SPEECH_STOP_TIMEOUT_MS);
    expect(screen.getByText('show overdue tasks')).toBeInTheDocument();
  });

  it.each([
    ['not-allowed', /microphone access is blocked/i],
    ['audio-capture', /no microphone was found/i],
    ['network', /couldn't reach its speech recognition service/i],
    ['no-speech', /didn't hear anything/i],
  ])('explains a %s error and lets the user retry', (error, message) => {
    open();
    startListening().fail(error);
    expect(screen.getByText(message)).toBeInTheDocument();
    const first = FakeRecognition.latest;
    startListening();
    expect(FakeRecognition.latest).not.toBe(first);
    expect(mic()).toHaveAccessibleName('Stop voice input');
  });

  it('says so when the browser has no speech recognition', () => {
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    open();
    fireEvent.click(mic());
    expect(screen.getByText(/not supported in this browser/i)).toBeInTheDocument();
  });

  it('books a spoken evening time as evening', async () => {
    open();
    const rec = startListening();
    rec.hear(['Book a task to submit report tomorrow at 10:00 p.m.', true]);
    rec.end();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirm' })); });
    expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'submit report', dueTime: '22:00' }));
  });

  it('adds speech to typed text, and stops listening when the user types', () => {
    open();
    fireEvent.change(box(), { target: { value: 'show' } });
    const rec = startListening();
    rec.hear(['overdue tasks', false]);
    expect(box().value).toBe('show overdue tasks');
    fireEvent.change(box(), { target: { value: 'show overdue' } });
    expect(rec.abort).toHaveBeenCalled();
    rec.hear(['late words', true]);
    expect(box().value).toBe('show overdue');
  });

  it('reads replies aloud once voice replies are on, and goes quiet when off', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Enable voice replies' }));
    expect(synth.speak).toHaveBeenCalledTimes(1);
    const rec = startListening();
    rec.hear(['what tasks are overdue', true]);
    rec.end();
    expect(synth.speak).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Disable voice replies' }));
    expect(synth.cancel).toHaveBeenCalled();
  });
});
