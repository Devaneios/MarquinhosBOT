import { useLayoutEffect, useRef } from 'react';
import { PenpotExample } from '../preview/penpot-example';
import penpotCss from '../src/penpot.css?raw';
import componentCss from '../src/styles.css?raw';
import './penpot-story.css';

const stateSelector = /:(hover|active|focus-visible|focus-within|open)\b/g;

function stateStyles() {
  const source = new CSSStyleSheet();
  source.replaceSync(penpotCss + componentCss.replace(/^@import .*;$/m, ''));
  return Array.from(source.cssRules)
    .filter((rule) => rule instanceof CSSStyleRule)
    .map((rule) => {
      const selector = rule.selectorText.replace(
        stateSelector,
        (_, state) => '[data-mq-preview-' + state + ']',
      );
      if (selector === rule.selectorText) return '';
      return selector + ' { ' + rule.style.cssText + ' }';
    })
    .join('\n');
}

const simulatedStyles = stateStyles();

const previewStates = {
  Hover: ['hover'],
  Focus: ['focus-visible', 'focus-within'],
  Clear: ['focus-visible', 'focus-within'],
  Pressed: ['active'],
  Preview: ['active'],
  Open: ['open'],
};

const targets = {
  Button: '.mq-button',
  Checkbox: 'input',
  Disclosure: 'summary',
  Field: 'input, .mq-field > div',
  Keycap: '.mq-key',
  ListItem: 'li',
  MenuItem: '.mq-menu',
  Radio: 'input',
  SegmentedControl: 'label:nth-child(2), label:nth-child(2) input',
  Select: 'select, .mq-field > div',
  Switch: 'input',
};

export function PenpotStory({ name, variant, layer }) {
  const ref = useRef(null);
  const values = JSON.parse(variant);
  const state = values.State;
  const [, , width, height] = layer.box;

  useLayoutEffect(() => {
    const states = previewStates[state];
    const target = targets[name];
    if (!states || !target) return;
    const canvas = ref.current;
    for (const element of canvas.querySelectorAll(target)) {
      for (const pseudo of states)
        element.setAttribute('data-mq-preview-' + pseudo, '');
    }
    return () => {
      for (const element of canvas.querySelectorAll(target)) {
        for (const pseudo of states)
          element.removeAttribute('data-mq-preview-' + pseudo);
      }
    };
  }, [name, state, variant]);

  return (
    <div className="mq-penpot-story" lang="pt-BR">
      <style>{simulatedStyles}</style>
      <div
        ref={ref}
        className="mq-penpot-canvas"
        style={{
          width,
          minHeight: height,
          marginTop: state === 'Preview' ? 80 : 0,
        }}
      >
        <PenpotExample key={variant} name={name} v={values} t={layer} />
      </div>
      {state === 'Open' && name === 'Select' && (
        <p>Clique no campo para abrir a lista nativa do navegador.</p>
      )}
    </div>
  );
}
