import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVoiceInput, parseProductSpeech, speak } from '../../../packages/browser/speech.js';

afterEach(() => vi.unstubAllGlobals());
describe('shared voice workflow', () => {
  it.each([
    ['售价八点五元，库存二十', {current_price: 8.5, stock: 20}],
    ['售价8点5元', {current_price: 8.5}],
    ['价格3块5，库存0', {current_price: 3.5, stock: 0}],
    ['售价12.34元，库存一百二十三', {current_price: 12.34, stock: 123}],
    ['商品名称是鲜菠菜，售价四元', {name: '鲜菠菜', current_price: 4}],
  ])('parses editable field speech: %s', (source, expected) => {
    expect(parseProductSpeech(source)).toEqual(expected);
  });
  it('never guesses an unnamed price, or accepts a fractional stock', () => {
    expect(() => parseProductSpeech('买二十元的鱼')).toThrow();
    expect(() => parseProductSpeech('售价负八元')).toThrow();
    expect(() => parseProductSpeech('库存二点五')).toThrow();
  });
  it('reports missing browser support and lets text input remain usable', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    vi.stubGlobal('speechSynthesis', undefined);
    const onError = vi.fn();
    const voice = createVoiceInput({onText: vi.fn(), onError});
    expect(voice.supported).toBe(false);
    voice.toggle(); speak('请前往蔬菜区', onError);
    expect(onError).toHaveBeenCalledTimes(2);
  });
  it('starts on demand, returns speech without submitting, and handles denied permission', () => {
    let instance;
    class Recognition {
      constructor() { instance = this; }
      start = vi.fn(); stop = vi.fn(); abort = vi.fn();
    }
    vi.stubGlobal('SpeechRecognition', Recognition);
    const onText = vi.fn(), onError = vi.fn(), onState = vi.fn();
    const voice = createVoiceInput({onText, onError, onState});
    expect(instance.start).not.toHaveBeenCalled();
    voice.toggle();
    instance.onresult({results: [Object.assign([{transcript: '售价八点五'}], {isFinal:true})]});
    expect(onText).toHaveBeenCalledWith('售价八点五');
    instance.onerror({error:'not-allowed'});
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('权限'));
    expect(onState).toHaveBeenLastCalledWith(false);
    voice.destroy();
    instance.onresult({results:[[{transcript:'late'}]]});
    expect(onText).toHaveBeenCalledTimes(1);
  });
});
