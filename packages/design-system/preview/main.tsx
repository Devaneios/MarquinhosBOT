import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as UI from '@marquinhos/design-system';
import '@marquinhos/design-system/styles.css';
import './preview.css';

function Gallery() {
  const [dialog, setDialog] = useState(false),
    [query, setQuery] = useState('Luna'),
    [mode, setMode] = useState('Dia'),
    [fixed, setFixed] = useState(false);
  return (
    <main>
      <header>
        <b>MARQUINHOS / UI</b>
        <h1>Biblioteca de componentes</h1>
      </header>
      <UI.Toolbar label="Ações">
        <UI.Button leading="Plus" onClick={() => setDialog(true)}>
          Criar
        </UI.Button>
        <UI.Button pressed={fixed} onClick={() => setFixed(!fixed)}>
          Fixar
        </UI.Button>
        <UI.Button tone="Danger">Excluir</UI.Button>
      </UI.Toolbar>
      <UI.Dialog
        title="Nova coleção"
        open={dialog}
        onDismiss={() => setDialog(false)}
        actions={
          <UI.Button onClick={() => setDialog(false)}>Concluir</UI.Button>
        }
      >
        <UI.Field label="Nome" />
      </UI.Dialog>
      <div className="gallery">
        <section>
          <h2>Controles</h2>
          <UI.Field
            label="Busca"
            type="search"
            value={query}
            onClear={() => setQuery('')}
            onChange={(e) => setQuery(e.target.value)}
          />
          <UI.Select label="Ordem">
            <option>Mais recentes</option>
            <option>Nome</option>
          </UI.Select>
          <UI.SegmentedControl
            label="Período"
            options={['Dia', 'Semana', 'Mês'].map((value) => ({
              value,
              label: value,
            }))}
            value={mode}
            onChange={setMode}
          />
          <UI.Switch label="Sons" defaultChecked />
          <UI.Checkbox label="Exibir dicas" defaultChecked />
          <UI.Radio name="access" defaultChecked label="Amigos" />
          <UI.Radio name="access" label="Todos" />
          <div className="keys">
            {UI.variants.Keycap.Kind.filter(
              (k) => !['Wide', 'Medium', 'Space'].includes(k),
            ).map((kind, i) => (
              <UI.Keycap key={kind} kind={kind} preview={'LUNA'[i]}>
                {'LUNA'[i]}
              </UI.Keycap>
            ))}
            <UI.Keycap kind="Medium" aria-label="Apagar">
              ⌫
            </UI.Keycap>
          </div>
        </section>
        <section>
          <h2>Conteúdo</h2>
          <UI.Panel depth="Raised">
            <UI.Stat label={mode} trend="Up" delta="+12">
              1.280
            </UI.Stat>
            <UI.Progress label="Meta" value={60} />
          </UI.Panel>
          <ul>
            <UI.ListItem
              current
              leading={<UI.Avatar label="Luna" presence="Online" />}
              description="Disponível"
              trailing={<UI.Badge tone="Success">Online</UI.Badge>}
            >
              Luna
            </UI.ListItem>
          </ul>
          <UI.Disclosure label="Detalhes">Preferências da sala</UI.Disclosure>
          <UI.Card eyebrow="COLEÇÃO" mode="Selected">
            <strong>Favoritos</strong>
            <span>Itens que você marcou para consultar depois.</span>
          </UI.Card>
          <UI.MenuItem leading={<UI.Icon name="Settings" />}>
            Preferências
          </UI.MenuItem>
        </section>
        <section>
          <h2>Feedback</h2>
          <UI.Alert title="Atenção" tone="Warning">
            A rodada termina em breve.
          </UI.Alert>
          {UI.variants.Banner.Tone.map((tone) => (
            <UI.Banner
              key={tone}
              title="Atualização"
              tone={tone}
              icon={<UI.Icon name="Trophy" />}
            >
              Novo recorde
            </UI.Banner>
          ))}
          <div className="keys">
            {UI.variants.Icon.Name.map((name) => (
              <UI.Icon key={name} name={name} label={name} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Gallery />);
