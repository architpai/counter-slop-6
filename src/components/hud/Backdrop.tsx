/**
 * What the menus stand in front of: the chosen map's picture, torn open on the other worlds. The colours are the
 * world's too (globals.css, `[data-world]`).
 */
const WORLDS = ['downtown', 'arcade', 'outpost', 'gravehollow'] as const;
export type WorldKey = (typeof WORLDS)[number];

/** The training ground and maps off the picker wear Downtown's colours. */
export const worldOf = (key: string | undefined): WorldKey => WORLDS.find(world => world === key) ?? 'downtown';
export const worldNumber = (key: string): string => String(WORLDS.indexOf(worldOf(key)) + 1).padStart(2, '0');

const picture = (world: WorldKey): string => `/maps/${world}.webp`;

/** `open`: the game shows through behind an in-match menu, so only the tears are drawn. */
export function Backdrop({ world, open }: { world: WorldKey; open: boolean }) {
  return <div className="backdrop" aria-hidden="true">
    {open ? null : <img className="backdrop-world" key={world} src={picture(world)} alt="" />}
    {WORLDS.filter(other => other !== world).map((other, i) =>
      <i className={`tear tear-${i + 1}`} key={other}><img src={picture(other)} alt="" /></i>)}
  </div>;
}

/** Words with a slice out of place. The copies are drawn by the stylesheet and not read out. */
export function Glitch({ text, className = '' }: { text: string; className?: string }) {
  return <span className={`glitch ${className}`} data-text={text}>{text}</span>;
}
