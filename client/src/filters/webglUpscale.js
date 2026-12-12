// --------------------- SHARED SHADERS ---------------------
const VS_UPSCALE = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
    vUv = 0.5 * (aPos + 1.0);
    gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Bicubic Interpolation Fragment Shader
// Adapted from standard bicubic implementations
const FS_BICUBIC = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexSize;

vec4 cubic(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x;
    float y = s.y - 4.0 * s.x;
    float z = s.z - 4.0 * s.y + 6.0 * s.x;
    float w = 6.0 - x - y - z;
    return vec4(x, y, z, w) * (1.0/6.0);
}

void main() {
    vec2 texSize = uTexSize;
    vec2 invTexSize = 1.0 / texSize;

    vec2 pos = vUv * texSize - 0.5;
    vec2 f = fract(pos);
    vec2 i = floor(pos);

    vec4 xCubic = cubic(f.x);
    vec4 yCubic = cubic(f.y);

    vec4 c = vec4(i.x - 0.5, i.x + 1.5, i.y - 0.5, i.y + 1.5);

    vec4 s = vec4(xCubic.x + xCubic.y, xCubic.z + xCubic.w, yCubic.x + yCubic.y, yCubic.z + yCubic.w);
    vec4 offset = c + vec4(xCubic.y, xCubic.w, yCubic.y, yCubic.w) / s;

    vec4 sample0 = texture2D(uTex, vec2(offset.x, offset.z) * invTexSize);
    vec4 sample1 = texture2D(uTex, vec2(offset.y, offset.z) * invTexSize);
    vec4 sample2 = texture2D(uTex, vec2(offset.x, offset.w) * invTexSize);
    vec4 sample3 = texture2D(uTex, vec2(offset.y, offset.w) * invTexSize);

    float sx = s.x / (s.x + s.y);
    float sy = s.z / (s.z + s.w);

    vec4 color = mix(mix(sample3, sample2, sx), mix(sample1, sample0, sx), sy);
    gl_FragColor = color;
}
`;

// Unsharp Mask Shader (Sharpening)
const FS_SHARPEN = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uStrength;

void main() {
    vec4 center = texture2D(uTex, vUv);

    vec4 top    = texture2D(uTex, vUv - vec2(0.0, uStep.y));
    vec4 bottom = texture2D(uTex, vUv + vec2(0.0, uStep.y));
    vec4 left   = texture2D(uTex, vUv - vec2(uStep.x, 0.0));
    vec4 right  = texture2D(uTex, vUv + vec2(uStep.x, 0.0));

    // Simple Laplacian approximation for edge detection
    vec4 edges = 4.0 * center - (top + bottom + left + right);

    // Add edges back to original image (Unsharp Mask)
    gl_FragColor = vec4(center.rgb + clamp(edges.rgb * uStrength, -0.045, 0.045), center.a);
}
`;

// High Quality WebGL Upscale
export function webglUpscale(imageElement, w, h) {
  // 2. Setup WebGL
  // We create a canvas that matches the TARGET size
  const { gl, canvas } = createGL(w, h);
  const quad = drawQuad(gl);

  // Source Texture (Original Size)
  const srcW = imageElement.width;
  const srcH = imageElement.height;

  const texSrc = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texSrc);
  // Important: Linear filtering for pre-shader sampling, but clamp to edge
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // Flip Y for WebGL convention
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageElement);

  // Intermediate Texture/FBO for Bicubic Result (Target Size)
  const texBicubic = makeTex(gl, w, h);
  const fboBicubic = makeFBO(gl, texBicubic);

  // Pass 1: Bicubic Upscale
  gl.viewport(0, 0, w, h);
  const progBicubic = program(gl, VS_UPSCALE, FS_BICUBIC);
  gl.useProgram(progBicubic);

  const uTexLoc = gl.getUniformLocation(progBicubic, "uTex");
  const uTexSizeLoc = gl.getUniformLocation(progBicubic, "uTexSize");
  const aPosLoc = gl.getAttribLocation(progBicubic, "aPos");

  gl.bindFramebuffer(gl.FRAMEBUFFER, fboBicubic);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(aPosLoc);
  gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texSrc);
  gl.uniform1i(uTexLoc, 0);
  gl.uniform2f(uTexSizeLoc, srcW, srcH); // Bicubic needs SOURCE size

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // Adaptive sharpening strength based on upscale ratio
  const upscaleRatio = w / imageElement.width;
  const primaryStrength = upscaleRatio >= 2.0 ? 0.24 : 0.16;
  const subPixelStrength = 0.15;

  // Pass 2: Primary Sharpening (Unsharp Mask)
  const texSharp1 = makeTex(gl, w, h);
  const fboSharp1 = makeFBO(gl, texSharp1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fboSharp1);

  const progSharpen = program(gl, VS_UPSCALE, FS_SHARPEN);
  gl.useProgram(progSharpen);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texBicubic);
  gl.uniform1i(gl.getUniformLocation(progSharpen, "uTex"), 0);
  gl.uniform2f(gl.getUniformLocation(progSharpen, "uStep"), 1.0 / w, 1.0 / h);
  gl.uniform1f(gl.getUniformLocation(progSharpen, "uStrength"), primaryStrength);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // Pass 3: Sub-pixel refinement (finer sharpening for natural edge enhancement)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const progRefine = program(gl, VS_UPSCALE, FS_SHARPEN);
  gl.useProgram(progRefine);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texSharp1);
  gl.uniform1i(gl.getUniformLocation(progRefine, "uTex"), 0);
  gl.uniform2f(gl.getUniformLocation(progRefine, "uStep"), 0.5 / w, 0.5 / h);
  gl.uniform1f(gl.getUniformLocation(progRefine, "uStrength"), subPixelStrength);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error('WebGL non disponibile');
  const result = new OffscreenCanvas(w, h);
  result.getContext('2d').drawImage(canvas, 0, 0);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return result;
}

function createGL(w, h) {
  const canvas = new OffscreenCanvas(w, h);
  canvas.width = w;
  canvas.height = h;
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, desynchronized: true })
    || canvas.getContext('webgl', { premultipliedAlpha: false, desynchronized: true });
  if (!gl) throw new Error('WebGL non disponibile');
  return { gl, canvas };
}

function compile(gl, t, src) {
  const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
  return p;
}

function makeTex(gl, w, h, data = null, linear = true) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return t;
}

function makeFBO(gl, tex) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return f;
}

function drawQuad(gl) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1
  ]), gl.STATIC_DRAW);
  return b;
}
