import bpy, sys, json, math, os, re, traceback
from mathutils import Matrix, Vector, Quaternion

ARGS = sys.argv[sys.argv.index('--') + 1:]
JOB = json.load(open(ARGS[0], encoding='utf-8'))
STATUS = JOB['status']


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
    tinted = mix(alpha, nodes.new('ShaderNodeBsdfTransparent').outputs[0], diffuse.outputs[0])
    pane = mix(fresnel.outputs[0], tinted, glossy.outputs[0])
    pane = mix(math('LESS_THAN', alpha, 0.02), pane, clear)
    links.new(mix(math('LESS_THAN', alpha, below), solid, pane), out.inputs['Surface'])


def main():
    scene = bpy.context.scene
    status('device ' + gpu(scene))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(JOB['samples'])
    scene.cycles.use_denoising = True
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

    status('rendering')
    bpy.app.handlers.render_stats.append(on_stats)
    scene.render.filepath = JOB['output']
    bpy.ops.render.render(write_still=True)
    bpy.app.handlers.render_stats.remove(on_stats)
    status('done')


try:
    main()
except Exception:
    status('error ' + traceback.format_exc().splitlines()[-1])
