import { Vector3 } from 'three';
import { RIFT } from '../level/kits';
import { SURF, TONE } from '../render/palette';
import type { App } from '../boot';
import type { Rift } from '../types';

/**
 * What a map does to a player on it (docs/WORLDS.md): pads throw whoever steps on them, rifts let them in at one end and
 * out at the other, facing its way and as fast as they went in. Players only: enemies walk.
 */
const at = new Vector3(), middle = new Vector3();
/** Half a rift's opening, and how near its plane counts as through. */
const WIDE = 0.95, DEEP = 0.4;

export function createRifts(app: App) {
  const { ctx } = app;
  let wait = 0, padWait = 0;
  function through(rift: Rift, from: 'a' | 'b'): void {
    const p = ctx.player!, body = p.body, to = from === 'a' ? rift.b : rift.a, yawIn = from === 'a' ? rift.yawA : rift.yawB, yaw = from === 'a' ? rift.yawB : rift.yawA;
    burst(rift, middle.copy(body.pos));
    // Going in is walking against the way it lets you out: turn what is left of the look and the speed by the difference.
    const turn = yaw - yawIn + Math.PI, x = body.vel.x, z = body.vel.z, cos = Math.cos(turn), sin = Math.sin(turn);
    p.detachGrapple(false);
    p.yaw += turn;
    const speed = Math.max(5.5, Math.hypot(x, z));
    body.vel.x = x * cos + z * sin; body.vel.z = z * cos - x * sin;
    // Out at the front, whatever the angle in.
    body.pos.set(to.x - Math.sin(yaw) * 0.95, to.y + 0.03, to.z - Math.cos(yaw) * 0.95);
    if (-(body.vel.x * Math.sin(yaw) + body.vel.z * Math.cos(yaw)) < 2) { body.vel.x = -Math.sin(yaw) * speed; body.vel.z = -Math.cos(yaw) * speed; }
    body.onGround = false;
    p.stepOffset = 0;
    p.kickFov(10);
    burst(rift, middle.copy(body.pos));
    ctx.audio.focusIn(); ctx.input.rumble(0.6, 0.4, 140);
    wait = 0.9;
  }
  function burst(rift: Rift, pos: Vector3): void {
    pos.y += 1;
    ctx.effects.strokeBurst(pos, rift.style === 'gamer' ? TONE.PRIMARY : rift.style === 'military' ? TONE.ACCENT : TONE.HEAL, 22, 7, { life: 0.4, size: 0.04 });
    for (let i = 0; i < 10; i++) ctx.effects.particle({ kind: 'drop', pos, vel: at.set(Math.random() * 8 - 4, Math.random() * 5, Math.random() * 8 - 4), hex: SURF[RIFT[rift.style][i % 2]!], size: 0.09, life: 0.45, gravity: 2, drag: 2, glow: true });
  }
  return {
    update(dt: number): void {
      const p = ctx.player;
      wait -= dt; padWait -= dt;
      if (!p?.alive || p.executing) return;
      const body = p.body;
      if (padWait <= 0) for (const pad of ctx.level.pads ?? []) {
        if (Math.hypot(body.pos.x - pad.pos.x, body.pos.z - pad.pos.z) > pad.radius || body.pos.y < pad.pos.y - 0.25 || body.pos.y > pad.pos.y + 0.6 || body.vel.y > 4) continue;
        body.vel.y = pad.velocity.y; body.vel.x += pad.velocity.x; body.vel.z += pad.velocity.z;
        body.onGround = p.jumpRise = false; p.dashCd = 0; p.kickFov(6); p.landDip.kick(-4);
        ctx.audio.wallJump(); ctx.audio.pickup(); ctx.input.rumble(0.4, 0.5, 90);
        ctx.effects.strokeBurst(at.copy(pad.pos), TONE.PRIMARY, 14, 6, { life: 0.3, size: 0.03 });
        padWait = 0.35;
        break;
      }
      if (wait > 0) return;
      for (const rift of ctx.level.rifts ?? []) for (const end of ['a', 'b'] as const) {
        const gate = rift[end], yaw = end === 'a' ? rift.yawA : rift.yawB, dx = body.pos.x - gate.x, dz = body.pos.z - gate.z;
        if (Math.abs(body.pos.y - gate.y) > 1.9) continue;
        const deep = dx * Math.sin(yaw) + dz * Math.cos(yaw), wide = dx * Math.cos(yaw) - dz * Math.sin(yaw);
        if (Math.abs(wide) < WIDE && Math.abs(deep) < DEEP) { through(rift, end); return; }
      }
    },
    reset(): void { wait = padWait = 0; },
  };
}
