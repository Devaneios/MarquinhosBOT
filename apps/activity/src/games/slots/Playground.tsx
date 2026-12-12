import { useEffect, useState } from 'react';
import { defaults, trajectory, type Icon, type Motion } from './motion';
import { Reels, type Spin } from './Reels';

const controls: Record<keyof Motion, [string, number, number, number]> = {
  anticipation: ['Recuo (ms)', 40, 180, 5],
  pull: ['Distância do recuo', 0, 0.15, 0.01],
  acceleration: ['Aceleração (ms)', 150, 500, 10],
  speed: ['Símbolos/s', 7, 18, 1],
  cruise: ['Velocidade constante (ms)', 800, 3000, 50],
  brake: ['Freio (ms)', 300, 1600, 25],
  settle: ['Acomodação (ms)', 60, 250, 5],
  overshoot: ['Rebote', 0, 0.1, 0.005],
  blur: ['Desfoque', 0, 10, 0.5],
  stagger: ['Intervalo de partida (ms)', 0, 80, 5],
  interval: ['Intervalo de parada (ms)', 100, 2000, 25],
};
const start: Icon[] = ['🍒', '💎', '🔔'];
const scenarios: Icon[][] = [
  ['🍋', '🍊', '🍇'],
  ['⭐', '7️⃣', '⭐'],
  ['💎', '💎', '💎'],
];
export function Playground() {
  const [config, set] = useState(defaults);
  const [count, size] = useState(1);
  const [rest, setRest] = useState<readonly Icon[]>(start);
  const [spin, play] = useState<Spin>();
  const [scenario, select] = useState(0);
  const [copied, copy] = useState(false);
  useEffect(() => {
    if (!spin) return;
    const timer = setTimeout(
      () => {
        setRest(spin.to);
        play(undefined);
      },
      trajectory(count - 1, config).end + 50,
    );
    return () => clearTimeout(timer);
  }, [config, count, spin]);
  const json = JSON.stringify(config, null, 2);
  return (
    <div className="slots-page">
      <main>
        <section className="slots-machine">
          <h1>Oficina de rolos</h1>
          <div style={{ width: count === 1 ? '33%' : '100%', margin: 'auto' }}>
            <Reels
              key={spin?.started}
              rest={rest.slice(0, count)}
              spin={spin}
              config={config}
            />
          </div>
          <button
            className="slots-main"
            disabled={!!spin}
            onClick={() =>
              play({
                from: rest,
                to: scenarios[scenario]!,
                started: performance.now(),
              })
            }
          >
            Simular
          </button>
          <button
            onClick={() => {
              play(undefined);
              size(count === 1 ? 3 : 1);
            }}
          >
            {count === 1 ? 'Três rolos' : 'Um rolo'}
          </button>
          <select
            aria-label="Resultado"
            style={{ background: '#24152e', padding: 10 }}
            value={scenario}
            onChange={(e) => select(+e.target.value)}
          >
            <option value={0}>Sem prêmio</option>
            <option value={1}>Par</option>
            <option value={2}>Trio</option>
          </select>
        </section>
        <section className="slots-machine">
          {Object.entries(controls).map(([name, [label, min, max, step]]) => {
            const value = config[name as keyof Motion];
            return (
              <label key={name} style={{ display: 'block' }}>
                {label} · {value}
                <input
                  style={{ display: 'block', width: '100%' }}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={value}
                  onChange={(e) => {
                    copy(false);
                    play(undefined);
                    set({ ...config, [name]: +e.target.value });
                  }}
                />
              </label>
            );
          })}
          <button
            onClick={() => {
              set(defaults);
              setRest(start);
              copy(false);
              play(undefined);
            }}
          >
            Restaurar
          </button>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(json);
              copy(true);
            }}
          >
            {copied ? 'Copiado' : 'Copiar JSON'}
          </button>
        </section>
      </main>
    </div>
  );
}
