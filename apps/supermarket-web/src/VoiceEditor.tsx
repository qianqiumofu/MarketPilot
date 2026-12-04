import { useEffect, useRef, useState } from 'react';
import { createVoiceInput, parseProductSpeech } from '../../../packages/browser/speech.js';

type Changes = {current_price?: number; stock?: number; name?: string};
export default function VoiceEditor({disabled, onApply}: {disabled: boolean; onApply: (changes: Changes) => void}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('例如：售价八点五元，库存二十。识别后核对并应用，最后保存商品。');
  const voice = useRef<ReturnType<typeof createVoiceInput> | null>(null);
  useEffect(() => {
    const input = createVoiceInput({onText: setText, onState: setListening, onError: setMessage});
    voice.current = input;
    return () => input.destroy();
  }, []);
  useEffect(() => { if (disabled) voice.current?.stop(); }, [disabled]);
  function apply() {
    try {
      const changes = parseProductSpeech(text);
      onApply(changes);
      setMessage('已填入表单，请核对售价、库存和名称，再点击保存。');
    } catch (error) { setMessage((error as Error).message); }
  }
  return <section className="voice-editor" aria-label="语音修改商品">
    <div className="voice-actions"><strong>语音修改商品</strong><button type="button" className="secondary" disabled={disabled} aria-pressed={listening} onClick={() => voice.current?.toggle()}>{listening ? '停止聆听' : '🎙 开始语音输入'}</button></div>
    <label>识别文字（可修改）<input disabled={disabled} value={text} onChange={event => setText(event.target.value)} placeholder="售价八点五元，库存二十" /></label>
    <button type="button" className="secondary" disabled={disabled || !text.trim()} onClick={apply}>应用到商品表单</button>
    <p role="status">{message}</p>
  </section>;
}
