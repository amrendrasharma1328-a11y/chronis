import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme';

const CHAPTERS = [
  {
    title: 'A moment starts as an event',
    text: 'Write a note in Chronis or send text from a registered device. Each event keeps its capture time and source.',
    hotspot: 'event',
  },
  {
    title: 'Capture follows the switch',
    text: 'A device event is accepted only while that device is on. Turn it off and the server refuses its next capture.',
    hotspot: 'switch',
  },
  {
    title: 'Patterns become memories',
    text: 'Chronis recognises clear decisions and intentions, or the same sentence repeated on three different days within 30 days.',
    hotspot: 'memory',
  },
  {
    title: 'Recall shows its sources',
    text: 'Ask a question in plain language. Answers are supported by your own memories and events, with citations you can open.',
    hotspot: 'citation',
  },
  {
    title: 'Your history stays yours',
    text: 'Export your account data or erase events, devices, and derived memories. Chronis does not build shared profiles of bystanders.',
    hotspot: 'controls',
  },
];

const HOTSPOTS = [
  { id: 'event', chapter: 0, part: 'Event', anchor: [1.18, 0.1, 0.12], normal: [1, 0.15, 0.35], note: 'Events keep their original capture time and device source.' },
  { id: 'switch', chapter: 1, part: 'Device switch', anchor: [-0.88, 0.52, 0.22], normal: [-0.8, 0.5, 0.25], note: 'The server checks the latest device state before accepting capture.' },
  { id: 'memory', chapter: 2, part: 'Memory rules', anchor: [0.12, 0.68, 0.48], normal: [0.1, 0.8, 0.5], note: 'A memory always points back to the events that support it.' },
  { id: 'citation', chapter: 3, part: 'Citation', anchor: [0.82, -0.5, 0.42], normal: [0.7, -0.4, 0.5], note: 'Answers link to owned memories and their source events.' },
  { id: 'controls', chapter: 4, part: 'Owner controls', anchor: [-0.35, -0.72, 0.18], normal: [-0.35, -0.7, 0.3], note: 'Exports and erasures are scoped to this account.' },
];

const VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProjection;
out vec3 vWorldPosition;
out vec3 vNormal;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorldPosition = world.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  gl_Position = uViewProjection * world;
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 vWorldPosition;
in vec3 vNormal;
uniform vec3 uBaseColor;
uniform vec3 uCameraPosition;
uniform vec3 uKeyColor;
uniform float uMetalness;
uniform float uRoughness;
uniform float uAlpha;
out vec4 outColor;
const float PI = 3.14159265359;
float distributionGGX(float nDotH, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float d = nDotH * nDotH * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 0.001);
}
float geometrySchlickGGX(float nDotV, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) / 8.0;
  return nDotV / max(nDotV * (1.0 - k) + k, 0.001);
}
vec3 fresnelSchlick(float vDotH, vec3 f0) {
  return f0 + (1.0 - f0) * pow(1.0 - vDotH, 5.0);
}
vec3 aces(vec3 color) {
  return clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCameraPosition - vWorldPosition);
  vec3 l = normalize(vec3(-0.45, 0.85, 1.0));
  vec3 h = normalize(v + l);
  float nDotV = max(dot(n, v), 0.001);
  float nDotL = max(dot(n, l), 0.0);
  vec3 f0 = mix(vec3(0.04), uBaseColor, uMetalness);
  vec3 f = fresnelSchlick(max(dot(h, v), 0.0), f0);
  float d = distributionGGX(max(dot(n, h), 0.0), uRoughness);
  float g = geometrySchlickGGX(nDotV, uRoughness) * geometrySchlickGGX(nDotL, uRoughness);
  vec3 specular = (d * g * f) / max(4.0 * nDotV * nDotL, 0.001);
  vec3 sky = mix(vec3(0.055, 0.065, 0.1), vec3(0.38, 0.48, 0.68), clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 diffuse = (1.0 - f) * (1.0 - uMetalness) * uBaseColor / PI;
  vec3 color = diffuse * (sky * 1.5 + uKeyColor * nDotL * 2.1) + specular * uKeyColor * 2.4;
  outColor = vec4(aces(color), uAlpha);
}`;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (a, b, value) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[column * 4 + row] = a[row] * b[column * 4]
        + a[4 + row] * b[column * 4 + 1]
        + a[8 + row] * b[column * 4 + 2]
        + a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

function translate(x, y, z) {
  const out = identity();
  out[12] = x; out[13] = y; out[14] = z;
  return out;
}

function scale(x, y, z) {
  const out = identity();
  out[0] = x; out[5] = y; out[10] = z;
  return out;
}

function rotateX(angle) {
  const out = identity(), c = Math.cos(angle), s = Math.sin(angle);
  out[5] = c; out[6] = s; out[9] = -s; out[10] = c;
  return out;
}

function rotateY(angle) {
  const out = identity(), c = Math.cos(angle), s = Math.sin(angle);
  out[0] = c; out[2] = -s; out[8] = s; out[10] = c;
  return out;
}

function rotateZ(angle) {
  const out = identity(), c = Math.cos(angle), s = Math.sin(angle);
  out[0] = c; out[1] = s; out[4] = -s; out[5] = c;
  return out;
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), out = new Float32Array(16);
  out[0] = f / aspect; out[5] = f;
  out[10] = (far + near) / (near - far); out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function point(matrix, value, w = 1) {
  return [
    matrix[0] * value[0] + matrix[4] * value[1] + matrix[8] * value[2] + matrix[12] * w,
    matrix[1] * value[0] + matrix[5] * value[1] + matrix[9] * value[2] + matrix[13] * w,
    matrix[2] * value[0] + matrix[6] * value[1] + matrix[10] * value[2] + matrix[14] * w,
    matrix[3] * value[0] + matrix[7] * value[1] + matrix[11] * value[2] + matrix[15] * w,
  ];
}

function pushTriangle(output, a, b, c, normal) {
  [a, b, c].forEach((vertex, index) => {
    const vertexNormal = Array.isArray(normal[0]) ? normal[index] : normal;
    output.push(...vertex, ...vertexNormal);
  });
}

function makeSphere(latitude = 24, longitude = 36) {
  const data = [];
  const vertex = (i, j) => {
    const theta = -Math.PI / 2 + (i / latitude) * Math.PI;
    const phi = (j / longitude) * Math.PI * 2;
    return [Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi)];
  };
  for (let i = 0; i < latitude; i += 1) {
    for (let j = 0; j < longitude; j += 1) {
      const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i + 1, j + 1), d = vertex(i, j + 1);
      pushTriangle(data, a, b, c, [a, b, c]); pushTriangle(data, a, c, d, [a, c, d]);
    }
  }
  return new Float32Array(data);
}

function makeTorus(majorSegments = 84, minorSegments = 14) {
  const data = [];
  const vertex = (i, j) => {
    const u = (i / majorSegments) * Math.PI * 2;
    const v = (j / minorSegments) * Math.PI * 2;
    const normal = [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)];
    return [[(0.9 + 0.035 * Math.cos(v)) * Math.cos(u), (0.9 + 0.035 * Math.cos(v)) * Math.sin(u), 0.035 * Math.sin(v)], normal];
  };
  for (let i = 0; i < majorSegments; i += 1) {
    for (let j = 0; j < minorSegments; j += 1) {
      const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i + 1, j + 1), d = vertex(i, j + 1);
      pushTriangle(data, a[0], b[0], c[0], [a[1], b[1], c[1]]); pushTriangle(data, a[0], c[0], d[0], [a[1], c[1], d[1]]);
    }
  }
  return new Float32Array(data);
}

function makeBox() {
  const data = [];
  const faces = [
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
  ];
  faces.forEach(([normal, vertices]) => {
    const scaled = vertices.map((v) => v.map((n) => n * 0.5));
    pushTriangle(data, scaled[0], scaled[1], scaled[2], normal);
    pushTriangle(data, scaled[0], scaled[2], scaled[3], normal);
  });
  return new Float32Array(data);
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message || 'WebGL shader compilation failed');
  }
  return shader;
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  gl.deleteShader(vertex); gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(message || 'WebGL program linking failed');
  }
  return program;
}

function readColor(name) {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  const full = hex.length === 3 ? hex.split('').map((part) => part + part).join('') : hex;
  return [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16) / 255);
}

function drawScene(gl, program, locations, meshes, pose, themeColors, focus, progress) {
  const projection = perspective(0.62, gl.canvas.width / gl.canvas.height, 0.1, 80);
  const view = translate(0, 0, -pose.distance);
  const viewProjection = multiply(projection, view);
  const base = multiply(
    translate(pose.shiftX, pose.shiftY, 0),
    multiply(rotateY(pose.yaw), rotateX(pose.pitch)),
  );
  const blue = themeColors.blue, green = themeColors.green, amber = themeColors.amber, red = themeColors.red;
  const selectedColor = focus === 'events' ? green : focus === 'citations' ? amber : blue;
  const camera = [0, 0, pose.distance];

  gl.useProgram(program);
  gl.uniformMatrix4fv(locations.viewProjection, false, viewProjection);
  gl.uniform3fv(locations.camera, camera);
  gl.uniform3fv(locations.keyColor, [1, 0.95, 0.86]);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.depthMask(true);

  const draw = (mesh, local, color, metal, rough, alpha = 1) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(locations.position);
    gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(locations.normal);
    gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, 24, 12);
    gl.uniformMatrix4fv(locations.model, false, multiply(base, local));
    gl.uniform3fv(locations.baseColor, color);
    gl.uniform1f(locations.metalness, metal);
    gl.uniform1f(locations.roughness, rough);
    gl.uniform1f(locations.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  };

  const focusTurn = smoothstep(1.65, 2.55, progress) * Math.PI * 1.05;
  const explode = smoothstep(2.65, 3.45, progress) * (1 - smoothstep(3.78, 4, progress));
  const torus = meshes.torus, sphere = meshes.sphere, box = meshes.box;

  draw(torus, multiply(rotateX(0.26), rotateZ(focusTurn)), focus === 'citations' ? amber : blue, 0.72, 0.28);
  draw(torus, multiply(rotateX(1.15), rotateZ(-focusTurn * 0.3)), green, 0.58, 0.34);
  draw(sphere, scale(0.62, 0.62, 0.62), selectedColor, 0.28, 0.24);

  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + progress * 0.12;
    const x = Math.cos(angle) * 1.26;
    const y = Math.sin(angle) * 1.26;
    const z = 0.03 + explode * ((i - 5.5) * 0.09);
    const colors = [blue, green, amber, red];
    const nodeColor = colors[i % colors.length];
    const size = i % 3 === 0 ? 0.105 : 0.075;
    const model = multiply(translate(x, y, z), scale(size, size, size));
    draw(sphere, model, nodeColor, 0.22, 0.34);
  }

  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + progress * 0.08;
    const x = Math.cos(angle) * 1.68;
    const y = Math.sin(angle) * 1.68;
    const z = -0.12 + explode * (i - 1.5) * 0.16;
    const nodeColor = [blue, green, amber, red][i];
    draw(box, multiply(translate(x, y, z), multiply(rotateZ(angle), scale(0.19, 0.13, 0.07))), nodeColor, 0.16, 0.42);
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  draw(sphere, scale(0.91, 0.91, 0.91), [0.34, 0.57, 0.92], 0.74, 0.16, 0.18);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  return { base, viewProjection, camera, explode, focusTurn, blue, green, amber, red };
}

function placeHotspots(positions, refs, chapter, settled) {
  HOTSPOTS.forEach((hotspot) => {
    const element = refs.current[hotspot.id];
    if (!element) return;
    const point = positions[hotspot.id];
    const visible = hotspot.chapter === chapter && settled && point?.visible;
    element.hidden = !visible;
    if (visible) {
      element.style.left = `${point.x}px`;
      element.style.top = `${point.y}px`;
    }
  });
}

export default function ChronisExplorer() {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const hotspotLayerRef = useRef(null);
  const hotspotRefs = useRef({});
  const projectedRef = useRef({});
  const wakeRef = useRef(null);
  const reducedRef = useRef(false);
  const pointer = useRef({ down: false, x: 0, y: 0, yaw: 0, pitch: 0, velocity: 0 });
  const progressRef = useRef({ target: 0, current: 0, visible: false });
  const chapterRef = useRef(0);
  const [chapter, setChapter] = useState(0);
  const [focus, setFocus] = useState('memories');
  const focusRef = useRef(focus);
  const { theme, toggleTheme } = useTheme();
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [note, setNote] = useState(null);

  const readProgress = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const maxScroll = Math.max(1, root.offsetHeight - window.innerHeight);
    const progress = clamp(-rect.top / maxScroll, 0, 1);
    progressRef.current.target = reducedRef.current ? Math.round(progress * 4) / 4 : progress;
    progressRef.current.visible = rect.bottom > 0 && rect.top < window.innerHeight;
    const nextChapter = Math.min(4, Math.floor(progress * 4 + 0.00001));
    if (nextChapter !== chapterRef.current) {
      chapterRef.current = nextChapter;
      setChapter(nextChapter);
    }
    wakeRef.current?.();
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    readProgress();
  }, [readProgress, reducedMotion]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = (event) => setReducedMotion(event.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    window.addEventListener('scroll', readProgress, { passive: true });
    window.addEventListener('resize', readProgress);
    return () => {
      window.removeEventListener('scroll', readProgress);
      window.removeEventListener('resize', readProgress);
    };
  }, [readProgress]);

  useEffect(() => {
    setNote(null);
  }, [chapter]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setNote(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return undefined;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) {
      setWebglAvailable(false);
      return undefined;
    }

    let program, frameId = 0, disposed = false, previousTime = 0;
    let meshes;
    const current = { progress: 0, yaw: 0, pitch: 0, idle: 0, distance: 4, shiftX: 0.72, shiftY: 0 };
    const targetPoses = [
      { yaw: -0.34, pitch: 0.15, distance: 4.05, shiftX: 0.77, shiftY: 0.02 },
      { yaw: 0.18, pitch: 0.3, distance: 3.72, shiftX: 0.72, shiftY: -0.02 },
      { yaw: 0.88, pitch: 0.12, distance: 3.55, shiftX: 0.72, shiftY: 0.02 },
      { yaw: 1.58, pitch: 0.26, distance: 3.72, shiftX: 0.72, shiftY: -0.03 },
      { yaw: 2.72, pitch: 0.08, distance: 4.05, shiftX: 0.74, shiftY: 0.04 },
    ];
    const colors = {};

    try {
      program = createProgram(gl);
      const locations = {
        position: gl.getAttribLocation(program, 'aPosition'),
        normal: gl.getAttribLocation(program, 'aNormal'),
        model: gl.getUniformLocation(program, 'uModel'),
        viewProjection: gl.getUniformLocation(program, 'uViewProjection'),
        camera: gl.getUniformLocation(program, 'uCameraPosition'),
        baseColor: gl.getUniformLocation(program, 'uBaseColor'),
        keyColor: gl.getUniformLocation(program, 'uKeyColor'),
        metalness: gl.getUniformLocation(program, 'uMetalness'),
        roughness: gl.getUniformLocation(program, 'uRoughness'),
        alpha: gl.getUniformLocation(program, 'uAlpha'),
      };
      const createMesh = (data) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return { buffer, count: data.length / 6 };
      };
      meshes = { sphere: createMesh(makeSphere()), torus: createMesh(makeTorus()), box: createMesh(makeBox()) };
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      setWebglAvailable(true);

      const resize = () => {
        const bounds = stage.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2600000 / (bounds.width * bounds.height)));
        canvas.width = Math.max(1, Math.floor(bounds.width * dpr));
        canvas.height = Math.max(1, Math.floor(bounds.height * dpr));
        gl.viewport(0, 0, canvas.width, canvas.height);
        wake();
      };

      const poseAt = (progress) => {
        const chapterPosition = progress * 4;
        const index = Math.min(3, Math.floor(chapterPosition));
        const fraction = chapterPosition >= 4 ? 1 : chapterPosition - index;
        const travel = smoothstep(0.18, 0.82, fraction);
        const from = targetPoses[index], to = targetPoses[index + 1];
        const mix = (a, b) => a + (b - a) * travel;
        return {
          yaw: mix(from.yaw, to.yaw),
          pitch: mix(from.pitch, to.pitch),
          distance: mix(from.distance, to.distance),
          shiftX: mix(from.shiftX, to.shiftX),
          shiftY: mix(from.shiftY, to.shiftY),
        };
      };

      const projectHotspots = (drawn) => {
        const bounds = stage.getBoundingClientRect();
        const projected = {};
        HOTSPOTS.forEach((hotspot) => {
          const world = point(drawn.base, hotspot.anchor);
          const normal = point(drawn.base, hotspot.normal, 0);
          const clip = point(drawn.viewProjection, world);
          const divisor = clip[3] || 1;
          const ndcX = clip[0] / divisor, ndcY = clip[1] / divisor, ndcZ = clip[2] / divisor;
          const toCamera = [drawn.camera[0] - world[0], drawn.camera[1] - world[1], drawn.camera[2] - world[2]];
          const length = Math.hypot(...toCamera) || 1;
          const facing = (normal[0] * toCamera[0] + normal[1] * toCamera[1] + normal[2] * toCamera[2]) / length;
          projected[hotspot.id] = {
            x: (ndcX * 0.5 + 0.5) * bounds.width,
            y: (1 - (ndcY * 0.5 + 0.5)) * bounds.height,
            visible: ndcZ > -1 && ndcZ < 1 && facing > 0.04,
          };
        });
        projectedRef.current = projected;
        const chapterPosition = progressRef.current.current * 4;
        const settled = Math.abs(progressRef.current.target - progressRef.current.current) < 0.003
          && !pointer.current.down && Math.abs(pointer.current.velocity) < 0.015;
        placeHotspots(projected, hotspotRefs, Math.min(4, Math.floor(chapterPosition + 0.00001)), settled);
      };

      const render = (time) => {
        frameId = 0;
        if (disposed) return;
        const delta = Math.min(0.05, Math.max(0, (time - previousTime) / 1000));
        previousTime = time;
        const easing = reducedRef.current ? 1 : 1 - Math.exp(-7 * delta);
        const targetProgress = progressRef.current.target;
        progressRef.current.current += (targetProgress - progressRef.current.current) * easing;
        if (reducedRef.current) progressRef.current.current = targetProgress;
        const pose = poseAt(progressRef.current.current);
        if (!pointer.current.down) {
          pointer.current.yaw += pointer.current.velocity * delta;
          pointer.current.velocity *= Math.exp(-5 * delta);
          pointer.current.pitch *= Math.exp(-4 * delta);
        }
        const idleTarget = !reducedRef.current && progressRef.current.visible && chapterRef.current === 0 && !pointer.current.down ? current.idle + delta * 0.12 : current.idle;
        const compact = stage.clientWidth <= 760;
        current.idle = idleTarget;
        current.yaw += (pose.yaw + pointer.current.yaw + current.idle - current.yaw) * easing;
        current.pitch += (pose.pitch + pointer.current.pitch - current.pitch) * easing;
        current.distance += (pose.distance - current.distance) * easing;
        current.shiftX += ((compact ? 0 : pose.shiftX) - current.shiftX) * easing;
        current.shiftY += ((compact ? -0.78 : pose.shiftY) - current.shiftY) * easing;

        const activeTheme = document.documentElement.dataset.theme;
        if (colors.theme !== activeTheme) {
          colors.blue = readColor('--blue'); colors.green = readColor('--green');
          colors.amber = readColor('--amber'); colors.red = readColor('--red');
          colors.background = readColor('--bg');
          colors.theme = activeTheme;
        }
        gl.clearColor(colors.background[0], colors.background[1], colors.background[2], 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const drawState = drawScene(gl, program, locations, meshes, current, colors, focusRef.current, progressRef.current.current * 4);
        projectHotspots(drawState);
        const moving = Math.abs(progressRef.current.target - progressRef.current.current) > 0.002
          || Math.abs(pointer.current.velocity) > 0.015
          || Math.abs(current.yaw - (pose.yaw + pointer.current.yaw + current.idle)) > 0.01
          || Math.abs(current.pitch - (pose.pitch + pointer.current.pitch)) > 0.01
          || (progressRef.current.visible && chapterRef.current === 0 && !reducedRef.current && !pointer.current.down);
        if (moving) wake();
      };

      const wake = () => {
        if (!frameId && !disposed) frameId = window.requestAnimationFrame(render);
      };
      wakeRef.current = wake;
      const observer = new ResizeObserver(() => { resize(); readProgress(); });
      observer.observe(stage);
      resize();
      readProgress();
      wake();

      const cleanup = () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        observer.disconnect();
        if (meshes) Object.values(meshes).forEach((mesh) => gl.deleteBuffer(mesh.buffer));
        if (program) gl.deleteProgram(program);
        wakeRef.current = null;
      };
      return cleanup;
    } catch (error) {
      console.error('Chronis 3D explorer could not initialize WebGL:', error);
      setWebglAvailable(false);
      return undefined;
    }
  }, [readProgress, reducedMotion]);

  useEffect(() => {
    focusRef.current = focus;
    wakeRef.current?.();
  }, [focus]);

  useEffect(() => {
    wakeRef.current?.();
  }, [theme]);

  const turn = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    pointer.current.yaw += event.key === 'ArrowLeft' ? -0.24 : 0.24;
    wakeRef.current?.();
  };

  const pointerDown = (event) => {
    if (event.button !== 0) return;
    pointer.current.down = true;
    pointer.current.velocity = 0;
    pointer.current.x = event.clientX;
    pointer.current.y = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
    wakeRef.current?.();
  };

  const pointerMove = (event) => {
    if (!pointer.current.down) return;
    const dx = event.clientX - pointer.current.x;
    const dy = event.clientY - pointer.current.y;
    pointer.current.x = event.clientX;
    pointer.current.y = event.clientY;
    pointer.current.yaw += dx * 0.008;
    pointer.current.velocity = dx * 0.018;
    pointer.current.pitch = clamp(pointer.current.pitch + dy * 0.004, -0.55, 0.55);
    wakeRef.current?.();
  };

  const pointerUp = (event) => {
    if (!pointer.current.down) return;
    pointer.current.down = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    wakeRef.current?.();
  };

  const goToChapter = (index) => {
    const root = rootRef.current;
    if (!root) return;
    const top = window.scrollY + root.getBoundingClientRect().top
      + (root.offsetHeight - window.innerHeight) * (index / 4);
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const openHotspot = (hotspot) => {
    const position = projectedRef.current[hotspot.id];
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!position || !bounds) return;
    const cardWidth = 250, cardHeight = 120, gap = 22;
    const left = position.x + gap + cardWidth <= bounds.width
      ? position.x + gap
      : Math.max(12, position.x - cardWidth - gap);
    const top = clamp(position.y - 20, 72, Math.max(72, bounds.height - cardHeight - 20));
    setNote({ id: hotspot.id, left, top });
    wakeRef.current?.();
  };

  const selectTheme = (nextTheme) => {
    if (theme !== nextTheme) toggleTheme();
  };

  return (
    <section className="pe" data-pe data-light={theme} ref={rootRef}>
      <div className="pe-stage" ref={stageRef}>
        <div className="pe-bg pe-bg-one" aria-hidden="true" />
        <div className="pe-bg pe-bg-two" aria-hidden="true" />
        <div className="pe-bg pe-bg-three" aria-hidden="true" />
        <canvas className="pe-canvas" ref={canvasRef} aria-hidden="true" />
        <div className={`pe-fallback${webglAvailable ? '' : ' is-visible'}`} aria-hidden="true">
          <div className="pe-fallback-core"><i /><b /></div>
          <span className="pe-fallback-node pe-fallback-node-one" />
          <span className="pe-fallback-node pe-fallback-node-two" />
          <span className="pe-fallback-node pe-fallback-node-three" />
        </div>
        <div
          className="pe-viewer"
          ref={viewerRef}
          role="group"
          aria-roledescription="3D viewer"
          aria-label="Chronis memory model. Drag to turn it, or use the left and right arrow keys."
          tabIndex={0}
          onKeyDown={turn}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
        />
        <header className="pe-bar">
          <Link to="/" className="logo"><b />Chronis</Link>
          <span>Memory explorer</span>
          <span className="pe-demo-label">Illustrative demo</span>
        </header>

        <div className="pe-chapters">
          {CHAPTERS.map((item, index) => {
            const active = chapter === index;
            return (
              <article className={`pe-chapter${active ? ' is-active' : ''}`} key={item.title} inert={!active}>
                {index === 0 && <span className="pe-kicker">Chronis / A personal memory service</span>}
                <h2>{item.title}</h2>
                <p>{index === 0 && !webglAvailable
                  ? 'Chronis captures text events from your app or registered devices and turns them into source-linked memories.'
                  : item.text}</p>
                {index === 0 && <div className="pe-chapter-actions">
                  <Link className="btn primary" to="/signup">Create your account</Link>
                  <a href="#how-it-works">How it works</a>
                </div>}
                {index === 4 && <Link className="btn primary" to="/signup">Start with Chronis</Link>}
              </article>
            );
          })}
        </div>

        <div className="pe-hotspots" ref={hotspotLayerRef}>
          {HOTSPOTS.map((hotspot) => (
            <button
              type="button"
              key={hotspot.id}
              ref={(element) => { hotspotRefs.current[hotspot.id] = element; }}
              className="pe-hotspot"
              aria-label={`About ${hotspot.part}`}
              aria-expanded={note?.id === hotspot.id}
              aria-controls={`pe-note-${hotspot.id}`}
              onClick={() => openHotspot(hotspot)}
            >
              <span aria-hidden="true" />
            </button>
          ))}
          {note && (
            <aside className="pe-note" id={`pe-note-${note.id}`} style={{ left: note.left, top: note.top }}>
              <button type="button" className="pe-note-close" aria-label="Close note" onClick={() => setNote(null)}>×</button>
              <strong>{HOTSPOTS.find((hotspot) => hotspot.id === note.id)?.part}</strong>
              <p>{HOTSPOTS.find((hotspot) => hotspot.id === note.id)?.note}</p>
            </aside>
          )}
        </div>

        <nav className="pe-chapter-nav" aria-label="Explorer chapters">
          {CHAPTERS.map((item, index) => (
            <button
              type="button"
              key={item.title}
              aria-label={`Go to chapter ${index + 1}: ${item.title}`}
              aria-current={chapter === index ? 'step' : undefined}
              onClick={() => goToChapter(index)}
            ><span>{String(index + 1).padStart(2, '0')}</span></button>
          ))}
        </nav>

        <div className="pe-dock">
          <fieldset>
            <legend>Focus</legend>
            {['events', 'memories', 'citations'].map((value) => (
              <label key={value} className={focus === value ? 'is-selected' : ''}>
                <input type="radio" name="pe-focus" value={value} checked={focus === value} onChange={() => setFocus(value)} />
                <span>{value === 'events' ? 'Events' : value === 'memories' ? 'Memories' : 'Citations'}</span>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Theme</legend>
            {['dark', 'light'].map((value) => (
              <label key={value} className={theme === value ? 'is-selected' : ''}>
                <input type="radio" name="pe-theme" value={value} checked={theme === value} onChange={() => selectTheme(value)} />
                <span>{value === 'dark' ? 'Dark' : 'Light'}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </div>
    </section>
  );
}
