import bpy, sys, json, math, os, re, traceback
from mathutils import Matrix, Vector, Quaternion

ARGS = sys.argv[sys.argv.index('--') + 1:]
JOB = json.load(open(ARGS[0], encoding='utf-8'))
STATUS = JOB['status']
GLASS_CURVE = 3.0


def status(text):
    with open(STATUS, 'w', encoding='utf-8') as f:
        f.write(text)


LAST = {'text': ''}


def on_stats(text, *rest):
    text = str(text)
    sample = re.search(r'Sample (\d+)/(\d+)', text)
    left = re.search(r'Remaining:\s*([\d:.]+)', text)
    if 'Denois' in text:
        now = 'denoising'
    elif sample:
        now = 'rendering %s %s %s' % (sample.group(1), sample.group(2), left.group(1) if left else '')
    else:
        return
    if now != LAST['text']:
        LAST['text'] = now
        status(now.strip())


def gpu(scene):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = 'GPU'
                return kind
        except TypeError:
            pass
    scene.cycles.device = 'CPU'
    return 'CPU'


def matrix(values):
    return Matrix([values[i::4] for i in range(4)])


def principled(mat):
    if not mat or not mat.use_nodes:
        return None
    return next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)


def lift_layers(objects, layers):
    if not layers:
        return
    for o in objects:
        if o.type != 'MESH':
            continue
        slots = {i for i, s in enumerate(o.material_slots) if s.material and s.material.name in {'livrea_m%d' % n for n in layers}}
        if not slots:
            continue
        mesh = o.data
        scale = max(o.matrix_world.to_scale())
        step = 0.0015 / scale if scale > 0 else 0.0015
        moved = set()
        for poly in mesh.polygons:
            if poly.material_index not in slots:
                continue
            for vi in poly.vertices:
                if vi in moved:
                    continue
                moved.add(vi)
                v = mesh.vertices[vi]
                v.co = v.co + v.normal * step
        mesh.update()


def see_through(mat, node, original, below, clip=False):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
    if out is None or not out.inputs['Surface'].links:
        return
    solid = out.inputs['Surface'].links[0].from_socket
    alpha = original.outputs['Alpha']

    def math(op, a, b):
        m = nodes.new('ShaderNodeMath')
        m.operation = op
        if isinstance(a, float):
            m.inputs[0].default_value = a
        else:
            links.new(a, m.inputs[0])
        if isinstance(b, float):
            m.inputs[1].default_value = b
        else:
            links.new(b, m.inputs[1])
        return m.outputs[0]

    def mix(fac, a, b):
        m = nodes.new('ShaderNodeMixShader')
        if isinstance(fac, float):
            m.inputs[0].default_value = fac
        else:
            links.new(fac, m.inputs[0])
        links.new(a, m.inputs[1])
        links.new(b, m.inputs[2])
        return m.outputs[0]

    clear = nodes.new('ShaderNodeBsdfTransparent').outputs[0]
    if clip:
        links.new(mix(math('LESS_THAN', alpha, 0.5), solid, clear), out.inputs['Surface'])
        return
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    links.new(original.outputs['Color'], diffuse.inputs['Color'])
    glossy = nodes.new('ShaderNodeBsdfGlossy')
    glossy.inputs['Roughness'].default_value = 0.03
    fresnel = nodes.new('ShaderNodeFresnel')
    fresnel.inputs['IOR'].default_value = 1.5
    tinted = mix(math('POWER', alpha, GLASS_CURVE), nodes.new('ShaderNodeBsdfTransparent').outputs[0], diffuse.outputs[0])
    pane = mix(fresnel.outputs[0], tinted, glossy.outputs[0])
    pane = mix(math('LESS_THAN', alpha, 0.02), pane, clear)
    links.new(mix(math('LESS_THAN', alpha, below), solid, pane), out.inputs['Surface'])


def setting(node, name, prop, value):
    if name and name in node.inputs:
        try:
            node.inputs[name].default_value = value
            return True
        except (TypeError, ValueError, AttributeError):
            pass
    if prop and hasattr(node, prop):
        try:
            setattr(node, prop, value)
            return True
        except (TypeError, ValueError, AttributeError):
            pass
    return False


def glare(tree, kinds):
    node = tree.nodes.new('CompositorNodeGlare')
    for menu, enum in kinds:
        if setting(node, 'Type', 'glare_type', menu if 'Type' in node.inputs else enum):
            break
    setting(node, 'Quality', 'quality', 'High' if 'Quality' in node.inputs else 'HIGH')
    return node


def glow(scene):
    scene.render.use_compositing = True
    if hasattr(scene, 'compositing_node_group'):
        tree = bpy.data.node_groups.new('Livrea glow', 'CompositorNodeTree')
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        sink = tree.nodes.new('NodeGroupOutput').inputs[0]
        scene.compositing_node_group = tree
    else:
        scene.use_nodes = True
        tree = scene.node_tree
        tree.nodes.clear()
        sink = tree.nodes.new('CompositorNodeComposite').inputs['Image']
    layers = tree.nodes.new('CompositorNodeRLayers')

    bloom = glare(tree, (('Bloom', 'BLOOM'), ('Fog Glow', 'FOG_GLOW')))
    setting(bloom, 'Threshold', 'threshold', 0.8)
    setting(bloom, 'Smoothness', None, 0.5)
    setting(bloom, 'Strength', None, 0.35)
    setting(bloom, 'Size', None, 0.75)
    setting(bloom, None, 'size', 9)
    setting(bloom, None, 'mix', -0.6)

    streaks = glare(tree, (('Streaks', 'STREAKS'),))
    setting(streaks, 'Threshold', 'threshold', 1.2)
    setting(streaks, 'Smoothness', None, 0.5)
    setting(streaks, 'Strength', None, 0.18)
    setting(streaks, 'Tint', None, (0.7, 0.82, 1.0, 1.0))
    setting(streaks, 'Streaks', 'streaks', 2)
    setting(streaks, 'Streaks Angle', 'angle_offset', 0.0)
    setting(streaks, 'Iterations', 'iterations', 4)
    setting(streaks, 'Fade', 'fade', 0.95)
    setting(streaks, 'Color Modulation', 'color_modulation', 0.0)
    setting(streaks, None, 'mix', -0.8)

    tree.links.new(layers.outputs['Image'], bloom.inputs['Image'])
    tree.links.new(bloom.outputs['Image'], streaks.inputs['Image'])
    tree.links.new(streaks.outputs['Image'], sink)


def film(path):
    import numpy as np
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)

    def smooth(a, b, x):
        t = np.clip((x - a) / (b - a), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    c = np.clip(px[..., :3], 0.0, 1.0)
    lum = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    c = c + (c * c * (3.0 - 2.0 * c) - c) * 0.55
    cool, warm = np.array([0.9, 0.98, 1.06], np.float32), np.array([1.05, 1.0, 0.94], np.float32)
    tone = cool + (warm - cool) * smooth(0.15, 0.75, lum)[..., None]
    c = c * (1.0 + (tone - 1.0) * 0.7)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    qx, qy = ((x + 0.5) / w - 0.5) * (w / h), (y + 0.5) / h - 0.5
    c = c * (1.0 - 0.6 * smooth(0.35, 1.15, np.sqrt(qx * qx + qy * qy)))[..., None]
    c = c + (np.random.default_rng(7).random((h, w, 1), np.float32) - 0.5) * 0.045
    px[..., :3] = np.clip(c, 0.0, 1.0)
    image.pixels.foreach_set(px.ravel())
    image.filepath_raw = path
    image.file_format = 'PNG'
    image.save()


def tint_wheels(indices, color):
    if not indices or not color:
        return
    import numpy as np

    def smooth(a, b, x):
        t = np.clip((x - a) / (b - a), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    done = {}
    for index in indices:
        mat = bpy.data.materials.get('livrea_m%d' % int(index))
        node = principled(mat)
        if node is None:
            continue
        link = node.inputs['Base Color'].links
        tex = link[0].from_node if link and link[0].from_node.type == 'TEX_IMAGE' else None
        if tex is None or tex.image is None:
            continue
        source = tex.image
        if source.name not in done:
            w, h = source.size
            px = np.empty(w * h * 4, np.float32)
            source.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            c = px[:, :3]
            hi, lo = c.max(1), c.min(1)
            sat = np.where(hi > 0, (hi - lo) / np.maximum(hi, 1e-6), 1.0)
            mask = (smooth(0.35, 0.6, hi) * (1.0 - smooth(0.12, 0.25, sat)))[:, None]
            level = np.clip((c @ np.array([0.2126, 0.7152, 0.0722], np.float32)) / 0.9, 0.0, 1.0)[:, None]
            px[:, :3] = c + (np.array(color[:3], np.float32)[None, :] * level - c) * mask
            tinted = bpy.data.images.new(source.name + ' wheel', w, h, alpha=True)
            tinted.colorspace_settings.name = source.colorspace_settings.name
            tinted.alpha_mode = source.alpha_mode
            tinted.pixels.foreach_set(px.ravel())
            tinted.pack()
            done[source.name] = tinted
        tex.image = done[source.name]


def main():
    scene = bpy.context.scene
    status('device ' + gpu(scene))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(JOB['samples'])
    scene.cycles.use_denoising = bool(JOB.get('denoise', True))
    scene.render.resolution_x = int(JOB['width'])
    scene.render.resolution_y = int(JOB['height'])
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'

    light = JOB['lights']
    tint = Vector(light['color'][:3])
    level = float(light['level'])
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == 'EMISSION':
                node.inputs['Strength'].default_value *= level
                c = node.inputs['Color'].default_value
                node.inputs['Color'].default_value = (c[0] * tint.x, c[1] * tint.y, c[2] * tint.z, c[3])

    status('loading car')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=JOB['car'])
    added = [o for o in bpy.data.objects if o not in before]

    B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    spot = Vector(JOB['spot'])
    group = Vector(JOB['group'])
    toRoom = Matrix.Translation(spot) @ Matrix.Rotation(-float(JOB['turn']), 4, 'Y') @ Matrix.Translation(-group)
    place = B @ toRoom @ matrix(JOB['model']) @ B.inverted()
    for o in added:
        if o.parent is None:
            o.matrix_world = place @ o.matrix_world

    lift_layers(added, set(int(i) for i in JOB.get('layers', [])))

    livery = bpy.data.images.load(JOB['livery'])
    finish = JOB['finish']
    body_glass = bool(JOB.get('bodyGlass'))
    kinds = {}
    for kind in ('cut', 'glass', 'body'):
        for index in JOB.get(kind, []):
            kinds[int(index)] = kind
    for index, kind in kinds.items():
        mat = bpy.data.materials.get('livrea_m%d' % index)
        if mat is not None:
            node = principled(mat)
            if node is None:
                continue
            link = node.inputs['Base Color'].links
            original = link[0].from_node if link and link[0].from_node.type == 'TEX_IMAGE' else None
            if kind == 'body':
                tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
                tex.image = livery
                if original is not None:
                    tex.location = original.location.x, original.location.y - 300
                    uv = original.inputs['Vector'].links
                    if uv:
                        mat.node_tree.links.new(uv[0].from_socket, tex.inputs['Vector'])
                mat.node_tree.links.new(tex.outputs['Color'], node.inputs['Base Color'])
                node.inputs['Metallic'].default_value = finish['metal']
                node.inputs['Roughness'].default_value = max(0.04, finish['rough'])
                if 'Coat Weight' in node.inputs:
                    node.inputs['Coat Weight'].default_value = finish['coat']
                    node.inputs['Coat Roughness'].default_value = 0.06
                if body_glass and original is not None:
                    see_through(mat, node, original, 0.5)
            elif original is not None:
                see_through(mat, node, original, 1.01 if kind == 'glass' else 0.5, clip=kind == 'cut')

    tint_wheels(JOB.get('wheels') or [], JOB.get('wheelColor'))

    cam = JOB['camera']
    q = cam['quaternion']
    view = Matrix.Translation(Vector(cam['position'])) @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4()
    data = bpy.data.cameras.new('LivreaCamera')
    camera = bpy.data.objects.new('LivreaCamera', data)
    scene.collection.objects.link(camera)
    camera.matrix_world = B @ toRoom @ view
    data.sensor_fit = 'VERTICAL'
    data.angle_y = math.radians(float(cam['fov']))
    data.clip_start = 0.02
    data.clip_end = 500
    scene.camera = camera

    glow(scene)
    status('rendering')
    bpy.app.handlers.render_stats.append(on_stats)
    scene.render.filepath = JOB['output']
    bpy.ops.render.render(write_still=True)
    bpy.app.handlers.render_stats.remove(on_stats)
    film(JOB['output'])
    status('done')


try:
    main()
except Exception:
    status('error ' + traceback.format_exc().splitlines()[-1])
