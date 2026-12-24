import { type ComponentProps } from 'react';
import { variants } from '../../penpot';
export function Panel({
  depth = 'Flat',
  className = '',
  ...props
}: ComponentProps<'div'> & { depth?: (typeof variants.Panel.Depth)[number] }) {
  return (
    <div {...props} className={'mq-panel ' + className} data-depth={depth} />
  );
}
