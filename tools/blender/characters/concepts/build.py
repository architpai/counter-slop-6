"""
Build the enemy redesign concepts, one GLB each, several Blenders at once:

    tools/blender/msi.sh --background --factory-startup --python tools/blender/characters/concepts/build.py \
        -- --out tools/characters/.build/concepts [--only grunt-a,rusher]

`npm run concepts` runs this and packs the viewer (tools/characters/concepts/build.mjs).
"""

import json
import os
import subprocess
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
KINDS = ('grunt', 'rusher', 'heavy', 'sniper', 'bomber', 'shield', 'flyer', 'medic', 'breacher', 'carrier', 'turret', 'packleader', 'smoker',
         'rubberbander', 'sapper', 'parry', 'boss', 'hitbox', 'lagspike', 'aimbot', 'ragequit', 'moderator', 'player', 'hero')
JOBS = 8
# The playable characters (player.py); every other kind has versions a, b and c.
HEROES = tuple(f'{h}{v}' for h in ('respawned', 'protagonist', 'vanguard', 'finalboss', 'playerone') for v in 'ABCD')
PLAYERS = ('protagonist', 'playerone', 'speedrunner', 'vanguard', 'ronin', 'lastrecruit', 'ace', 'hunter', 'respawned', 'finalboss')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    out = os.path.abspath(argv[argv.index('--out') + 1])
    os.makedirs(out, exist_ok=True)
    if '--one' in argv:
        ident = argv[argv.index('--one') + 1]
        kind, which = ident.split('-')
        model = getattr(__import__(kind), which)()
        meta = model.finish(out)
        with open(os.path.join(out, f'{ident}.json'), 'w') as f:
            json.dump(meta, f)
        return
    only = argv[argv.index('--only') + 1].split(',') if '--only' in argv else list(KINDS)
    idents = [f'{k}-{v}' for k in KINDS for v in ({'player': PLAYERS, 'hero': HEROES}.get(k, 'abc'))
              if (k in only or 'enemies' in only and k not in ('player', 'hero') or f'{k}-{v}' in only) and os.path.exists(os.path.join(HERE, f'{k}.py'))]

    def run(ident):
        t = time.time()
        r = subprocess.run([bpy.app.binary_path, '--background', '--factory-startup', '--python-exit-code', '3', '--python', os.path.abspath(__file__),
                            '--', '--out', out, '--one', ident], capture_output=True, text=True)
        ok = r.returncode == 0 and os.path.exists(os.path.join(out, f'{ident}.glb'))
        note = open(os.path.join(out, f'{ident}.json')).read() if ok else (r.stdout + r.stderr)[-3500:]
        print(f"{'ok  ' if ok else 'FAIL'} {ident} {time.time() - t:.0f}s {note}", flush=True)
        return ok

    with ThreadPoolExecutor(JOBS) as pool:
        good = list(pool.map(run, idents))
    if not all(good):
        sys.exit(1)


try:
    main()
except SystemExit:
    raise
except Exception:
    traceback.print_exc()
    sys.stdout.flush()
    os._exit(3)
