import * as THREE from 'three';

/** The team's colour on a player, and how far its light panels are lifted from it (render/materials.ts `operatorShader`). */
export const TEAM = { value: new THREE.Color(0x4c7dff) };
const TEAM_TINT = 0.5;

/** Today's look: the game's baked maps times the vertex colours, its masks' faint glaze glow kept (render/materials.ts `operatorShader`). */
export function surface(albedo: THREE.Texture, normal: THREE.Texture, orm: THREE.Texture, coloured: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: albedo, normalMap: normal, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, aoMapIntensity: 0.6, vertexColors: coloured });
  if (coloured) {
    material.onBeforeCompile = shader => {
      shader.uniforms.markColor = TEAM;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float _fx;\nvarying float vFx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = _fx;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 markColor;\nvarying float vFx;')
        .replace('#include <color_fragment>', `#include <color_fragment>
if ( vFx < -0.5 ) diffuseColor.rgb *= ( markColor + ( 1.0 - markColor ) * ( vFx > -0.8 ? ${TEAM_TINT.toFixed(2)} : 0.0 ) * vec3( 0.3, 1.0, 0.3 ) ) / max( vColor.rgb, vec3( 1e-3 ) );`)
        .replace('#include <emissivemap_fragment>', `float glaze = vFx < 0.5 ? mix( 0.3, 1.0, pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 2.0 ) ) : 1.0;
totalEmissiveRadiance += diffuseColor.rgb * max( vFx, 0.0 ) * glaze * 4.0;`);
    };
  }
  return material;
}

/** Roughness, metalness, and the relief: its kind, depth in metres and grain per metre. */
const FINISH: Record<string, { rough: number; metal: number; kind: 0 | 1 | 2 | 3; depth: number; grain: number; mottle: number; coat?: number }> = {
  cloth: { rough: 0.92, metal: 0, kind: 0, depth: 0.00080, grain: 70, mottle: 0.2 },
  fur: { rough: 1, metal: 0, kind: 3, depth: 0.006, grain: 120, mottle: 0.5 },
  leather: { rough: 0.55, metal: 0, kind: 1, depth: 0.00050, grain: 120, mottle: 0.22 },
  rubber: { rough: 0.8, metal: 0, kind: 2, depth: 0.00015, grain: 60, mottle: 0.12 },
  polymer: { rough: 0.5, metal: 0, kind: 2, depth: 0.00005, grain: 60, mottle: 0.1 },
  paint: { rough: 0.46, metal: 0, kind: 2, depth: 0.00006, grain: 30, mottle: 0.16 },
  steel: { rough: 0.5, metal: 0.55, kind: 2, depth: 0.00022, grain: 40, mottle: 0.3 },
  metal: { rough: 0.32, metal: 0.95, kind: 2, depth: 0.00004, grain: 60, mottle: 0.14 },
  skin: { rough: 0.62, metal: 0, kind: 1, depth: 0.00090, grain: 75, mottle: 0.26 },
  wet: { rough: 0.22, metal: 0, kind: 1, depth: 0.00110, grain: 60, mottle: 0.3, coat: 0.8 },
  bone: { rough: 0.58, metal: 0, kind: 3, depth: 0.00080, grain: 60, mottle: 0.28 },
  wood: { rough: 0.7, metal: 0, kind: 3, depth: 0.0014, grain: 55, mottle: 0.35 },
  bark: { rough: 0.95, metal: 0, kind: 3, depth: 0.005, grain: 42, mottle: 0.5 },
  mask: { rough: 0.34, metal: 0, kind: 2, depth: 0.00002, grain: 60, mottle: 0.05, coat: 0.5 },
  // The playable characters': finer skin than the monsters', eyes, combed hair, and cloth in the team's colour.
  face: { rough: 0.52, metal: 0, kind: 1, depth: 0.00022, grain: 190, mottle: 0.07 },
  eye: { rough: 0.12, metal: 0, kind: 2, depth: 0, grain: 1, mottle: 0, coat: 1 },
  hair: { rough: 0.58, metal: 0, kind: 3, depth: 0.0016, grain: 150, mottle: 0.22 },
  team: { rough: 0.8, metal: 0, kind: 0, depth: 0.0006, grain: 70, mottle: 0.12 },
  /** Lifted a little from the tone, so a big garment stays bright on dark ground (today's plate carrier is lifted more, and its red turns peach). */
  teamlight: { rough: 0.85, metal: 0, kind: 0, depth: 0.0008, grain: 70, mottle: 0.16 },
  glass: { rough: 0.05, metal: 0, kind: 2, depth: 0, grain: 1, mottle: 0, coat: 1 },
};
const made = new Map<string, THREE.Material>();

/** A concept's finish: vertex colour with its baked occlusion (alpha), and relief and wear worked out in the model's own space. */
export function concept(name: string): THREE.Material {
  let material = made.get(name);
  if (material) return material;
  const key = name.replace(/^c-/, '');
  if (key === 'glow') {
    const glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffffff });
    glow.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'diffuseColor.rgb *= 0.12; totalEmissiveRadiance *= vColor.rgb * mix( vec3( 1.0 ), vColor.rgb / max( max( vColor.r, vColor.g ), vColor.b ), 0.6 ) * 1.15;'); };
    glow.name = name; made.set(name, glow);
    return glow;
  }
  if (key === 'teamglow' || key === 'teamhot') {
    // Light in the team's colour: eyes, visors and flames; `teamhot` is its brightest, nearly white at the core.
    const glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0xffffff });
    glow.onBeforeCompile = shader => {
      shader.uniforms.teamColor = TEAM;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 teamColor;')
        .replace('#include <emissivemap_fragment>', `diffuseColor.rgb *= 0.08; { float facing = saturate( dot( normal, normalize( vViewPosition ) ) ); totalEmissiveRadiance = ${key === 'teamhot' ? '( pow( teamColor, vec3( 1.1 ) ) * 3.4 + 0.75 * pow( facing, 2.0 ) )' : '( pow( teamColor, vec3( 1.35 ) ) * 1.9 + 0.04 * pow( facing, 6.0 ) )'} * vColor.rgb; }`);
    };
    glow.customProgramCacheKey = () => key;
    glow.name = name; made.set(name, glow);
    return glow;
  }
  const f = FINISH[key];
  if (!f) throw new Error(`no finish ${key}`);
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: f.rough, metalness: f.metal, clearcoat: f.coat ?? 0, clearcoatRoughness: 0.25 });
  if (key === 'glass') { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; }
  m.name = name;
  m.onBeforeCompile = shader => {
    if (key.startsWith('team')) shader.uniforms.teamColor = TEAM;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest;
${key.startsWith('team') ? 'uniform vec3 teamColor;' : ''}
float hash3( vec3 p ) { p = fract( p * 0.3183099 + .1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float vnoise( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
 return mix( mix( mix( hash3( i ), hash3( i + vec3(1,0,0) ), f.x ), mix( hash3( i + vec3(0,1,0) ), hash3( i + vec3(1,1,0) ), f.x ), f.y ),
  mix( mix( hash3( i + vec3(0,0,1) ), hash3( i + vec3(1,0,1) ), f.x ), mix( hash3( i + vec3(0,1,1) ), hash3( i + vec3(1,1,1) ), f.x ), f.y ), f.z ); }
float relief( vec3 p ) {
 vec3 q = p * ${f.grain.toFixed(1)};
 ${f.kind === 0 ? 'vec3 t = p * 1500.0; float weave = ( sin( t.x + t.z ) * sin( t.y ) ) * 0.5; return vnoise( q ) * 1.0 + vnoise( q * 2.7 ) * 0.5 + weave * 0.22 * ( 1.0 - smoothstep( 0.6, 1.6, length( fwidth( t ) ) ) );'
    : f.kind === 1 ? 'float a = abs( vnoise( q ) * 2.0 - 1.0 ), b = abs( vnoise( q * 2.6 + 7.0 ) * 2.0 - 1.0 ); return a * 0.8 + b * 0.5;'
      : f.kind === 2 ? 'return vnoise( q ) + 0.5 * vnoise( q * 3.1 );'
        : 'vec3 s = vec3( q.x, q.y * 0.18, q.z ); return abs( vnoise( s ) * 2.0 - 1.0 ) + 0.5 * vnoise( s * 2.7 ) + 0.25 * vnoise( q * 2.0 );'}
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 1.0 + ${f.mottle.toFixed(2)} * ( vnoise( vRest * 21.0 ) + 0.6 * vnoise( vRest * 63.0 ) - 0.8 );
diffuseColor.rgb *= mix( 0.55, 1.0, vColor.a );
${key === 'team' ? 'diffuseColor.rgb *= teamColor;' : key === 'teamlight' ? `diffuseColor.rgb *= teamColor + ( 1.0 - teamColor ) * 0.20 * vec3( 0.3, 1.0, 0.3 );` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + 0.22 * ( vnoise( vRest * 34.0 ) - 0.5 ), 0.04, 1.0 );')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float h0 = relief( vRest ); vec3 dx = dFdx( vRest ), dy = dFdy( vRest );
 float fade = 1.0 - smoothstep( 0.25, 1.1, length( fwidth( vRest ) ) * ${f.grain.toFixed(1)} );
 vec2 dh = vec2( relief( vRest + dx ) - h0, relief( vRest + dy ) - h0 ) * ${f.depth.toFixed(5)} * fade;
 vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
 float det = dot( sx, r1 ); vec3 g = sign( det ) * ( dh.x * r1 + dh.y * r2 );
 normal = normalize( abs( det ) * normal - g ); }`)
      // The masks' faint glaze glow, as the game gives today's.
      .replace('#include <emissivemap_fragment>', key === 'mask' ? 'totalEmissiveRadiance += diffuseColor.rgb * 0.52 * mix( 0.3, 1.0, pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 2.0 ) );' : '')
      .replace('#include <aomap_fragment>', `float ao = vColor.a; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix( 0.7, 1.0, ao );`);
  };
  m.customProgramCacheKey = () => key;
  made.set(name, m);
  return m;
}
