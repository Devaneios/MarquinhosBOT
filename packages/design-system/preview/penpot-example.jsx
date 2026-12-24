import * as U from '@marquinhos/design-system';

const child = (t, n) => t?.children?.find((s) => s.name === n && !s.hidden);
const val = (t, n) => child(t, n)?.text;
const icon = (t) => t && <U.Icon name={t.instance.props.Name} />;
const noop = () => {};
export function PenpotExample({ name: n, v, t }) {
  const {
      State: s,
      Tone: tone,
      Size: size,
      Mode: mode,
      Intent: intent,
      Stage: stage,
    } = v,
    disabled = s === 'Disabled',
    get = (k) => child(t, k),
    text = (k) => val(t, k),
    label = text('Label'),
    title = text('Title'),
    b = get('Button'),
    c = get('Content'),
    check = { label: null, disabled, defaultChecked: v.Value === 'On' };
  switch (n) {
    case 'Panel':
      return <U.Panel depth={v.Depth} style={{ height: '100%' }} />;
    case 'Button':
      return (
        <U.Button
          {...{ tone, size, disabled }}
          pending={s === 'Pending'}
          pressed={tone === 'Toggle' ? s !== 'Off' : undefined}
          aria-label={s.startsWith('Icon') ? 'Adicionar' : undefined}
        >
          {s.startsWith('Icon') ? (
            <U.Icon name="Plus" />
          ) : s === 'Pending' ? (
            'Enviando'
          ) : (
            label
          )}
        </U.Button>
      );
    case 'Icon':
      return <U.Icon name={v.Name} />;
    case 'Badge':
      return (
        <U.Badge style={v.Style} tone={tone}>
          {label}
        </U.Badge>
      );
    case 'Alert':
      return (
        <U.Alert tone={tone} title={title}>
          {text('Body')}
        </U.Alert>
      );
    case 'Avatar':
      return (
        <U.Avatar
          label="Avatar"
          initials={text('Initials')}
          presence={v.Presence}
        />
      );
    case 'Checkbox':
      return <U.Checkbox {...check} mixed={v.Value === 'Mixed'} />;
    case 'Radio':
      return <U.Radio {...check} />;
    case 'Switch':
      return <U.Switch {...check} />;
    case 'Disclosure':
      return (
        <U.Disclosure label={title} open={!!c} disabled={disabled}>
          {val(c, 'Body')}
          <small>{val(c, 'Metadata')}</small>
        </U.Disclosure>
      );
    case 'Keycap':
      return (
        <U.Keycap
          kind={v.Kind}
          preview={label}
          pressed={s === 'Pressed'}
          disabled={disabled}
        >
          {label}
        </U.Keycap>
      );
    case 'Field':
    case 'Select': {
      const p = {
          label,
          size,
          disabled,
          hint: text('Hint'),
          error: s === 'Error' ? text('Hint') : undefined,
        },
        value = val(get('Input'), 'Value');
      if (n === 'Select')
        return (
          <U.Select {...p} defaultValue={value === 'PNG' ? 'PNG' : ''}>
            <option value="">Selecione</option>
            <option>PNG</option>
          </U.Select>
        );
      const empty = ['Empty', 'Search'].includes(s);
      return (
        <U.Field
          {...p}
          type={
            s === 'Date'
              ? 'date'
              : s === 'Time'
                ? 'time'
                : label === 'Busca'
                  ? 'search'
                  : 'text'
          }
          onChange={noop}
          value={empty ? '' : s === 'Date' ? '2026-12-24' : value}
          placeholder={empty ? value : ''}
          onClear={s === 'Clear' ? noop : undefined}
        />
      );
    }
    case 'ListItem':
      return (
        <U.ListItem
          leading={get('Avatar') ? <U.Avatar label="Luna" /> : text('Rank')}
          trailing={get('Action') ? <U.Icon name="More" /> : text('Value')}
          description={text('Description')}
          current={s === 'Current'}
        >
          {title}
        </U.ListItem>
      );
    case 'MenuItem':
      return (
        <U.MenuItem
          selected={s === 'Selected'}
          disabled={disabled}
          trailing={icon(get('Trailing'))}
        >
          {label}
        </U.MenuItem>
      );
    case 'Progress':
      return (
        <U.Progress
          label={label}
          mode={
            stage === 'Continuous'
              ? 'continuous'
              : label.includes(':')
                ? 'countdown'
                : 'segmented'
          }
          value={
            {
              Complete: 100,
              Continuous: 65,
              Countdown: 30,
              Expired: 0,
              Partial: 60,
              Start: 0,
              Urgent: 5,
            }[stage]
          }
          max={label.includes(':') ? 60 : 100}
          urgent={stage === 'Urgent'}
        />
      );
    case 'SegmentedControl':
      return (
        <U.SegmentedControl
          label="Filtro"
          onChange={noop}
          options={['Agora', 'Semana', 'Total'].map((label, i) => ({
            label,
            value: String(i),
            disabled: disabled && i === 1,
          }))}
          value={String(['First', 'Second', 'Third'].indexOf(v.Selection))}
        />
      );
    case 'Stat':
      return (
        <U.Stat
          label={label}
          trend={v.Trend}
          unit={val(get('Reading'), 'Unit')}
          delta={text('Delta')}
        >
          {val(get('Reading'), 'Value')}
        </U.Stat>
      );
    case 'Card':
      return (
        <U.Card
          mode={mode}
          eyebrow={text('Eyebrow')}
          action={
            b && (
              <U.Button size="S" trailing="Right">
                Abrir
              </U.Button>
            )
          }
        >
          <strong>{title}</strong>
          <span>{text('Body')}</span>
        </U.Card>
      );
    case 'Banner':
      return (
        <U.Banner
          tone={tone}
          title={val(c, 'Title')}
          icon={icon(child(get('Leading'), 'Symbol'))}
          onDismiss={noop}
          action={val(c, 'Action') && <button>{val(c, 'Action')}</button>}
        >
          {val(c, 'Message')}
          <small>{val(c, 'Detail')}</small>
        </U.Banner>
      );
    case 'Toolbar':
      return (
        <U.Toolbar label={title} mode={mode}>
          <button>
            <U.Icon name={mode === 'Selection' ? 'Close' : 'Left'} />
          </button>
          <strong>{title}</strong>
          <U.Button size="S" tone={b.instance.props.Tone}>
            {val(b, 'Label')}
          </U.Button>
          <button>
            <U.Icon name="More" />
          </button>
        </U.Toolbar>
      );
    case 'Dialog': {
      let rows = get('Viewport')?.children;
      return (
        <U.Dialog
          intent={intent}
          title={title}
          open
          onDismiss={noop}
          onBack={get('Back / 44') ? noop : undefined}
          icon={icon(get('Icon'))}
          actions={t.children
            .filter((r) => r.name === 'Button')
            .map((r, i) => (
              <U.Button key={i} tone={r.instance.props.Tone}>
                {val(r, 'Label')}
              </U.Button>
            ))}
        >
          {text('Body') ??
            rows
              .filter((r) => r.name === 'Label')
              .map((r, i) => (
                <div key={i}>
                  {r.text}
                  <small>
                    {rows.filter((r) => r.name === 'Value')[i]?.text ?? (
                      <U.Icon name="Right" />
                    )}
                  </small>
                </div>
              ))}
        </U.Dialog>
      );
    }
    default:
      throw Error(n);
  }
}
