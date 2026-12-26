import {useCallback, useEffect, useRef, useState} from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useSpeechRecognition(options: {
  onFinalTranscript?: (text: string) => void;
  continuous?: boolean;
}) {
  const {onFinalTranscript, continuous = false} = options;
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const finalCallbackRef = useRef(onFinalTranscript);
  finalCallbackRef.current = onFinalTranscript;
  const fullTextRef = useRef('');

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('La dettatura vocale non è supportata su questo browser. Puoi scrivere direttamente nel campo qui sotto.');
      return;
    }
    setError(null);
    setTranscript('');
    fullTextRef.current = '';

    try {
      recRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.lang = 'it-IT';
    rec.continuous = continuous;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let interim = '';
      let finalSegment = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript || '';
        if (res.isFinal) {
          finalSegment += piece;
        } else {
          interim += piece;
        }
      }
      if (finalSegment) {
        fullTextRef.current = `${fullTextRef.current} ${finalSegment}`.trim();
      }
      const combined = `${fullTextRef.current} ${interim}`.trim();
      setTranscript(combined);
    };

    rec.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Accesso al microfono negato. Abilitalo nelle impostazioni del browser per dettare.');
      } else if (event.error === 'no-speech') {
        setError('Nessuna voce rilevata. Riprova parlando vicino al microfono.');
      } else if (event.error !== 'aborted') {
        setError('Errore del microfono. Puoi digitare il testo manualmente.');
      }
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
      const finalText = fullTextRef.current.trim();
      if (finalText) {
        finalCallbackRef.current?.(finalText);
      }
    };

    recRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setError('Impossibile avviare il microfono. Riprova.');
      setIsListening(false);
    }
  }, [continuous]);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  return {
    supported,
    isListening,
    transcript,
    setTranscript,
    error,
    setError,
    start,
    stop,
  };
}
