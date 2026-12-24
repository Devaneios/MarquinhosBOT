import { variants } from '../../penpot';
export function Avatar({
  label,
  initials,
  src,
  presence = 'Unknown',
}: {
  label: string;
  initials?: string;
  src?: string;
  presence?: (typeof variants.Avatar.Presence)[number];
}) {
  return (
    <span
      role="img"
      aria-label={label}
      data-presence={presence}
      className={'mq-avatar' + (!src && !initials ? ' mq-avatar-sprite' : '')}
    >
      {src ? <img src={src} alt="" /> : initials}
    </span>
  );
}
