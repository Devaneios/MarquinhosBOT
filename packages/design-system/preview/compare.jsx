import '@marquinhos/design-system/styles.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { PenpotExample } from './penpot-example';
const files = import.meta.glob('../penpot/components/*.json', {
  eager: true,
  import: 'default',
});
function Ref({ t, root = false }) {
  if (t.hidden) return null;
  const [x, y, w, h] = t.box,
    f = t.fills?.[0],
    g = f?.fillColorGradient,
    b = t.strokes?.[0],
    font = t.font;
  let style = {
    position: 'absolute',
    left: x,
    top: y,
    width: w,
    height: h,
    opacity: (t.opacity ?? 1) * (f?.fillOpacity ?? 1),
    background:
      t.path || font
        ? undefined
        : g
          ? (g.type === 'radial' ? 'radial-gradient(' : 'linear-gradient(') +
            g.stops.map((r) => r.color + ' ' + r.offset * 100 + '%') +
            ')'
          : f?.fillColor,
    filter: !t.path
      ? undefined
      : t.shadows
          ?.map(
            (r) =>
              'drop-shadow(' +
              r.offsetX +
              'px ' +
              r.offsetY +
              'px ' +
              r.blur / 2 +
              'px ' +
              r.color.color +
              Math.round(r.color.opacity * 255)
                .toString(16)
                .padStart(2, '0') +
              ')',
          )
          .join(' '),
    boxShadow: t.path
      ? undefined
      : t.shadows
          ?.map(
            (s) =>
              s.offsetX +
              'px ' +
              s.offsetY +
              'px ' +
              s.blur +
              'px rgba(0,0,0,' +
              s.color.opacity +
              ')',
          )
          .join(','),
    overflow: t.clip ? 'hidden' : undefined,
    transform: t.rotation ? 'rotate(' + -t.rotation + 'deg)' : undefined,
    borderRadius: t.radius?.map((v) => v + 'px').join(' '),
    outline: b ? b.strokeWidth + 'px solid ' + b.strokeColor : undefined,
    outlineOffset: b ? -b.strokeWidth : 0,
  };
  if (font)
    Object.assign(style, {
      fontFamily: JSON.stringify(font[0]),
      fontSize: +font[2],
      fontWeight: font[1],
      letterSpacing: +font[4],
      lineHeight: font[3],
      color: f?.fillColor,
      textAlign: font[5],
      whiteSpace: 'nowrap',
      paddingTop: font[6] === 'center' ? (h - font[2] * font[3]) / 2 : 0,
    });
  const id = React.useId();
  return (
    <div style={style}>
      {t.path && (
        <svg style={{ display: 'block' }} width={w} height={h}>
          {g && (
            <linearGradient
              id={id}
              x1={g.startX}
              x2={g.endX}
              y1={g.startY}
              y2={g.endY}
            >
              {g.stops.map((r, i) => (
                <stop
                  key={i}
                  offset={r.offset}
                  stopColor={r.color}
                  stopOpacity={r.opacity}
                />
              ))}
            </linearGradient>
          )}
          <path fill={g ? 'url(#' + id + ')' : f?.fillColor} d={t.path} />
        </svg>
      )}
      {t.text}
      {[...(t.children || [])]
        .sort((a, b) =>
          t.layout
            ? Number(b.name === 'Keycap') - Number(a.name === 'Keycap')
            : 0,
        )
        .map((s, i) => (
          <Ref key={i} t={s} />
        ))}
    </div>
  );
}
HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.show;
const cases = Object.values(files).flatMap((f) =>
  Object.entries(f.variants).map(([k, t]) => ({
    name: t.name,
    v: JSON.parse(k),
    t,
  })),
);
window.variantCount = cases.length;
createRoot(document.getElementById('root')).render(
  <>
    {cases.map((entry, i) => {
      let { name, v, t } = entry,
        [, , w, h] = t.box,
        top = v.State === 'Preview' ? 80 : 10,
        style = { width: w, height: h, position: 'absolute', top };
      return (
        <section
          key={i}
          data-state={v.State}
          data-id={name + ' ' + Object.values(v).join(' ')}
          style={{ position: 'relative', height: h + top + 10 }}
        >
          <div className="ref" style={{ ...style, left: 24 }}>
            <Ref t={t} />
          </div>
          <div className="actual" style={{ ...style, left: 544 }}>
            <PenpotExample {...entry} />
          </div>
        </section>
      );
    })}
  </>,
);
