import { describe, expect, it } from 'vitest';
import { joinSentences, pickVoice, toSpokenParts, VOICE_AGENTS } from './useAgentVoice';

const voice = (name: string, lang: string, localService = false) => ({ name, lang, localService }) as SpeechSynthesisVoice;

describe('toSpokenParts', () => {
  it('reads dates, times and list lines naturally', () => {
    expect(toSpokenParts('Active tasks (1)\n1. Call mom — active | 2026-12-24 17:30\nSay "edit task 1".')).toEqual([
      'Active tasks (1).',
      '1, Call mom, active, 24 December 5:30 PM.',
      'Say edit task 1.',
    ]);
  });

  it('leaves times that already have AM or PM alone', () => {
    expect(toSpokenParts('Try 10:15 AM')).toEqual(['Try 10:15 AM.']);
  });

  it('shortens long lists', () => {
    const list = Array.from({ length: 8 }, (_, i) => `${i + 1}. Task`).join('\n');
    expect(toSpokenParts(list)).toHaveLength(6);
    expect(toSpokenParts(list)[5]).toBe('And 3 more on the screen.');
  });
});

describe('joinSentences', () => {
  it('joins short sentences and keeps long speech in separate pieces', () => {
    expect(joinSentences(['One.', 'Two.'])).toEqual(['One. Two.']);
    const long = 'x'.repeat(120);
    expect(joinSentences([long, long])).toEqual([long, long]);
  });
});

describe('pickVoice', () => {
  const [ananya, aarav] = VOICE_AGENTS;
  it('gives the agents different voices in Chrome', () => {
    const chrome = [voice('Microsoft David', 'en-US', true), voice('Google UK English Female', 'en-GB'), voice('Google UK English Male', 'en-GB')];
    expect(pickVoice(ananya, chrome)?.name).toBe('Google UK English Female');
    expect(pickVoice(aarav, chrome)?.name).toBe('Google UK English Male');
  });

  it('never picks a voice for another language', () => {
    expect(pickVoice(ananya, [voice('Google français', 'fr-FR')])).toBeUndefined();
  });
});
