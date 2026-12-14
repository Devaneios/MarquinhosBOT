import { Application, Texture } from 'pixi.js';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadTableArt } from './tableArt';
import { renderTable, type TableProps } from './tableScene';

export function BlackjackCanvas(props: TableProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { t } = useTranslation('games', { keyPrefix: 'blackjack' });
  const [failed, setFailed] = useState(false);
  const refresh = useRef<() => void>(() => {});
  const current = useEffectEvent(() => ({ props, t }));
  useEffect(() => {
    const view = canvas.current!;
    let app: Application;
    let disposed = false,
      ready = false;
    let scene: ReturnType<typeof renderTable> | undefined;
    const textures = new Map<string, Texture>();
    const loading = new Set<string>();
    async function load(face: string) {
      loading.add(face);
      const img = new Image();
      img.src = '/blackjack.svg' + (face === 'smile' ? '' : '#' + face);
      await img.decode();
      if (disposed) return;
      const bitmap = document.createElement('canvas');
      bitmap.width = bitmap.height = 32;
      bitmap.getContext('2d')!.drawImage(img, 0, 0);
      const texture = Texture.from(bitmap);
      texture.source.scaleMode = 'nearest';
      textures.set(face, texture);
      if (current().props.face === face || !textures.has(current().props.face))
        scene?.setFace(texture);
    }
    let last: TableProps | undefined;
    function paint(resized = false) {
      const data = current();
      // Keep pointer capture through dealer chatter, never through a game update.
      if (
        !resized &&
        scene?.busy &&
        last?.state === data.props.state &&
        last?.locked === data.props.locked
      )
        return;
      last = data.props;
      const face = data.props.face;
      if (!loading.has(face))
        void load(face).catch(() => {
          if (face !== 'smile' && !loading.has('smile'))
            void load('smile').catch(console.error);
        });
      scene?.destroy();
      scene = renderTable(
        app,
        data.props,
        data.t,
        textures.get(face) ?? textures.get('smile'),
        scene?.positions ?? new Map(),
      );
    }
    const observer = new ResizeObserver(() => {
      if (disposed || !ready) return;
      app.renderer.resize(view.clientWidth, view.clientHeight);
      paint(true);
    });
    // StrictMode replays effects on the same canvas. Only the surviving
    // mount may acquire its WebGL context or start Pixi's asynchronous init.
    queueMicrotask(() => {
      if (disposed) return;
      app = new Application();
      void app
        .init({
          canvas: view,
          width: view.clientWidth,
          height: view.clientHeight,
          backgroundAlpha: 0,
          antialias: true,
          resolution: Math.min(2, devicePixelRatio),
          autoDensity: false,
        })
        .then(() => {
          if (disposed) {
            app.destroy(false);
            return;
          }
          ready = true;
          return loadTableArt();
        })
        .then(() => {
          if (disposed) return;
          refresh.current = paint;
          observer.observe(view);
          paint();
        })
        .catch((error) => {
          if (!disposed) {
            console.error(error);
            setFailed(true);
          }
        });
    });
    return () => {
      disposed = true;
      observer.disconnect();
      refresh.current = () => {};
      scene?.destroy();
      textures.forEach((texture) => texture.destroy(true));
      if (ready) app.destroy(false);
    };
  }, []);
  useEffect(() => {
    refresh.current();
  }, [props, t]);
  if (failed) return <p role="alert">{t('renderError')}</p>;
  return (
    <canvas
      className="bj-canvas"
      ref={canvas}
      tabIndex={0}
      role="application"
    />
  );
}
