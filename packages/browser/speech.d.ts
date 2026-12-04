export function createVoiceInput(options: {onText: (text: string) => void; onState?: (active: boolean) => void; onError?: (message: string) => void}): {supported: boolean; toggle(): void; stop(): void; destroy(): void};
export function speak(text: string, onError?: (message: string) => void): void;
export function parseProductSpeech(text: string): {current_price?: number; stock?: number; name?: string};
