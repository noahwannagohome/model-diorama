import { useEffect, useMemo, useState } from 'react';
import { loadBuiltins, loadMine, saveMine, type Entry } from '../spec/load';
import type { ModelSpec } from '../spec/schema';
import { Gallery } from './Gallery';
import { Viewer } from './Viewer';
import { ImportDialog } from './ImportDialog';

const readHash = () => decodeURIComponent(location.hash.replace(/^#/, ''));

export function App() {
  const builtins = useMemo(loadBuiltins, []);
  const [mine, setMine] = useState<Entry[]>(loadMine);
  const [route, setRoute] = useState(readHash);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const entries = useMemo(() => {
    const ids = new Set(mine.map((m) => m.id));
    return [...builtins.filter((b) => !ids.has(b.id)), ...mine];
  }, [builtins, mine]);

  const current = entries.find((e) => e.model && e.id === route)?.model;

  const addModel = (model: ModelSpec) => {
    const next = [...mine.filter((m) => m.id !== model.id), { id: model.id, model, mine: true }];
    setMine(next);
    saveMine(next.map((m) => m.model!));
    setImporting(false);
    location.hash = model.id;
  };

  const removeModel = (id: string) => {
    const next = mine.filter((m) => m.id !== id);
    setMine(next);
    saveMine(next.map((m) => m.model!));
  };

  return (
    <>
      {current ? (
        <Viewer key={current.id} model={current} onBack={() => (location.hash = '')} />
      ) : (
        <Gallery tab={route === 'tech' ? 'tech' : 'models'} entries={entries} onImport={() => setImporting(true)} onRemove={removeModel} />
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} onAdd={addModel} />}
    </>
  );
}
