// Shared by both clients. Recording starts only after an explicit click.
export function createVoiceInput({ onText, onState = () => {}, onError = () => {} }) {
  const Constructor = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  let active = false, disposed = false;
  const recognition = Constructor ? new Constructor() : null;
  const update = value => { active = value; if (!disposed) onState(value); };
  if (recognition) {
    recognition.lang = 'zh-CN';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = event => {
      if (disposed) return;
      const text = Array.from(event.results).filter(result => result.isFinal !== false)
        .map(result => result[0]?.transcript || '').join('').trim();
      if (text) onText(text);
    };
    recognition.onend = () => update(false);
    recognition.onerror = event => {
      update(false);
      if (disposed || event.error === 'aborted') return;
      onError(({ 'not-allowed': '麦克风权限被拒绝，请允许权限或改用文字输入。',
        'audio-capture': '没有找到可用麦克风，请检查设备。',
        network: '浏览器语音服务连接失败，请改用文字输入。',
        'no-speech': '没有听清，请再试一次。' })[event.error] || '语音识别失败，请重试或改用文字输入。');
    };
  }
  return {
    supported: Boolean(recognition),
    toggle() {
      if (disposed) return;
      if (!recognition) return onError('此浏览器不支持语音输入，请使用支持语音识别的 Edge 或 Chrome，或直接输入文字。');
      if (active) { recognition.stop(); update(false); return; }
      try { recognition.start(); update(true); }
      catch { update(false); onError('无法启动麦克风，请检查权限后重试。'); }
    },
    stop() { if (active) recognition?.abort(); update(false); },
    destroy() { disposed = true; recognition?.abort(); },
  };
}

export function speak(text, onError = () => {}) {
  if (!globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) {
    onError('此浏览器不支持语音播报，请查看文字指引。'); return;
  }
  const clean = String(text || '').replace(/[\u{1F000}-\u{1FAFF}]/gu, '').trim();
  if (!clean) return;
  globalThis.speechSynthesis.cancel();
  const utterance = new globalThis.SpeechSynthesisUtterance(clean);
  utterance.lang = 'zh-CN'; utterance.rate = 1;
  utterance.onerror = event => { if (!['canceled', 'interrupted'].includes(event.error)) onError('播报失败，请查看文字指引。'); };
  globalThis.speechSynthesis.speak(utterance);
}

function number(text) {
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text);
  const digits = {零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  const [integer, fraction] = text.split('点');
  let total = 0, current = 0;
  for (const char of integer) {
    if (char in digits) current = current * 10 + digits[char];
    else if (/\d/.test(char)) current = current * 10 + Number(char);
    else if ('十百千'.includes(char)) { total += (current || 1) * ({十:10,百:100,千:1000}[char]); current = 0; }
    else return NaN;
  }
  const decimals = fraction === undefined ? 0 : Number('0.' + [...fraction].map(c => digits[c] ?? c).join(''));
  return total + current + decimals;
}

// Explicit field names prevent a stock count from accidentally becoming a price.
export function parseProductSpeech(text) {
  const source = String(text).replace(/\s/g, '');
  const numeric = '[0-9零〇一二两三四五六七八九十百千点.]+';
  const price = source.match(new RegExp('(?:售价|价格|定价)(?:改为|改成|调整为|是|为)?(' + numeric + ')(?:元|块)?(?:(' + numeric + ')(?:角|毛)?)?'));
  const stock = source.match(new RegExp('库存(?:改为|改成|是|为)?(' + numeric + ')'));
  const name = source.match(/(?:商品名称|商品名|名称)(?:改为|改成|是|为)?([^，。,；;]+?)(?=售价|价格|库存|$|，|。|,|；|;)/);
  const result = {};
  if (price) {
    let value = number(price[1]);
    if (price[2]) value += number(price[2]) / 10;
    if (!Number.isFinite(value) || value < 0 || value > 100000) throw new Error('售价无效，请手动输入。');
    result.current_price = Math.round(value * 100) / 100;
  }
  if (stock) {
    const value = number(stock[1]);
    if (!Number.isInteger(value) || value < 0 || value > 1000000) throw new Error('库存必须是非负整数。');
    result.stock = value;
  }
  if (name) result.name = name[1].slice(0, 80);
  if (!Object.keys(result).length) throw new Error('请说“售价八点五元”或“库存二十”，也可以手动修改识别文字后应用。');
  return result;
}
