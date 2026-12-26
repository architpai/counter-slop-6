"""
Physical skies for the realistic tiers (docs/VISUALS.md, R1).

Renders each map mood's sky with Blender's physical sky (Multiple Scattering)
and the sun where that map's `sunDir` puts it, then writes, per map:

  public/sky/<map>/env.hdr    1024 x 512 RGBE equirect, the PMREM environment source (three
                              makes a 256 cube from it, the size of the RoomEnvironment Low
                              uses, so the sky landing changes no shader program)
  public/sky/<map>/sky.webp   2048 x 1024 sRGB equirect, the visible sky (lossless WebP)
  public/sky/<map>/sky.json   sun irradiance, sky irradiance as 9 SH coefficients,
                              the horizon (fog) colour and the background scale

Both images use three.js's equirect layout (u = atan(z, x) / 2pi + 0.5, top row
straight up), in three's axes (y up). No sun disc is drawn into either image:
the directional light is the sun, and the dome shader draws its disc. Below
the horizon, the environment sees a neutral grey floor as bright as the map's
own sunlit ground (bounce light), and the visible sky repeats the colour of the
lowest degree above the horizon, which is also the fog colour, so the sky
meets the fog without a step.

Units: every radiance and irradiance is scaled so a white horizontal surface
in full sun (sun plus sky) has radiance 1, i.e. its irradiance is pi. So the
game's light intensities come straight from the atmosphere model, and the
per-map `exposure` in the mood only sets the look.

Regenerate (a few seconds; the sun direction must match each level's mood):

  /opt/homebrew/bin/blender --background --factory-startup --python tools/blender/sky.py
  /opt/homebrew/bin/blender --background --factory-startup --python tools/blender/sky.py -- downtown

The unit test `tests/sky.test.ts` fails when a mood's sunDir and its sky.json disagree.
"""

import json
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

# Sun directions in three's axes (towards the sun, any length), copied from each level's mood.
# Training has no sunDir in its mood, so it uses the renderer default (render/index.ts SUN_DIR).
# Atmosphere: air and aerosol densities (1 = Blender's clear-day default) and the planet's ground
# albedo. `floor` is the albedo (luminance) of the map's own ground, which lights everything from
# below. Grey on purpose: the probe cannot tell indoors from out, and a lawn's green bounce turned
# every ceiling and eave underside olive. The warm or cool mood comes from the game's grade and haze.
MAPS = {
    # A clear morning that three other skies have leaked into: the gamer world's violet in the west, the war's amber in the
    # east, the dead's green in the north, the city's own blue left to the south and overhead (`tint`, below).
    'downtown': {'sun': (-90, 115, -160), 'air': 1.0, 'aerosol': 0.8, 'ozone': 1.0, 'ground': 0.25, 'floor': 0.29,
                 'tint': {'around': [(0, (1.55, 1.0, 0.5)), (90, (1.0, 0.95, 1.1)), (180, (1.2, 0.62, 1.5)), (270, (0.62, 1.35, 0.85))], 'top': (0.95, 0.88, 1.2),
                          'share': 0.62, 'cracks': 7}},
    # A warm, slightly hazy late afternoon over lawns (the physical sky at this sun height is
    # plain daylight; the game's grade and horizon haze make it warm).
    'house': {'sun': (150, 153, 160), 'air': 1.0, 'aerosol': 1.6, 'ozone': 1.0, 'ground': 0.3, 'floor': 0.18},
    # Sun-baked and dusty: more aerosol whitens the horizon; sand underfoot.
    'mexico': {'sun': (70, 105, -150), 'air': 1.0, 'aerosol': 2.4, 'ozone': 1.0, 'ground': 0.4, 'floor': 0.37},
    # Dusk over a city: the sky rendered with the sun 1 degree under the west-south-west horizon (`twilight`,
    # the elevation the sky is drawn for), a little urban aerosol, grey asphalt and paving underfoot. `sun` is the
    # mood's direction, the same bearing 10 degrees up: Low's weak orange sunset light. The realistic tiers get no
    # direct sun (sky.json `sun` is zero): the sky's afterglow and the map's own neon light them.
    'shibuya': {'sun': (-110, 27, 105), 'twilight': -1.0, 'air': 1.0, 'aerosol': 1.2, 'ozone': 1.0, 'ground': 0.25,
                'floor': 0.27},
    # The three worlds (docs/WORLDS.md). `tint`: colours the sky is washed with, by bearing (0 east, 90 south, 180 west,
    # 270 north) and by height, on top of the physical sky; its brightness stays the physical one's.
    # An arcade at night: the last light gone, violet over magenta. `sun` is Low's weak violet key.
    # `moon`: a night's one direct light, along `sun`: its colour, and how much of the light on open ground is its.
    'arcade': {'sun': (90, 70, 120), 'twilight': -2.0, 'moon': ((0.78, 0.62, 1.0), 0.3), 'air': 1.0, 'aerosol': 1.6, 'ozone': 1.0, 'ground': 0.25, 'floor': 0.2,
               'tint': {'around': [(0, (1.25, 0.5, 1.25)), (120, (0.75, 0.6, 1.6)), (240, (1.45, 0.5, 1.05))], 'top': (0.75, 0.62, 1.7), 'share': 0.85}},
    # A dusty evening on an airfield: heavy aerosol, sand underfoot, everything gone amber.
    'outpost': {'sun': (-140, 92, -90), 'air': 1.0, 'aerosol': 3.2, 'ozone': 1.0, 'ground': 0.4, 'floor': 0.34,
                'tint': {'around': [(0, (1.3, 0.96, 0.62))], 'top': (1.05, 1.0, 0.92), 'share': 0.75}},
    # A sick moon over a churchyard: the light of a dusk with its red taken out.
    'gravehollow': {'sun': (-80, 90, -120), 'twilight': -3.0, 'moon': ((0.74, 1.0, 0.86), 0.62), 'air': 1.0, 'aerosol': 1.0, 'ozone': 1.6, 'ground': 0.2, 'floor': 0.16,
                    'tint': {'around': [(0, (0.55, 1.25, 1.02)), (270, (0.62, 1.4, 0.75))], 'top': (0.42, 1.12, 0.98), 'share': 0.9}},
    'training': {'sun': (0.38, 0.82, 0.42), 'air': 1.0, 'aerosol': 1.0, 'ozone': 1.0, 'ground': 0.3, 'floor': 0.32},
}

WIDTH, HEIGHT = 2048, 1024
ENV_WIDTH, ENV_HEIGHT = 1024, 512
SUN_RES = 96
# Share of the sunlit floor's radiance the environment sees from below (see build()).
BOUNCE = 0.3
LUMA = np.array([0.2126, 0.7152, 0.0722])


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def to_blender(d):
    """three (x, y up, z) to Blender (x, y, z up)."""
    return np.array([d[0], -d[2], d[1]])


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_depth = '32'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.resolution_percentage = 100
    world = bpy.data.worlds.new('sky')
    scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    nodes.clear()
    sky = nodes.new('ShaderNodeTexSky')
    background = nodes.new('ShaderNodeBackground')
    output = nodes.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(sky.outputs['Color'], background.inputs['Color'])
    world.node_tree.links.new(background.outputs['Background'], output.inputs['Surface'])
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, sky, camera


def set_sky(sky, spec, disc):
    b = to_blender(unit(spec['sun']))
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.asin(b[2])
    # The sun lands at (cos(e) sin(r), cos(e) cos(r), sin(e)); check_sun verifies it on every run.
    sky.sun_rotation = math.atan2(b[0], b[1]) % (2 * math.pi)
    sky.sun_disc = disc
    sky.sun_intensity = 1.0
    sky.altitude = 100.0
    sky.air_density = spec['air']
    sky.aerosol_density = spec['aerosol']
    sky.ozone_density = spec['ozone']
    sky.ground_albedo = spec['ground']


def render(scene, width, height):
    """Render the current camera to float RGB, rows top to bottom."""
    scene.render.resolution_x, scene.render.resolution_y = width, height
    path = os.path.join(tempfile.gettempdir(), 'cs6-sky-render.exr')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(path, check_existing=False)
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(height, width, 4)[::-1, :, :3].astype(np.float64)


def render_equirect(scene, camera, width, height):
    camera.data.type = 'PANO'
    camera.data.panorama_type = 'EQUIRECTANGULAR'
    # Looking down Blender +x (three +x) with z up: the image centre is three's u = 0.5,
    # and the left half is Blender +y (three -z), as in three's equirect layout.
    camera.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    camera.location = (0, 0, 0)
    return render(scene, width, height)


def directions(width, height):
    """Unit direction (three axes) and solid angle of every equirect pixel, rows top to bottom."""
    u = (np.arange(width) + 0.5) / width
    v = 1 - (np.arange(height) + 0.5) / height
    phi = (u - 0.5) * 2 * math.pi
    lat = (v - 0.5) * math.pi
    phi, lat = np.meshgrid(phi, lat)
    d = np.stack([np.cos(lat) * np.cos(phi), np.sin(lat), np.cos(lat) * np.sin(phi)], axis=-1)
    omega = (2 * math.pi / width) * (math.pi / height) * np.cos(lat)
    return d, omega


def sun_irradiance(scene, sky, camera, spec):
    """Normal irradiance of the sun disc alone: a narrow view on the sun, disc minus no disc."""
    fov = math.radians(2.0)
    camera.data.type = 'PERSP'
    camera.data.sensor_fit = 'HORIZONTAL'
    camera.data.angle = fov
    b = to_blender(unit(spec['sun']))
    # A camera looks down its -z; aim it along the sun with z up.
    camera.rotation_mode = 'QUATERNION'
    camera.rotation_quaternion = Vector(b).to_track_quat('-Z', 'Y')
    set_sky(sky, spec, True)
    lit = render(scene, SUN_RES, SUN_RES)
    set_sky(sky, spec, False)
    bare = render(scene, SUN_RES, SUN_RES)
    camera.rotation_mode = 'XYZ'
    pixel = (2 * math.tan(fov / 2) / SUN_RES) ** 2
    return np.clip(lit - bare, 0, None).reshape(-1, 3).sum(axis=0) * pixel


def check_sun(scene, sky, camera, spec):
    """The disc must land where three's equirect lookup expects the sun."""
    set_sky(sky, spec, True)
    image = render_equirect(scene, camera, 512, 256)
    row, col = np.unravel_index(np.argmax(image @ LUMA), image.shape[:2])
    d, _ = directions(512, 256)
    angle = math.degrees(math.acos(np.clip(d[row, col] @ unit(spec['sun']), -1, 1)))
    if angle > 1.5:
        raise SystemExit(f'sun disc at {d[row, col]} is {angle:.1f} deg off the mood direction {unit(spec["sun"])}')


def sh9(radiance, d, omega):
    """Radiance projected onto three's real SH basis (SphericalHarmonics3.getBasisAt)."""
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    basis = [
        0.282095 * np.ones_like(x),
        0.488603 * y, 0.488603 * z, 0.488603 * x,
        1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1),
        1.092548 * x * z, 0.546274 * (x * x - y * y),
    ]
    return [(radiance * (b * omega)[..., None]).reshape(-1, 3).sum(axis=0) for b in basis]


def downsample(image, factor):
    h, w, c = image.shape
    return image.reshape(h // factor, factor, w // factor, factor, c).mean(axis=(1, 3))


def srgb(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * np.power(linear, 1 / 2.4) - 0.055)


def save(pixels, path, file_format, is_float, quality=100):
    """Write rows-top-to-bottom RGB through a Blender image (it flips to bottom-up)."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new('out', width, height, alpha=False, float_buffer=is_float)
    image.colorspace_settings.name = 'Linear Rec.709' if is_float else 'Non-Color'
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[..., :3] = pixels[::-1]
    image.pixels.foreach_set(rgba.ravel())
    scene = bpy.context.scene
    settings = scene.render.image_settings
    settings.file_format = file_format
    settings.color_mode = 'RGB'
    if file_format == 'WEBP':
        settings.quality = quality
        settings.color_depth = '8'
    image.save_render(path, scene=scene)
    bpy.data.images.remove(image)
    settings.file_format = 'OPEN_EXR'
    settings.color_depth = '32'


def washed(radiance, d, tint):
    """The sky multiplied by `tint`'s colours: round the horizon by bearing, towards `top` overhead. Brightness is kept."""
    bearing = np.degrees(np.arctan2(d[..., 2], d[..., 0])) % 360
    stops = sorted(tint['around'])
    at = [s[0] for s in stops] + [stops[0][0] + 360]
    colours = np.array([s[1] for s in stops] + [stops[0][1]], dtype=np.float64)
    turn = np.where(bearing < at[0], bearing + 360, bearing)
    field = np.stack([np.interp(turn, at, colours[:, k]) for k in range(3)], axis=-1)
    up = np.clip(d[..., 1], 0, 1)[..., None] ** 0.8
    field = field * (1 - up) + np.array(tint['top']) * up
    field = 1 + (field - 1) * tint['share']
    out = radiance * field
    out *= ((radiance @ LUMA) / np.maximum(out @ LUMA, 1e-9))[..., None]
    if 'cracks' in tint:
        # Where the skies meet, the seams show: thin bright breaks, jagged in steps like a bad picture.
        rows = np.round(np.degrees(np.arcsin(np.clip(d[..., 1], -1, 1))) / 1.6)
        glow = np.zeros(bearing.shape)
        for i in range(tint['cracks']):
            middle = i * 360 / tint['cracks'] + 11
            wander = 9 * np.sin(rows * 0.31 + i * 2.1) + 5 * np.sin(rows * 1.7 + i * 4.3)
            off = np.abs((bearing - middle - wander + 180) % 360 - 180)
            height = np.clip((d[..., 1] - 0.03) / 0.06, 0, 1) * np.clip((0.8 - d[..., 1]) / 0.35, 0, 1)
            glow += np.exp(-(off / 0.55) ** 2) * height + 0.16 * np.exp(-(off / 5) ** 2) * height
        hue = field / np.maximum(field.max(axis=-1, keepdims=True), 1e-6)
        out += glow[..., None] * hue ** 2 * np.percentile(radiance @ LUMA, 70) * 0.9
    return out


def below_horizon(direction, elevation):
    """`direction` (three axes) turned to `elevation` degrees on the same bearing."""
    d = unit(direction)
    across = math.hypot(d[0], d[2])
    e = math.radians(elevation)
    return (d[0] / across * math.cos(e), math.sin(e), d[2] / across * math.cos(e))


def build(key):
    spec = MAPS[key]
    scene, sky, camera = reset()
    if 'twilight' in spec:
        # Blue hour: the sun is under the horizon, so there is no disc to find and no direct sun.
        e_sun = np.zeros(3)
        set_sky(sky, {**spec, 'sun': below_horizon(spec['sun'], spec['twilight'])}, False)
    else:
        check_sun(scene, sky, camera, spec)
        e_sun = sun_irradiance(scene, sky, camera, spec)
        set_sky(sky, spec, False)
    radiance = render_equirect(scene, camera, WIDTH, HEIGHT)
    d, omega = directions(WIDTH, HEIGHT)
    if 'tint' in spec:
        radiance = washed(radiance, d, spec['tint'])
    sun = unit(spec['sun'])
    e_sky_up = (radiance * (np.clip(d[..., 1], 0, None) * omega)[..., None]).reshape(-1, 3).sum(axis=0)
    if 'moon' in spec:
        colour, share = spec['moon']
        colour = np.array(colour)
        e_sun = colour / float(colour @ LUMA) * float(e_sky_up @ LUMA) * share / (1 - share) / sun[1]
    # A white horizontal surface in full sun gets radiance 1 (irradiance pi).
    scale = math.pi / float((e_sun * sun[1] + e_sky_up) @ LUMA)
    radiance *= scale
    e_sun *= scale
    lat = np.degrees(np.arcsin(np.clip(d[..., 1], -1, 1)))
    # The lowest degree: a wider band averages in the bluer sky above and leaves a step where
    # the sky meets the fog.
    horizon = radiance[(lat >= 0) & (lat <= 1)].mean(axis=0)
    # Below the horizon the planet's distant ground is replaced. The environment sees the map's
    # own floor, hazed into the horizon over 8 degrees: the bounce light on shaded walls and on
    # enemies' undersides. A sunlit floor's radiance is its albedo (its irradiance is pi), but
    # the probe lights interiors and undersides too, where little of that floor is in view, so
    # only BOUNCE of it counts. The visible sky shows the horizon colour below the horizon,
    # which is what the fog fades to anyway.
    below = lat < 0
    haze = np.clip(-lat / 8, 0, 1)[..., None]
    floor = np.full(3, spec['floor'] * BOUNCE)
    lit = np.where(below[..., None], horizon * (1 - haze) + floor * haze, radiance)
    visible = np.where(below[..., None], horizon, radiance)
    # The background keeps its brightest 0.2 % (the halo around the sun) at white.
    peak = float(np.percentile((visible @ LUMA)[lat > -2], 99.8))
    out = os.path.join(ROOT, 'public', 'sky', key)
    os.makedirs(out, exist_ok=True)
    env = downsample(lit, WIDTH // ENV_WIDTH)
    save(env, os.path.join(out, 'env.hdr'), 'HDR', True)
    save(srgb(visible / peak), os.path.join(out, 'sky.webp'), 'WEBP', False, 100)
    record = {
        'map': key,
        'generator': 'tools/blender/sky.py (Blender physical sky, Multiple Scattering)',
        'sunDir': [round(float(v), 5) for v in sun],
        'atmosphere': {k: spec[k] for k in ('air', 'aerosol', 'ozone', 'ground', 'floor', 'twilight', 'moon') if k in spec},
        'sun': [round(float(v), 5) for v in e_sun],
        'sh': [[round(float(v), 5) for v in c] for c in sh9(lit, d, omega)],
        'fog': [round(float(v), 5) for v in horizon],
        'background': round(peak, 5),
    }
    with open(os.path.join(out, 'sky.json'), 'w') as file:
        # One line per field keeps the diff of a re-render readable.
        file.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in record.items()) + '\n}\n')
    sizes = {name: os.path.getsize(os.path.join(out, name)) for name in ('env.hdr', 'sky.webp', 'sky.json')}
    sky_share = float((e_sky_up * scale) @ LUMA) / math.pi
    print(f'SKY {key}: sun {record["sun"]} sky share {sky_share:.2f} fog {record["fog"]} '
          f'background {peak:.3f} bytes {sizes}')


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    # `--out DIR` is for tools/blender/msi.sh, which copies that folder back: the sky goes to public/sky/<map> as ever.
    if '--out' in argv:
        at = argv.index('--out')
        argv = argv[:at] + argv[at + 2:]
    for key in argv or list(MAPS):
        if key not in MAPS:
            raise SystemExit(f'unknown map {key}; one of {", ".join(MAPS)}')
        build(key)


main()
