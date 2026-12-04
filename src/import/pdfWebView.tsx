import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { encode } from 'base64-arraybuffer';

import { registerPdfExtractor } from './pdfExtract';

interface PendingRequest {
  resolve: (lines: string[]) => void;
  reject: (error: Error) => void;
}

let requestId = 0;

export function PdfWebView() {
  const webViewRef = useRef<WebView<unknown>>(null);
  const pending = useRef(new Map<number, PendingRequest>());
  const ready = useRef(false);
  const queue = useRef<(() => void)[]>([]);

  function extract(data: Uint8Array, password?: string): Promise<string[]> {
    const id = ++requestId;
    const base64 = encode(data.slice().buffer as ArrayBuffer);

    return new Promise<string[]>((resolve, reject) => {
      pending.current.set(id, { resolve, reject });
      const run = () => {
        webViewRef.current?.injectJavaScript(
          `window.extractPdf(${id}, ${JSON.stringify(base64)}, ${JSON.stringify(password ?? null)}); true;`
        );
      };
      if (ready.current) run();
      else queue.current.push(run);
    });
  }

  function onMessage(event: WebViewMessageEvent) {
    let message: {
      id?: number;
      ready?: boolean;
      lines?: string[];
      error?: string;
      name?: string;
    };
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (message.ready) {
      ready.current = true;
      queue.current.forEach((run) => run());
      queue.current = [];
      return;
    }

    const id = message.id;
    if (id === undefined) return;
    const request = pending.current.get(id);
    if (!request) return;
    pending.current.delete(id);

    if (message.error) {
      const error = new Error(message.error);
      error.name = message.name ?? 'Error';
      request.reject(error);
    } else {
      request.resolve(message.lines ?? []);
    }
  }

  useEffect(() => {
    registerPdfExtractor(extract);
    return () => registerPdfExtractor(null);
  }, []);

  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView<unknown>
        ref={webViewRef}
        source={require('../../assets/pdf-reader.html')}
        onMessage={onMessage}
        originWhitelist={['*']}
        allowFileAccess
        allowUniversalAccessFromFileURLs
        javaScriptEnabled
        style={styles.hidden}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    width: 0,
    height: 0,
    opacity: 0,
  },
});
