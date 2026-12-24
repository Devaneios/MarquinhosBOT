// Runs inside Penpot through execute_code. Keep this function self-contained.
export function snapshot(penpot, name) {
  const file = penpot.currentFile,
    lib = penpot.library.local;
  if (file.id !== '73d85e7a-6fd2-81cb-8009-24b282e4d037')
    throw Error('Abra o arquivo DS do MarquinhosBOT');
  const round = (n) => Math.round(n * 1000) / 1000;
  function layer(s, parent) {
    const instance =
      parent && s.isComponentHead() && s.isComponentCopyInstance()
        ? s.component()
        : null;
    const flex = s.flex;
    return {
      name: s.name,
      type: s.type,
      box: [
        parent ? s.x - parent.x : 0,
        parent ? s.y - parent.y : 0,
        s.width,
        s.height,
      ].map(round),
      instance: instance
        ? { family: instance.name, props: instance.variantProps }
        : undefined,
      tokens: Object.keys(s.tokens).length ? s.tokens : undefined,
      hidden: s.hidden || undefined,
      opacity: s.opacity === 1 ? undefined : s.opacity,
      rotation: s.rotation || undefined,
      radius:
        s.borderRadiusTopLeft ||
        s.borderRadiusBottomRight ||
        s.borderRadiusTopRight ||
        s.borderRadiusBottomLeft
          ? [
              s.borderRadiusTopLeft,
              s.borderRadiusTopRight,
              s.borderRadiusBottomRight,
              s.borderRadiusBottomLeft,
            ]
          : undefined,
      clip: s.clipContent,
      constraints: [s.constraintsHorizontal, s.constraintsVertical],
      layout: flex
        ? {
            direction: flex.dir,
            gap: [flex.rowGap, flex.columnGap],
            align: flex.alignItems,
            justify: flex.justifyContent,
            padding: [
              flex.topPadding,
              flex.rightPadding,
              flex.bottomPadding,
              flex.leftPadding,
            ],
          }
        : undefined,
      fills: s.fills?.length ? s.fills : undefined,
      strokes: s.strokes?.length ? s.strokes : undefined,
      shadows: s.shadows?.length ? s.shadows : undefined,
      text: s.characters,
      font:
        s.type === 'text'
          ? [
              s.fontFamily,
              s.fontWeight,
              s.fontSize,
              s.lineHeight,
              s.letterSpacing,
              s.align,
              s.verticalAlign,
              s.growType,
            ]
          : undefined,
      path:
        s.type === 'path'
          ? s.content.replace(
              /(-?[\d.]+),(-?[\d.]+)/g,
              (_, x, y) => round(+x - s.x) + ',' + round(+y - s.y),
            )
          : undefined,
      children: s.children?.map((t) => layer(t, s)),
    };
  }
  const components = lib.components;
  const c = components.find((t) => t.name === name);
  if (name && !c) throw Error(name);
  const data = name
    ? {
        properties: c.variants?.properties ?? [],
        variants: Object.fromEntries(
          (c.variants?.variantComponents() ?? [c]).map((v) => [
            JSON.stringify(v.variantProps ?? {}),
            layer(v.mainInstance()),
          ]),
        ),
      }
    : {
        schema: 1,
        file: file.id,
        families: components.map((v) => v.name).sort(),
        tokens: Object.fromEntries(
          lib.tokens.sets.flatMap((set) =>
            set.tokens.map((t) => [
              t.name,
              { set: set.name, type: t.type, value: t.value },
            ]),
          ),
        ),
        themes: lib.tokens.themes.map((t) => ({
          name: t.name,
          active: t.active,
        })),
      };
  return JSON.stringify(data, (k, v) => {
    if (
      k === 'id' ||
      k.endsWith('RefId') ||
      k.endsWith('RefFile') ||
      v === null
    )
      return undefined;
    if (typeof v === 'number') return round(v);
    if (v && typeof v === 'object' && !Array.isArray(v))
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((key) => [key, v[key]]),
      );
    return v;
  });
}
