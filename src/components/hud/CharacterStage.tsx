'use client';

import { useEffect, useRef, useState } from 'react';
import type { CharacterStage as Stage } from '@/engine/render/stage';
import { heroOf } from '@/engine/heroes';
import type { AbilityInfo } from '@/engine/abilities';

/**
 * The chosen character as its model, to turn and zoom (engine/render/stage.ts). The picture stands in until the model
 * is there, and stays where there is no WebGL. The engine half loads with the page that shows it, not with the menu.
 */
export function CharacterStage({ id, name, line, picture, ability }: { id: string; name: string; line: string; picture: string; ability: AbilityInfo | null }) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  /** The hint gives way to the way back once they have the hang of it. */
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    let made: Stage | null = null, gone = false;
    import('@/engine/render/stage').then(({ CharacterStage: Make }) => {
      if (gone || !host.current) return;
      const drop = (): void => { made?.dispose(); setStage(null); setShown(null); };
      made = new Make(host.current, drop, () => setMoved(true));
      setStage(made);
    }).catch((error: unknown) => console.warn('character stage:', error));
    return () => { gone = true; made?.dispose(); };
  }, []);

  useEffect(() => {
    if (!stage) return;
    let stale = false;
    stage.show(heroOf(id)?.id ?? null).then(there => { if (there && !stale) setShown(id); },
      (error: unknown) => { if (!stale) console.warn(`character ${id || 'operator'}:`, error); });
    return () => { stale = true; };
  }, [stage, id]);

  const live = shown === id;
  return <figure className="character-stage" data-live={live ? '' : undefined}>
    <div className="character-model" ref={host} tabIndex={live ? 0 : undefined} role={live ? 'group' : undefined}
      aria-label={live ? `${name} in 3D. Arrow keys turn, plus and minus zoom, 0 goes back.` : undefined} />
    {live ? null : <img key={id} src={picture} alt="" width={540} height={720} />}
    {live ? <div className="character-tools">
      {moved ? <button type="button" onClick={() => stage?.reset()}>Reset view</button>
        : <span>Drag to turn, <i className="stage-mouse">scroll</i><i className="stage-touch">pinch</i> to zoom</span>}
    </div> : null}
    <figcaption aria-live="polite"><b>{name}</b><span>{line}</span>
      {ability ? <p><em>{ability.name}</em> {ability.line} <small>{ability.cooldown} s</small></p> : <p>No power: only the gun.</p>}</figcaption>
  </figure>;
}
