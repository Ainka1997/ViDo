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

interface Utterance { text: string; voice?: { name: string }; onend?: () => void; onerror?: () => void }
const voiceNamed = (name: string, lang: string, localService = false) => ({ name, lang, localService });
const EDGE_VOICES = [
  voiceNamed('Microsoft David - English (United States)', 'en-US', true),
  voiceNamed('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'),
  voiceNamed('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN'),
];
const synth = { speak: vi.fn<(utterance: Utterance) => void>(), cancel: vi.fn(), getVoices: vi.fn(() => EDGE_VOICES), speaking: false, pending: false };
/** Lets the agent finish everything it has queued, and returns what it said. */
const finishSpeaking = () => {
  const said: string[] = [];
  for (let last: Utterance | undefined; ;) {
    const next = synth.speak.mock.lastCall?.[0];
    if (!next || next === last) return said;
    last = next;
    said.push(next.text);
    act(() => next.onend?.());
  }
};
const talkTo = (name: string) => fireEvent.click(screen.getByRole('button', { name: `Voice chat with ${name}` }));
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
    ['network', /couldn't turn your speech into text/i],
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

  it('does not read replies aloud outside a voice chat', () => {
    open();
    expect(screen.queryByText(/voice (on|off)/i)).not.toBeInTheDocument();
    const rec = startListening();
    rec.hear(['what tasks are overdue', true]);
    rec.end();
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it.each([['Ananya', 'Neerja'], ['Aarav', 'Prabhat']])('%s greets, listens, answers aloud and listens again', (name, voiceName) => {
    open();
    talkTo(name);
    expect(synth.speak.mock.lastCall![0].voice!.name).toContain(voiceName);
    expect(screen.getByRole('status')).toHaveTextContent(`${name} is speaking`);
    expect(finishSpeaking().join(' ')).toContain(`I'm ${name}`);
    expect(screen.getByRole('status')).toHaveTextContent(`${name} is listening`);

    const first = FakeRecognition.latest;
    first.hear(['what tasks are overdue', true]);
    first.end();
    expect(screen.getByRole('status')).toHaveTextContent(`${name} is speaking`);
    finishSpeaking();
    expect(FakeRecognition.latest).not.toBe(first);
    expect(screen.getByRole('status')).toHaveTextContent(`${name} is listening`);
  });

  it('switches agent, and ends on request', () => {
    open();
    talkTo('Ananya');
    talkTo('Aarav');
    finishSpeaking();
    expect(screen.getByRole('status')).toHaveTextContent('Aarav is listening');
    const rec = FakeRecognition.latest;
    fireEvent.click(screen.getByRole('button', { name: 'End chat' }));
    expect(rec.abort).toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('ends when the user says goodbye', () => {
    open();
    talkTo('Ananya');
    finishSpeaking();
    const rec = FakeRecognition.latest;
    rec.hear(['Goodbye.', true]);
    rec.end();
    expect(finishSpeaking().join(' ')).toContain('Have a lovely day');
    expect(FakeRecognition.latest).toBe(rec);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it.each([
    ['Thank you.', /very welcome/i, true],
    ['Hello', /how may I help you/i, true],
    ['No, thank you.', /have a lovely day/i, false],
    ["That's all.", /have a lovely day/i, false],
  ])('answers "%s" politely', (said, reply, keepsListening) => {
    open();
    talkTo('Aarav');
    finishSpeaking();
    const rec = FakeRecognition.latest;
    rec.hear([said, true]);
    rec.end();
    expect(finishSpeaking().join(' ')).toMatch(reply);
    expect(FakeRecognition.latest !== rec).toBe(keepsListening);
  });

  it('shows tasks as a list with readable dates', () => {
    const task = { id: 't1', title: 'Pay rent', dueDate: '2020-01-05', dueTime: '17:30', priority: 'high', state: 'active', category: 'personal', createdAt: '2020-01-01' } as const;
    render(<ConverseView tasks={[task]} onCreateTask={onCreateTask} isPreview />);
    fireEvent.change(box(), { target: { value: 'what tasks are overdue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('Pay rent');
    expect(item).toHaveTextContent('5 Jan 2020, 5:30 PM');
    expect(item).toHaveTextContent('High priority');
  });

  it('asks once if the user is there, then ends instead of repeating', () => {
    open();
    talkTo('Ananya');
    finishSpeaking();
    FakeRecognition.latest.fail('no-speech');
    expect(finishSpeaking().join(' ')).toContain('Are you still there?');
    FakeRecognition.latest.fail('no-speech');
    expect(screen.getByText(/ended the voice chat/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End chat' })).not.toBeInTheDocument();
  });

  it('ends and explains when the microphone is blocked', () => {
    open();
    talkTo('Aarav');
    finishSpeaking();
    FakeRecognition.latest.fail('not-allowed');
    expect(screen.getByText(/microphone access is blocked/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End chat' })).not.toBeInTheDocument();
  });

  it("books a task by voice without the agent's name in it", async () => {
    open();
    talkTo('Ananya');
    finishSpeaking();
    let rec = FakeRecognition.latest;
    rec.hear(['Hey Ananya, book a task to call mom tomorrow at 5:00 p.m.', true]);
    rec.end();
    expect(finishSpeaking().join(' ')).toMatch(/call mom.*5 PM/);
    expect(screen.getByText(/I'll book "call mom" for .* at 5:00 PM/)).toBeInTheDocument();
    rec = FakeRecognition.latest;
    rec.hear(['yes', true]);
    await act(async () => { rec.onend?.(); });
    expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'call mom', dueTime: '17:00' }));
    expect(finishSpeaking().join(' ')).toContain("I've booked call mom for you");
  });

  it('uses a built-in voice when the online one fails', () => {
    open();
    talkTo('Aarav');
    const failed = synth.speak.mock.lastCall![0];
    act(() => failed.onerror?.());
    const retry = synth.speak.mock.lastCall![0];
    expect(retry.text).toBe(failed.text);
    expect(retry.voice!.name).toContain('David');
  });

  it('suggests Edge only when natural voices are missing', () => {
    const { unmount } = open();
    expect(screen.queryByText(/Microsoft Edge/)).not.toBeInTheDocument();
    unmount();
    synth.getVoices.mockReturnValueOnce([voiceNamed('Google UK English Female', 'en-GB')]);
    open();
    expect(screen.getByText(/Microsoft Edge/)).toBeInTheDocument();
  });
});

describe('Converse wording', () => {
  const JARGON = /\b(graph|nodes?|links|in-browser|APIs?|candidates?|extract\w*|draft|via|localhost)\b|item\(s\)|task\/|\/booking/i;

  it.each([
    ['with tasks', 'Submit the report on 24 December 2026 at 10:00', 'what did the document say about the report'],
    ['without tasks', 'The sky was very blue.', 'what did the document say'],
  ])('uses plain words before and after a document %s is added', async (_case, content, question) => {
    Element.prototype.scrollTo = vi.fn() as never;
    const { container } = render(<ConverseView tasks={[]} onCreateTask={onCreateTask} isPreview />);
    expect(container.textContent).not.toMatch(JARGON);

    const file = new File([content], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    expect(await screen.findByRole('button', { name: /notes\.txt/ })).toBeInTheDocument();

    fireEvent.change(box(), { target: { value: question } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const replies = container.textContent!.replace(question, '');
    expect(replies).not.toMatch(JARGON);
  });
});
